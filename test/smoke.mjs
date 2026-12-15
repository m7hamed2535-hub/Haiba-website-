import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const dir = mkdtempSync(join(tmpdir(), 'haiba-smoke-'));
const password = 'test-only-password-123';
const portServer = net.createServer();
await new Promise((resolve, reject) => {
  portServer.once('error', reject);
  portServer.listen(0, '127.0.0.1', resolve);
});
const port = portServer.address().port;
await new Promise(resolve => portServer.close(resolve));

const child = spawn(process.execPath, ['server.js'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(port), ADMIN_PASSWORD: password, DATA_DIR: dir, TRUST_PROXY: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let childOutput = '';
child.stdout.on('data', b => childOutput += b.toString());
child.stderr.on('data', b => childOutput += b.toString());

const base = `http://127.0.0.1:${port}`;
const origin = base;
async function request(path, { method = 'GET', body, cookie, originValue = origin, forwardedFor, protocol = 'https' } = {}) {
  const headers = {};
  if (originValue) headers.origin = originValue;
  if (protocol) headers['x-forwarded-proto'] = protocol;
  if (forwardedFor) headers['x-forwarded-for'] = forwardedFor;
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}
async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error('Server exited early: ' + childOutput);
    try { const r = await fetch(base + '/'); if (r.ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error('Server did not start: ' + childOutput);
}

try {
  await waitForServer();

  const home = await request('/');
  assert.equal(home.status, 200, 'storefront serves');
  assert.ok(home.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"), 'CSP present');
  assert.ok(home.headers.get('strict-transport-security')?.includes('max-age='), 'HSTS present on HTTPS');
  assert.equal((await request('/api/admin')).status, 401, 'admin API requires login');

  for (let i = 0; i < 5; i++) {
    const bad = await request('/api/login', { method: 'POST', body: { password: 'wrong-password' }, forwardedFor: '203.0.113.9' });
    assert.equal(bad.status, 401, 'wrong password rejected');
  }
  const locked = await request('/api/login', { method: 'POST', body: { password: 'wrong-password' }, forwardedFor: '203.0.113.9' });
  assert.equal(locked.status, 429, 'login attempts are rate limited');

  const login = await request('/api/login', { method: 'POST', body: { password } });
  assert.equal(login.status, 200, 'valid admin login succeeds');
  const setCookie = login.headers.get('set-cookie') || '';
  const token = /s=([a-f0-9]{64})/.exec(setCookie)?.[1];
  assert.ok(token, 'session cookie is set');
  assert.ok(setCookie.includes('HttpOnly') && setCookie.includes('SameSite=Strict') && setCookie.includes('Secure'), 'session cookie attributes are set');
  const cookie = 's=' + token;

  const crossSite = await request('/api/logout', { method: 'POST', body: {}, cookie, originValue: 'https://attacker.invalid' });
  assert.equal(crossSite.status, 403, 'cross-origin state change is blocked');

  const malformedPhoto = await request('/api/admin/photo', { method: 'POST', body: { data: 'not-an-image' }, cookie, forwardedFor: '192.0.2.8' });
  assert.equal(malformedPhoto.status, 400, 'malformed image rejected');

  const tinyJpeg = 'data:image/jpeg;base64,/9j/2Q==';
  for (let i = 0; i < 20; i++) {
    const upload = await request('/api/admin/photo', { method: 'POST', body: { data: tinyJpeg }, cookie });
    assert.equal(upload.status, 200, 'valid image upload ' + (i + 1));
  }
  const uploadLimited = await request('/api/admin/photo', { method: 'POST', body: { data: tinyJpeg }, cookie });
  assert.equal(uploadLimited.status, 429, 'photo uploads are rate limited');

  const productResponse = await request('/api/admin/product', {
    method: 'POST', cookie,
    body: { en: 'Smoke Test Shirt', ar: 'قميص اختبار', k: 's', price: 100, stock: 3, sizes: 'M', colors: 'black', cat: 'shirts', den: 'Test', dar: 'اختبار', on: true, img: [] }
  });
  assert.equal(productResponse.status, 200, 'admin can create a product');
  const adminBefore = await (await request('/api/admin', { cookie })).json();
  const product = adminBefore.products.find(p => p.data.n[0] === 'Smoke Test Shirt');
  assert.ok(product, 'created product is returned');

  const orderResponse = await request('/api/orders', {
    method: 'POST',
    body: { name: 'Smoke Tester', state: 0, area: 'Test area', notes: '', items: [{ id: product.id, s: 'M', c: 'black', q: 2 }], total: 15200 }
  });
  assert.equal(orderResponse.status, 200, 'valid customer order is accepted');
  const orderId = (await orderResponse.json()).id;

  const confirm = await request('/api/admin/order', { method: 'POST', cookie, body: { id: orderId, status: 'confirmed' } });
  assert.equal(confirm.status, 200, 'admin can confirm an order');
  let admin = await (await request('/api/admin', { cookie })).json();
  let updatedProduct = admin.products.find(p => p.id === product.id);
  assert.equal(updatedProduct.data.q, 1, 'confirming order deducts stock once');

  const delivered = await request('/api/admin/order', { method: 'POST', cookie, body: { id: orderId, status: 'delivered' } });
  assert.equal(delivered.status, 200, 'admin can mark order delivered');
  admin = await (await request('/api/admin', { cookie })).json();
  updatedProduct = admin.products.find(p => p.id === product.id);
  assert.equal(updatedProduct.data.q, 1, 'delivery transition does not double-deduct stock');

  const cancel = await request('/api/admin/order', { method: 'POST', cookie, body: { id: orderId, status: 'cancelled' } });
  assert.equal(cancel.status, 200, 'admin can cancel an order');
  admin = await (await request('/api/admin', { cookie })).json();
  updatedProduct = admin.products.find(p => p.id === product.id);
  assert.equal(updatedProduct.data.q, 3, 'cancellation restores stock');

  for (let i = 0; i < 8; i++) {
    const badOrder = await request('/api/orders', {
      method: 'POST', forwardedFor: '198.51.100.19',
      body: { name: 'Spam', state: 0, area: 'Test', items: [], total: 0 }
    });
    assert.equal(badOrder.status, 400, 'invalid order rejected before rate limit');
  }
  const orderLimited = await request('/api/orders', {
    method: 'POST', forwardedFor: '198.51.100.19',
    body: { name: 'Spam', state: 0, area: 'Test', items: [], total: 0 }
  });
  assert.equal(orderLimited.status, 429, 'customer order attempts are rate limited');

  const logout = await request('/api/logout', { method: 'POST', body: {}, cookie });
  assert.equal(logout.status, 200, 'logout succeeds');
  assert.ok((logout.headers.get('set-cookie') || '').includes('Max-Age=0'), 'logout expires cookie');
  assert.equal((await request('/api/admin', { cookie })).status, 401, 'logged-out session is rejected');

  console.log('PASS: storefront headers, admin auth, login throttle, CSRF guard, image validation/limits, order validation/limits, stock transactions, logout');
} finally {
  child.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 150));
  rmSync(dir, { recursive: true, force: true });
}
