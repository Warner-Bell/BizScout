import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseJsonField,
  parseJsonFieldSafe,
  normalizeStrategicRecommendations,
} from '../jsonParser.ts';

test('parseJsonField parses JSON strings from DynamoDB', () => {
  assert.deepEqual(parseJsonField('{"a":1}'), { a: 1 });
});

test('parseJsonField passes through already-parsed objects', () => {
  const obj = { a: 1 };
  assert.deepEqual(parseJsonField(obj), obj);
});

test('parseJsonField returns {} for invalid JSON rather than throwing', () => {
  assert.deepEqual(parseJsonField('{not valid json'), {});
});

test('parseJsonFieldSafe reports empty vs populated', () => {
  assert.equal(parseJsonFieldSafe(null).isEmpty, true);
  assert.equal(parseJsonFieldSafe('{}').isEmpty, true);
  assert.equal(parseJsonFieldSafe('{"a":1}').isEmpty, false);
});

test('normalizeStrategicRecommendations wraps a bare array', () => {
  const result = normalizeStrategicRecommendations(['do a thing']);
  assert.deepEqual(result, {
    recommendations: ['do a thing'],
    priorities: [],
    suggestedActions: [],
  });
});

test('normalizeStrategicRecommendations migrates legacy awsServices to suggestedActions', () => {
  // Backward-compat: analyses stored before the rebrand used `awsServices`.
  // The migration branch is the "object without a .recommendations key"
  // path (an object that already has .recommendations is treated as
  // already-normalized and returned as-is).
  const result = normalizeStrategicRecommendations({
    priorities: [],
    awsServices: ['legacy action'],
  });
  assert.ok(result, 'expected a normalized object');
  assert.deepEqual(result.suggestedActions, ['legacy action']);
  assert.deepEqual(result.recommendations, []);
});
