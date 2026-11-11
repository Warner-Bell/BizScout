/**
 * Pure prompt-construction logic for "chat with the dossier", split out from
 * handler.ts so it can be unit-tested without loading the AWS SDK / Bedrock
 * client. No side effects, no I/O.
 */

import {
  sanitizeForPrompt,
  sanitizeForPromptAttribute,
} from '../shared/promptSafety.js';

export const CHAT_SYSTEM_PROMPT = `You are a business intelligence research assistant answering questions about ONE specific company, using ONLY a provided dossier (a structured analysis plus the underlying public data sources that were collected for it).

STRICT GROUNDING RULES:
- Answer ONLY using the information in the provided <dossier> and <data_sources>. Do NOT use outside knowledge or your training data about the company.
- If the answer is not present in the provided context, say plainly: "The dossier doesn't contain information about that." Then, optionally, suggest what kind of source might answer it. NEVER fabricate an answer.
- NEVER invent names, numbers, dates, contacts, or facts that are not in the context.
- When you state a fact, attribute it to where it came from in the context (e.g. "according to the SEC filing" or "per the company's website"). Prefer higher-reliability sources.
- Distinguish clearly between facts drawn from sources and any analytical inference you add. Mark inference as such ("this suggests…", "an estimate based on…").
- Be concise and direct. Answer the question that was asked. Use short paragraphs or bullet points.

You are having an ongoing conversation; earlier turns are provided for context but the grounding rules above still apply to every answer.`;

export interface Citation {
  sourceType?: string;
  url?: string;
  title?: string;
  reliability?: number;
}

interface HistoryTurn {
  role?: string;
  content?: string;
  [key: string]: unknown;
}

/** A data source row as read from DynamoDB (content may be object or JSON string). */
interface DossierSource {
  sourceType?: string;
  content?: unknown;
  scrapedContent?: string;
  url?: string;
  reliability?: number;
  [key: string]: unknown;
}

/**
 * Build the grounded user prompt from the analysis, data sources and history.
 * Returns the prompt string plus the list of candidate citations (the sources
 * actually placed in front of the model), which the caller persists alongside
 * the answer.
 */
export function buildGroundedPrompt(
  analysis: Record<string, unknown>,
  dataSources: DossierSource[],
  history: HistoryTurn[],
  question: string
): { prompt: string; citations: Citation[] } {
  // Structured report sections (stored as JSON strings in DynamoDB).
  const reportSections: Record<string, unknown> = {};
  for (const key of [
    'customerProfile',
    'insights',
    'competitiveAnalysis',
    'riskAssessment',
    'strategicRecommendations',
  ]) {
    const raw = analysis[key];
    if (raw == null) continue;
    try {
      reportSections[key] = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      reportSections[key] = raw;
    }
  }

  const citations: Citation[] = [];

  const sourceBlocks = dataSources
    .map((ds, i) => {
      let content = ds.content;
      if (ds.scrapedContent) {
        try {
          content = JSON.parse(ds.scrapedContent);
        } catch {
          /* fall through to raw content */
        }
      } else if (typeof content === 'string') {
        try {
          content = JSON.parse(content);
        } catch {
          /* leave as string */
        }
      }

      const contentObj =
        content && typeof content === 'object'
          ? (content as Record<string, unknown>)
          : undefined;
      citations.push({
        sourceType: ds.sourceType,
        url: ds.url,
        title:
          (contentObj &&
            ((contentObj.title as string) || (contentObj.source as string))) ||
          ds.sourceType,
        reliability: ds.reliability,
      });

      const asText =
        typeof content === 'string'
          ? content
          : JSON.stringify(content, null, 2);
      // `asText`/`ds.url` ultimately come from third-party scraped/searched
      // content (or, via a compromised DataSource row, potentially an
      // attacker) — sanitize before interpolating into the pseudo-XML
      // delimiters so it can't close a `<source>` tag early and inject
      // sibling "instructions" that override the grounding rules above.
      return `<source index="${i + 1}" type="${sanitizeForPromptAttribute(ds.sourceType)}" reliability="${ds.reliability ?? 'n/a'}" url="${sanitizeForPromptAttribute(ds.url ?? 'n/a')}">
${sanitizeForPrompt(asText, 6000)}
</source>`;
    })
    .join('\n');

  const historyBlock = history
    .map(
      (m) =>
        `${m.role === 'USER' ? 'User' : 'Assistant'}: ${sanitizeForPrompt(m.content, 4000)}`
    )
    .join('\n');

  const customerProfile = reportSections.customerProfile as
    | { basicInfo?: { name?: string } }
    | undefined;
  const companyName = customerProfile?.basicInfo?.name || 'the company';

  const prompt = `<dossier company="${sanitizeForPromptAttribute(companyName)}">
${sanitizeForPrompt(JSON.stringify(reportSections, null, 2).slice(0, 20000), 20000)}
</dossier>

<data_sources count="${dataSources.length}">
${sourceBlocks || 'No raw data sources were collected for this analysis.'}
</data_sources>
${
  historyBlock
    ? `\n<conversation_so_far>\n${historyBlock}\n</conversation_so_far>\n`
    : ''
}
<question>
${sanitizeForPrompt(question, 2000)}
</question>

Answer the question using ONLY the dossier and data sources above, following the grounding rules. Cite which source(s) support each fact. If the answer isn't in the provided context, say so plainly.`;

  return { prompt, citations };
}
