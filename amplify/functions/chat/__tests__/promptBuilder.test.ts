import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGroundedPrompt, CHAT_SYSTEM_PROMPT } from '../promptBuilder.js';

const analysis = {
  companyId: 'c1',
  customerProfile: JSON.stringify({
    basicInfo: { name: 'Acme Corp', industry: 'Software' },
  }),
  insights: JSON.stringify({ keyStrengths: ['Strong retention'] }),
};

const dataSources = [
  {
    sourceType: 'WEBSITE',
    url: 'https://acme.com/about',
    reliability: 0.9,
    content: JSON.stringify({
      title: 'About Acme',
      fullText: 'Acme builds X.',
    }),
  },
  {
    sourceType: 'REGULATORY_FILING',
    url: 'https://www.sec.gov/filing/123',
    reliability: 0.95,
    content: { source: 'SEC EDGAR Full-Text Search', formType: '10-K' },
  },
];

test('system prompt enforces grounding (no outside knowledge, admit gaps)', () => {
  assert.match(CHAT_SYSTEM_PROMPT, /ONLY using the information/i);
  assert.match(CHAT_SYSTEM_PROMPT, /NEVER fabricate/i);
  assert.match(CHAT_SYSTEM_PROMPT, /doesn't contain information/i);
});

test('buildGroundedPrompt embeds the question and both source blocks', () => {
  const { prompt } = buildGroundedPrompt(
    analysis,
    dataSources,
    [],
    'What does Acme do?'
  );
  assert.match(prompt, /What does Acme do\?/);
  assert.match(prompt, /<data_sources count="2">/);
  assert.match(prompt, /Acme builds X\./);
  assert.match(prompt, /SEC EDGAR Full-Text Search/);
  // company name lifted from the parsed customerProfile
  assert.match(prompt, /company="Acme Corp"/);
});

test('buildGroundedPrompt returns one citation per data source', () => {
  const { citations } = buildGroundedPrompt(
    analysis,
    dataSources,
    [],
    'anything'
  );
  assert.equal(citations.length, 2);
  assert.equal(citations[0].url, 'https://acme.com/about');
  assert.equal(citations[0].title, 'About Acme');
  assert.equal(citations[1].sourceType, 'REGULATORY_FILING');
});

test('buildGroundedPrompt includes prior conversation when present', () => {
  const { prompt } = buildGroundedPrompt(
    analysis,
    dataSources,
    [
      { role: 'USER', content: 'earlier q' },
      { role: 'ASSISTANT', content: 'earlier a' },
    ],
    'follow up'
  );
  assert.match(prompt, /<conversation_so_far>/);
  assert.match(prompt, /User: earlier q/);
  assert.match(prompt, /Assistant: earlier a/);
});

test('buildGroundedPrompt handles zero data sources gracefully', () => {
  const { prompt, citations } = buildGroundedPrompt(analysis, [], [], 'q');
  assert.equal(citations.length, 0);
  assert.match(prompt, /No raw data sources were collected/);
});
