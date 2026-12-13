const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const express = require('express');
const { securityHeaders, makeHealthz, makeLoginLimit } = require('../middleware/security');

function serve(app) {
  return new Promise((resolve) => {
    const s = http.createServer(app).listen(0, '127.0.0.1', () => resolve({ s, url: 'http://127.0.0.1:' + s.address().port }));
  });
}

test('security headers are set', async () => {
  const app = express(); app.use(securityHeaders); app.get('/x', (q, r) => r.send('ok'));
  const { s, url } = await serve(app);
  const r = await fetch(url + '/x');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.ok(r.headers.get('referrer-policy'));
  s.close();
});

test('healthz is 200 only when the database answers a ping', async () => {
  const mk = (conn) => { const app = express(); app.get('/healthz', makeHealthz({ conn, timeoutMs: 200 })); return serve(app); };
  let h = await mk(() => ({ readyState: 1, db: { admin: () => ({ ping: async () => ({ ok: 1 }) }) } }));
  let r = await fetch(h.url + '/healthz'); assert.equal(r.status, 200); assert.equal((await r.json()).db, true); h.s.close();
  h = await mk(() => ({ readyState: 0, db: null }));
  r = await fetch(h.url + '/healthz'); assert.equal(r.status, 503); h.s.close();
  h = await mk(() => ({ readyState: 1, db: { admin: () => ({ ping: async () => { throw new Error('down'); } }) } }));
  r = await fetch(h.url + '/healthz'); assert.equal(r.status, 503); h.s.close();
  h = await mk(() => ({ readyState: 1, db: { admin: () => ({ ping: () => new Promise(() => {}) }) } }));
  r = await fetch(h.url + '/healthz'); assert.equal(r.status, 503); h.s.close();
});

test('login limiter blocks after max attempts', async () => {
  const app = express(); app.post('/login', makeLoginLimit({ max: 3, windowMs: 60000 }), (q, r) => r.json({ ok: 1 }));
  const { s, url } = await serve(app);
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await fetch(url + '/login', { method: 'POST' })).status);
  assert.deepEqual(codes, [200, 200, 200, 429, 429]);
  s.close();
});
