import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEnhancedConfidenceScore,
  getConfidenceLevel,
} from '../confidenceScoring.js';

test('confidence score is 0-100 and low for empty analysis with no sources', () => {
  const score = calculateEnhancedConfidenceScore({}, []);
  assert.ok(score >= 0 && score <= 100);
  assert.ok(score < 40, `expected a low score for empty input, got ${score}`);
});

test('confidence score rewards multiple diverse, reliable, recent sources', () => {
  const now = new Date().toISOString();
  const richAnalysis = {
    customerProfile: {
      basicInfo: {
        name: 'Acme',
        industry: 'Software',
        founded: '2010',
        employeeCount: '500',
        revenue: '$50M',
      },
      products: [{ name: 'Widget' }],
      competitors: ['A', 'B', 'C'],
    },
    insights: {
      businessOverview: [
        'A detailed overview sentence that is clearly longer than fifty characters.',
      ],
      keyStrengths: [
        'A detailed strength sentence that is clearly longer than fifty characters.',
      ],
      challenges: ['Challenge one'],
      opportunities: ['Opportunity one'],
      recommendations: ['Recommendation one'],
    },
    competitiveAnalysis: {
      competitors: ['A', 'B', 'C'],
      marketPosition:
        'A very detailed market position description that exceeds one hundred characters so that it triggers the richness bonus in scoring.',
    },
    riskAssessment: {
      technicalRisks: ['risk'],
      overallRiskScore: 5,
    },
  };
  const sources = [
    { sourceType: 'WEBSITE', reliability: 0.9, content: {}, timestamp: now },
    { sourceType: 'NEWS', reliability: 0.85, content: {}, timestamp: now },
    {
      sourceType: 'REGULATORY_FILING',
      reliability: 0.95,
      content: {},
      timestamp: now,
    },
    {
      sourceType: 'DOMAIN_RECORD',
      reliability: 0.8,
      content: {},
      timestamp: now,
    },
  ];

  const score = calculateEnhancedConfidenceScore(richAnalysis, sources);
  assert.ok(
    score > 60,
    `expected a high score for rich multi-source analysis, got ${score}`
  );
  assert.ok(score <= 100);
});

test('getConfidenceLevel maps scores to human-readable bands', () => {
  assert.equal(getConfidenceLevel(95).level, 'Excellent');
  assert.equal(getConfidenceLevel(72).level, 'Good');
  assert.equal(getConfidenceLevel(10).level, 'Very Poor');
});
