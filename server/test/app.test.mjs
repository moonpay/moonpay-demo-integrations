// End-to-end checks of the endpoints: the server signs only the URLs it should.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app.mjs';
import { signUrl } from '../lib/signing.mjs';
import { hashIp } from '../lib/ip.mjs';
import { computeWebhookSignature } from '../lib/webhooks.mjs';

const config = {
  apiKey: 'pk_test_123',
  secretKey: 'sk_test_456',
  webhookKey: 'wk_test_789',
  corsOrigins: ['http://localhost:3000'],
  clientIpHeader: 'true-client-ip',
  devPublicIp: undefined,
  demoCustomer: {
    id: 'customer-1',
    email: 'customer@example.com',
    buy: { currencyCode: 'eth', walletAddress: '0x1111111111111111111111111111111111111111' },
    sell: { baseCurrencyCode: 'eth', refundWalletAddress: '0x2222222222222222222222222222222222222222' },
  },
  instantBuy: { baseCurrencyCode: 'usd', baseCurrencyAmount: 100 },
};

const CUSTOMER_IP = '203.0.113.42';
const silent = { info() {}, warn() {} };

let base;
let server;
test.before(async () => {
  server = createApp(config, { logger: silent }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const post = (path, body, ip = CUSTOMER_IP) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'true-client-ip': ip },
    body: JSON.stringify(body),
  });

// Builds a widget URL the way the SDK does: issued params plus UI options.
const widgetUrl = (host, params, extra = {}) =>
  `https://${host}/?${new URLSearchParams({ ...params, ...extra })}`;

async function issued(flow, ip) {
  const res = await post('/widget-params', { flow }, ip);
  assert.equal(res.status, 200);
  return (await res.json()).params;
}

test('buy params carry the IP hash of the caller', async () => {
  const params = await issued('buy');
  assert.deepEqual(params, {
    apiKey: 'pk_test_123',
    currencyCode: 'eth',
    walletAddress: config.demoCustomer.buy.walletAddress,
    allowedIpAddress: hashIp(CUSTOMER_IP, config.secretKey),
  });
});

test('signs a buy URL built from the issued params', async () => {
  const url = widgetUrl('buy.moonpay.com', await issued('buy'), { baseCurrencyAmount: '50', baseCurrencyCode: 'usd' });
  const res = await post('/sign-url', { url });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { signature: signUrl(url, config.secretKey) });
});

test('refuses to sign a URL with a different wallet', async () => {
  const params = { ...(await issued('buy')), walletAddress: '0x9999999999999999999999999999999999999999' };
  const res = await post('/sign-url', { url: widgetUrl('buy.moonpay.com', params) });
  assert.equal(res.status, 403);
});

test('refuses to sign for a caller on a different IP', async () => {
  const url = widgetUrl('buy.moonpay.com', await issued('buy'));
  const res = await post('/sign-url', { url }, '198.51.100.7');
  assert.equal(res.status, 403);
  assert.match((await res.json()).error, /allowedIpAddress/);
});

test('refuses a URL without the IP hash', async () => {
  const { allowedIpAddress, ...params } = await issued('buy');
  const res = await post('/sign-url', { url: widgetUrl('buy.moonpay.com', params) });
  assert.equal(res.status, 403);
});

test('refuses other hosts, duplicate params and the old GET endpoint', async () => {
  const params = await issued('buy');
  assert.equal((await post('/sign-url', { url: widgetUrl('evil.example.com', params) })).status, 403);
  const dup = `${widgetUrl('buy.moonpay.com', params)}&walletAddress=0x9999999999999999999999999999999999999999`;
  assert.equal((await post('/sign-url', { url: dup })).status, 403);
  const legacy = await fetch(`${base}/sign-url?url=${encodeURIComponent(widgetUrl('buy.moonpay.com', params))}`);
  assert.equal(legacy.status, 404);
});

test('instant buy: signs the issued order and nothing else', async () => {
  const params = await issued('instant-buy');
  assert.equal(params.baseCurrencyAmount, 100);
  assert.equal(params.email, 'customer@example.com');
  assert.equal(params.externalCustomerId, 'customer-1');
  assert.ok(params.externalTransactionId);

  const ok = await post('/sign-url', { url: widgetUrl('buy.moonpay.com', params, { lockAmount: 'true' }) });
  assert.equal(ok.status, 200);

  const cheaper = await post('/sign-url', { url: widgetUrl('buy.moonpay.com', { ...params, baseCurrencyAmount: 1 }) });
  assert.equal(cheaper.status, 403);

  const forged = await post('/sign-url', {
    url: widgetUrl('buy.moonpay.com', { ...params, externalTransactionId: 'made-up' }),
  });
  assert.equal(forged.status, 403);
});

test('sell: signs the issued refund wallet only', async () => {
  const params = await issued('sell');
  assert.equal(params.allowedIpAddress, undefined);
  assert.equal((await post('/sign-url', { url: widgetUrl('sell.moonpay.com', params) })).status, 200);
  const tampered = { ...params, refundWalletAddress: '0x9999999999999999999999999999999999999999' };
  assert.equal((await post('/sign-url', { url: widgetUrl('sell.moonpay.com', tampered) })).status, 403);
});

test('webhook: accepts a valid Moonpay-Signature-V2 and rejects bad or stale ones', async () => {
  const body = JSON.stringify({ type: 'transaction_updated', data: { id: 'tx_1' } });
  const send = (header) =>
    fetch(`${base}/webhooks/moonpay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'moonpay-signature-v2': header },
      body,
    });
  const now = Math.floor(Date.now() / 1000);
  const good = `t=${now},s=${computeWebhookSignature(now, body, config.webhookKey)}`;
  assert.equal((await send(good)).status, 200);
  assert.equal((await send(`t=${now},s=${'0'.repeat(64)}`)).status, 401);
  const old = now - 3600;
  assert.equal((await send(`t=${old},s=${computeWebhookSignature(old, body, config.webhookKey)}`)).status, 401);
});
