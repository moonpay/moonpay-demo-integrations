import React, { memo, useCallback, useMemo, useState } from "react";
import { MoonPaySellWidget, MoonPayProvider } from "@moonpay/moonpay-react";
import { fetchSignature, fetchWidgetParams } from "./moonpayBackend";

// UI-only defaults. The apiKey, the crypto being sold and the refund wallet
// come from the backend, which is the only place that can sign them.
const UI_DEFAULTS = {
  quoteCurrencyCode: import.meta.env.VITE_QUOTE_CURRENCY_CODE || "usd",
  quoteCurrencyAmount: import.meta.env.VITE_QUOTE_CURRENCY_AMOUNT || "50", // Most currencies have a minimum of about $30
  redirectURL: import.meta.env.VITE_REDIRECT_URL || window.location.origin,
};

// The page in your wallet where the customer approves the deposit
// (../hosted-wallet-page in this demo).
const WALLET_PAGE_URL = import.meta.env.VITE_WALLET_PAGE_URL || "http://localhost:3001";

// ─── MOCK ────────────────────────────────────────────────────
// This demo has no wallet backend, so it invents a deposit id. In a real
// integration your wallet creates the deposit (the transfer of
// cryptoCurrencyAmount to depositWalletAddress) and returns ITS id, which MoonPay
// then shows on the transaction. Replace this function with that call.
async function mockCreateDeposit({ transactionId }) {
  return `mock-deposit-${transactionId}`;
}
// ─────────────────────────────────────────────────────────────

// The SDK closes and re-creates the widget whenever its props object changes,
// and React makes a new props object on every render. memo() plus stable props
// keeps the widget alive when onInitiateDeposit updates this page's state.
const SellWidget = memo(function SellWidget(props) {
  return <MoonPaySellWidget {...props} />;
});

const MoonPayWidget = () => {
  const [widget, setWidget] = useState(null); // { environment, params } from the backend
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [depositId, setDepositId] = useState(null);

  const open = async () => {
    setError(null);
    setDepositId(null);
    setLoading(true);
    try {
      setWidget(await fetchWidgetParams("sell"));
    } catch (e) {
      setError(`Could not load the widget: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  // If signing fails, show an error and return "": an empty signature tells the
  // SDK not to show the widget. Do not throw: the SDK would show it unsigned.
  const signUrl = useCallback(async (url) => {
    try {
      return await fetchSignature(url);
    } catch (e) {
      setError(`Could not sign the widget URL: ${e.message}`);
      setWidget(null);
      return "";
    }
  }, []);

  // MoonPay calls this when the customer confirms the sale. Your wallet sends
  // the crypto to depositWalletAddress and returns { depositId }.
  // Props: https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/event-properties
  const onInitiateDeposit = useCallback(async (props) => {
    const { cryptoCurrency, cryptoCurrencyAmount, depositWalletAddress, transactionId } = props;
    try {
      const id = await mockCreateDeposit({ transactionId });
      setDepositId(id);

      // Hand the customer to the wallet page to approve the transfer. Note that
      // cryptoCurrency is an object: use its .code. Browsers may block this
      // pop-up because it does not come straight from a click.
      const walletPage = new URL("/wallet-sign", WALLET_PAGE_URL);
      walletPage.search = new URLSearchParams({
        cryptoCode: cryptoCurrency.code,
        amount: cryptoCurrencyAmount,
        walletAddress: depositWalletAddress,
        transactionId,
      }).toString();
      window.open(walletPage.toString(), "_blank", "noopener");

      return { depositId: id };
    } catch (e) {
      setError(`Could not start the deposit: ${e.message}`);
      throw e;
    }
  }, []);

  const onClose = useCallback(async () => setWidget(null), []);

  const widgetProps = useMemo(() => {
    if (!widget) return null;
    return {
      ...UI_DEFAULTS,
      ...widget.params, // backend values win over UI defaults
      lockAmount: false,
      variant: "overlay",
      onUrlSignatureRequested: signUrl,
      onInitiateDeposit,
      onClose,
    };
  }, [widget, signUrl, onInitiateDeposit, onClose]);

  return (
    <div>
      <h2>MoonPay Off-Ramp</h2>
      <button onClick={open} disabled={loading || Boolean(widget)}>
        {loading ? "Loading..." : "Sell crypto"}
      </button>
      {error && <p role="alert" className="error">{error}</p>}
      {depositId && <p>Deposit ID (mock): {depositId}</p>}
      {widgetProps && (
        <MoonPayProvider apiKey={widgetProps.apiKey}>
          <SellWidget {...widgetProps} />
        </MoonPayProvider>
      )}
    </div>
  );
};

export default MoonPayWidget;
