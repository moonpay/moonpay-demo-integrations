// Express app for the MoonPay widget demos. signUrl.mjs loads the config and
// starts it; the tests start it with test config.
//
// Endpoints:
//   POST /widget-params   { flow: "buy" | "instant-buy" | "sell" }
//                         -> { environment, params } to pass to the SDK
//   POST /sign-url        { url } -> { signature }, only for a URL carrying the
//                         params /widget-params issued to this caller
//   POST /webhooks/moonpay  verifies Moonpay-Signature-V2, then acknowledges
//
// IMPORTANT: in a real app, /widget-params and /sign-url sit behind YOUR OWN
// authentication, and getCustomer() reads the signed-in customer from that
// session. This demo has no login, so every caller is the one demo customer
// from .env. Without auth, anyone who can reach these endpoints can get a
// signed URL for that customer's wallet.

import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { signUrl } from './lib/signing.mjs';
import { allowedIpAddressFor } from './lib/ip.mjs';
import {
  buildBuyParams,
  buildInstantBuyParams,
  buildSellParams,
  checkUrlForSigning,
  environmentForApiKey,
} from './lib/widgetParams.mjs';
import { SIGNATURE_HEADER, verifyWebhook } from './lib/webhooks.mjs';

const INSTANT_BUY_ORDER_TTL_MS = 30 * 60 * 1000;

export function createApp(config, { logger = console } = {}) {
  const app = express();

  // Replace with a lookup of the signed-in customer (see the note at the top).
  const getCustomer = (_req) => config.demoCustomer;

  // Instant-buy orders this server issued, keyed by externalTransactionId.
  // A real app stores these in its database with the rest of the order.
  const instantBuyOrders = new Map();
  const createInstantBuyOrder = (customer) => {
    const order = {
      externalTransactionId: crypto.randomUUID(),
      customerId: customer.id,
      baseCurrencyCode: config.instantBuy.baseCurrencyCode,
      baseCurrencyAmount: config.instantBuy.baseCurrencyAmount,
      expiresAt: Date.now() + INSTANT_BUY_ORDER_TTL_MS,
    };
    instantBuyOrders.set(order.externalTransactionId, order);
    return order;
  };
  const findInstantBuyOrder = (id) => {
    const order = instantBuyOrders.get(id);
    if (!order) return undefined;
    if (order.expiresAt < Date.now()) {
      instantBuyOrders.delete(id);
      return undefined;
    }
    return order;
  };

  const ipFor = (req) => {
    const result = allowedIpAddressFor(req, {
      secretKey: config.secretKey,
      header: config.clientIpHeader,
      devPublicIp: config.devPublicIp,
    });
    if (!result.value) logger.warn(`[ip-matching] allowedIpAddress omitted: ${result.reason}`);
    return result.value;
  };

  // Webhooks need the raw body to verify the signature, so this route is
  // registered before the JSON parser below.
  app.post('/webhooks/moonpay', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
    if (!config.webhookKey) {
      return res.status(503).json({ error: 'MOONPAY_WEBHOOK_KEY is not set' });
    }
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    const result = verifyWebhook({
      header: req.headers[SIGNATURE_HEADER],
      rawBody,
      webhookKey: config.webhookKey,
    });
    if (!result.ok) {
      logger.warn(`[webhook] rejected: ${result.error}`);
      return res.status(401).json({ error: 'invalid signature' });
    }
    // Acknowledge fast (MoonPay expects a 2xx within 5 seconds) and do the
    // real work asynchronously, e.g. by queueing the event.
    let event;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return res.status(400).json({ error: 'body is not JSON' });
    }
    logger.info(`[webhook] verified ${event.type ?? 'event'} for ${event.data?.id ?? 'unknown id'}`);
    return res.status(200).json({ received: true });
  });

  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '16kb' }));

  app.post('/widget-params', (req, res) => {
    const customer = getCustomer(req);
    const { apiKey } = config;
    const environment = environmentForApiKey(apiKey);
    const flow = req.body?.flow;

    if (flow === 'buy') {
      const params = buildBuyParams({ apiKey, customer, allowedIpAddress: ipFor(req) });
      return res.json({ environment, params });
    }
    if (flow === 'instant-buy') {
      const order = createInstantBuyOrder(customer);
      const params = buildInstantBuyParams({ apiKey, customer, allowedIpAddress: ipFor(req), order });
      return res.json({ environment, params });
    }
    if (flow === 'sell') {
      return res.json({ environment, params: buildSellParams({ apiKey, customer }) });
    }
    return res.status(400).json({ error: 'flow must be "buy", "instant-buy" or "sell"' });
  });

  app.post('/sign-url', (req, res) => {
    const url = req.body?.url;
    if (typeof url !== 'string' || !url) {
      return res.status(400).json({ error: 'url is required' });
    }
    const check = checkUrlForSigning(url, {
      apiKey: config.apiKey,
      customer: getCustomer(req),
      allowedIpAddress: ipFor(req),
      findInstantBuyOrder,
    });
    if (!check.ok) {
      logger.warn(`[sign-url] refused: ${check.error}`);
      return res.status(403).json({ error: check.error });
    }
    return res.json({ signature: signUrl(url, config.secretKey) });
  });

  return app;
}
