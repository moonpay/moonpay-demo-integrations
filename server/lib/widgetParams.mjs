// The server decides the widget parameters that matter for security, and only
// signs a URL that carries exactly those values.
//
// Why: a signature tells MoonPay "this partner approved these parameters". If the
// server signed whatever URL it was sent, anyone could get a valid signature for
// their own wallet address or IP hash. So the browser asks for the parameters
// (/widget-params), hands them to the SDK, and sends the SDK's URL back to be
// signed (/sign-url). This module rebuilds the same parameters for the caller and
// rejects the URL if any of them differ.

// Widget hosts the SDK generates URLs for. Sandbox now uses the same hosts as
// production (the API key decides the environment); the *-sandbox hosts are the
// older sandbox domains.
export const WIDGET_HOSTS = {
  buy: ['buy.moonpay.com', 'buy-sandbox.moonpay.com'],
  sell: ['sell.moonpay.com', 'sell-sandbox.moonpay.com'],
};

// Parameters the server owns, per flow. A URL may only carry these with the
// value the server issued; a parameter the server did not issue must be absent.
const OWNED_KEYS = {
  buy: ['apiKey', 'currencyCode', 'walletAddress', 'walletAddresses', 'allowedIpAddress',
    'email', 'externalCustomerId', 'externalTransactionId'],
  instantBuy: ['apiKey', 'currencyCode', 'walletAddress', 'walletAddresses', 'allowedIpAddress',
    'email', 'externalCustomerId', 'externalTransactionId', 'baseCurrencyCode', 'baseCurrencyAmount'],
  sell: ['apiKey', 'baseCurrencyCode', 'refundWalletAddress', 'refundWalletAddresses',
    'walletAddress', 'walletAddresses', 'email', 'externalCustomerId'],
};

export function environmentForApiKey(apiKey) {
  return apiKey.startsWith('pk_live') ? 'production' : 'sandbox';
}

// Standard buy: the customer picks the amount in the widget, but the currency and
// the wallet it pays out to come from your records, and the IP hash ties the
// session to the customer's connection.
export function buildBuyParams({ apiKey, customer, allowedIpAddress }) {
  const params = {
    apiKey,
    currencyCode: customer.buy.currencyCode,
    walletAddress: customer.buy.walletAddress,
  };
  if (allowedIpAddress) params.allowedIpAddress = allowedIpAddress;
  return params;
}

// Instant buy: everything the widget would otherwise ask for is prefilled, so the
// customer lands on payment. `order` is what your backend stored when it created
// the order (see createInstantBuyOrder in signUrl.mjs).
export function buildInstantBuyParams({ apiKey, customer, allowedIpAddress, order }) {
  return {
    ...buildBuyParams({ apiKey, customer, allowedIpAddress }),
    baseCurrencyCode: order.baseCurrencyCode,
    baseCurrencyAmount: order.baseCurrencyAmount, // a whole number, e.g. 100
    email: customer.email,
    externalCustomerId: customer.id,
    externalTransactionId: order.externalTransactionId,
  };
}

// Sell: the crypto being sold and the refund wallet come from your records.
// The React SDK has no allowedIpAddress prop on the sell widget, and the IP
// matching requirement in the docs is for the on-ramp, so sell omits it.
export function buildSellParams({ apiKey, customer }) {
  return {
    apiKey,
    baseCurrencyCode: customer.sell.baseCurrencyCode,
    refundWalletAddress: customer.sell.refundWalletAddress,
  };
}

// Returns { ok: true, flow } when `url` is safe to sign for this caller, or
// { ok: false, error } when it is not.
export function checkUrlForSigning(url, { apiKey, customer, allowedIpAddress, findInstantBuyOrder }) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: 'url is not a valid URL' };
  }
  if (parsed.protocol !== 'https:') return { ok: false, error: 'url must be https' };

  const flow = Object.keys(WIDGET_HOSTS).find((f) => WIDGET_HOSTS[f].includes(parsed.hostname));
  if (!flow) return { ok: false, error: `${parsed.hostname} is not a MoonPay widget host` };

  const query = parsed.searchParams;
  const seen = new Set();
  for (const key of query.keys()) {
    if (seen.has(key)) return { ok: false, error: `parameter ${key} appears more than once` };
    seen.add(key);
  }
  if (query.has('signature')) return { ok: false, error: 'url is already signed' };

  let expected;
  let owned;
  if (flow === 'sell') {
    expected = buildSellParams({ apiKey, customer });
    owned = OWNED_KEYS.sell;
  } else if (query.has('externalTransactionId')) {
    const order = findInstantBuyOrder?.(query.get('externalTransactionId'));
    if (!order || order.customerId !== customer.id) {
      return { ok: false, error: 'externalTransactionId was not issued to this customer' };
    }
    expected = buildInstantBuyParams({ apiKey, customer, allowedIpAddress, order });
    owned = OWNED_KEYS.instantBuy;
  } else {
    expected = buildBuyParams({ apiKey, customer, allowedIpAddress });
    owned = OWNED_KEYS.buy;
  }

  for (const key of owned) {
    const want = expected[key] === undefined ? null : String(expected[key]);
    if (query.get(key) !== want) {
      return { ok: false, error: `${key} does not match the value the server issued` };
    }
  }
  return { ok: true, flow };
}
