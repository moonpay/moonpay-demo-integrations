<p align="center">
  <img src="assets/banner.png" alt="MoonPay Demo Integrations" />
</p>

# MoonPay Demo Integrations

Reference apps for the [MoonPay](https://www.moonpay.com/) buy and sell widgets. Each one shows a complete integration with what MoonPay requires before you go live: URL signing on your backend, IP matching for the on-ramp, and webhook verification.

> **Before production:** these apps have no login. Your app must put `/widget-params` and `/sign-url` behind its own authentication and read the customer's wallet and details from your records (see `server/app.mjs`). Review the code like any other dependency before you ship it.

## Projects

| Project | SDK | Shows |
|---------|-----|-------|
| `moonpay-react-buy` | `@moonpay/moonpay-react` | Buy widget, plus an instant buy with everything prefilled |
| `moonpay-react-sell` | `@moonpay/moonpay-react` | Sell widget |
| `moonpay-websdk-buy` | `@moonpay/moonpay-js` | Buy widget in plain JavaScript |
| `moonpay-websdk-sell` | `@moonpay/moonpay-js` | Sell widget in plain JavaScript |
| `moonpay-react-sell-oninitiatedeposit` | `@moonpay/moonpay-react` | Sell widget where your wallet sends the crypto (`onInitiateDeposit`), with a MetaMask wallet page |
| `server` | Node.js + Express | The backend all demos share: widget params, URL signing, IP matching, webhook verification |

## Quick start

You need Node.js 20.19 or later and a MoonPay account ([dashboard.moonpay.com](https://dashboard.moonpay.com/developers)).

```bash
npm install
cp server/.env.example server/.env
```

In `server/.env`, set at least:

```
MOONPAY_API_KEY=pk_test_...
MOONPAY_SECRET_KEY=sk_test_...
DEMO_BUY_WALLET_ADDRESS=<a sandbox wallet on the DEMO_BUY_CURRENCY_CODE chain>
DEMO_SELL_REFUND_WALLET_ADDRESS=<a wallet on the DEMO_SELL_CURRENCY_CODE chain>
```

The frontends need no keys. Copy their `.env.example` only if you want to change the defaults.

Start the backend, then one demo in a second terminal:

```bash
npm run start:server
```

```bash
npm run start:react-buy        # port 3000
npm run start:react-sell       # port 3000
npm run start:websdk-buy       # port 8080
npm run start:websdk-sell      # port 8080
npm run start:react-sell-deposit   # port 3000, with npm run start:wallet-page on 3001
```

Run the backend tests (including the signing test vector from the docs) with `npm test`.

## How it fits together

```
Browser                               Your backend (server/)
1. POST /widget-params {flow}  ─────▶ decides apiKey, currency, wallet and the
                               ◀───── allowedIpAddress hash for this customer
2. SDK builds the widget URL from those params plus UI options (amount, theme)
3. POST /sign-url {url}        ─────▶ checks the URL carries exactly the params from
                               ◀───── step 1 (and this caller's IP hash), then signs it
4. SDK shows the widget with the signature
5.                                    MoonPay ─▶ POST /webhooks/moonpay (verified)
```

**URL signing.** MoonPay rejects a widget URL that carries a wallet address unless it is signed with your secret key (HMAC-SHA256 of the query string, including the `?`, as base64). The secret key stays on the backend. The backend signs only URLs whose host, `apiKey`, currency, wallet, IP hash and (for instant buy) order details match what it issued, so it cannot be used to sign someone else's URL. Docs: [URL signing](https://dev.moonpay.com/widget/on-ramp/customization/url-signing).

**IP matching.** Required to go live with the on-ramp widget. The backend hashes the customer's IP (HMAC-SHA256 with the secret key, base64) and passes it as `allowedIpAddress` before the URL is signed. MoonPay then checks the customer loading the widget has that IP. The backend reads the IP from `True-Client-IP` (set `CLIENT_IP_HEADER` to the header your edge sets) and canonicalizes it the way the docs describe. Docs: [IP matching](https://dev.moonpay.com/widget/on-ramp/customization/ip-matching).

On your own machine the backend only sees `127.0.0.1`, which MoonPay can never match, so it leaves `allowedIpAddress` out and logs why. To test IP matching locally, set `DEV_PUBLIC_IP` in `server/.env` to your public IP.

**Webhooks.** Set `MOONPAY_WEBHOOK_KEY` (the webhook API key from the dashboard, not the secret key) and point MoonPay at `POST /webhooks/moonpay`. The route checks the `Moonpay-Signature-V2` header against the raw body and rejects stale timestamps. Use webhooks, not widget events, to confirm a transaction. Docs: [webhook signatures](https://dev.moonpay.com/api-reference/widget/webhooks/signature).

**Widget events.** Both SDKs take event handlers (`onTransactionCreated`, `onTransactionCompleted`, `onClose`, `onInitiateDeposit`). The React SDK takes them as props; the Web SDK takes a `handlers` object. Docs: [SDK events](https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/events).

## Ports

| Service | Port | Setting |
|---------|------|---------|
| Backend | 5000 | `PORT` in `server/.env` |
| React demos | 3000 | `vite.config.js` |
| Hosted wallet page | 3001 | `vite.config.js` |
| Web SDK demos | 8080 | `start` script in `package.json` |

If you change a frontend port, add it to `CORS_ORIGINS` in `server/.env`.

## Scripts

```bash
npm run start:server       # backend
npm run start:react-buy    # React buy + instant buy
npm run start:react-sell   # React sell
npm run start:websdk-buy   # Web SDK buy
npm run start:websdk-sell  # Web SDK sell
npm run start:react-sell-deposit  # React sell with onInitiateDeposit
npm run start:wallet-page  # wallet page for the deposit demo
npm run build              # build every frontend
npm test                   # backend tests
```

## Tech stack

- Frontends: [Vite](https://vite.dev/), React 18 with `@moonpay/moonpay-react`, plain JavaScript with `@moonpay/moonpay-js`
- Backend: Express, `dotenv`, Node.js `crypto`, tests with `node --test`
- npm workspaces
