# MoonPay React SDK: Sell with onInitiateDeposit

Sell widget where your wallet, not the customer, sends the crypto to MoonPay. When the customer confirms the sale, MoonPay calls `onInitiateDeposit`; your wallet starts the transfer and returns `{ depositId }`.

- `react-widget-integration/`: the sell widget (port 3000).
- `hosted-wallet-page/`: a stand-in for your wallet's approval screen that sends native ETH with MetaMask (port 3001).

## Run it

From the repo root:

```bash
npm install
cp server/.env.example server/.env   # set your keys and DEMO_SELL_REFUND_WALLET_ADDRESS
npm run start:server
npm run start:react-sell-deposit      # second terminal, port 3000
npm run start:wallet-page             # third terminal, port 3001
```

## What is mocked

- **The deposit id.** `mockCreateDeposit()` in `react-widget-integration/src/MoonPayWidget.jsx` invents one. In a real integration your wallet backend creates the deposit and returns its own id.
- **The wallet page reads the deposit from its URL.** A real wallet loads the deposit details from its backend, so a crafted link cannot send funds elsewhere.
- **Native ETH only.** The wallet page refuses any other currency.

## Where to look

- `onInitiateDeposit` in `react-widget-integration/src/MoonPayWidget.jsx`. Its props are listed in the [event properties docs](https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/event-properties). `cryptoCurrency` is an object, so use `cryptoCurrency.code`.
- The widget is wrapped in `memo()` with stable props. Without that, updating page state inside `onInitiateDeposit` re-renders the page, and the SDK closes and re-creates the widget mid-flow.
