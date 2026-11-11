import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  MessageSquare,
  User,
  Sparkles,
  ExternalLink,
  FileText,
  Globe,
  Scale,
  Fingerprint,
  Lightbulb,
  TrendingUp,
  Database,
} from 'lucide-react';
import { useDossierChat, type Citation } from '../hooks/useDossierChat';
import { AnalysisErrorBoundary } from './ui/ErrorBoundary';
import type { Analysis } from '../types/analysis';
import { isSafeExternalUrl } from '../utils/urlSafety';

interface DossierChatProps {
  analysis: Analysis;
}

// A few starter questions to make the empty state useful. Kept generic so
// they make sense for any company/dossier.
const SUGGESTED_QUESTIONS = [
  'What does this company do, in one paragraph?',
  'What are the biggest risks in this dossier?',
  'Who are its main competitors and how is it positioned?',
  'Summarize any recent news or filings.',
  'What signals of growth or decline are in the sources?',
];

function citationIcon(sourceType?: string) {
  switch ((sourceType || '').toUpperCase()) {
    case 'WEBSITE':
      return <Globe className="w-3 h-3" />;
    case 'NEWS':
      return <FileText className="w-3 h-3" />;
    case 'MARKET_RESEARCH':
      return <TrendingUp className="w-3 h-3" />;
    case 'REGULATORY_FILING':
      return <Scale className="w-3 h-3" />;
    case 'DOMAIN_RECORD':
      return <Fingerprint className="w-3 h-3" />;
    case 'PATENT':
      return <Lightbulb className="w-3 h-3" />;
    default:
      return <Database className="w-3 h-3" />;
  }
}

const CitationChip: React.FC<{ citation: Citation }> = ({ citation }) => {
  const label = citation.title || citation.sourceType || 'source';
  // Citation URLs are copied from DataSource rows (scraped/searched
  // third-party content, or LLM-produced JSON over that content) with no
  // scheme validation upstream — only render as a clickable link when it's
  // a genuine http(s) URL, otherwise render the chip as plain (non-link)
  // text so a `javascript:`/`data:` value can never execute on click.
  const safeUrl = isSafeExternalUrl(citation.url) ? citation.url : undefined;
  const chip = (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-gray-200 rounded-full text-xs text-gray-600 hover:border-blue-300 transition-colors max-w-[220px]">
      {citationIcon(citation.sourceType)}
      <span className="truncate">{label}</span>
      {safeUrl && <ExternalLink className="w-3 h-3 flex-shrink-0" />}
    </span>
  );
  return safeUrl ? (
    <a href={safeUrl} target="_blank" rel="noopener noreferrer" title={safeUrl}>
      {chip}
    </a>
  ) : (
    chip
  );
};

const DossierChat: React.FC<DossierChatProps> = ({ analysis }) => {
  const { messages, loadingHistory, sending, error, sendQuestion } =
    useDossierChat(analysis.id);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to the newest message.
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const canSend = analysis.status === 'COMPLETED';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sending) return;
    sendQuestion(input);
    setInput('');
  };

  const handleSuggested = (q: string) => {
    if (sending) return;
    sendQuestion(q);
  };

  if (!canSend) {
    return (
      <div className="text-center py-12 text-gray-500">
        <MessageSquare className="w-10 h-10 mx-auto mb-3 text-gray-300" />
        <p>Chat becomes available once the analysis has completed.</p>
      </div>
    );
  }

  return (
    <AnalysisErrorBoundary>
      <div className="flex flex-col h-[60vh]">
        {/* Intro */}
        <div className="flex items-start gap-2 mb-4 text-sm text-gray-600 bg-blue-50 border border-blue-100 rounded-lg p-3">
          <Sparkles className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
          <p>
            Ask questions about{' '}
            <span className="font-medium">
              {analysis.companyName || 'this company'}
            </span>
            . Answers are grounded only in this dossier and its collected public
            sources, with citations — the assistant will say so when the answer
            isn&apos;t in the sources rather than guess.
          </p>
        </div>

        {/* Message list */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto space-y-4 pr-1">
          {loadingHistory && (
            <p className="text-sm text-gray-400 text-center py-4">
              Loading conversation…
            </p>
          )}

          {!loadingHistory && messages.length === 0 && (
            <div className="py-4">
              <p className="text-sm text-gray-500 mb-3">
                Try one of these to get started:
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => handleSuggested(q)}
                    className="text-left px-3 py-2 bg-gray-50 hover:bg-blue-50 border border-gray-200 hover:border-blue-300 rounded-lg text-sm text-gray-700 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-3 ${
                m.role === 'USER' ? 'justify-end' : 'justify-start'
              }`}
            >
              {m.role === 'ASSISTANT' && (
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                </div>
              )}
              <div
                className={`max-w-[80%] rounded-lg px-4 py-3 ${
                  m.role === 'USER'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-50 border border-gray-200 text-gray-800'
                }`}
              >
                {m.pending ? (
                  <div className="flex items-center gap-1 py-1">
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" />
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">
                    {m.content}
                  </p>
                )}

                {/* Citations for assistant answers */}
                {m.role === 'ASSISTANT' && m.citations.length > 0 && (
                  <div className="mt-3 pt-2 border-t border-gray-200">
                    <p className="text-xs text-gray-400 mb-1">Sources</p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.citations.slice(0, 8).map((c, i) => (
                        <CitationChip key={i} citation={c} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {m.role === 'USER' && (
                <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0">
                  <User className="w-4 h-4 text-gray-600" />
                </div>
              )}
            </div>
          ))}
        </div>

        {error && (
          <p className="text-xs text-red-500 mt-2" role="alert">
            {error}
          </p>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="mt-4 flex items-end gap-2 border-t border-gray-200 pt-4"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                handleSubmit(e);
              }
            }}
            placeholder="Ask a question about this dossier…"
            rows={1}
            disabled={sending}
            className="flex-1 resize-none px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="inline-flex items-center justify-center px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
            aria-label="Send question"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </AnalysisErrorBoundary>
  );
};

export default DossierChat;
