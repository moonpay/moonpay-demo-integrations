// MoonPay buy widget with the Web SDK (@moonpay/moonpay-js), no framework.
// Docs: https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/web
import { loadMoonPay } from '@moonpay/moonpay-js';

// ─── Configuration (.env, see .env.example) ──────────────────
// Your backend (../server) holds the MoonPay keys, decides the security-relevant
// params and signs the widget URL. This page only sets UI options.
const BACKEND_URL = import.meta.env.VITE_SIGNING_SERVER_URL || 'http://localhost:5000';
const UI_DEFAULTS = {
    baseCurrencyCode: import.meta.env.VITE_BASE_CURRENCY_CODE || 'usd',
    baseCurrencyAmount: import.meta.env.VITE_BASE_CURRENCY_AMOUNT || '50', // Most currencies have a minimum of about $30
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
        // 1. Ask the backend for this customer's params: apiKey, currencyCode,
        //    walletAddress and allowedIpAddress (the IP matching hash). The hash
        //    must be in `params` before the URL is generated: updateSignature()
        //    cannot add it later.
        const { environment, params } = await postToBackend('/widget-params', { flow: 'buy' });

        // 2. Load the SDK and create the widget. Backend values win over UI defaults.
        const moonPay = await loadMoonPay();
        const widget = moonPay({
            flow: 'buy',
            environment, // "sandbox" for pk_test_ keys, "production" for pk_live_
            variant: 'overlay',
            params: {
                ...UI_DEFAULTS,
                ...params,
                // theme: 'dark', // or themeId from the dashboard
            },
            // Widget events, for updating your UI. Do not treat them as proof of
            // payment: confirm transactions from MoonPay webhooks on your backend.
            // https://dev.moonpay.com/widget/on-ramp/integration-methods/sdks/events
            handlers: {
                async onTransactionCreated(transaction) {
                    showStatus(`Transaction ${transaction.id} created (${transaction.status})`);
                },
                async onTransactionCompleted(transaction) {
                    showStatus(`Transaction ${transaction.id} completed (${transaction.status})`);
                },
                async onClose() {
                    button.disabled = false;
                },
            },
        });

        // 3. Have the backend sign the exact URL the SDK built. It refuses the
        //    URL if the wallet, currency, apiKey or IP hash were changed.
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
