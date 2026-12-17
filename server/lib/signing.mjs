// URL signing for the MoonPay widget.
// Docs: https://dev.moonpay.com/widget/on-ramp/customization/url-signing
//
// The signature is HMAC-SHA256, keyed with your secret key (sk_test_ or sk_live_),
// over the URL's query string INCLUDING the leading "?", encoded as base64.
// Return the raw base64 value to the SDK. The SDK URL-encodes it for you.

import crypto from 'node:crypto';

export function signQueryString(search, secretKey) {
  if (!search.startsWith('?')) {
    throw new Error('The signed message must be the query string including the leading "?"');
  }
  return crypto.createHmac('sha256', secretKey).update(search).digest('base64');
}

export function signUrl(url, secretKey) {
  return signQueryString(new URL(url).search, secretKey);
}
