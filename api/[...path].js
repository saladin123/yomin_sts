'use strict';

/**
 * Yomin STS vending API - one Vercel serverless function serving every /api/* route.
 *
 *   GET    /api/health          liveness + token engine / database status (no auth)
 *   POST   /api/login           { company, username, password } -> { token, user, company }
 *   GET    /api/me              current session identity
 *   GET    /api/data            all libraries + versions + latest transactions
 *   GET    /api/tx              transactions, ?limit=&offset=
 *   PUT    /api/lib/:name       replace one library, { rows, ver } - ver makes writes conflict-safe
 *   POST   /api/vend            { accountId, mode, value, requestId } -> token + receipt
 *   POST   /api/password        { oldPassword, newPassword } -> { ok, token }
 *
 * Every route except /api/health and /api/login requires "Authorization: Bearer <token>".
 */

const crypto = require('node:crypto');
const { neon } = require('@neondatabase/serverless');
const { generateToken, describeEngine } = require('../lib/sts');
const { priceFor, quote } = require('../lib/pricing');
const { LIBS, LIMITS, isLibName, validRows, parseAmount, isRequestId, clampInt, text } = require('../lib/validate');

const SESSION_MS = 12 * 3600 * 1000; // 12 hours
const LOGIN_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const LOGIN_MAX = 10; // failed logins per IP per window
const SIGNUP_MAX = 20; // accounts created per IP per hour
const TX_PAGE_MAX = 500;

const SEED = {
  'Meter Library': [['58100096823', '58100096823', 'Energy Meter']],
  'Price Library': [['PC-0001', 'Home', '0.50', '0', 'USD']],
  'Customer Library': [['CTS-00001', 'Tester', 'China', '', '']],
  'District Library': [['Dis-00001', 'Tianyuanqu']],
  'Sales Station Library': [['Sta-00001', 'SalesA', 'Tianyuanqu']],
  'Account Library': [['AC-00001', 'CTS-00001', '58100096823', 'Home', 'Sta-00001']],
};

let sql;
let ready;

/* ------------------------------------------------------------------ helpers */

const hashPw = (password, salt) => crypto.scryptSync(String(password), salt, 64).toString('hex');

/** Constant-time string compare that also rejects different lengths. */
function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function send(res, code, payload) {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (code === 204) return res.status(204).end();
  return res.status(code).json(payload);
}

function getBody(req) {
  if (!req.body) return {};
  if (typeof req.body !== 'string') return req.body;
  try {
    return JSON.parse(req.body || '{}');
  } catch {
    return {};
  }
}

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '').split(',')[0].trim() || 'unknown';
}

/* -------------------------------------------------------------- session JWT */

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 24) throw new Error('Set AUTH_SECRET (24+ random characters).');
  return value;
}

const sign = payload => crypto.createHmac('sha256', secret()).update(payload).digest('base64url');

