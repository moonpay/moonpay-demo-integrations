// Calls to your own backend (../../server). The secret key stays there.
const BACKEND_URL = import.meta.env.VITE_SIGNING_SERVER_URL || "http://localhost:5000";

async function post(path, body) {
  const response = await fetch(`${BACKEND_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // In a real app, send your session cookie or token here so the backend
    // knows which customer is asking.
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Backend returned ${response.status}`);
  }
  return data;
}

// The params the backend allows for this customer: apiKey, currency, wallet and
// the allowedIpAddress hash. Returns { environment, params }.
export const fetchWidgetParams = (flow) => post("/widget-params", { flow });

// Signs the URL the SDK generated. The backend refuses any URL whose wallet,
// currency, apiKey or IP hash differ from what it issued.
export const fetchSignature = async (url) => (await post("/sign-url", { url })).signature;
