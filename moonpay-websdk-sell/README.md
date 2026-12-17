# MoonPay Web SDK: Sell

Sell widget in plain JavaScript with [`@moonpay/moonpay-js`](https://www.npmjs.com/package/@moonpay/moonpay-js), served by Vite.

## Run it

From the repo root:

```bash
npm install
cp server/.env.example server/.env   # set your keys and DEMO_SELL_REFUND_WALLET_ADDRESS
npm run start:server
npm run start:websdk-sell             # in a second terminal, port 8080
```

`.env.example` here only holds UI defaults and the backend URL. The page needs no keys.

## Where to look

`index.js` has the whole flow in four steps:

1. `POST /widget-params` returns `apiKey`, `baseCurrencyCode` (the crypto being sold) and `refundWalletAddress` for this customer.
2. `moonPay({ flow: 'sell', environment, variant, params, handlers })` creates the widget. Events go in the `handlers` object ([docs](https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/events)).
3. `POST /sign-url` with `widget.generateUrlForSigning()`, then `widget.updateSignature(signature)`.
4. `widget.show()`.

See the [root README](../README.md) for what the backend checks.
