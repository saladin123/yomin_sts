'use strict';

/**
 * End-to-end smoke test against a running deployment.
 *
 *   node scripts/smoke.js https://your-project.vercel.app [--with-sale]
 *   npm run smoke
 *
 * Credentials come from STS_COMPANY / STS_USER / STS_PASSWORD, or the flags
 * --company --user --password. Everything is written and then restored, so the
 * libraries end up exactly as they were. Pass --with-sale to also exercise
 * vending, which leaves one real sale in the report.
 */

const args = process.argv.slice(2);
const base = (args.find(arg => /^https?:\/\//.test(arg)) || process.env.STS_URL || 'http://localhost:3000').replace(/\/+$/, '');
const flag = name => args.includes(name);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  if (index >= 0 && args[index + 1]) return args[index + 1];
  return fallback;
};

const company = option('--company', process.env.STS_COMPANY || 'yomin');
const user = option('--user', process.env.STS_USER || 'admin61');
const password = option('--password', process.env.STS_PASSWORD || '');
const WANT_SALE = flag('--with-sale');

let token = '';
const results = [];

const call = async (method, path, body, options = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token && !options.anonymous) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data };
};

const check = (name, ok, detail) => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

(async () => {
  console.log(`Smoke test -> ${base}\n`);

  const health = await call('GET', '/api/health', undefined, { anonymous: true });
  check('health returns ok', health.status === 200 && health.data && health.data.ok === true, JSON.stringify(health.data));
  check('database reachable', health.data && health.data.database === 'ok', health.data && health.data.database);
  check('token engine reported', !!(health.data && health.data.tokenEngine), health.data && health.data.tokenEngine);

  const badLogin = await call('POST', '/api/login', { company, username: user, password: 'definitely-wrong' }, { anonymous: true });
  check('wrong password rejected', badLogin.status === 401, 'status ' + badLogin.status);

  if (!password) {
    console.log('\nNo password given: set STS_PASSWORD or pass --password. Stopping here.');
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
  check('accounts are linked', Array.isArray(libs['Account Library']), '');

  /* --- library round trip, on a scratch district so nothing real is touched --- */
  const scratch = ['SMOKE-' + Date.now(), 'Smoke Test District'];
  const original = libs['District Library'] || [];
  const before = vers['District Library'];

  const save = await call('PUT', '/api/lib', { name: 'District Library', rows: [...original, scratch], ver: before });
  check('library save works', save.status === 200 && save.data && save.data.ok === true, 'status ' + save.status + ' ' + JSON.stringify(save.data));

  const afterSave = await call('GET', '/api/data');
  const saved = ((afterSave.data && afterSave.data.libs) || {})['District Library'] || [];
  check('saved row is readable', saved.some(row => row[0] === scratch[0]), saved.length + ' rows');

  const stale = await call('PUT', '/api/lib', { name: 'District Library', rows: original, ver: before });
  check('stale version rejected with 409', stale.status === 409, 'status ' + stale.status);

  const currentVer = ((afterSave.data && afterSave.data.vers) || {})['District Library'];
  const restore = await call('PUT', '/api/lib', { name: 'District Library', rows: original, ver: currentVer });
  check('library restored', restore.status === 200, 'status ' + restore.status);

  const bad = await call('PUT', '/api/lib', { name: 'Not A Library', rows: [] });
  check('unknown library rejected', bad.status === 400, 'status ' + bad.status);

  const malformed = await call('PUT', '/api/lib', { name: 'District Library', rows: 'nope', ver: currentVer + 1 });
  check('malformed rows rejected', malformed.status === 400, 'status ' + malformed.status);

  /* --- reports --- */
  const tx = await call('GET', '/api/tx?limit=5');
  check('sales list loads', tx.status === 200 && Array.isArray(tx.data), 'status ' + tx.status);

  /* --- optional: vending --- */
  if (WANT_SALE) {
    const account = (libs['Account Library'] || [])[0];
    if (!account) {
      check('vending (skipped: no account)', false, 'create an account first');
    } else {
      const requestId = 'smoke-' + Date.now();
      const sale = await call('POST', '/api/vend', { accountId: account[0], mode: 'money', value: 0.5, requestId });
      check('vending issues a token', sale.status === 200 && /\d{4} \d{4} \d{4} \d{4} \d{4}/.test((sale.data && sale.data.token) || ''), sale.data && sale.data.token);
      const replay = await call('POST', '/api/vend', { accountId: account[0], mode: 'money', value: 0.5, requestId });
      check('repeat request returns the same token', replay.data && replay.data.token === (sale.data && sale.data.token), replay.data && replay.data.replay ? 'replayed' : 'new token');
    }
  }

  const failed = results.filter(item => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(error => {
  console.error('Smoke test crashed:', error.message);
  process.exit(1);
});
