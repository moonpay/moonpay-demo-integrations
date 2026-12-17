// Backend for the MoonPay widget demos: widget params, URL signing, IP matching
// and webhook verification. See app.mjs for the endpoints and lib/ for the logic.
//
// WHY A BACKEND:
// MoonPay requires widget URLs to be signed with your secret key (HMAC-SHA256)
// so nobody can change parameters like the wallet address in the browser. The
// secret key must never reach frontend code, so it lives here. The same key
// hashes the customer's IP for IP matching, which is required to go live with
// the on-ramp widget.
//
// FLOW:
// 1. Frontend asks POST /widget-params for the params this customer may use
//    (apiKey, currency, wallet, IP hash).
// 2. Frontend passes them to the SDK, adds UI-only options (amount, theme,
//    variant) and gets the widget URL from the SDK.
// 3. Frontend sends that URL to POST /sign-url. The server checks it carries
//    exactly the params from step 1, then signs it.
// 4. Frontend passes the signature to the SDK and shows the widget.
//
// USAGE (from the repo root):
//   cp server/.env.example server/.env   # fill in your keys and demo wallets
//   npm run start:server

import 'dotenv/config';
import { createApp } from './app.mjs';

function loadConfig(env) {
  const missing = [
    'MOONPAY_API_KEY',
    'MOONPAY_SECRET_KEY',
    'DEMO_BUY_WALLET_ADDRESS',
    'DEMO_SELL_REFUND_WALLET_ADDRESS',
  ].filter((name) => !env[name]);
  if (missing.length) {
    throw new Error(`Missing ${missing.join(', ')}. Copy server/.env.example to server/.env and fill them in.`);
  }

  const apiKey = env.MOONPAY_API_KEY;
  const secretKey = env.MOONPAY_SECRET_KEY;
  if (!apiKey.startsWith('pk_')) throw new Error('MOONPAY_API_KEY must be your publishable key (pk_...)');
  if (!secretKey.startsWith('sk_')) throw new Error('MOONPAY_SECRET_KEY must be your secret key (sk_...)');
  if (apiKey.startsWith('pk_live') !== secretKey.startsWith('sk_live')) {
    throw new Error('MOONPAY_API_KEY and MOONPAY_SECRET_KEY must be from the same environment (both test or both live)');
  }

  const instantBuyAmount = Number(env.INSTANT_BUY_BASE_CURRENCY_AMOUNT ?? 100);
  if (!Number.isInteger(instantBuyAmount) || instantBuyAmount <= 0) {
    throw new Error('INSTANT_BUY_BASE_CURRENCY_AMOUNT must be a whole number, e.g. 100');
  }

  return {
    apiKey,
    secretKey,
    webhookKey: env.MOONPAY_WEBHOOK_KEY || undefined,
    corsOrigins: (env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001,http://localhost:8080')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    clientIpHeader: env.CLIENT_IP_HEADER ?? 'true-client-ip',
    devPublicIp: env.DEV_PUBLIC_IP || undefined,
    // The one customer this demo serves. A real app reads these from the
    // signed-in customer's record instead.
    demoCustomer: {
      id: env.DEMO_CUSTOMER_ID || 'demo-customer-1',
      email: env.DEMO_CUSTOMER_EMAIL || undefined,
      buy: {
        currencyCode: env.DEMO_BUY_CURRENCY_CODE || 'eth',
        walletAddress: env.DEMO_BUY_WALLET_ADDRESS,
      },
      sell: {
        baseCurrencyCode: env.DEMO_SELL_CURRENCY_CODE || 'eth',
        refundWalletAddress: env.DEMO_SELL_REFUND_WALLET_ADDRESS,
      },
    },
    instantBuy: {
      baseCurrencyCode: env.INSTANT_BUY_BASE_CURRENCY_CODE || 'usd',
      baseCurrencyAmount: instantBuyAmount,
    },
  };
}

let config;
try {
  config = loadConfig(process.env);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const port = Number(process.env.PORT) || 5000;
createApp(config).listen(port, () => {
  console.log(`MoonPay demo backend running on http://localhost:${port}`);
  if (config.devPublicIp) console.log(`IP matching uses DEV_PUBLIC_IP (${config.devPublicIp})`);
  if (!config.webhookKey) console.log('MOONPAY_WEBHOOK_KEY not set: /webhooks/moonpay will answer 503');
});
