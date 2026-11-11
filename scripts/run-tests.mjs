#!/usr/bin/env node
/**
 * Portable test runner.
 *
 * Discovers every `*.test.ts` under any `__tests__/` directory in `amplify/`
 * and `src/`, then runs them with Node's built-in test runner via tsx.
 *
 * Why not just `node --test "<glob>"`? Glob expansion for `**` in the test
 * runner is Node-version-dependent (works on 21+, not on 20) and relying on
 * the shell to expand it breaks in CI's non-interactive bash. Walking the
 * tree with `fs` here works identically on every Node version and shell, and
 * still auto-discovers new test files (no hard-coded list to keep in sync).
 *
 * Pass any extra flags through, e.g. `node scripts/run-tests.mjs --watch`.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOTS = ['amplify', 'src'];

function findTestFiles(dir, acc = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc; // root doesn't exist — skip
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      findTestFiles(full, acc);
    } else if (full.includes('__tests__') && full.endsWith('.test.ts')) {
      acc.push(full);
    }
  }
  return acc;
}

const testFiles = ROOTS.flatMap((root) => findTestFiles(root));

if (testFiles.length === 0) {
  console.error('No test files found under amplify/ or src/ __tests__ dirs.');
  process.exit(1);
}

const passthroughFlags = process.argv.slice(2);

const result = spawnSync(
  process.execPath,
  ['--import', 'tsx', '--test', ...passthroughFlags, ...testFiles],
  { stdio: 'inherit' }
);

process.exit(result.status ?? 1);
