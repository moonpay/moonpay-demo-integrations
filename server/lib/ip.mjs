// IP matching (allowedIpAddress) for the on-ramp widget.
// Docs: https://dev.moonpay.com/widget/on-ramp/customization/ip-matching
//
// IP matching is required to go live with the on-ramp widget. Your backend hashes
// the customer's IP with your secret key and passes the hash to the SDK as
// `allowedIpAddress` BEFORE the URL is signed, so the signature covers it.
// MoonPay then checks that the customer loading the widget has that IP.

import crypto from 'node:crypto';
import net from 'node:net';

// Returns the canonical form MoonPay hashes, or null if `raw` is not an IP:
// - IPv4: dotted quad, no leading zeros
// - IPv6: RFC 5952 (lowercase, longest zero run compressed, no leading zeros)
// - IPv4-mapped IPv6 (::ffff:203.0.113.42): unmapped to plain IPv4
// - ports, brackets and IPv6 zone ids stripped
export function canonicalizeIp(raw) {
  if (typeof raw !== 'string') return null;
  let ip = raw.trim();
  if (!ip) return null;

  if (ip.startsWith('[')) {
    const end = ip.indexOf(']');
    if (end === -1) return null;
    ip = ip.slice(1, end); // "[2001:db8::1]:443" -> "2001:db8::1"
  } else if ((ip.match(/:/g) || []).length === 1) {
    ip = ip.split(':')[0]; // "203.0.113.42:5678" -> "203.0.113.42"
  }
  ip = ip.split('%')[0]; // drop IPv6 zone id ("fe80::1%en0")

  const v4 = canonicalizeIpv4(ip);
  if (v4) return v4;

  if (!net.isIPv6(ip)) return null;
  // The WHATWG URL parser serializes IPv6 the same way RFC 5952 does.
  const v6 = new URL(`http://[${ip}]/`).hostname.slice(1, -1);

  const mapped = v6.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mapped) {
    const hi = parseInt(mapped[1], 16);
    const lo = parseInt(mapped[2], 16);
    return [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');
  }
  return v6;
}

function canonicalizeIpv4(ip) {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return null;
  const octets = ip.split('.').map((o) => parseInt(o, 10));
  if (octets.some((o) => o > 255)) return null;
  return octets.join('.');
}

export function hashIp(canonicalIp, secretKey) {
  return crypto.createHmac('sha256', secretKey).update(canonicalIp).digest('base64');
}

// True for addresses MoonPay can never see as the customer's IP: loopback,
// private ranges, link-local, carrier-grade NAT, unique-local IPv6.
export function isNonPublicIp(canonicalIp) {
  if (net.isIPv4(canonicalIp)) {
    const [a, b] = canonicalIp.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  return canonicalIp === '::1' || canonicalIp === '::' || /^(fc|fd|fe[89ab])/.test(canonicalIp);
}

// Reads the customer's IP for this request.
//
// `header` should name a header that YOUR edge (CDN or load balancer) sets and
// overwrites on every request. MoonPay's docs recommend True-Client-IP. Never
// trust a header the customer can send straight to your server, or they can
// claim any IP. The socket address is only a local-dev fallback: behind a proxy
// it is the proxy's address, not the customer's.
export function getCustomerIp(req, { header = 'true-client-ip' } = {}) {
  const fromHeader = header ? req.headers[header.toLowerCase()] : undefined;
  if (typeof fromHeader === 'string' && fromHeader) {
    return { ip: canonicalizeIp(fromHeader), source: header };
  }
  return { ip: canonicalizeIp(req.socket?.remoteAddress), source: 'socket' };
}

// Works out the allowedIpAddress value for this request, or explains why there
// isn't one. Omitting the parameter is better than hashing an IP that MoonPay
// will never see: a wrong hash shows the customer "Unverified Connection".
// Also omit it when you detect iCloud Private Relay (see the docs).
export function allowedIpAddressFor(req, { secretKey, header, devPublicIp } = {}) {
  if (devPublicIp) {
    const ip = canonicalizeIp(devPublicIp);
    if (!ip) return { value: undefined, reason: `DEV_PUBLIC_IP "${devPublicIp}" is not a valid IP` };
    return { value: hashIp(ip, secretKey), ip, source: 'DEV_PUBLIC_IP' };
  }
  const { ip, source } = getCustomerIp(req, { header });
  if (!ip) return { value: undefined, reason: `no usable IP from ${source}` };
  if (isNonPublicIp(ip)) {
    return {
      value: undefined,
      ip,
      source,
      reason: `${ip} (from ${source}) is not a public IP, so MoonPay cannot match it. ` +
        'Set DEV_PUBLIC_IP to test IP matching locally.',
    };
  }
  return { value: hashIp(ip, secretKey), ip, source };
}