function makeToken(user, company, ver) {
  const payload = Buffer.from(JSON.stringify({ u: user, c: company, v: Number(ver) || 0, exp: Date.now() + SESSION_MS })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** Verifies the signature and expiry only; the caller re-checks the user. */
function readToken(token) {
  const [payload, signature] = String(token || '').split('.');
  if (!payload || !signature || !same(sign(payload), signature)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data && data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------- persistence */

async function setUser(company, username, password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPw(password, salt);
  await sql`INSERT INTO users(company, username, salt, hash, ver) VALUES(${company}, ${username}, ${salt}, ${hash}, 0)
            ON CONFLICT (company, username) DO UPDATE SET salt = EXCLUDED.salt, hash = EXCLUDED.hash`;
}

async function init() {
  await sql`CREATE TABLE IF NOT EXISTS users(company TEXT, username TEXT, salt TEXT, hash TEXT, PRIMARY KEY(company, username))`;
  await sql`CREATE TABLE IF NOT EXISTS libs(name TEXT PRIMARY KEY, rows TEXT NOT NULL)`;
  await sql`CREATE TABLE IF NOT EXISTS tx(id BIGSERIAL PRIMARY KEY, time TEXT, usr TEXT, data TEXT)`;
  await sql`CREATE TABLE IF NOT EXISTS attempts(ip TEXT, ts BIGINT)`;
  await sql`CREATE TABLE IF NOT EXISTS signups(ip TEXT, ts BIGINT)`;

  // Additive migrations - safe to run on every cold start.
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS ver INTEGER NOT NULL DEFAULT 0`;
  await sql`ALTER TABLE libs ADD COLUMN IF NOT EXISTS ver INTEGER NOT NULL DEFAULT 1`;
  await sql`ALTER TABLE libs ADD COLUMN IF NOT EXISTS updated_at TEXT`;
  await sql`ALTER TABLE tx ADD COLUMN IF NOT EXISTS req TEXT`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS tx_req_uidx ON tx(req)`;
  await sql`CREATE INDEX IF NOT EXISTS attempts_ip_ts_idx ON attempts(ip, ts)`;

  // Each account keeps its own libraries and sales under its company name.
  await sql`ALTER TABLE libs ADD COLUMN IF NOT EXISTS company TEXT NOT NULL DEFAULT 'yomin'`;
  await sql`ALTER TABLE tx ADD COLUMN IF NOT EXISTS company TEXT NOT NULL DEFAULT 'yomin'`;
  await sql`ALTER TABLE libs DROP CONSTRAINT IF EXISTS libs_pkey`;
  await sql`CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT)`;

  // The first account is created from ADMIN_COMPANY / ADMIN_USER / ADMIN_PASSWORD.
  // Adding a new pair later creates an additional account and leaves existing ones alone.
  const adminCompany = text(process.env.ADMIN_COMPANY || 'yomin').toLowerCase();
  const adminUser = text(process.env.ADMIN_USER || 'admin61').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;

  // Data written before accounts were separated carries the placeholder company.
  // Move it to the admin company once, guarded so a real 'yomin' tenant is never stolen.
  const claimed = await sql`INSERT INTO meta(key, value) VALUES('tenant_v2', ${new Date().toISOString()})
                            ON CONFLICT (key) DO NOTHING RETURNING key`;
  if (claimed.length && adminCompany !== 'yomin') {
    await sql`UPDATE libs SET company = ${adminCompany} WHERE company = 'yomin'`;
    await sql`UPDATE tx SET company = ${adminCompany} WHERE company = 'yomin'`;
  }

  await sql`CREATE UNIQUE INDEX IF NOT EXISTS libs_company_name_uidx ON libs(company, name)`;
  await sql`CREATE INDEX IF NOT EXISTS tx_company_idx ON tx(company, id)`;

  const existing = await sql`SELECT 1 AS x FROM users WHERE company = ${adminCompany} AND username = ${adminUser}`;
  if (!existing.length) {
    if (!adminPassword) throw new Error('Set ADMIN_PASSWORD in the environment variables before first use.');
    await setUser(adminCompany, adminUser, adminPassword);
  }
  await seedLibs(adminCompany);
}

/** Gives a company its starting libraries. Safe to call more than once. */
async function seedLibs(company) {
  for (const name of LIBS) {
    await sql`INSERT INTO libs(company, name, rows) VALUES(${company}, ${name}, ${JSON.stringify(SEED[name])})
              ON CONFLICT (company, name) DO NOTHING`;
  }
}

async function getLib(company, name) {
  const rows = await sql`SELECT rows FROM libs WHERE company = ${company} AND name = ${name}`;
  return rows.length ? JSON.parse(rows[0].rows) : [];
}

async function txList(company, limit, offset) {
  const rows = await sql`SELECT data FROM tx WHERE company = ${company} ORDER BY id DESC LIMIT ${limit} OFFSET ${offset}`;
  return rows.map(row => {
    try {
      return JSON.parse(row.data);
    } catch {
      return null;
    }
  }).filter(Boolean);
}

async function readAllLibs(company) {
  const rows = await sql`SELECT name, rows, ver FROM libs WHERE company = ${company}`;
  const libs = {};
  const vers = {};
  for (const name of LIBS) {
    libs[name] = [];
    vers[name] = null;
  }
  for (const row of rows) {
    if (!isLibName(row.name)) continue;
    try {
      libs[row.name] = JSON.parse(row.rows);
    } catch {
      libs[row.name] = [];
    }
    vers[row.name] = Number(row.ver);
  }
  return { libs, vers };
}

/** Resolves the session and confirms the user still exists with the same token version. */
async function authenticate(req) {
  const header = String(req.headers.authorization || '');
  const decoded = readToken(header.replace(/^Bearer\s+/i, ''));
  if (!decoded) return null;
  const rows = await sql`SELECT ver FROM users WHERE company = ${decoded.c} AND username = ${decoded.u}`;
  if (!rows.length) return null;
  if (Number(rows[0].ver) !== Number(decoded.v)) return null; // password changed elsewhere
  return { u: decoded.u, c: decoded.c, v: Number(decoded.v) };
}

/* --------------------------------------------------------------- vend logic */

const receiptOf = record => ({
  token: record.token,
  demo: !!record.demo,
  time: record.time,
  kwh: record.kwh,
  amount: record.amount,
  vat: record.vat,
  net: record.net,
  currency: record.cur,
  tx: record,
});

/* ------------------------------------------------------------------ handler */

module.exports = async (req, res) => {
  try {
    if (req.method === 'OPTIONS') return send(res, 204);

    const path = new URL(req.url, 'http://localhost').pathname.replace(/\/+$/, '') || '/';

    if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL (Neon connection string).');
    sql ||= neon(process.env.DATABASE_URL);

    if (path === '/api/health' && (req.method === 'GET' || req.method === 'HEAD')) {
      let db = 'ok';
      try {
        ready ||= init().catch(error => {
          ready = null;
          throw error;
        });
        await ready;
        await sql`SELECT 1 AS x`;
      } catch (error) {
        console.error(error);
        db = 'error';
      }
      const engine = describeEngine();
      return send(res, db === 'ok' ? 200 : 503, {
        ok: db === 'ok',
        service: 'yomin-sts',
        time: new Date().toISOString(),
        database: db,
        tokenEngine: engine.engine,
      });
    }

    ready ||= init().catch(error => {
      ready = null;
      throw error;
    });
    await ready;

    /* ---- login ---- */
    if (path === '/api/login') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
      const ip = clientIp(req);
      const since = Date.now() - LOGIN_WINDOW_MS;
      const counted = await sql`SELECT COUNT(*) AS n FROM attempts WHERE ip = ${ip} AND ts > ${since}`;
      if (Number(counted[0].n) >= LOGIN_MAX) return send(res, 429, { error: 'Too many attempts. Try again in 10 minutes.' });

      const body = getBody(req);
      const company = text(body.company).toLowerCase();
      const username = text(body.username).toLowerCase();
      const password = String(body.password ?? '');
      if (!company || !username || !password) return send(res, 400, { error: 'Enter company name, user name and password.' });

      const found = await sql`SELECT * FROM users WHERE company = ${company} AND username = ${username}`;
      const user = found[0];
      if (!user || !same(hashPw(password, user.salt), user.hash)) {
        await sql`INSERT INTO attempts(ip, ts) VALUES(${ip}, ${Date.now()})`;
        await sql`DELETE FROM attempts WHERE ts < ${Date.now() - 24 * 3600 * 1000}`;
        return send(res, 401, { error: 'Login failed: check company name, user name and password.' });
      }
      await sql`DELETE FROM attempts WHERE ip = ${ip}`;
      return send(res, 200, { token: makeToken(user.username, user.company, user.ver), user: user.username, company: user.company });
    }

    /* ---- register: creates an account with its own empty libraries ---- */
    if (path === '/api/register') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });

      const ip = clientIp(req);
      const since = Date.now() - 3600 * 1000;
      const recent = await sql`SELECT COUNT(*) AS n FROM signups WHERE ip = ${ip} AND ts > ${since}`;
      if (Number(recent[0].n) >= SIGNUP_MAX) return send(res, 429, { error: 'Too many accounts created from this connection. Try again later.' });

      const body = getBody(req);
      const company = text(body.company).toLowerCase();
      const username = text(body.username).toLowerCase();
      const password = String(body.password ?? '');

      if (!/^[a-z0-9][a-z0-9 ._-]{1,39}$/.test(company)) {
        return send(res, 400, { error: 'Company name: 2-40 characters, letters, digits, space, dot, dash or underscore.' });
      }
      if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) {
        return send(res, 400, { error: 'User name: 3-30 characters, letters, digits, dot, dash or underscore.' });
      }
      if (password.length < 6) return send(res, 400, { error: 'Use a password of at least 6 characters.' });
      if (password.length > 100) return send(res, 400, { error: 'That password is too long.' });

      const found = await sql`SELECT 1 AS x FROM users WHERE company = ${company} AND username = ${username}`;
      if (found.length) return send(res, 409, { error: 'That company and user already exist. Sign in instead.' });

      await sql`INSERT INTO signups(ip, ts) VALUES(${ip}, ${Date.now()})`;
      await sql`DELETE FROM signups WHERE ts < ${Date.now() - 7 * 24 * 3600 * 1000}`;
      await setUser(company, username, password);
      await seedLibs(company);

      return send(res, 201, { token: makeToken(username, company, 0), user: username, company });
    }

    /* ---- everything below needs a valid session ---- */
    const me = await authenticate(req);
    if (!me) return send(res, 401, { error: 'Session expired. Sign in again.' });

    if (path === '/api/me' && req.method === 'GET') return send(res, 200, { user: me.u, company: me.c });

    if (path === '/api/data' && req.method === 'GET') {
      const { libs, vers } = await readAllLibs(me.c);
      const engine = describeEngine();
      return send(res, 200, {
        libs,
        vers,
        user: me.u,
        company: me.c,
        demo: engine.demo,
        tx: await txList(me.c, TX_PAGE_MAX, 0),
      });
    }

    if (path === '/api/tx' && req.method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      const limit = clampInt(url.searchParams.get('limit'), 100, 1, TX_PAGE_MAX);
      const offset = clampInt(url.searchParams.get('offset'), 0, 0, 1e6);
      return send(res, 200, await txList(me.c, limit, offset));
    }

    // The library name travels in the body (?name= also accepted) because nested
    // /api/... paths are not routed to this function on Vercel.
    const libMatch = path.match(/^\/api\/lib(?:\/(.*))?$/);
    if (libMatch && req.method === 'PUT') {
      const body = getBody(req);
      const query = new URL(req.url, 'http://localhost').searchParams.get('name') || '';
      const name = decodeURIComponent(libMatch[1] || query || text(body.name));
      if (!isLibName(name)) return send(res, 400, { error: 'Unknown library.' });

      const rows = Array.isArray(body) ? body : body && body.rows;
      const expected = Array.isArray(body) ? null : Number(body && body.ver);
      if (JSON.stringify(rows ?? null).length > LIMITS.bodyBytes) return send(res, 413, { error: 'Payload too large.' });

      const checked = validRows(rows);
      if (!checked.ok) return send(res, 400, { error: checked.error });

      const payload = JSON.stringify(checked.rows);
      const now = new Date().toISOString();
      if (Number.isFinite(expected)) {
        const updated = await sql`
          UPDATE libs SET rows = ${payload}, ver = ver + 1, updated_at = ${now}
          WHERE company = ${me.c} AND name = ${name} AND ver = ${expected}
          RETURNING ver`;
        if (!updated.length) {
          const current = await sql`SELECT rows, ver FROM libs WHERE company = ${me.c} AND name = ${name}`;
          return send(res, 409, {
            error: 'This library was changed in another session. Reload the page and try again.',
            ver: current.length ? Number(current[0].ver) : null,
            rows: current.length ? JSON.parse(current[0].rows) : [],
          });
        }
        return send(res, 200, { ok: true, ver: Number(updated[0].ver) });
      }
      const updated = await sql`
        UPDATE libs SET rows = ${payload}, ver = ver + 1, updated_at = ${now}
        WHERE company = ${me.c} AND name = ${name} RETURNING ver`;
      return send(res, 200, { ok: true, ver: updated.length ? Number(updated[0].ver) : null });
    }

    if (path === '/api/vend' && req.method === 'POST') {
      const body = getBody(req);
      const accountId = text(body.accountId);
      const mode = body.mode === 'unit' ? 'unit' : 'money';
      const quantity = parseAmount(body.value !== undefined ? body.value : body.money);
      const requestId = isRequestId(body.requestId) ? body.requestId : null;

      if (!accountId) return send(res, 400, { error: 'Choose a customer account first.' });
      if (quantity === null) return send(res, 400, { error: `Enter a value between ${LIMITS.amountMin} and ${LIMITS.amount}.` });

      // Replay protection: the same requestId always returns the same token.
      if (requestId) {
        const previous = await sql`SELECT data FROM tx WHERE req = ${requestId} LIMIT 1`;
        if (previous.length) {
          try {
            return send(res, 200, { ...receiptOf(JSON.parse(previous[0].data)), replay: true });
          } catch {
            /* fall through and create a new sale */
          }
        }
      }

      const accounts = await getLib(me.c, 'Account Library');
      const account = accounts.find(row => row[0] === accountId);
      if (!account) return send(res, 404, { error: 'Account not found.' });

      const customers = await getLib(me.c, 'Customer Library');
      const customer = customers.find(row => row[0] === account[1]) || [];
      const { rate, vatPct, currency } = priceFor(await getLib(me.c, 'Price Library'), account[3]);
      const money = quote(mode, quantity, rate, vatPct);
      if (!(money.amount > 0) || money.amount > LIMITS.amount) return send(res, 400, { error: `Amount must be between ${LIMITS.amountMin} and ${LIMITS.amount}.` });

      const time = new Date().toISOString();
      const generated = generateToken({ meterNo: account[2], kwh: money.kwh, amount: money.amount, time, currency });
      const record = {
        cust: account[1],
        coder: customer[1] || '',
        meter: account[2],
        sta: account[4],
        amount: money.amount,
        vat: money.vat,
        net: money.net,
        cur: currency,
        kwh: money.kwh,
        token: generated.token,
        demo: !!generated.demo,
        time,
      };

      if (requestId) {
        await sql`INSERT INTO tx(company, time, usr, data, req) VALUES(${me.c}, ${time}, ${me.u}, ${JSON.stringify(record)}, ${requestId})
                  ON CONFLICT (req) DO NOTHING`;
        const stored = await sql`SELECT data FROM tx WHERE company = ${me.c} AND req = ${requestId} LIMIT 1`;
        if (stored.length) return send(res, 200, { ...receiptOf(JSON.parse(stored[0].data)), replay: true });
      }
      await sql`INSERT INTO tx(company, time, usr, data, req) VALUES(${me.c}, ${time}, ${me.u}, ${JSON.stringify(record)}, ${requestId})`;
      return send(res, 200, receiptOf(record));
    }

    if (path === '/api/password') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
      const body = getBody(req);
      const oldPassword = String(body.oldPassword ?? '');
      const newPassword = String(body.newPassword ?? '');
      const rows = await sql`SELECT * FROM users WHERE company = ${me.c} AND username = ${me.u}`;
      const user = rows[0];
      if (!user || !same(hashPw(oldPassword, user.salt), user.hash)) return send(res, 400, { error: 'Old password is wrong.' });
      if (newPassword.length < 8) return send(res, 400, { error: 'Use at least 8 characters.' });
      if (newPassword === oldPassword) return send(res, 400, { error: 'Choose a different password.' });

      const salt = crypto.randomBytes(16).toString('hex');
      const ver = Number(user.ver) + 1;
      await sql`UPDATE users SET salt = ${salt}, hash = ${hashPw(newPassword, salt)}, ver = ${ver}
                WHERE company = ${me.c} AND username = ${me.u}`;
      // Other sessions become invalid; hand this one a fresh token.
      return send(res, 200, { ok: true, token: makeToken(me.u, me.c, ver) });
    }

    return send(res, 404, { error: 'Not found.' });
  } catch (error) {
    console.error(error);
    const message = error && /^Set /.test(error.message) ? error.message : 'Server error.';
    return send(res, 500, { error: message });
  }
};
