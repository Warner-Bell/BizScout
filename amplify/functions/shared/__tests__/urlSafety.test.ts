import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateOrReservedIp, assertSafePublicUrl } from '../urlSafety.js';

test('isPrivateOrReservedIp flags loopback, link-local, and cloud metadata addresses', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true); // cloud metadata
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.1'), true);
  assert.equal(isPrivateOrReservedIp('100.64.0.1'), true); // CGNAT
  assert.equal(isPrivateOrReservedIp('0.0.0.0'), true);
});

test('isPrivateOrReservedIp allows public IPv4 addresses', () => {
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);
});

test('isPrivateOrReservedIp flags IPv6 loopback, link-local and unique-local', () => {
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('fc00::1'), true);
});

test('isPrivateOrReservedIp flags IPv4-mapped addresses in both dotted-quad and hex notation', () => {
  // 169.254.169.254 (cloud metadata) as an IPv4-mapped IPv6 address,
  // dotted-quad form.
  assert.equal(isPrivateOrReservedIp('::ffff:169.254.169.254'), true);
  // The same address, fully-hex notation (169.254.169.254 == a9fe:a9fe) -
  // a naive implementation that only string-matches the dotted-quad form
  // misses this equivalent encoding.
  assert.equal(isPrivateOrReservedIp('::ffff:a9fe:a9fe'), true);
  assert.equal(
    isPrivateOrReservedIp('0000:0000:0000:0000:0000:ffff:a9fe:a9fe'),
    true
  );
  // 127.0.0.1 loopback, hex form.
  assert.equal(isPrivateOrReservedIp('::ffff:7f00:1'), true);
  // A public IPv4-mapped address should NOT be flagged.
  assert.equal(isPrivateOrReservedIp('::ffff:8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('::ffff:808:808'), false);
});

test('isPrivateOrReservedIp allows a public IPv6 address', () => {
  assert.equal(isPrivateOrReservedIp('2606:4700:4700::1111'), false);
});

test('assertSafePublicUrl rejects non-http(s) schemes', async () => {
  await assert.rejects(
    () => assertSafePublicUrl('file:///etc/passwd'),
    /Disallowed URL scheme/
  );
  await assert.rejects(
    () => assertSafePublicUrl('ftp://example.com'),
    /Disallowed URL scheme/
  );
});

test('assertSafePublicUrl rejects literal private/metadata IP targets', async () => {
  await assert.rejects(
    () => assertSafePublicUrl('http://169.254.169.254/latest/meta-data/'),
    /private\/reserved/
  );
  await assert.rejects(
    () => assertSafePublicUrl('http://127.0.0.1:8080/admin'),
    /private\/reserved/
  );
  await assert.rejects(
    () => assertSafePublicUrl('http://10.0.0.5/'),
    /private\/reserved/
  );
});

test('assertSafePublicUrl normalizes a bare domain to https', async () => {
  // example.com is a stable, public IANA-reserved test domain.
  const url = await assertSafePublicUrl('example.com');
  assert.equal(url.protocol, 'https:');
  assert.equal(url.hostname, 'example.com');
});

test('assertSafePublicUrl rejects an invalid URL', async () => {
  await assert.rejects(() => assertSafePublicUrl('not a url'), /Invalid URL/);
});

test('assertSafePublicUrl rejects empty input', async () => {
  await assert.rejects(() => assertSafePublicUrl(''), /URL is required/);
});
