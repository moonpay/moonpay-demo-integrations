import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { allowedIpAddressFor, canonicalizeIp, getCustomerIp, hashIp, isNonPublicIp } from '../lib/ip.mjs';

test('canonicalizeIp follows the IP matching docs', () => {
  const cases = [
    ['203.0.113.42', '203.0.113.42'],
    ['203.000.113.042', '203.0.113.42'], // no leading zeros
    ['203.0.113.42:5678', '203.0.113.42'], // port stripped
    ['2001:0DB8:0000:0000:0000:0000:0000:0001', '2001:db8::1'], // docs example
    ['[2001:db8::1]:443', '2001:db8::1'], // brackets and port stripped
    ['2001:db8:0:0:1:0:0:1', '2001:db8::1:0:0:1'], // first longest zero run compressed
    ['2001:db8:0:1:1:1:1:1', '2001:db8:0:1:1:1:1:1'], // a single zero group stays
    ['::ffff:203.0.113.42', '203.0.113.42'], // IPv4-mapped unmapped
    ['::FFFF:cb00:712a', '203.0.113.42'],
    ['fe80::1%en0', 'fe80::1'], // zone id dropped
  ];
  for (const [input, expected] of cases) {
    assert.equal(canonicalizeIp(input), expected, input);
  }
});

test('canonicalizeIp rejects things that are not IPs', () => {
  for (const input of ['', 'localhost', '256.1.1.1', '1.2.3', 'not-an-ip', undefined]) {
    assert.equal(canonicalizeIp(input), null, String(input));
  }
});

test('hashIp is base64 HMAC-SHA256 of the canonical IP with the secret key', () => {
  const expected = crypto.createHmac('sha256', 'sk_test_x').update('203.0.113.42').digest('base64');
  assert.equal(hashIp('203.0.113.42', 'sk_test_x'), expected);
});

test('isNonPublicIp flags addresses MoonPay can never see', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '100.64.0.1', '169.254.0.1', '::1', 'fd00::1', 'fe80::1']) {
    assert.equal(isNonPublicIp(ip), true, ip);
  }
  for (const ip of ['203.0.113.42', '8.8.8.8', '172.32.0.1', '2001:db8::1']) {
    assert.equal(isNonPublicIp(ip), false, ip);
  }
});

test('getCustomerIp prefers the configured header over the socket', () => {
  const req = { headers: { 'true-client-ip': '203.0.113.42' }, socket: { remoteAddress: '::ffff:10.0.0.5' } };
  assert.deepEqual(getCustomerIp(req), { ip: '203.0.113.42', source: 'true-client-ip' });
  assert.deepEqual(getCustomerIp({ headers: {}, socket: req.socket }), { ip: '10.0.0.5', source: 'socket' });
});

test('allowedIpAddressFor omits the hash for a local caller and uses DEV_PUBLIC_IP when set', () => {
  const req = { headers: {}, socket: { remoteAddress: '127.0.0.1' } };
  assert.equal(allowedIpAddressFor(req, { secretKey: 'sk_test_x' }).value, undefined);
  assert.equal(
    allowedIpAddressFor(req, { secretKey: 'sk_test_x', devPublicIp: '203.0.113.42' }).value,
    hashIp('203.0.113.42', 'sk_test_x'),
  );
});
