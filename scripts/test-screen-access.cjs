const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/utils/screenAccess.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const context = { exports: {} }; vm.runInNewContext(compiled, context);
const { canAccessScreen, screenPermissions } = context.exports;

test('bar operator sees only the bar, even with old economato privileges', () => {
  const access = { role: 'BAR', permissions: ['areaOrders.read', 'areaOrders.prepare', 'areas.read', 'pickups.read', 'stock.entries.create', 'transfers.read'] };
  assert.equal(canAccessScreen(access, '/dashboard/bar'), true);
  for (const route of Object.keys(screenPermissions).filter(route => route !== '/dashboard/bar')) {
    assert.equal(canAccessScreen(access, route), false, route);
  }
  assert.equal(canAccessScreen(access, '/dashboard/economato/pedidos'), false);
  assert.equal(canAccessScreen(access, '/dashboard/areas/bar-id/pedidos'), false);
});
test('bar panel still requires its viewing permission', () => {
  assert.equal(canAccessScreen({ role: 'BAR', permissions: [] }, '/dashboard/bar'), false);
  assert.equal(canAccessScreen(null, '/dashboard/bar'), false);
});
test('other profiles retain their configured screen permissions', () => {
  assert.equal(canAccessScreen({ role: 'SUPER ADMIN', permissions: [] }, '/dashboard/cozinha'), true);
  assert.equal(canAccessScreen({ role: 'ADMIN', permissions: ['areaOrders.read'] }, '/dashboard/cozinha'), true);
  assert.equal(canAccessScreen({ role: 'GARCON', permissions: ['tables.read'] }, '/dashboard/mesa'), true);
  assert.equal(canAccessScreen({ role: 'GARCON', permissions: ['tables.read'] }, '/dashboard/economato'), false);
});


test('bar login and old kitchen/economato links redirect to the bar workspace', () => {
  const middlewareSource = fs.readFileSync(path.join(__dirname, '../src/middleware.ts'), 'utf8');
  const middlewareCompiled = ts.transpileModule(middlewareSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const env = { exports: {}, URL, console: { log() {} }, require: name => {
    assert.equal(name, 'next/server');
    return { NextResponse: { redirect: url => ({ redirect: url.pathname }), next: () => ({ next: true }) } };
  } };
  vm.runInNewContext(middlewareCompiled, env);
  for (const pathname of ['/login', '/dashboard', '/dashboard/cozinha', '/dashboard/economato']) {
    const request = { url: 'https://mesaro.test' + pathname, nextUrl: { pathname }, cookies: { get: name => ({ value: name === '@servFixe.token' ? 'token' : 'BAR' }) } };
    assert.equal(env.exports.middleware(request).redirect, '/dashboard/bar', pathname);
  }
  const request = { url: 'https://mesaro.test/dashboard/bar', nextUrl: { pathname: '/dashboard/bar' }, cookies: { get: name => ({ value: name === '@servFixe.token' ? 'token' : 'BAR' }) } };
  assert.equal(env.exports.middleware(request).next, true);
});
