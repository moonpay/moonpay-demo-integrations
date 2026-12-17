import React, { memo, useCallback, useMemo, useState } from "react";
import { MoonPayBuyWidget, MoonPayProvider } from "@moonpay/moonpay-react";
import { fetchSignature, fetchWidgetParams } from "./moonpayBackend";

// UI-only defaults. Anything security-relevant (apiKey, currency, wallet, the
// allowedIpAddress hash, and for instant buy the amount and customer details)
// comes from the backend, which is the only place that can sign it.
const UI_DEFAULTS = {
  baseCurrencyCode: import.meta.env.VITE_BASE_CURRENCY_CODE || "usd",
  baseCurrencyAmount: import.meta.env.VITE_BASE_CURRENCY_AMOUNT || "50", // Most currencies have a minimum of about $30
  redirectURL: import.meta.env.VITE_REDIRECT_URL || window.location.origin,
  // paymentMethod: "", // See the docs for the available payment methods
};

// --- Theme ---
// Uncomment and pass `theme` (or `themeId` from the dashboard) to restyle the widget.
// See: https://dev.moonpay.com/widget/on-ramp/customization
// const theme = "dark";

// The SDK closes and re-creates the widget whenever its props object changes,
// and React makes a new props object on every render. memo() plus stable props
// keeps a single widget alive while the rest of the page re-renders.
const BuyWidget = memo(function BuyWidget(props) {
  return <MoonPayBuyWidget {...props} />;
});

// flow: "buy" lets the customer pick the amount in the widget.
//       "instant-buy" opens with the amount, currency, wallet, email and
//       order id already set by the backend, so the customer lands on payment.
const MoonPayWidget = ({ flow = "buy", label = "Buy crypto" }) => {
  const [widget, setWidget] = useState(null); // { environment, params } from the backend
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastEvent, setLastEvent] = useState(null);

  const open = async () => {
    setError(null);
    setLastEvent(null);
    setLoading(true);
    try {
      setWidget(await fetchWidgetParams(flow));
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

  // Widget events, for updating your UI. Do not treat them as proof of payment:
  // confirm transactions from MoonPay webhooks on your backend.
  // Handlers: https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/events
  const onTransactionCreated = useCallback(async (transaction) => {
    setLastEvent(`Transaction ${transaction.id} created (${transaction.status})`);
  }, []);
  const onTransactionCompleted = useCallback(async (transaction) => {
    setLastEvent(`Transaction ${transaction.id} completed (${transaction.status})`);
  }, []);
  // Unmount on close so the next click fetches fresh params (and, for instant
  // buy, a new order id).
  const onClose = useCallback(async () => setWidget(null), []);

  const widgetProps = useMemo(() => {
    if (!widget) return null;
    return {
      ...UI_DEFAULTS,
      ...widget.params, // backend values win over UI defaults
      lockAmount: flow === "instant-buy",
      variant: "overlay",
      // theme,
      onUrlSignatureRequested: signUrl,
      onTransactionCreated,
      onTransactionCompleted,
      onClose,
    };
  }, [widget, flow, signUrl, onTransactionCreated, onTransactionCompleted, onClose]);

  return (
    <div>
      <button onClick={open} disabled={loading || Boolean(widget)}>
        {loading ? "Loading..." : label}
      </button>
      {error && <p role="alert" className="error">{error}</p>}
      {lastEvent && <p>{lastEvent}</p>}
      {widgetProps && (
        <MoonPayProvider apiKey={widgetProps.apiKey}>
          <BuyWidget {...widgetProps} />
        </MoonPayProvider>
      )}
    </div>
  );
};

export default MoonPayWidget;
