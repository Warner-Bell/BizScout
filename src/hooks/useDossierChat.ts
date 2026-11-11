import { useState, useEffect, useCallback } from 'react';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../../amplify/data/resource';

const client = generateClient<Schema>();

export interface Citation {
  sourceType?: string;
  url?: string;
  title?: string;
  reliability?: number;
}

export interface ChatMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  citations: Citation[];
  createdAt?: string;
  /** true while an assistant reply is in flight (optimistic UI only) */
  pending?: boolean;
}

/** Narrow an unknown parsed value down to the Citation shape we expect. */
function isCitationLike(value: unknown): value is Citation {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    (v.sourceType === undefined || typeof v.sourceType === 'string') &&
    (v.url === undefined || typeof v.url === 'string') &&
    (v.title === undefined || typeof v.title === 'string') &&
    (v.reliability === undefined || typeof v.reliability === 'number')
  );
}

function parseCitations(raw: unknown): Citation[] {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    // Validate shape rather than trusting a bare cast — citations are
    // persisted DynamoDB JSON that this hook otherwise treats as
    // pre-validated, so a malformed/unexpected shape here would flow
    // straight into `href` rendering downstream (see DossierChat.tsx).
    return parsed.filter(isCitationLike);
  } catch {
    return [];
  }
}

/**
 * Hook powering the "chat with the dossier" panel for a single analysis.
 * Loads persisted conversation history and sends new questions through the
 * `chatWithDossier` GraphQL mutation (backed by the chat Lambda).
 */
export function useDossierChat(analysisId: string | undefined) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load persisted history for this dossier on mount / id change.
  useEffect(() => {
    if (!analysisId) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    const loadHistory = async () => {
      try {
        setLoadingHistory(true);
        setError(null);
        const { data } = await client.models.ChatMessage.list({
          filter: { analysisId: { eq: analysisId } },
          limit: 200,
        });
        if (cancelled) return;
        const sorted: ChatMessage[] = (data || [])
          .map((m) => ({
            id: m.id ?? `msg-${Math.random().toString(36).slice(2)}`,
            role: (m.role as 'USER' | 'ASSISTANT') || 'ASSISTANT',
            content: m.content || '',
            citations: parseCitations(m.citations),
            createdAt: m.createdAt || undefined,
          }))
          .sort((a, b) =>
            String(a.createdAt).localeCompare(String(b.createdAt))
          );
        setMessages(sorted);
      } catch (err) {
        if (!cancelled) {
          console.error('[useDossierChat] failed to load history:', err);
          setError('Failed to load conversation history');
        }
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    };

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [analysisId]);

  const sendQuestion = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!analysisId || !trimmed || sending) return;

      setError(null);
      setSending(true);

      // Optimistically append the user's message and a pending placeholder.
      const optimisticUserId = `local-${Date.now()}`;
      const pendingAssistantId = `pending-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: optimisticUserId,
          role: 'USER',
          content: trimmed,
          citations: [],
          createdAt: new Date().toISOString(),
        },
        {
          id: pendingAssistantId,
          role: 'ASSISTANT',
          content: '',
          citations: [],
          pending: true,
        },
      ]);

      try {
        const { data, errors } = await client.mutations.chatWithDossier({
          analysisId,
          question: trimmed,
        });

        if (errors && errors.length > 0) {
          throw new Error(errors.map((e) => e.message).join('; '));
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingAssistantId
              ? {
                  id: data?.id || pendingAssistantId,
                  role: 'ASSISTANT',
                  content:
                    data?.content ||
                    'Sorry — I could not generate an answer for that.',
                  citations: parseCitations(data?.citations),
                  createdAt: data?.createdAt || new Date().toISOString(),
                }
              : m
          )
        );
      } catch (err) {
        console.error('[useDossierChat] chat failed:', err);
        setError('Failed to get an answer. Please try again.');
        // Replace the pending placeholder with an inline error message.
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingAssistantId
              ? {
                  ...m,
                  pending: false,
                  content:
                    'Sorry — I ran into a problem answering that. Please try again.',
                }
              : m
          )
        );
      } finally {
        setSending(false);
      }
    },
    [analysisId, sending]
  );

  return { messages, loadingHistory, sending, error, sendQuestion };
}
