/* Offline API for the demo build.
 *
 * Replaces window.fetch for /api/* so the same pages run from a folder with no
 * server and no internet. Data lives in localStorage when the browser allows
 * it for file:// pages, otherwise in memory for the session.
 *
 * This is a demo: tokens are generated locally in the same demo format as the
 * hosted system, and nothing leaves the computer.
 */
(() => {
  'use strict';

  const KEY = 'yomin-sts-offline-v1';
  const COMPANY = 'yomin-electric2';
  const USER = 'admin317';
  const DEFAULT_PASSWORD = '123456';

  const SEED = () => ({
    password: DEFAULT_PASSWORD,
    libs: {
      'Meter Library': [['58100096823', '58100096823', 'Energy Meter'], ['58100096824', '58100096824', 'Water Meter']],
      'Price Library': [['PC-0001', 'Home', '0.50', '0', 'USD']],
      'Customer Library': [['CTS-00001', 'Tester', 'China', '', ''], ['CTS-00002', 'Acme Ltd', 'Kenya', '+254 700 000', 'a@b.com']],
      'District Library': [['Dis-00001', 'Tianyuanqu']],
      'Sales Station Library': [['Sta-00001', 'SalesA', 'Tianyuanqu']],
      'Account Library': [['AC-00001', 'CTS-00001', '58100096823', 'Home', 'Sta-00001'], ['AC-00002', 'CTS-00002', '58100096824', 'Home', 'Sta-00001']],
    },
    vers: { 'Meter Library': 1, 'Price Library': 1, 'Customer Library': 1, 'District Library': 1, 'Sales Station Library': 1, 'Account Library': 1 },
    tx: [],
  });

  let memory = null;

  function load() {
    if (memory) return memory;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        memory = JSON.parse(raw);
        return memory;
      }
    } catch {
      /* file:// without storage permission - fall through to memory */
    }
    memory = SEED();
    save();
    return memory;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(memory));
    } catch {
      /* keep in memory only */
    }
  }

  const round = (value, decimals = 2) => Math.round((Number(value) + Number.EPSILON) * 10 ** decimals) / 10 ** decimals;
  const amountOk = value => Number.isFinite(value) && value >= 0.01 && value <= 100000;

  function priceFor(category) {
    const row = (load().libs['Price Library'] || []).find(item => item[1] === category) || [];
    return {
      rate: Number(row[2]) > 0 ? Number(row[2]) : 0.5,
      vatPct: Number(row[3]) > 0 ? Math.min(Number(row[3]), 100) : 0,
      currency: row[4] || 'USD',
    };
  }

  function token() {
    return Array.from({ length: 5 }, () => String(Math.floor(Math.random() * 10000)).padStart(4, '0')).join(' ');
  }

  const json = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
  const fail = (status, error) => json(status, { error });

  const realFetch = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const path = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    if (!path.startsWith('/api/')) return realFetch(input, init);

    const method = (init.method || 'GET').toUpperCase();
    const body = init.body ? JSON.parse(init.body) : {};
    const db = load();

    if (path === '/api/health') return json(200, { ok: true, service: 'yomin-sts-offline', time: new Date().toISOString(), database: 'local', tokenEngine: 'demo' });

    if (path === '/api/login') {
      const company = String(body.company || '').trim().toLowerCase();
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (company && company !== COMPANY) return fail(401, 'Login failed: check company name, user name and password.');
      if (username !== USER || password !== db.password) return fail(401, 'Login failed: check company name, user name and password.');
      return json(200, { token: 'offline-session', user: USER, company: COMPANY });
    }

    if (path === '/api/me') return json(200, { user: USER, company: COMPANY });

    if (path === '/api/data') {
      return json(200, { libs: db.libs, vers: db.vers, user: USER, company: COMPANY, demo: true, tx: db.tx.slice().reverse() });
    }

    if (path === '/api/tx') return json(200, db.tx.slice().reverse().slice(0, 500));

    if (path === '/api/lib' && method === 'PUT') {
      if (!db.libs[body.name]) return fail(400, 'Unknown library.');
      if (Number.isFinite(body.ver) && Number(body.ver) !== Number(db.vers[body.name])) {
        return json(409, { error: 'This library was changed in another window. Reload the page and try again.', ver: db.vers[body.name], rows: db.libs[body.name] });
      }
      db.libs[body.name] = (body.rows || []).map(row => row.map(cell => String(cell).trim()));
      db.vers[body.name] = (Number(db.vers[body.name]) || 1) + 1;
      save();
      return json(200, { ok: true, ver: db.vers[body.name] });
    }

    if (path === '/api/vend' && method === 'POST') {
      const account = (db.libs['Account Library'] || []).find(row => row[0] === body.accountId);
      if (!account) return fail(404, 'Account not found.');
      const quantity = Number(body.value);
      if (!amountOk(quantity)) return fail(400, 'Enter a value between 0.01 and 100000.');

      const customer = (db.libs['Customer Library'] || []).find(row => row[0] === account[1]) || [];
      const { rate, vatPct, currency } = priceFor(account[3]);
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
      db.tx.push(record);
      save();
      return json(200, { ...record, currency, tx: record });
    }

    if (path === '/api/password' && method === 'POST') {
      if (String(body.oldPassword || '') !== db.password) return fail(400, 'Old password is wrong.');
      if (String(body.newPassword || '').length < 8) return fail(400, 'Use at least 8 characters.');
      db.password = String(body.newPassword);
      save();
      return json(200, { ok: true, token: 'offline-session' });
    }

    return fail(404, 'Not found.');
  };
})();

