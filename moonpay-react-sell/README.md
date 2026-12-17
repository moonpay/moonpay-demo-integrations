# MoonPay React SDK: Sell

Sell widget with [`@moonpay/moonpay-react`](https://www.npmjs.com/package/@moonpay/moonpay-react) 1.10.8. The backend decides the crypto being sold (`baseCurrencyCode`) and the `refundWalletAddress`, and signs the URL only if they are unchanged.

## Run it

From the repo root:

```bash
npm install
cp server/.env.example server/.env   # set your keys and DEMO_SELL_REFUND_WALLET_ADDRESS
npm run start:server
npm run start:react-sell              # in a second terminal, port 3000
```

`.env.example` here only holds UI defaults and the backend URL. The app needs no keys.

## Where to look

- `src/MoonPayWidget.jsx`: fetches params from the backend, passes them to `MoonPaySellWidget`, signs through `onUrlSignatureRequested`, handles events and shows errors.
- `src/moonpayBackend.js`: the two backend calls.
- `../server/`: what the backend checks before it signs. See the [root README](../README.md).

IP matching (`allowedIpAddress`) is an on-ramp requirement and the React SDK has no such prop on the sell widget, so this demo does not send it.

For a sell where your own wallet sends the crypto, see `../moonpay-react-sell-oninitiatedeposit`.
