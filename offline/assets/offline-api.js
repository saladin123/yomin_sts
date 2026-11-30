/* Offline API for the demo build.
 *
 * Replaces window.fetch for /api/* so the same pages run from a folder with no
 * server and no internet. Each account gets its own libraries and sales, the
 * same way the hosted build separates companies.
 *
 * This is a demo: tokens are generated locally in the demo format and nothing
 * leaves the computer.
 */
(() => {
  'use strict';

  const KEY = 'yomin-sts-offline-v2';

  const SEED_LIBS = () => ({
    'Meter Library': [['58100096823', '58100096823', 'Energy Meter'], ['58100096824', '58100096824', 'Water Meter']],
    'Price Library': [['PC-0001', 'Home', '0.50', '0', 'USD']],
    'Customer Library': [['CTS-00001', 'Tester', 'China', '', ''], ['CTS-00002', 'Acme Ltd', 'Kenya', '+254 700 000', 'a@b.com']],
    'District Library': [['Dis-00001', 'Tianyuanqu']],
    'Sales Station Library': [['Sta-00001', 'SalesA', 'Tianyuanqu']],
    'Account Library': [['AC-00001', 'CTS-00001', '58100096823', 'Home', 'Sta-00001'], ['AC-00002', 'CTS-00002', '58100096824', 'Home', 'Sta-00001']],
  });

  const emptyVers = () => ({ 'Meter Library': 1, 'Price Library': 1, 'Customer Library': 1, 'District Library': 1, 'Sales Station Library': 1, 'Account Library': 1 });
  const newTenant = () => ({ libs: SEED_LIBS(), vers: emptyVers(), tx: [] });
  const accountKey = (company, user) => `${company}|${user}`;

  const SEED_ACCOUNT = { company: 'yomin-electric2', username: 'admin317', password: '123456' };

  let memory = null;

  function fresh() {
    return {
      accounts: { [accountKey(SEED_ACCOUNT.company, SEED_ACCOUNT.username)]: { password: SEED_ACCOUNT.password } },
      tenants: { [SEED_ACCOUNT.company]: newTenant() },
      session: null,
    };
  }

  function load() {
    if (memory) return memory;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        memory = JSON.parse(raw);
        return memory;
      }
    } catch {
      /* file:// without storage permission - memory only */
    }
    memory = fresh();
    save();
    return memory;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(memory));
    } catch {
      /* keep in memory */
    }
  }

  const round = (value, decimals = 2) => Math.round((Number(value) + Number.EPSILON) * 10 ** decimals) / 10 ** decimals;
  const amountOk = value => Number.isFinite(value) && value >= 0.01 && value <= 100000;

  function priceFor(tenant, category) {
    const row = (tenant.libs['Price Library'] || []).find(item => item[1] === category) || [];
    return {
      rate: Number(row[2]) > 0 ? Number(row[2]) : 0.5,
      vatPct: Number(row[3]) > 0 ? Math.min(Number(row[3]), 100) : 0,
      currency: row[4] || 'USD',
    };
  }

  const token = () => Array.from({ length: 5 }, () => String(Math.floor(Math.random() * 10000)).padStart(4, '0')).join(' ');

  const json = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
  const fail = (status, error) => json(status, { error });

  const realFetch = window.fetch.bind(window);
  const trim = value => String(value === null || value === undefined ? '' : value).trim();

  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const path = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    if (!path.startsWith('/api/')) return realFetch(input, init);

    const method = (init.method || 'GET').toUpperCase();
    const body = init.body ? JSON.parse(init.body) : {};
    const db = load();

    if (path === '/api/health') return json(200, { ok: true, service: 'yomin-sts-offline', time: new Date().toISOString(), database: 'local', tokenEngine: 'demo' });

    if (path === '/api/register' && method === 'POST') {
      const company = trim(body.company).toLowerCase();
      const username = trim(body.username).toLowerCase();
      const password = String(body.password || '');

      if (!/^[a-z0-9][a-z0-9 ._-]{1,39}$/.test(company)) return fail(400, 'Company name: 2-40 characters, letters, digits, space, dot, dash or underscore.');
      if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) return fail(400, 'User name: 3-30 characters, letters, digits, dot, dash or underscore.');
      if (password.length < 6) return fail(400, 'Use a password of at least 6 characters.');
      if (db.accounts[accountKey(company, username)]) return fail(409, 'That company and user already exist. Sign in instead.');

      db.accounts[accountKey(company, username)] = { password };
      if (!db.tenants[company]) db.tenants[company] = newTenant();
      db.session = { company, username };
      save();
      return json(201, { token: 'offline-session', user: username, company });
    }

    if (path === '/api/login') {
      const company = trim(body.company).toLowerCase();
      const username = trim(body.username).toLowerCase();
      const record = db.accounts[accountKey(company, username)];
      if (!record || record.password !== String(body.password || '')) {
        return fail(401, 'Login failed: check company name, user name and password.');
      }
      db.session = { company, username };
      save();
      return json(200, { token: 'offline-session', user: username, company });
    }

    const session = db.session || { company: SEED_ACCOUNT.company, username: SEED_ACCOUNT.username };
    const tenant = db.tenants[session.company] || (db.tenants[session.company] = newTenant());

    if (path === '/api/me') return json(200, { user: session.username, company: session.company });

    if (path === '/api/data') {
      return json(200, { libs: tenant.libs, vers: tenant.vers, user: session.username, company: session.company, demo: true, tx: tenant.tx.slice().reverse() });
    }

    if (path === '/api/tx') return json(200, tenant.tx.slice().reverse().slice(0, 500));

    if (path === '/api/lib' && method === 'PUT') {
      if (!tenant.libs[body.name]) return fail(400, 'Unknown library.');
      if (Number.isFinite(body.ver) && Number(body.ver) !== Number(tenant.vers[body.name])) {
        return json(409, { error: 'This library was changed in another window. Reload the page and try again.', ver: tenant.vers[body.name], rows: tenant.libs[body.name] });
      }
      tenant.libs[body.name] = (body.rows || []).map(row => row.map(cell => String(cell).trim()));
      tenant.vers[body.name] = (Number(tenant.vers[body.name]) || 1) + 1;
      save();
      return json(200, { ok: true, ver: tenant.vers[body.name] });
    }

    if (path === '/api/vend' && method === 'POST') {
      const account = (tenant.libs['Account Library'] || []).find(row => row[0] === body.accountId);
      if (!account) return fail(404, 'Account not found.');
      const quantity = Number(body.value);
      if (!amountOk(quantity)) return fail(400, 'Enter a value between 0.01 and 100000.');

      const customer = (tenant.libs['Customer Library'] || []).find(row => row[0] === account[1]) || [];
      const { rate, vatPct, currency } = priceFor(tenant, account[3]);
      const isUnit = body.mode === 'unit';
      const kwh = round(isUnit ? quantity : quantity / rate, 2);
      const amount = round(isUnit ? quantity * rate : quantity, 2);
      const net = round(amount / (1 + vatPct / 100), 2);
      const record = {
        cust: account[1],
        coder: customer[1] || '',
        meter: account[2],
        sta: account[4],
        amount,
        vat: round(amount - net, 2),
        net,
        cur: currency,
        kwh,
        token: token(),
        demo: true,
        time: new Date().toISOString(),
      };
      tenant.tx.push(record);
      save();
      return json(200, { ...record, currency, tx: record });
    }

    if (path === '/api/password' && method === 'POST') {
      const record = db.accounts[accountKey(session.company, session.username)];
      if (!record || record.password !== String(body.oldPassword || '')) return fail(400, 'Old password is wrong.');
      if (String(body.newPassword || '').length < 8) return fail(400, 'Use at least 8 characters.');
      record.password = String(body.newPassword);
      save();
      return json(200, { ok: true, token: 'offline-session' });
    }

    return fail(404, 'Not found.');
  };
})();
