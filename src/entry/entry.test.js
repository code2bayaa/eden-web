import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldIntercept, isAuthUrl, buildEntryRequest } from './protocol.js';
import { parseLoadHeader, createEntrySelector } from './balancer.js';

test('shouldIntercept: allows eden local backend ports and excludes static/sockets/subdomains', () => {
  assert.equal(shouldIntercept('http://localhost:5005/cinema'), true);
  assert.equal(shouldIntercept('http://localhost:5005/signin'), true);
  assert.equal(shouldIntercept('http://localhost:5005/health'), false);
  assert.equal(shouldIntercept('http://localhost:5005/callback'), false);
  assert.equal(shouldIntercept('https://uko-sockets.onrender.com/socket.io/'), false);
  assert.equal(shouldIntercept('https://eden.uko-app.co.ke/cinema'), false);
  assert.equal(shouldIntercept('https://example.com/api/test'), false);
});

test('buildEntryRequest: wraps JSON POST, GET, and reserved keys', () => {
  const post = buildEntryRequest('http://localhost:5005/signin', {
    method: 'POST',
    headers: { Authorization: 'Bearer abc' },
    body: JSON.stringify({ email: 'a@b.c' }),
  }, 'k1');
  assert.equal(post.method, 'POST');
  assert.equal(post.fetchInit.method, 'POST');
  assert.equal(post.fetchInit.credentials, 'include');
  assert.equal(post.fetchInit.headers['X-Entry-Key'], 'k1');
  assert.equal(post.fetchInit.headers.Authorization, 'Bearer abc');
  assert.deepEqual(JSON.parse(post.fetchInit.body), { url: 'http://localhost:5005/signin', email: 'a@b.c' });

  const get = buildEntryRequest('http://localhost:5005/cinema', {}, 'k1');
  assert.equal(get.method, 'GET');
  assert.deepEqual(JSON.parse(get.fetchInit.body), { url: 'http://localhost:5005/cinema', __method: 'GET' });

  const reserved = buildEntryRequest('http://localhost:5005/cinema', {
    method: 'POST',
    body: JSON.stringify({ url: 'https://uko.example' }),
  }, 'k1');
  assert.deepEqual(JSON.parse(reserved.fetchInit.body), {
    url: 'http://localhost:5005/cinema',
    __body: { url: 'https://uko.example' },
  });
});

test('balancer: client chooses least-loaded healthy server from X-Entry-Load and cools down failures', () => {
  assert.deepEqual(parseLoadHeader('PR:5,DR:1'), [{ name: 'PR', count: 5 }, { name: 'DR', count: 1 }]);

  const devSel = createEntrySelector({
    production: false,
    devUrl: 'http://localhost:7017',
    servers: { PR: 'https://eden-web-entry.uko-app.co.ke', DR: 'https://eden-web-entry-dr.uko-app.co.ke' },
  });
  assert.equal(devSel.currentUrl(), 'http://localhost:7017');

  const prodSel = createEntrySelector({
    production: true,
    devUrl: 'http://localhost:7017',
    servers: { PR: 'https://eden-web-entry.uko-app.co.ke', DR: 'https://eden-web-entry-dr.uko-app.co.ke' },
    cooldownMs: 30000,
  });
  assert.equal(prodSel.currentUrl(1000), 'https://eden-web-entry.uko-app.co.ke');
  prodSel.recordResponse({ 'x-entry-load': '[PR:5,DR:1]', 'x-entry-next': 'PR' }, 1000);
  assert.equal(prodSel.currentUrl(1000), 'https://eden-web-entry-dr.uko-app.co.ke');
  prodSel.markFailed('DR', 2000);
  assert.equal(prodSel.currentUrl(2500), 'https://eden-web-entry.uko-app.co.ke');
  prodSel.recordResponse({ 'x-entry-load': 'PR:9,DR:0' }, 35000);
  assert.equal(prodSel.currentUrl(35000), 'https://eden-web-entry-dr.uko-app.co.ke');
});

test('isAuthUrl: identifies auth routes for dual PR/DR dispatch', () => {
  assert.equal(isAuthUrl('http://localhost:5005/signin'), true);
  assert.equal(isAuthUrl('http://localhost:5005/cinema'), false);
});
