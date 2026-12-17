import test from 'node:test';
import assert from 'node:assert/strict';
import { signQueryString, signUrl } from '../lib/signing.mjs';

// Fixed vector from https://dev.moonpay.com/widget/on-ramp/customization/url-signing#verify-your-implementation
const DOCS_SECRET = 'sk_test_DocsVector00';
const DOCS_URL =
  'https://buy-sandbox.moonpay.com/?apiKey=pk_test_DocsVector00&currencyCode=eth&walletAddress=0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe';
const DOCS_SIGNATURE = 'oIJxSghyzll/BLhUFdQZhkxf7DAS8REFaWr/ibO+K8Q=';

test('signUrl matches the docs test vector', () => {
  assert.equal(signUrl(DOCS_URL, DOCS_SECRET), DOCS_SIGNATURE);
});

test('the signed message includes the leading "?"', () => {
  assert.equal(signQueryString(new URL(DOCS_URL).search, DOCS_SECRET), DOCS_SIGNATURE);
  // Dropping the "?" is the common mistake the docs call out; refuse it outright.
  assert.throws(() => signQueryString(new URL(DOCS_URL).search.slice(1), DOCS_SECRET));
});

test('the URL-encoded signature matches the docs', () => {
  assert.equal(encodeURIComponent(DOCS_SIGNATURE), 'oIJxSghyzll%2FBLhUFdQZhkxf7DAS8REFaWr%2FibO%2BK8Q%3D');
});
