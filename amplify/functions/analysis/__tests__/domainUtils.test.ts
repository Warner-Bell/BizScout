import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractDomain, shouldKeepSourceForDomain } from '../domainUtils.js';

test('extractDomain strips protocol and www', () => {
  assert.equal(extractDomain('https://www.example.com/about'), 'example.com');
  assert.equal(extractDomain('http://example.com'), 'example.com');
  assert.equal(extractDomain('example.com'), 'example.com');
  assert.equal(extractDomain('www.example.com'), 'example.com');
});

test('extractDomain returns empty string for empty/invalid input', () => {
  assert.equal(extractDomain(''), '');
  assert.equal(extractDomain('   '), '');
});

test('extractDomain preserves subdomains other than www', () => {
  assert.equal(
    extractDomain('https://blog.example.com/post'),
    'blog.example.com'
  );
});

test('shouldKeepSourceForDomain keeps exact domain match', () => {
  assert.equal(
    shouldKeepSourceForDomain(
      'WEBSITE',
      'https://example.com/products',
      'https://example.com'
    ),
    true
  );
});

test('shouldKeepSourceForDomain keeps subdomains of target', () => {
  assert.equal(
    shouldKeepSourceForDomain(
      'WEBSITE',
      'https://careers.example.com',
      'https://example.com'
    ),
    true
  );
});

test('shouldKeepSourceForDomain drops an unrelated WEBSITE domain (company mixup guard)', () => {
  // The bug this guards against: acme.com vs acmesolutions.com
  assert.equal(
    shouldKeepSourceForDomain(
      'WEBSITE',
      'https://acme.com/about',
      'https://acmesolutions.com'
    ),
    false
  );
});

test('shouldKeepSourceForDomain keeps NEWS/MARKET_RESEARCH regardless of domain', () => {
  // News coverage and market-research content (Wikipedia, trade press, ...)
  // legitimately live on any third-party domain and have no fixed host to
  // allow-list, so they must not be filtered out as "company mixups".
  for (const [type, url] of [
    ['NEWS', 'https://techcrunch.com/some-article'],
    ['MARKET_RESEARCH', 'https://en.wikipedia.org/wiki/Example'],
  ] as const) {
    assert.equal(
      shouldKeepSourceForDomain(type, url, 'https://example.com'),
      true,
      `expected ${type} on ${url} to be kept`
    );
  }
});

test('shouldKeepSourceForDomain keeps REGULATORY_FILING/DOMAIN_RECORD/PATENT only on their known host', () => {
  // These three types are each produced by exactly one connector that only
  // ever queries one well-known host, so a URL on that host is trustworthy
  // regardless of the target company's own domain.
  for (const [type, url] of [
    ['REGULATORY_FILING', 'https://www.sec.gov/cgi-bin/browse-edgar'],
    ['DOMAIN_RECORD', 'https://rdap.org/domain/example.com'],
    ['PATENT', 'https://patents.google.com/patent/US1234567B2'],
  ] as const) {
    assert.equal(
      shouldKeepSourceForDomain(type, url, 'https://example.com'),
      true,
      `expected ${type} on ${url} to be kept`
    );
  }
});

test('shouldKeepSourceForDomain drops a spoofed REGULATORY_FILING/DOMAIN_RECORD/PATENT off its known host', () => {
  // A record claiming one of these types but NOT pointing at the one host
  // that type's connector actually uses is a strong signal of a
  // spoofed/attacker-supplied sourceType (these fields are client-writable
  // on DataSource create) rather than a legitimate citation, so it must be
  // filtered out like any other off-domain source.
  for (const [type, url] of [
    ['REGULATORY_FILING', 'https://attacker.example/fake-filing'],
    ['DOMAIN_RECORD', 'https://attacker.example/fake-rdap'],
    ['PATENT', 'https://attacker.example/fake-patent'],
  ] as const) {
    assert.equal(
      shouldKeepSourceForDomain(type, url, 'https://example.com'),
      false,
      `expected ${type} on ${url} to be filtered out`
    );
  }
});

test('shouldKeepSourceForDomain fails closed on an empty/unparseable source URL', () => {
  // A source with no attributable domain provides no evidence it belongs
  // to this company (and no evidence it doesn't) - fail closed rather than
  // trusting it by default, since sourceType/url are client-writable.
  assert.equal(
    shouldKeepSourceForDomain('WEBSITE', '', 'https://example.com'),
    false
  );
  assert.equal(
    shouldKeepSourceForDomain('WEBSITE', 'not a url', 'https://example.com'),
    false
  );
});
