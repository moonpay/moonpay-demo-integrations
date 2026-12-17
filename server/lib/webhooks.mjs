// Verifies MoonPay widget webhooks.
// Docs: https://dev.moonpay.com/api-reference/widget/webhooks/signature
//
// Header: Moonpay-Signature-V2: t=<unix seconds>,s=<signature>
// Signed payload: `${t}.${rawBody}` (the exact bytes MoonPay sent, before any
// JSON parsing), HMAC-SHA256 keyed with your WEBHOOK API KEY from the dashboard's
// Developers page. That is a different key from your secret key.
//
// Encoding: the docs show `s` as 64 hex characters and do not name the encoding,
// so this compares hex. Check it against a real sandbox event before you rely on it.

import crypto from 'node:crypto';

export const SIGNATURE_HEADER = 'moonpay-signature-v2';
const DEFAULT_TOLERANCE_SECONDS = 5 * 60;

export function parseSignatureHeader(header) {
  if (typeof header !== 'string') return null;
  const parts = {};
  for (const element of header.split(',')) {
    const i = element.indexOf('=');
    if (i > 0) parts[element.slice(0, i).trim()] = element.slice(i + 1).trim();
  }
  if (!/^\d+$/.test(parts.t || '') || !parts.s) return null;
  return { timestamp: Number(parts.t), signature: parts.s };
}

export function computeWebhookSignature(timestamp, rawBody, webhookKey) {
  return crypto.createHmac('sha256', webhookKey).update(`${timestamp}.${rawBody}`).digest('hex');
}

// Returns { ok: true } or { ok: false, error }.
export function verifyWebhook({ header, rawBody, webhookKey, now = Date.now(), toleranceSeconds = DEFAULT_TOLERANCE_SECONDS }) {
  const parsed = parseSignatureHeader(header);
  if (!parsed) return { ok: false, error: 'missing or malformed Moonpay-Signature-V2 header' };

  // Reject old deliveries so a captured request cannot be replayed later.
  if (Math.abs(now / 1000 - parsed.timestamp) > toleranceSeconds) {
    return { ok: false, error: 'timestamp outside tolerance' };
  }

  const expected = Buffer.from(computeWebhookSignature(parsed.timestamp, rawBody, webhookKey), 'utf8');
  const received = Buffer.from(parsed.signature, 'utf8');
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
    return { ok: false, error: 'signature mismatch' };
  }
  return { ok: true };
}
