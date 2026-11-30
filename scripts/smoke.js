'use strict';

/**
 * End-to-end smoke test against a running deployment.
 *
 *   node scripts/smoke.js https://your-project.vercel.app
 *   npm run smoke -- https://your-project.vercel.app --with-sale
 *
 * Credentials come from STS_COMPANY / STS_USER / STS_PASSWORD or the flags
 * --company --user --password.
 *
 * A proxy is picked up automatically from HTTPS_PROXY / https_proxy / --proxy,
 * because Node does not use the operating system proxy settings.
 *
 * Library saves are performed on a scratch row and then restored, so the data
 * ends up exactly as it was. --with-sale also exercises vending, which leaves
 * one real sale in the report.
 */

const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const base = (args.find(arg => /^https?:\/\//.test(arg)) || process.env.STS_URL || 'http://localhost:3000').replace(/\/+$/, '');
const company = option('--company', process.env.STS_COMPANY || 'yomin');
const user = option('--user', process.env.STS_USER || 'admin61');
const password = option('--password', process.env.STS_PASSWORD || '');
const proxy = option('--proxy', process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || '');
const WANT_SALE = flag('--with-sale');

let token = '';
const results = [];

/* --- minimal HTTPS-over-proxy transport (CONNECT tunnel) ------------------ */

class ProxyAgent extends https.Agent {
  constructor(proxyUrl) {
    super({ keepAlive: false });
    this.proxy = new URL(proxyUrl);
  }

  createConnection(options, callback) {
    const port = options.port || 443;
    const connect = http.request({
      host: this.proxy.hostname,
      port: this.proxy.port || 80,
      method: 'CONNECT',
      path: `${options.host}:${port}`,
      headers: { Host: `${options.host}:${port}` },
    });
    connect.once('connect', (response, socket) => {
      if (response.statusCode !== 200) {
        socket.destroy();
        return callback(new Error(`proxy refused CONNECT (${response.statusCode})`));
      }
      const secure = tls.connect({ socket, servername: options.host }, () => callback(null, secure));
      secure.once('error', callback);
    });
    connect.once('error', callback);
    connect.end();
  }
}

const httpsAgent = proxy ? new ProxyAgent(proxy) : undefined;

function transport(method, url, body, headers) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const secure = target.protocol === 'https:';
    const request = (secure ? https : http).request({
      method,
      hostname: target.hostname,
      port: target.port || (secure ? 443 : 80),
      path: target.pathname + target.search,
      headers,
      agent: secure ? httpsAgent : undefined,
      timeout: 25000,
    }, response => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, text }));
    });
    request.on('timeout', () => request.destroy(new Error('request timed out')));
    request.on('error', reject);
    if (body !== undefined) request.write(body);
    request.end();
  });
}

const call = async (method, path, body, options = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token && !options.anonymous) headers.Authorization = 'Bearer ' + token;
  const response = await transport(method, base + path, body === undefined ? undefined : JSON.stringify(body), headers);
  let data;
  try {
    data = response.text ? JSON.parse(response.text) : null;
  } catch {
    data = response.text;
  }
  return { status: response.status, data };
};

const check = (name, ok, detail) => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  - ' + detail : ''}`);
};

(async () => {
  console.log(`Smoke test -> ${base}${proxy ? ` (via ${proxy})` : ''}\n`);

  const health = await call('GET', '/api/health', undefined, { anonymous: true });
  check('health returns ok', health.status === 200 && health.data && health.data.ok === true, JSON.stringify(health.data));
  check('database reachable', !!(health.data && health.data.database === 'ok'), health.data && health.data.database);
  check('token engine reported', !!(health.data && health.data.tokenEngine), health.data && health.data.tokenEngine);

  const badLogin = await call('POST', '/api/login', { company, username: user, password: 'definitely-wrong' }, { anonymous: true });
  check('wrong password rejected', badLogin.status === 401, 'status ' + badLogin.status);

  if (!password) {
    console.log('\nNo password given: set STS_PASSWORD or pass --password. Stopping after the anonymous checks.');
    process.exit(1);
  }

  const good = await call('POST', '/api/login', { company, username: user, password }, { anonymous: true });
  token = (good.data && good.data.token) || '';
  check('login accepted', good.status === 200 && !!token, 'status ' + good.status);

  const anonymous = await call('GET', '/api/data', undefined, { anonymous: true });
  check('data requires a session', anonymous.status === 401, 'status ' + anonymous.status);

  const data = await call('GET', '/api/data');
  const libs = (data.data && data.data.libs) || {};
  const vers = (data.data && data.data.vers) || {};
  check('data loads every library', data.status === 200 && Object.keys(libs).length === 6, Object.keys(libs).length + ' libraries');
  check('accounts are linked', Array.isArray(libs['Account Library']), (libs['Account Library'] || []).length + ' accounts');

  /* --- library round trip on a scratch row --- */
  const scratch = ['SMOKE-' + Date.now(), 'Smoke Test District'];
  const original = libs['District Library'] || [];
  const before = vers['District Library'];

  const save = await call('PUT', '/api/lib', { name: 'District Library', rows: [...original, scratch], ver: before });
  check('library save works', save.status === 200 && save.data && save.data.ok === true, 'status ' + save.status + ' ' + JSON.stringify(save.data));

  const afterSave = await call('GET', '/api/data');
  const savedRows = ((afterSave.data && afterSave.data.libs) || {})['District Library'] || [];
  check('saved row is readable', savedRows.some(row => row[0] === scratch[0]), savedRows.length + ' rows');

  const stale = await call('PUT', '/api/lib', { name: 'District Library', rows: original, ver: before });
  check('stale version rejected with 409', stale.status === 409, 'status ' + stale.status);

  const currentVer = ((afterSave.data && afterSave.data.vers) || {})['District Library'];
  const restore = await call('PUT', '/api/lib', { name: 'District Library', rows: original, ver: currentVer });
  check('library restored', restore.status === 200, 'status ' + restore.status);

  const unknown = await call('PUT', '/api/lib', { name: 'Not A Library', rows: [] });
  check('unknown library rejected', unknown.status === 400, 'status ' + unknown.status);

  const malformed = await call('PUT', '/api/lib', { name: 'District Library', rows: 'nope', ver: currentVer + 1 });
  check('malformed rows rejected', malformed.status === 400, 'status ' + malformed.status);

  const tx = await call('GET', '/api/tx?limit=5');
  check('sales list loads', tx.status === 200 && Array.isArray(tx.data), tx.status + ' ' + (Array.isArray(tx.data) ? tx.data.length + ' rows' : ''));

  if (WANT_SALE) {
    const account = (libs['Account Library'] || [])[0];
    if (!account) {
      check('vending issues a token', false, 'no account to sell to');
    } else {
      const requestId = 'smoke-' + Date.now();
      const sale = await call('POST', '/api/vend', { accountId: account[0], mode: 'money', value: 0.5, requestId });
      check('vending issues a token', sale.status === 200 && /\d{4} \d{4} \d{4} \d{4} \d{4}/.test((sale.data && sale.data.token) || ''), sale.data && sale.data.token);
      const replay = await call('POST', '/api/vend', { accountId: account[0], mode: 'money', value: 0.5, requestId });
      check('repeat request returns the same token', !!replay.data && replay.data.token === (sale.data && sale.data.token), replay.data && replay.data.replay ? 'replayed' : 'different token');
    }
  }

  const failed = results.filter(item => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(error => {
  console.error('Smoke test crashed:', error.message);
  process.exit(1);
});
