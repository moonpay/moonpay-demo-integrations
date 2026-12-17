# MoonPay React SDK: Buy

Buy widget with [`@moonpay/moonpay-react`](https://www.npmjs.com/package/@moonpay/moonpay-react) 1.10.8 (the first version with `allowedIpAddress`).

Two flows on one page:

- **Buy:** the customer picks the amount in the widget.
- **Instant buy:** the backend prefills a whole-number `baseCurrencyAmount`, `currencyCode`, the signed `walletAddress`, `email`, `externalCustomerId` and a fresh `externalTransactionId`, and the amount is locked, so the customer lands on payment.

## Run it

From the repo root:

```bash
npm install
cp server/.env.example server/.env   # set your keys and DEMO_BUY_WALLET_ADDRESS
npm run start:server
npm run start:react-buy               # in a second terminal, port 3000
```

`.env.example` here only holds UI defaults and the backend URL. The app needs no keys.

## Where to look

- `src/MoonPayWidget.jsx`: fetches params from the backend, passes them to `MoonPayBuyWidget`, signs through `onUrlSignatureRequested`, handles events and shows errors.
- `src/moonpayBackend.js`: the two backend calls.
- `../server/`: what the backend checks before it signs. See the [root README](../README.md) for the full flow.

Two details worth copying:

- If signing fails, `onUrlSignatureRequested` returns `""` and the page shows an error. Do not throw from it: the SDK catches the error and shows the widget unsigned.
- The widget is wrapped in `memo()` with stable props. The SDK re-creates the widget whenever its props object changes, which would otherwise happen on every render of the page.
