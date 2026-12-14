// Client-side PR / DR entry server balancer (security.txt #12, #24).
// In development, always uses the single devUrl.
// In production, parses X-Entry-Load (e.g. PR:5,DR:1 or [PR:5,DR:1]), picks the least-loaded healthy server
// on the client using a min-heap (ties go to configured server order, PR first), and tracks failure cooldowns
// on network errors or 502-504 responses so a down server is not immediately retried.

class MinHeap {
  constructor(compare) {
    this.items = [];
    this.compare = compare;
  }

  push(item) {
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.compare(a[i], a[p]) >= 0) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }

  pop() {
    const a = this.items;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.compare(a[l], a[m]) < 0) m = l;
        if (r < a.length && this.compare(a[r], a[m]) < 0) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

export function parseLoadHeader(header) {
  if (!header || typeof header !== 'string') return [];
  const trimmed = header.trim().replace(/^\[|\]$/g, '');
  if (!trimmed) return [];
  return trimmed
    .split(',')
    .map((part) => {
      const idx = part.indexOf(':');
      if (idx <= 0) return null;
      const name = part.slice(0, idx).trim().toUpperCase();
      const count = Number(part.slice(idx + 1).trim());
      return name && Number.isFinite(count) ? { name, count } : null;
    })
    .filter(Boolean);
}

export function pickNextServer(getHeader, servers, currentName, cooldownUntil = null, now = Date.now()) {
  const order = Object.keys(servers);
  const names = new Set(order);
  const isHealthy = (name) => !cooldownUntil || (cooldownUntil.get(name) || 0) <= now;

  // #24: Client runs the min-heap balancer over X-Entry-Load directly, skipping servers on cooldown when possible.
  const allLoads = parseLoadHeader(getHeader('x-entry-load')).filter((l) => names.has(l.name));
  const healthyLoads = allLoads.filter((l) => isHealthy(l.name));
  const candidates = healthyLoads.length > 0 ? healthyLoads : allLoads;
  if (candidates.length > 0) {
    const heap = new MinHeap((a, b) => (a.count - b.count) || (order.indexOf(a.name) - order.indexOf(b.name)));
    candidates.forEach((l) => heap.push(l));
    return heap.pop().name;
  }

  const next = String(getHeader('x-entry-next') || '').trim().toUpperCase();
  if (next && names.has(next) && isHealthy(next)) return next;

  const healthyFallback = order.find((n) => isHealthy(n));
  return healthyFallback || currentName;
}

export function createEntrySelector({ production, devUrl, servers, cooldownMs = 30000 }) {
  const cleanDev = String(devUrl || '').replace(/\/+$/, '');
  const serverMap = {};
  for (const [k, v] of Object.entries(servers || {})) {
    if (v) serverMap[k.toUpperCase()] = String(v).replace(/\/+$/, '');
  }
  const order = Object.keys(serverMap);
  const cooldownUntil = new Map();
  let current = order.includes('PR') ? 'PR' : (order[0] || 'PR');

  const pickHealthyFallback = (excludeName, now = Date.now()) => {
    const healthy = order.find((n) => n !== excludeName && (cooldownUntil.get(n) || 0) <= now);
    if (healthy) return healthy;
    return order.find((n) => n !== excludeName) || current;
  };

  return {
    get isProduction() {
      return Boolean(production);
    },
    currentName(now = Date.now()) {
      if (!production) return 'DEV';
      if ((cooldownUntil.get(current) || 0) > now) {
        const alt = pickHealthyFallback(current, now);
        if (alt) current = alt;
      }
      return current;
    },
    currentUrl(now = Date.now()) {
      if (!production) return cleanDev;
      const name = this.currentName(now);
      return serverMap[name] || serverMap.PR || cleanDev;
    },
    allServers() {
      if (!production) return cleanDev ? [{ name: 'DEV', url: cleanDev }] : [];
      return order.map((name) => ({ name, url: serverMap[name] }));
    },
    recordResponse(headers, now = Date.now()) {
      if (!production || !headers) return;
      const getter = typeof headers.get === 'function'
        ? (k) => headers.get(k)
        : (k) => headers[k] || headers[k.toLowerCase()];
      current = pickNextServer(getter, serverMap, current, cooldownUntil, now);
    },
    markFailed(failedName, now = Date.now()) {
      if (!production || order.length < 2) return current;
      cooldownUntil.set(failedName, now + cooldownMs);
      current = pickHealthyFallback(failedName, now);
      return current;
    },
  };
}
