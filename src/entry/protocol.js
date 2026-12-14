// Pure request classification and envelope builder for eden-web-entry.

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const SERVICE_PORTS = new Set(['5005', '5006', '5007', '5008', '5009', '5010', '5011', '5012']);

const EXCLUDED_PATH = /^\/(socket\.io(\/|$)|health(\/|$)|callback(\/|$))/i;
const AUTH_PATH = /^\/(signin|signup|signout|authentication|studio\/signout|person\/signin|person\/signup|person\/signout|person\/authentication|business\/signin|business\/signup)(\/|$)/i;

export function isAuthUrl(rawUrl) {
  if (!shouldIntercept(rawUrl)) return false;
  try {
    const base = typeof window !== 'undefined' && window.location ? window.location.origin : 'http://localhost:3010';
    const parsed = new URL(String(rawUrl), base);
    return AUTH_PATH.test(parsed.pathname);
  } catch (_) {
    return false;
  }
}

export function shouldIntercept(rawUrl) {
  let parsed;
  try {
    const base = typeof window !== 'undefined' && window.location ? window.location.origin : 'http://localhost:3010';
    parsed = new URL(String(rawUrl), base);
  } catch (_) {
    return false;
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) return false;

  const host = parsed.hostname.toLowerCase();
  const isBackendService = LOCAL_HOSTS.has(host) && SERVICE_PORTS.has(parsed.port);
  if (!isBackendService) return false;

  if (EXCLUDED_PATH.test(parsed.pathname)) return false;
  return true;
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

function isRawBinaryBody(body) {
  if (body == null || typeof body === 'string') return false;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return true;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return true;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return true;
  if (typeof ArrayBuffer !== 'undefined' && (body instanceof ArrayBuffer || ArrayBuffer.isView(body))) return true;
  if (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream) return true;
  return true;
}

function headersToObject(headers) {
  const out = {};
  if (!headers) return out;
  if (typeof headers.forEach === 'function') {
    headers.forEach((v, k) => { out[k] = v; });
  } else if (Array.isArray(headers)) {
    for (const [k, v] of headers) out[k] = v;
  } else {
    Object.assign(out, headers);
  }
  return out;
}

export function buildEntryRequest(url, init = {}, apiKey = '') {
  const method = String(init.method || 'GET').toUpperCase();
  const headers = headersToObject(init.headers);
  headers['X-Entry-Key'] = apiKey;

  const baseInit = {
    ...init,
    method: 'POST',
    credentials: 'include',
    headers,
  };

  if (isRawBinaryBody(init.body)) {
    headers['X-Entry-Url'] = url;
    headers['X-Entry-Method'] = method;
    return { method, fetchInit: baseInit };
  }

  let envelope;
  if (init.body == null || init.body === '') {
    envelope = method === 'POST' ? { url } : { url, __method: method };
  } else {
    let parsed;
    try {
      parsed = JSON.parse(init.body);
    } catch (_) {
      headers['X-Entry-Url'] = url;
      headers['X-Entry-Method'] = method;
      return { method, fetchInit: baseInit };
    }

    const hasReserved = isPlainObject(parsed) && ('url' in parsed || '__method' in parsed || '__body' in parsed);
    if (isPlainObject(parsed) && !hasReserved) {
      envelope = method === 'POST' ? { url, ...parsed } : { url, __method: method, ...parsed };
    } else {
      envelope = method === 'POST' ? { url, __body: parsed } : { url, __method: method, __body: parsed };
    }
  }

  for (const k of Object.keys(headers)) {
    if (k.toLowerCase() === 'content-type') delete headers[k];
  }
  headers['Content-Type'] = 'application/json';
  baseInit.body = JSON.stringify(envelope);

  return { method, fetchInit: baseInit };
}
