// Installs the global window.fetch interceptor for eden-web-entry.
import { createEntrySelector } from './balancer';
import { shouldIntercept, isAuthUrl, buildEntryRequest } from './protocol';

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
const isProd = env.VITE_ENVIRONMENT ? env.VITE_ENVIRONMENT === 'production' : Boolean(env.PROD);
const enabled = env.VITE_ENTRY_ENABLED !== 'false';
const apiKey = env.VITE_ENTRY_KEY || '';

const selector = createEntrySelector({
  production: isProd,
  devUrl: env.VITE_ENTRY || 'http://localhost:7017',
  servers: {
    PR: env.VITE_ENTRY_LIVE || 'https://eden-web-entry.uko-app.co.ke',
    DR: env.VITE_ENTRY_DR_LIVE || 'https://eden-web-entry-dr.uko-app.co.ke',
  },
});

export function installEntryInterceptor() {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  if (!enabled || !apiKey || window.fetch.__ukoEntryWrapped) return;

  const originalFetch = window.fetch.bind(window);

  const wrappedFetch = async (input, init = {}) => {
    const rawUrl = typeof input === 'string' ? input : (input && input.url ? input.url : String(input));
    if (!shouldIntercept(rawUrl)) {
      return originalFetch(input, init);
    }

    const mergedInit = { ...init };
    if (typeof Request !== 'undefined' && input instanceof Request) {
      if (!mergedInit.method) mergedInit.method = input.method;
      if (!mergedInit.headers) mergedInit.headers = input.headers;
      if (mergedInit.body === undefined && input.body != null) {
        mergedInit.body = await input.clone().text();
      }
    }

    const { method: origMethod, fetchInit } = buildEntryRequest(rawUrl, mergedInit, apiKey);

    const authTargets = selector.isProduction && isAuthUrl(rawUrl) ? selector.allServers() : null;
    if (authTargets && authTargets.length > 1) {
      const settled = await Promise.allSettled(
        authTargets.map((srv) => originalFetch(`${srv.url}/`, fetchInit))
      );
      let chosen = null;
      let firstErr = null;
      settled.forEach((outcome, i) => {
        const srv = authTargets[i];
        if (outcome.status === 'fulfilled') {
          const res = outcome.value;
          selector.recordResponse(res.headers);
          if (!chosen || (chosen.status >= 500 && res.status < 500)) {
            chosen = res;
          }
        } else {
          selector.markFailed(srv.name);
          if (!firstErr) firstErr = outcome.reason;
        }
      });
      if (chosen) return chosen;
      throw firstErr;
    }

    const serverName = selector.currentName();
    const entryUrl = `${selector.currentUrl()}/`;

    try {
      const res = await originalFetch(entryUrl, fetchInit);
      if (selector.isProduction && res.status >= 502 && res.status <= 504) {
        selector.markFailed(serverName);
        if (origMethod === 'GET') {
          const retryUrl = `${selector.currentUrl()}/`;
          if (retryUrl !== entryUrl) {
            try { await res.body?.cancel?.(); } catch (_) {}
            const retryRes = await originalFetch(retryUrl, fetchInit);
            selector.recordResponse(retryRes.headers);
            return retryRes;
          }
        }
        return res;
      }
      selector.recordResponse(res.headers);
      return res;
    } catch (err) {
      if (selector.isProduction) {
        selector.markFailed(serverName);
        if (origMethod === 'GET') {
          const retryUrl = `${selector.currentUrl()}/`;
          if (retryUrl !== entryUrl) {
            const retryRes = await originalFetch(retryUrl, fetchInit);
            selector.recordResponse(retryRes.headers);
            return retryRes;
          }
        }
      }
      throw err;
    }
  };

  wrappedFetch.__ukoEntryWrapped = true;
  window.fetch = wrappedFetch;
}

export async function checkEntryOnline() {
  const servers = selector.allServers();
  const ordered = servers.length > 1 && selector.currentName() === 'DR' ? [...servers].reverse() : servers;
  for (const srv of ordered) {
    try {
      const res = await fetch(`${srv.url}/health`);
      if (res.ok) return true;
    } catch (_) {
      if (selector.isProduction) selector.markFailed(srv.name);
    }
  }
  return false;
}

installEntryInterceptor();
export { selector };
