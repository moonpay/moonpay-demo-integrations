// MoonPay sell widget with the Web SDK (@moonpay/moonpay-js), no framework.
// Docs: https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/web
import { loadMoonPay } from '@moonpay/moonpay-js';

// ─── Configuration (.env, see .env.example) ──────────────────
// Your backend (../server) holds the MoonPay keys, decides the security-relevant
// params and signs the widget URL. This page only sets UI options.
const BACKEND_URL = import.meta.env.VITE_SIGNING_SERVER_URL || 'http://localhost:5000';
const UI_DEFAULTS = {
    quoteCurrencyCode: import.meta.env.VITE_QUOTE_CURRENCY_CODE || 'usd',
    quoteCurrencyAmount: import.meta.env.VITE_QUOTE_CURRENCY_AMOUNT || '50', // Most currencies have a minimum of about $30
    lockAmount: false,
    redirectURL: import.meta.env.VITE_REDIRECT_URL || window.location.origin,
};
// ─────────────────────────────────────────────────────────────

const button = document.getElementById('startTransaction');
const statusLine = document.getElementById('status');

function showStatus(message, isError = false) {
    statusLine.textContent = message;
    statusLine.className = isError ? 'error' : '';
}

async function postToBackend(path, body) {
    const response = await fetch(`${BACKEND_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // In a real app, send your session cookie or token so the backend knows
        // which customer is asking.
        body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Backend returned ${response.status}`);
    return data;
}

button.addEventListener('click', async () => {
    button.disabled = true;
    showStatus('Loading...');

    try {
        // 1. Ask the backend for this customer's params: apiKey, the crypto being
        //    sold (baseCurrencyCode) and the refundWalletAddress.
        const { environment, params } = await postToBackend('/widget-params', { flow: 'sell' });

        // 2. Load the SDK and create the widget. Backend values win over UI defaults.
        const moonPay = await loadMoonPay();
        const widget = moonPay({
            flow: 'sell',
            environment, // "sandbox" for pk_test_ keys, "production" for pk_live_
            variant: 'overlay',
            params: { ...UI_DEFAULTS, ...params },
            // Widget events, for updating your UI. Confirm transactions from
            // MoonPay webhooks on your backend, not from these.
            // https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/events
            handlers: {
                async onTransactionCreated(transaction) {
                    showStatus(`Sell ${transaction.id} created (${transaction.status})`);
                },
                async onTransactionCompleted(transaction) {
                    showStatus(`Sell ${transaction.id} completed (${transaction.status})`);
                },
                async onClose() {
                    button.disabled = false;
                },
            },
        });

        // 3. Have the backend sign the exact URL the SDK built. It refuses the
        //    URL if the refund wallet, currency or apiKey were changed.
        const { signature } = await postToBackend('/sign-url', { url: widget.generateUrlForSigning() });
        widget.updateSignature(signature);

        // 4. Show the widget.
        widget.show();
        showStatus('');
    } catch (error) {
        console.error('Error opening the MoonPay widget:', error);
        showStatus(`Could not open the widget: ${error.message}`, true);
        button.disabled = false;
    }
});
