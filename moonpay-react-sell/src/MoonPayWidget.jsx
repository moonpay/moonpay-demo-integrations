import React, { memo, useCallback, useMemo, useState } from "react";
import { MoonPaySellWidget, MoonPayProvider } from "@moonpay/moonpay-react";
import { fetchSignature, fetchWidgetParams } from "./moonpayBackend";

// UI-only defaults. The apiKey, the crypto being sold and the refund wallet
// come from the backend, which is the only place that can sign them.
const UI_DEFAULTS = {
  quoteCurrencyCode: import.meta.env.VITE_QUOTE_CURRENCY_CODE || "usd",
  quoteCurrencyAmount: import.meta.env.VITE_QUOTE_CURRENCY_AMOUNT || "50", // Most currencies have a minimum of about $30
  redirectURL: import.meta.env.VITE_REDIRECT_URL || window.location.origin,
  // paymentMethod: "", // See the docs for the available payment methods
};

// The SDK closes and re-creates the widget whenever its props object changes,
// and React makes a new props object on every render. memo() plus stable props
// keeps a single widget alive while the rest of the page re-renders.
const SellWidget = memo(function SellWidget(props) {
  return <MoonPaySellWidget {...props} />;
});

const MoonPayWidget = () => {
  const [widget, setWidget] = useState(null); // { environment, params } from the backend
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastEvent, setLastEvent] = useState(null);

  const open = async () => {
    setError(null);
    setLastEvent(null);
    setLoading(true);
    try {
      setWidget(await fetchWidgetParams("sell"));
    } catch (e) {
      setError(`Could not load the widget: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Called by the SDK with the widget URL it built. If signing fails, show an
  // error and return "": an empty signature tells the SDK not to show the
  // widget. Do not throw here. The SDK catches the error and shows the widget
  // unsigned, which MoonPay then rejects.
  const signUrl = useCallback(async (url) => {
    try {
      return await fetchSignature(url);
    } catch (e) {
      setError(`Could not sign the widget URL: ${e.message}`);
      setWidget(null);
      return "";
    }
  }, []);

  // Widget events, for updating your UI. Confirm transactions from MoonPay
  // webhooks on your backend, not from these.
  // Handlers: https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/events
  const onTransactionCreated = useCallback(async (transaction) => {
    setLastEvent(`Sell ${transaction.id} created (${transaction.status})`);
  }, []);
  const onTransactionCompleted = useCallback(async (transaction) => {
    setLastEvent(`Sell ${transaction.id} completed (${transaction.status})`);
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
      onTransactionCreated,
      onTransactionCompleted,
      onClose,
    };
  }, [widget, signUrl, onTransactionCreated, onTransactionCompleted, onClose]);

  return (
    <div>
      <button onClick={open} disabled={loading || Boolean(widget)}>
        {loading ? "Loading..." : "Sell crypto"}
      </button>
      {error && <p role="alert" className="error">{error}</p>}
      {lastEvent && <p>{lastEvent}</p>}
      {widgetProps && (
        <MoonPayProvider apiKey={widgetProps.apiKey}>
          <SellWidget {...widgetProps} />
        </MoonPayProvider>
      )}
    </div>
  );
};

export default MoonPayWidget;
