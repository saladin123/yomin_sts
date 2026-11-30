/* Yomin STS Vending System - shared frontend used by every page.
   One code base, two layouts: a desktop back office (>=861px) and a phone
   layout (<=860px) with cards, a bottom tab bar and bottom sheets. */
(() => {
'use strict';

const $ = sel => document.querySelector(sel);
const API = (window.API_BASE || '').replace(/\/+$/, '');
const TOKEN_KEY = 'sts_t';
const PAGE_SIZES = [20, 50, 100, 500];
const METER_TYPES = ['Energy Meter', 'Water Meter', 'Gas Meter'];
const MOBILE_MQ = window.matchMedia('(max-width: 860px)');

let TOKEN = sessionStorage.getItem(TOKEN_KEY) || '';

const state = {
  libs: {},
  vers: {},
  tx: [],
  user: '',
  company: '',
  demo: false,
  route: null,
};

const ui = {
  lib: { name: '', page: 1, ps: 20, q: '', sel: null },
  report: { page: 1, ps: 50, q: '' },
  vend: { sel: null },
};

const isMobile = () => MOBILE_MQ.matches;

const esc = value => String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const stamp = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || '') : date.toLocaleString();
};
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `r${Date.now()}${Math.random().toString(16).slice(2)}`);
const initials = value => String(value || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';

/* ------------------------------------------------------------------- toasts */

function toast(message, kind) {
  document.querySelectorAll('.toast').forEach(node => node.remove());
  const el = document.createElement('div');
  el.className = 'toast' + (kind === 'bad' ? ' bad' : '');
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 3600);
}

/* --------------------------------------------------------------------- HTTP */

function logout(message) {
  TOKEN = '';
  sessionStorage.removeItem(TOKEN_KEY);
  if (message) sessionStorage.setItem('sts_msg', message);
  location.href = 'index.html';
}

async function request(method, path, body, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeout || 20000);
  try {
    const response = await fetch(API + path, {
      method,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && TOKEN) {
      logout(data.error || 'Session expired. Sign in again.');
      return { error: 'Session expired.' };
    }
    if (!response.ok) return { ...data, error: data.error || `Request failed (${response.status}).` };
    return data;
  } catch (error) {
    const message = error && error.name === 'AbortError' ? 'The server did not respond in time.' : 'Cannot reach the server.';
    if (!options.quiet) toast(message, 'bad');
    return { error: message };
  } finally {
    clearTimeout(timer);
  }
}

async function login(company, username, password) {
  const data = await request('POST', '/api/login', { company, username, password }, { quiet: true });
  if (!data || data.error) return (data && data.error) || 'Login failed.';
  TOKEN = data.token;
  sessionStorage.setItem(TOKEN_KEY, TOKEN);
  return '';
}

/* ---------------------------------------------------------------------- CSV */

const csvCell = value => {
  const text = String(value === null || value === undefined ? '' : value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

function downloadCsv(filename, rows) {
  const blob = new Blob(['\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const input = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(cells => cells.some(value => value.trim() !== ''));
}

const fileStamp = () => new Date().toISOString().slice(0, 10);

/* --------------------------------------------------------- library metadata */

const LIBS = {
  'Meter Library': {
    icon: '📟', href: 'meters.html', cols: ['Id', 'Type'], formTitle: 'Meter', desc: 'Meter numbers that tokens can be issued to.',
    fields: [
      { key: 'range', label: 'Meter Number', type: 'text', required: true, placeholder: 'e.g. 58100096823' },
      { key: 'type', label: 'Type', type: 'select', required: true, options: METER_TYPES },
    ],
    toForm: row => ({ range: row[0], type: row[2] || METER_TYPES[0] }),
    toRow: values => [values.range.trim(), values.range.trim(), values.type],
    display: row => [row[0], row[2]],
    title: row => row[0],
    fromCsv: cells => [cells[0] || '', cells[0] || '', cells[1] || ''],
  },
  'Price Library': {
    icon: '💲', href: 'prices.html', cols: ['Id', 'Categories', 'Price', 'VAT', 'Currency'], formTitle: 'Tariff', desc: 'Tariffs charged per kWh, with VAT and currency.',
    fields: [
      { key: 'id', label: 'Id', type: 'text', required: true, autoId: 'PC-' },
      { key: 'cat', label: 'Categories', type: 'text', required: true },
      { key: 'price', label: 'Price per kWh', type: 'number', required: true },
      { key: 'vat', label: 'VAT (%)', type: 'number' },
      { key: 'cur', label: 'Currency', type: 'text', required: true, placeholder: 'USD' },
    ],
    toForm: row => ({ id: row[0], cat: row[1], price: row[2], vat: row[3], cur: row[4] }),
    toRow: values => [values.id, values.cat, values.price, values.vat, values.cur.toUpperCase()],
    display: row => row,
    title: row => row[1],
    fromCsv: cells => cells,
  },
  'Customer Library': {
    icon: '👤', href: 'customers.html', cols: ['Id', 'Name', 'Address', 'Phone', 'Email'], formTitle: 'Customer', desc: 'People who buy credit from your sales points.',
    fields: [
      { key: 'id', label: 'Id', type: 'text', required: true, autoId: 'CTS-' },
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'addr', label: 'Address', type: 'text' },
      { key: 'phone', label: 'Phone', type: 'text' },
      { key: 'email', label: 'Email', type: 'text' },
    ],
    toForm: row => ({ id: row[0], name: row[1], addr: row[2], phone: row[3], email: row[4] }),
    toRow: values => [values.id, values.name, values.addr, values.phone, values.email],
    display: row => row,
    title: row => row[1],
    fromCsv: cells => cells,
  },
  'District Library': {
    icon: '🏘️', href: 'districts.html', cols: ['Id', 'District'], formTitle: 'District', desc: 'Areas used to group sales stations.',
    fields: [
      { key: 'id', label: 'Id', type: 'text', required: true, autoId: 'Dis-' },
      { key: 'name', label: 'District', type: 'text', required: true },
    ],
    toForm: row => ({ id: row[0], name: row[1] }),
    toRow: values => [values.id, values.name],
    display: row => row,
    title: row => row[1],
    fromCsv: cells => cells,
  },
  'Sales Station Library': {
    icon: '🏪', href: 'stations.html', cols: ['Id', 'Sales Station', 'District'], formTitle: 'Sales station', desc: 'Shops or kiosks where tokens are sold.',
    fields: [
      { key: 'id', label: 'Id', type: 'text', required: true, autoId: 'Sta-' },
      { key: 'name', label: 'Sales Station', type: 'text', required: true },
      { key: 'district', label: 'District', type: 'ref', required: true, ref: { lib: 'District Library', index: 1 } },
    ],
    toForm: row => ({ id: row[0], name: row[1], district: row[2] }),
    toRow: values => [values.id, values.name, values.district],
    display: row => row,
    title: row => row[1],
    fromCsv: cells => cells,
  },
  'Account Library': {
    icon: '💼', href: 'accounts.html', cols: ['Account Id', 'Customer No.', 'Meter No.', 'Price Categories', 'Sales Station Id'], formTitle: 'Account', desc: 'Links a customer, a meter, a tariff and a sales station.',
    fields: [
      { key: 'id', label: 'Account Id', type: 'text', required: true, autoId: 'AC-' },
      { key: 'cust', label: 'Customer No.', type: 'ref', required: true, ref: { lib: 'Customer Library', index: 0 } },
      { key: 'meter', label: 'Meter No.', type: 'ref', required: true, ref: { lib: 'Meter Library', index: 0 } },
      { key: 'price', label: 'Price Categories', type: 'ref', required: true, ref: { lib: 'Price Library', index: 1 } },
      { key: 'station', label: 'Sales Station Id', type: 'ref', required: true, ref: { lib: 'Sales Station Library', index: 0 } },
    ],
    toForm: row => ({ id: row[0], cust: row[1], meter: row[2], price: row[3], station: row[4] }),
    toRow: values => [values.id, values.cust, values.meter, values.price, values.station],
    display: row => row,
    title: row => row[0],
    fromCsv: cells => cells,
  },
};

const NAV = [
  { key: 'vending', label: 'Top-up', title: 'Top-up Center', icon: '💲', href: 'topup.html' },
  { key: 'library', label: 'Libraries', title: 'Library Center', icon: '📚', href: 'meters.html' },
  { key: 'report', label: 'Reports', title: 'Reports Center', icon: '📊', href: 'reports.html' },
  { key: 'guide', label: 'Guide', title: 'User Guide', icon: '📘', href: 'guide.html' },
  { key: 'advanced', label: 'System', title: 'Advanced Center', icon: '⚙️', href: 'advanced.html' },
  { key: 'password', label: 'Password', title: 'Password Center', icon: '🔑', href: 'password.html' },
];

const TABS = ['vending', 'library', 'report', 'guide'];

const SECTION_TITLE = {
  vending: 'Top-up Center',
  library: 'Library Center',
  report: 'Reports Center',
  guide: 'User Guide',
  advanced: 'Advanced Center',
  password: 'Password Center',
};

/** Next free "<prefix>00007" style id, based on the highest number already used. */
function nextId(prefix, rows) {
  let max = 0;
  const pattern = new RegExp('^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)$', 'i');
  for (const row of rows) {
    const match = String(row[0] || '').match(pattern);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return prefix + String(max + 1).padStart(5, '0');
}

/* --------------------------------------------------------------------- shell */

function shell(route) {
  const active = route.page;
  document.body.classList.toggle('is-mobile', isMobile());
  document.body.classList.remove('is-drawer');

  const navLink = item => `<a href="${item.href}" class="${item.key === active ? 'on' : ''}"><i>${item.icon}</i>${item.label}</a>`;

  const root = $('#app');
  root.className = 'app';
  root.innerHTML = `
<header class="topbar">
  <button class="icon-btn mobile-only" type="button" data-drawer aria-label="Open menu">☰</button>
  <a class="brand" href="topup.html"><img src="logo-icon.png" alt="Yomin"><span>Yomin <b>STS</b></span></a>
  <nav class="mainnav">${NAV.map(navLink).join('')}</nav>
  <div class="user">
    <div class="user-meta"><b>${esc(state.user)}</b><small>${esc(state.company)}</small></div>
    <div class="avatar">${esc(initials(state.user))}</div>
    <button class="icon-btn" type="button" data-quit aria-label="Sign out" title="Sign out">⏻</button>
  </div>
</header>
<div class="workspace">
  <aside class="rail" id="rail">${railFor(route)}</aside>
  <main class="page" id="view"></main>
</div>
<div class="scrim" data-scrim></div>
<nav class="tabbar">${TABS.map(key => {
    const item = NAV.find(nav => nav.key === key);
    return `<a href="${item.href}" class="${item.key === active ? 'on' : ''}"><i>${item.icon}</i>${item.label}</a>`;
  }).join('')}</nav>
<div id="ov"></div>`;

  $('[data-drawer]')?.addEventListener('click', () => document.body.classList.toggle('is-drawer'));
  $('[data-scrim]')?.addEventListener('click', () => document.body.classList.remove('is-drawer'));
  document.querySelectorAll('[data-quit]').forEach(button => button.addEventListener('click', () => logout()));
}

function railFor(route) {
  const libs = Object.keys(LIBS).map(name => `<a href="${LIBS[name].href}" class="${route.lib === name ? 'on' : ''}"><i>${LIBS[name].icon}</i>${name.replace(' Library', '')}</a>`).join('');
  const actions = route.page === 'vending'
    ? `<h4>Actions</h4>
       <button type="button" data-v="Money"><i>💰</i>Sell by amount</button>
       <button type="button" data-v="Unit"><i>🔋</i>Sell by units</button>
       <button type="button" data-v="Refresh"><i>🔄</i>Refresh</button>`
    : '';
  const others = NAV.filter(item => item.key !== route.page && !(route.page === 'library' && item.key === 'library'))
    .map(item => `<a href="${item.href}"><i>${item.icon}</i>${item.title}</a>`).join('');

  return `<h4>Main navigation</h4>
<div class="group">${esc(SECTION_TITLE[route.page] || route.title || '')}</div>
${route.page === 'library' ? libs : ''}
${actions}
<h4 style="margin-top:16px">Go to</h4>
${others}
<button type="button" data-quit><i>❌</i>Sign out</button>`;
}

/* ------------------------------------------------------------- dialog / sheet */

let dialogKeyHandler = null;

function closeDialog() {
  const host = $('#ov');
  if (host) host.innerHTML = '';
  document.body.style.overflow = '';
  if (dialogKeyHandler) {
    document.removeEventListener('keydown', dialogKeyHandler);
    dialogKeyHandler = null;
  }
}

function openDialog({ title, body, footer, wide }) {
  closeDialog();
  const host = $('#ov');
  host.innerHTML = `<div class="overlay"><div class="panel${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
  <div class="panel-head"><h2>${esc(title)}</h2><button class="icon-btn" type="button" data-close aria-label="Close">✕</button></div>
  <div class="panel-body">${body}</div>
  <div class="panel-foot">${footer || '<button class="btn" type="button" data-close>Close</button>'}</div>
</div></div>`;

  const overlay = host.querySelector('.overlay');
  overlay.addEventListener('mousedown', event => { if (event.target === overlay) closeDialog(); });
  overlay.addEventListener('click', event => { if (event.target.closest('[data-close]')) closeDialog(); });
  dialogKeyHandler = event => { if (event.key === 'Escape') closeDialog(); };
  document.addEventListener('keydown', dialogKeyHandler);

  const first = overlay.querySelector('input:not([readonly]), select');
  if (first && !isMobile()) first.focus();
}

/** Small action list used on phones instead of a toolbar. */
function actionSheet(title, actions, onPick) {
  openDialog({
    title,
    body: `<div class="action-list">${actions.map(action => `<button class="action" type="button" data-choice="${action.key}"${action.danger ? ' data-danger="1"' : ''}><i>${action.icon}</i><span>${esc(action.label)}</span></button>`).join('')}</div>`,
    footer: '<button class="btn" type="button" data-close>Cancel</button>',
  });
  document.querySelectorAll('#ov [data-choice]').forEach(button => {
    button.onclick = () => {
      closeDialog();
      if (onPick) onPick(button.dataset.choice);
    };
  });
}

/* ------------------------------------------------------------ library pages */

async function persist(name, rows) {
  const data = await request('PUT', '/api/lib/' + encodeURIComponent(name), { rows, ver: state.vers[name] });
  if (!data || data.error) {
    toast((data && data.error) || 'Could not save.', 'bad');
    if (data && data.rows && data.ver != null) {
      state.libs[name] = data.rows;
      state.vers[name] = data.ver;
    }
    return false;
  }
  state.libs[name] = rows;
  if (data.ver != null) state.vers[name] = data.ver;
  return true;
}

function libPage(route) {
  const name = route.lib;
  const cfg = LIBS[name];
  ui.lib = { name, page: 1, ps: ui.lib.ps || 20, q: '', sel: null };

  const rows = () => state.libs[name] || [];
  const filtered = () => {
    const term = ui.lib.q.trim().toLowerCase();
    return rows().map((row, idx) => ({ row, idx })).filter(({ row }) => !term || row.join(' ').toLowerCase().includes(term));
  };

  $('#view').innerHTML = `<div class="page-head">
  <div><h1>${esc(name)}</h1><p>${esc(cfg.desc)}</p></div>
  <div class="page-actions desktop-only"><span class="badge" id="verBadge"></span></div>
</div>
<div class="toolbar">
  <div class="desktop-only" style="display:flex;gap:8px;flex-wrap:wrap">
    <button class="btn btn-primary" type="button" data-act="new">＋ New</button>
    <button class="btn" type="button" data-act="edit">Edit</button>
    <button class="btn btn-danger" type="button" data-act="del">Remove</button>
    <button class="btn" type="button" data-act="export">Export CSV</button>
    <button class="btn" type="button" data-act="import">Import CSV</button>
  </div>
  <div class="spacer desktop-only"></div>
  <input id="q" class="search" type="search" placeholder="Search ${esc(name.replace(' Library', '').toLowerCase())}" aria-label="Search">
  <button class="btn btn-ghost mobile-only" type="button" data-act="more" aria-label="More actions">⋯</button>
</div>
<div class="card">
  <div class="table-scroll">
    <table>
      <thead><tr>${cfg.cols.map(col => `<th>${esc(col)}</th>`).join('')}</tr></thead>
      <tbody id="rows"></tbody>
    </table>
  </div>
  <div class="list" id="cards"></div>
</div>
<div class="page-foot">
  <div class="pager"><button type="button" id="prev" aria-label="Previous page">‹</button><span id="pageno"></span><button type="button" id="next" aria-label="Next page">›</button></div>
  <span class="count" id="count"></span>
</div>
<input type="file" id="csvFile" accept=".csv,text/csv" hidden>
<button class="fab mobile-only" type="button" data-act="new" aria-label="New record">＋</button>`;

  const selectedRow = () => (ui.lib.sel == null ? null : rows()[ui.lib.sel] || null);

  function paint() {
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / ui.lib.ps));
    ui.lib.page = Math.min(Math.max(ui.lib.page, 1), pages);
    const start = (ui.lib.page - 1) * ui.lib.ps;
    const slice = list.slice(start, start + ui.lib.ps);

    $('#rows').innerHTML = slice.length
      ? slice.map(({ row, idx }) => `<tr data-idx="${idx}" class="${ui.lib.sel === idx ? 'sel' : ''}">${cfg.display(row).map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')
      : `<tr class="empty"><td colspan="${cfg.cols.length}">${ui.lib.q ? 'No matches for this search.' : 'No records yet. Use New to add the first one.'}</td></tr>`;

    $('#cards').innerHTML = slice.length
      ? slice.map(({ row, idx }) => {
        const pairs = cfg.display(row);
        return `<div class="item${ui.lib.sel === idx ? ' sel' : ''}" data-idx="${idx}">
          <div class="item-main">
            <div class="item-title">${esc(cfg.title(row))}</div>
            <div class="item-sub">${pairs.slice(1).map(pair => esc(pair)).filter(Boolean).join(' · ') || '—'}</div>
          </div>
          <div class="chev">›</div>
        </div>`;
      }).join('')
      : `<div class="empty-state">${ui.lib.q ? 'No matches for this search.' : 'No records yet. Tap ＋ to add the first one.'}</div>`;

    $('#pageno').textContent = `${ui.lib.page} / ${pages}`;
    $('#prev').disabled = ui.lib.page <= 1;
    $('#next').disabled = ui.lib.page >= pages;
    $('#count').textContent = list.length ? `Showing ${start + 1}–${Math.min(start + ui.lib.ps, list.length)} of ${list.length}` : 'Nothing to show';
    const badge = $('#verBadge');
    if (badge) badge.textContent = `${rows().length} records`;
  }

  function openForm(index) {
    const existing = index == null ? null : rows()[index];
    const values = existing ? cfg.toForm(existing) : {};
    if (!existing) {
      for (const field of cfg.fields) {
        if (field.type === 'select') values[field.key] = field.options[0];
        else if (field.type === 'ref') values[field.key] = (state.libs[field.ref.lib] || [])[0]?.[field.ref.index] || '';
        else if (field.autoId) values[field.key] = nextId(field.autoId, rows());
        else values[field.key] = '';
      }
    }

    const control = field => {
      if (field.type === 'select') {
        return `<div class="field"><label>${esc(field.label)}</label><select data-k="${field.key}">${field.options.map(option => `<option ${String(values[field.key]) === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select></div>`;
      }
      if (field.type === 'ref') {
        const options = [...new Set((state.libs[field.ref.lib] || []).map(row => row[field.ref.index]).filter(Boolean))];
        if (!options.length) return `<div class="field"><label>${esc(field.label)}</label><p class="hint bad">Add records to ${esc(field.ref.lib)} first.</p></div>`;
        return `<div class="field"><label>${esc(field.label)}</label><select data-k="${field.key}"><option value=""></option>${options.map(option => `<option ${String(values[field.key]) === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select></div>`;
      }
      return `<div class="field"><label>${esc(field.label)}</label><input data-k="${field.key}" type="${field.type === 'number' ? 'number' : 'text'}"${field.type === 'number' ? ' step="any" min="0" inputmode="decimal"' : ''} value="${esc(values[field.key])}"${field.placeholder ? ` placeholder="${esc(field.placeholder)}"` : ''}></div>`;
    };

    openDialog({
      title: `${existing ? 'Edit' : 'New'} ${cfg.formTitle.toLowerCase()}`,
      body: cfg.fields.map(control).join(''),
      footer: `<button class="btn" type="button" data-close>Cancel</button><button class="btn btn-primary" type="button" data-save>Save</button>`,
    });

    $('[data-save]').onclick = async () => {
      const collected = {};
      let ok = true;
      $('#ov').querySelectorAll('[data-k]').forEach(input => {
        const field = cfg.fields.find(item => item.key === input.dataset.k);
        const raw = input.value.trim();
        input.classList.remove('bad');
        if (field.required && !raw) { ok = false; input.classList.add('bad'); }
        if (field.type === 'number' && raw && !Number.isFinite(Number(raw))) { ok = false; input.classList.add('bad'); }
        collected[field.key] = raw;
      });
      if (!ok) return toast('Fill the highlighted fields.', 'bad');
      if (name === 'Price Library' && !(Number(collected.price) > 0)) return toast('Price must be greater than zero.', 'bad');
      if (name === 'Meter Library' && !/^\d{6,20}$/.test(collected.range.replace(/[\s-]/g, ''))) return toast('Meter number must contain 6–20 digits.', 'bad');

      const row = cfg.toRow(collected);
      const next = rows().slice();
      if (existing) next[index] = row; else next.push(row);
      if (next.filter(item => item[0] === row[0]).length > 1) return toast(`Id ${row[0]} is already used.`, 'bad');

      const button = $('[data-save]');
      button.disabled = true;
      button.textContent = 'Saving…';
      if (await persist(name, next)) {
        closeDialog();
        ui.lib.sel = next.indexOf(row);
        paint();
        toast('Saved.');
      } else {
        button.disabled = false;
        button.textContent = 'Save';
        paint();
      }
    };
  }

  async function removeSelected() {
    if (ui.lib.sel == null) return toast('Select a record first.', 'bad');
    const row = rows()[ui.lib.sel];
    if (!confirm(`Remove ${row[0]} from ${name}?`)) return;
    const next = rows().slice();
    next.splice(ui.lib.sel, 1);
    if (await persist(name, next)) { ui.lib.sel = null; paint(); toast('Removed.'); }
  }

  async function removeAll() {
    if (!rows().length) return toast('This library is already empty.');
    if (!confirm(`Remove all ${rows().length} rows from ${name}?`)) return;
    if (await persist(name, [])) { ui.lib.sel = null; ui.lib.page = 1; paint(); toast('All rows removed.'); }
  }

  function exportCsv() {
    const list = filtered().map(({ row }) => cfg.display(row));
    if (!list.length) return toast('Nothing to export.');
    downloadCsv(`${name.toLowerCase().replace(/\s+/g, '-')}-${fileStamp()}.csv`, [cfg.cols, ...list]);
  }

  function pickFile() {
    const input = $('#csvFile');
    if (input) input.click();
  }

  async function importFile(file) {
    let table;
    try {
      table = parseCsv(await file.text());
    } catch {
      return toast('Could not read that file.', 'bad');
    }
    if (!table.length) return toast('The file is empty.', 'bad');

    const header = table[0].map(cell => cell.trim().toLowerCase());
    const body = header.includes(cfg.cols[0].toLowerCase()) || header.includes('id') ? table.slice(1) : table;

    const next = rows().slice();
    const known = new Set(next.map(row => row[0]));
    let added = 0;
    let skipped = 0;
    let invalid = 0;
    for (const cells of body) {
      const row = cfg.fromCsv(cells.map(cell => cell.trim()));
      if (!row[0]) { invalid++; continue; }
      if (known.has(row[0])) { skipped++; continue; }
      known.add(row[0]);
      next.push(row);
      added++;
    }
    if (!added) return toast(`Nothing imported (${skipped} duplicates, ${invalid} without an Id).`, 'bad');
    if (await persist(name, next)) {
      paint();
      toast(`Imported ${added} rows${skipped ? `, skipped ${skipped} duplicates` : ''}${invalid ? `, ignored ${invalid} invalid` : ''}.`);
    }
  }

  function runAction(action) {
    if (action === 'new') return openForm(null);
    if (action === 'edit') {
      if (ui.lib.sel == null) return toast('Select a record first.', 'bad');
      return openForm(ui.lib.sel);
    }
    if (action === 'del') return removeSelected();
    if (action === 'clear') return removeAll();
    if (action === 'export') return exportCsv();
    if (action === 'import') return pickFile();
    if (action === 'more') {
      return actionSheet(name, [
        { key: 'new', icon: '＋', label: 'New record' },
        { key: 'edit', icon: '✏️', label: 'Edit selected' },
        { key: 'del', icon: '🗑️', label: 'Remove selected' },
        { key: 'export', icon: '⬇️', label: 'Export CSV' },
        { key: 'import', icon: '⬆️', label: 'Import CSV' },
        { key: 'clear', icon: '✖️', label: 'Remove all', danger: true },
      ], runAction);
    }
  }

  $('#view').addEventListener('click', event => {
    const action = event.target.closest('[data-act]');
    if (action) return runAction(action.dataset.act);
    const target = event.target.closest('tr[data-idx], .item[data-idx]');
    if (target) {
      ui.lib.sel = Number(target.dataset.idx);
      paint();
    }
  });
  $('#view').addEventListener('dblclick', event => {
    const row = event.target.closest('tr[data-idx]');
    if (row) openForm(Number(row.dataset.idx));
  });

  $('#prev').onclick = () => { ui.lib.page--; paint(); };
  $('#next').onclick = () => { ui.lib.page++; paint(); };

  let searchTimer = null;
  $('#q').addEventListener('input', event => {
    const value = event.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { ui.lib.q = value; ui.lib.page = 1; paint(); }, 180);
  });

  $('#csvFile').onchange = event => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (file) importFile(file);
  };

  paint();
}

/* ------------------------------------------------------------------ vending */

function vendPage(route) {
  const accountRows = () => state.libs['Account Library'] || [];
  const find = (lib, key) => (state.libs[lib] || []).find(row => row[0] === key) || [];
  const priceOf = category => (state.libs['Price Library'] || []).find(row => row[1] === category) || [];

  const view = a => {
    const customer = find('Customer Library', a[1]);
    const meter = find('Meter Library', a[2]);
    const price = priceOf(a[3]);
    return { customer, meter, price, name: customer[1] || a[1], currency: price[4] || 'USD', rate: Number(price[2]) > 0 ? Number(price[2]) : 0.5, vat: Number(price[3]) || 0 };
  };

  $('#view').innerHTML = `<div class="page-head">
  <div><h1>Top-up Center</h1><p>Pick a customer account, then sell credit and issue a token.</p></div>
  <div class="page-actions desktop-only"><span class="badge" id="verBadge"></span></div>
</div>
<div class="toolbar">
  <input id="q" class="search" type="search" placeholder="Search accounts" aria-label="Search accounts">
</div>
<div class="card">
  <div class="table-scroll">
    <table>
      <thead><tr>${['Customer No.', 'User Coder', 'Meter No.', 'Sales Station', 'Meter Type', 'Tariff', 'Currency', 'VAT (%)'].map(head => `<th>${head}</th>`).join('')}</tr></thead>
      <tbody id="rows"></tbody>
    </table>
  </div>
  <div class="list" id="cards"></div>
</div>
<div class="page-foot"><span class="count" id="count"></span></div>
<button class="fab mobile-only" type="button" data-sell aria-label="Sell">＋</button>`;

  const term = () => ($('#q') ? $('#q').value.trim().toLowerCase() : '');

  function paint() {
    const search = term();
    const list = accountRows().map((row, idx) => ({ row, idx })).filter(({ row }) => {
      if (!search) return true;
      const info = view(row);
      return [row[1], info.name, row[2], row[4], row[3]].join(' ').toLowerCase().includes(search);
    });

    $('#rows').innerHTML = list.length
      ? list.map(({ row, idx }) => {
        const info = view(row);
        const selected = ui.vend.sel === idx ? ' sel' : '';
        return `<tr data-idx="${idx}" class="${selected.trim()}"><td>${esc(row[1])}</td><td>${esc(info.name)}</td><td>${esc(row[2])}</td><td>${esc(row[4])}</td><td>${esc(info.meter[2])}</td><td>${esc(row[3])}</td><td>${esc(info.currency)}</td><td>${esc(info.vat)}</td></tr>`;
      }).join('')
      : `<tr class="empty"><td colspan="8">${accountRows().length ? 'No matches for this search.' : 'No customer accounts yet. Create one in the Account Library.'}</td></tr>`;

    $('#cards').innerHTML = list.length
      ? list.map(({ row, idx }) => {
        const info = view(row);
        return `<div class="item${ui.vend.sel === idx ? ' sel' : ''}" data-idx="${idx}">
          <div class="item-main">
            <div class="item-title">${esc(info.name)}</div>
            <div class="item-sub">${esc(row[1])} · Meter ${esc(row[2])}</div>
            <div class="item-sub">${esc(row[4])} · ${esc(row[3])} · ${esc(info.currency)} ${esc(info.rate)}/kWh</div>
          </div>
          <div class="chev">›</div>
        </div>`;
      }).join('')
      : `<div class="empty-state">${accountRows().length ? 'No matches for this search.' : 'No customer accounts yet. Create one in the Account Library.'}</div>`;

    $('#count').textContent = `${list.length} account${list.length === 1 ? '' : 's'}`;
    const badge = $('#verBadge');
    if (badge) badge.textContent = `${accountRows().length} accounts`;
  }

  const current = () => (ui.vend.sel == null ? null : accountRows()[ui.vend.sel] || null);

  function sell(mode) {
    const account = current();
    if (!account) return toast('Select a customer account first.', 'bad');
    vendDialog(mode, account, paint);
  }

  const sellSheet = () => actionSheet('Sell credit', [
    { key: 'Money', icon: '💰', label: 'Sell by amount' },
    { key: 'Unit', icon: '🔋', label: 'Sell by units' },
  ], sell);

  $('#view').addEventListener('click', event => {
    const sellButton = event.target.closest('[data-sell]');
    if (sellButton) {
      if (!current()) return toast('Select a customer account first.', 'bad');
      return sellSheet();
    }
    const target = event.target.closest('tr[data-idx], .item[data-idx]');
    if (target) {
      ui.vend.sel = Number(target.dataset.idx);
      paint();
      if (isMobile()) return sellSheet();
    }
  });

  $('#view').addEventListener('dblclick', event => {
    if (event.target.closest('tr[data-idx]')) sell('Money');
  });

  let timer = null;
  $('#q').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(paint, 160);
  });

  if ($('#rail')) {
    $('#rail').addEventListener('click', event => {
      const button = event.target.closest('[data-v]');
      if (!button) return;
      if (button.dataset.v === 'Refresh') return location.reload();
      if (isMobile()) document.body.classList.remove('is-drawer');
      sell(button.dataset.v);
    });
  }

  paint();
}

function vendDialog(mode, account, repaint) {
  const customer = (state.libs['Customer Library'] || []).find(row => row[0] === account[1]) || [];
  const meter = (state.libs['Meter Library'] || []).find(row => row[0] === account[2]) || [];
  const price = (state.libs['Price Library'] || []).find(row => row[1] === account[3]) || [];
  const currency = price[4] || 'USD';
  const rate = Number(price[2]) > 0 ? Number(price[2]) : 0.5;
  const requestId = newId();
  const isMoney = mode === 'Money';
  const readOnly = (label, value) => `<div class="field"><label>${esc(label)}</label><input value="${esc(value)}" readonly tabindex="-1"></div>`;

  openDialog({
    title: isMoney ? 'Sell by amount' : 'Sell by units',
    wide: true,
    body: `<div class="field-row">
  <div>${readOnly('Customer No.', account[1])}${readOnly('Customer', customer[1] || '')}${readOnly('Meter No.', account[2])}${readOnly('Meter type', meter[2] || '')}</div>
  <div>${readOnly('Sales station', account[4])}${readOnly('Tariff', `${price[2] || ''} ${currency}/kWh`)}${readOnly('VAT', `${price[3] || 0} %`)}
    <div class="field"><label>${isMoney ? `Amount (${currency})` : 'Units (kWh)'}</label>
      <input id="amt" type="number" min="0.01" step="any" inputmode="decimal" value="${isMoney ? '5' : (5 / rate).toFixed(2)}">
      <p class="hint" id="preview"></p>
    </div>
  </div>
</div>`,
    footer: `<button class="btn" type="button" data-close>Cancel</button><button class="btn btn-primary" type="button" data-go>Generate token</button>`,
  });

  const input = $('#amt');
  const preview = $('#preview');
  const update = () => {
    const value = Number(input.value);
    if (!Number.isFinite(value) || value <= 0) { preview.textContent = ''; return; }
    const kwh = isMoney ? value / rate : value;
    const amount = isMoney ? value : value * rate;
    preview.textContent = `≈ ${kwh.toFixed(2)} kWh for ${amount.toFixed(2)} ${currency}`;
  };
  input.addEventListener('input', update);
  update();
  if (!isMobile()) input.focus();

  $('[data-go]').onclick = async () => {
    const value = Number(input.value);
    if (!Number.isFinite(value) || value <= 0) { input.classList.add('bad'); return toast('Enter an amount greater than zero.', 'bad'); }
    const button = $('[data-go]');
    button.disabled = true;
    button.textContent = 'Generating…';
    const result = await request('POST', '/api/vend', { accountId: account[0], mode: isMoney ? 'money' : 'unit', value, requestId });
    if (!result || result.error) {
      button.disabled = false;
      button.textContent = 'Generate token';
      return;
    }
    receiptDialog(result, customer, account, repaint);
  };
}

function receiptDialog(result, customer, account, repaint) {
  const vat = num(result.vat);
  const net = num(result.net);
  const amount = num(result.amount);
  const kwh = num(result.kwh);
  const currency = result.currency || '';

  const lines = [
    ['Date', stamp(result.time)],
    ['Customer', customer[1] || account[1]],
    ['Customer No.', account[1]],
    ['Meter No.', account[2]],
    ['Tariff', account[3]],
    ['Sales station', account[4]],
    ['Units', `${kwh.toFixed(2)} kWh`],
    ['VAT included', `${vat.toFixed(2)} ${currency}`.trim()],
    ['Amount paid', `${amount.toFixed(2)} ${currency}`.trim()],
    ['Net of VAT', `${net.toFixed(2)} ${currency}`.trim()],
  ];

  openDialog({
    title: 'Selling card',
    body: `<div class="receipt">
  <h3>Selling card</h3>
  <p class="receipt-sub">Give the token to the customer and print this card.</p>
  ${lines.map(([label, value]) => `<div class="row"><span>${esc(label)}</span><span>${esc(value)}</span></div>`).join('')}
  <div class="token"><small>Token</small><b>${esc(result.token)}</b></div>
  ${result.demo ? '<p class="warn">Demo token. It will not work in a real meter until a certified STS token engine is connected.</p>' : ''}
  ${result.replay ? '<p class="hint">This request was already processed — showing the original token.</p>' : ''}
</div>`,
    footer: `<button class="btn" type="button" data-print>Print</button><button class="btn btn-primary" type="button" data-done>Done</button>`,
  });

  $('[data-print]').onclick = () => window.print();
  $('[data-done]').onclick = () => { closeDialog(); if (repaint) repaint(); };
}

/* ------------------------------------------------------------------- report */

function reportPage() {
  const all = () => state.tx || [];
  ui.report = { page: 1, ps: ui.report.ps || 50, q: '' };

  const filtered = () => {
    const term = ui.report.q.trim().toLowerCase();
    if (!term) return all();
    return all().filter(sale => [sale.time, sale.cust, sale.coder, sale.meter, sale.sta, sale.token].join(' ').toLowerCase().includes(term));
  };

  $('#view').innerHTML = `<div class="page-head">
  <div><h1>Sales report</h1><p>The latest 500 tokens issued from this back office.</p></div>
  <div class="page-actions"><button class="btn" type="button" data-export>Export CSV</button></div>
</div>
<div class="toolbar"><input id="q" class="search" type="search" placeholder="Search customer, meter or token" aria-label="Search sales"></div>
<div class="card">
  <div class="table-scroll">
    <table>
      <thead><tr>${['Time', 'Customer', 'Meter No.', 'Station', 'Amount', 'Units', 'Token'].map(head => `<th>${head}</th>`).join('')}</tr></thead>
      <tbody id="rows"></tbody>
    </table>
  </div>
  <div class="list" id="cards"></div>
</div>
<div class="page-foot">
  <div class="pager"><button type="button" id="prev" aria-label="Previous page">‹</button><span id="pageno"></span><button type="button" id="next" aria-label="Next page">›</button></div>
  <span class="count" id="count"></span>
</div>`;

  function paint() {
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / ui.report.ps));
    ui.report.page = Math.min(Math.max(ui.report.page, 1), pages);
    const start = (ui.report.page - 1) * ui.report.ps;
    const slice = list.slice(start, start + ui.report.ps);
    const totalAmount = list.reduce((sum, sale) => sum + num(sale.amount), 0);
    const totalKwh = list.reduce((sum, sale) => sum + num(sale.kwh), 0);

    $('#rows').innerHTML = slice.length
      ? slice.map(sale => `<tr><td>${esc(stamp(sale.time))}</td><td>${esc(sale.coder || sale.cust)}</td><td>${esc(sale.meter)}</td><td>${esc(sale.sta)}</td><td>${esc(num(sale.amount).toFixed(2))} ${esc(sale.cur || '')}</td><td>${esc(num(sale.kwh).toFixed(2))}</td><td class="mono">${esc(sale.token)}</td></tr>`).join('')
      : '<tr class="empty"><td colspan="7">No sales yet.</td></tr>';

    $('#cards').innerHTML = slice.length
      ? slice.map(sale => `<div class="item">
          <div class="item-main">
            <div class="item-title">${esc(sale.coder || sale.cust)}</div>
            <div class="item-sub">Meter ${esc(sale.meter)} · ${esc(stamp(sale.time))}</div>
            <div class="item-sub mono">${esc(sale.token)}</div>
          </div>
          <div class="item-side"><b>${esc(num(sale.amount).toFixed(2))}</b><small>${esc(num(sale.kwh).toFixed(2))} kWh</small></div>
        </div>`).join('')
      : '<div class="empty-state">No sales yet.</div>';

    $('#pageno').textContent = `${ui.report.page} / ${pages}`;
    $('#prev').disabled = ui.report.page <= 1;
    $('#next').disabled = ui.report.page >= pages;
    $('#count').textContent = `${list.length} sale${list.length === 1 ? '' : 's'} · ${totalAmount.toFixed(2)} total · ${totalKwh.toFixed(2)} kWh`;
  }

  $('#prev').onclick = () => { ui.report.page--; paint(); };
  $('#next').onclick = () => { ui.report.page++; paint(); };

  let timer = null;
  $('#q').addEventListener('input', event => {
    const value = event.target.value;
    clearTimeout(timer);
    timer = setTimeout(() => { ui.report.q = value; ui.report.page = 1; paint(); }, 180);
  });

  $('[data-export]').onclick = () => {
    const list = filtered();
    if (!list.length) return toast('Nothing to export.');
    downloadCsv(`sales-${fileStamp()}.csv`, [
      ['Time', 'Customer No.', 'Customer', 'Meter No.', 'Station', 'Amount', 'VAT', 'Net', 'kWh', 'Currency', 'Token'],
      ...list.map(sale => [stamp(sale.time), sale.cust, sale.coder, sale.meter, sale.sta, num(sale.amount).toFixed(2), num(sale.vat).toFixed(2), num(sale.net).toFixed(2), num(sale.kwh).toFixed(2), sale.cur || '', sale.token]),
    ]);
  };

  paint();
}

/* ----------------------------------------------------------------- password */

function passwordPage() {
  $('#view').innerHTML = `<div class="page-head"><div><h1>Password</h1><p>Change the password of ${esc(state.user || 'your account')}.</p></div></div>
<div class="page-body">
  <div class="card solid" style="max-width:460px;flex:none;padding:20px">
    <div class="field"><label>Current password</label><input id="old" type="password" autocomplete="current-password"></div>
    <div class="field"><label>New password (8+ characters)</label><input id="new" type="password" autocomplete="new-password"></div>
    <div class="field"><label>Repeat new password</label><input id="repeat" type="password" autocomplete="new-password"></div>
    <button class="btn btn-primary" id="save" type="button" style="width:100%">Save password</button>
    <p class="hint">Changing the password signs out every other device.</p>
  </div>
</div>`;

  $('#save').onclick = async () => {
    const oldPassword = $('#old').value;
    const newPassword = $('#new').value;
    if (newPassword.length < 8) return toast('Use at least 8 characters.', 'bad');
    if (newPassword !== $('#repeat').value) return toast('The new passwords do not match.', 'bad');
    const button = $('#save');
    button.disabled = true;
    button.textContent = 'Saving…';
    const result = await request('POST', '/api/password', { oldPassword, newPassword });
    button.disabled = false;
    button.textContent = 'Save password';
    if (!result || result.error) return;
    if (result.token) { TOKEN = result.token; sessionStorage.setItem(TOKEN_KEY, TOKEN); }
    $('#old').value = $('#new').value = $('#repeat').value = '';
    toast('Password changed.');
  };
}

/* ----------------------------------------------------------------- advanced */

async function advancedPage() {
  const counts = Object.keys(LIBS).map(name => `<div class="stat"><span>${esc(name.replace(' Library', ''))}</span><b>${(state.libs[name] || []).length}</b></div>`).join('');

  $('#view').innerHTML = `<div class="page-head">
  <div><h1>System</h1><p>Signed in as ${esc(state.user)}${state.company ? ` · ${esc(state.company)}` : ''}</p></div>
  <div class="page-actions"><a class="btn" href="guide.html">Open guide</a></div>
</div>
<div class="page-body">
  <div class="stats">${counts}<div class="stat"><span>Sales (latest 500)</span><b>${(state.tx || []).length}</b></div></div>
  <h2 class="section-title">Service</h2>
  <div class="stat" id="health"><span>Status</span><b>Checking…</b></div>
</div>`;

  const health = await request('GET', '/api/health', undefined, { quiet: true, timeout: 8000 });
  const host = $('#health');
  if (!host) return;
  if (!health) {
    host.innerHTML = '<span>Status</span><b>Unreachable</b>';
    return;
  }
  const demo = health.tokenEngine === 'demo';
  host.innerHTML = `<span>Status</span><b>${health.ok ? 'Healthy' : 'Degraded'}</b>
    <p class="hint">Database ${esc(health.database || '?')} · token engine ${esc(health.tokenEngine || '?')}</p>
    ${demo ? '<p class="warn">Demo tokens are active. They will not work in real meters until lib/sts.js is connected to a certified STS token engine.</p>' : ''}`;
}

/* -------------------------------------------------------------------- guide */

function guidePage() {
  const steps = [
    ['Sign in', 'Open the site and sign in with your company name, user name and password.', 'The company name is not case sensitive.'],
    ['Register a meter', 'Library Center → Meter Library → New. Enter the meter number exactly as printed on the meter and choose its type (energy, water or gas).', 'Meter numbers are 6–20 digits.'],
    ['Register a customer', 'Library Center → Customer Library → New. Name is required; address, phone and e-mail are optional.', 'One customer can own several meters.'],
    ['Set a tariff', 'Library Center → Price Library → New. Enter the price per kWh, the VAT percentage and the currency.', 'Prices are VAT inclusive: the customer pays the amount and VAT is shown as the included portion.'],
    ['Create a sales station', 'Optional. Library Center → District Library, then Sales Station Library, to record where the sale happened.', 'Useful for per-station reporting.'],
    ['Open an account', 'Library Center → Account Library → New. Link the customer, the meter, the tariff and the sales station.', 'Vending only works for accounts that exist here.'],
    ['Sell credit', 'Top-up Center, select the customer, then Sell by amount or Sell by units. Enter the value and press Generate token.', 'Each sale creates a 20-digit token and a selling card.'],
    ['Hand over the token', 'Print the selling card or read the token to the customer. The customer types the 20 digits on the meter keypad to load the credit.', 'The token is single-use for that meter.'],
  ];

  $('#view').innerHTML = `<div class="page-head"><div><h1>How to use Yomin STS</h1><p>Setup, daily vending, deployment and token notes.</p></div></div>
<div class="page-body"><div class="prose">
  <p>Yomin STS is a prepaid vending back office for electricity, water and gas meters. You keep meters, customers, tariffs and sales stations in one place, then sell credit and issue a token that the customer types into the meter.</p>

  <h2>Daily workflow</h2>
  <ol class="steps">
    ${steps.map(([title, body, note]) => `<li><h3>${esc(title)}</h3><p>${esc(body)}</p>${note ? `<p class="hint">${esc(note)}</p>` : ''}</li>`).join('')}
  </ol>

  <h2>Installing and hosting</h2>
  <p>The system is a static website plus one serverless API, so it runs on any Node hosting. The supported setup is Vercel with a Neon (Postgres) database.</p>
  <ul>
    <li>Create a Neon database and copy its connection string.</li>
    <li>Import this repository in Vercel, framework preset <b>Other</b>, root directory <code>./</code>.</li>
    <li>Add the environment variables <code>DATABASE_URL</code>, <code>AUTH_SECRET</code> and <code>ADMIN_PASSWORD</code>, then deploy.</li>
    <li>Sign in as company <code>yomin</code>, user <code>admin61</code> with the password you set, then change it on the Password page.</li>
  </ul>
  <p class="note">Tables are created automatically on the first request. <code>ADMIN_PASSWORD</code> is only read while the users table is empty.</p>

  <h2>Running it locally</h2>
  <ul>
    <li><code>npm install</code> once</li>
    <li>copy <code>.env.example</code> to <code>.env</code> and fill in the database URL and secret</li>
    <li><code>npm run dev</code> and open <code>http://localhost:3000</code></li>
    <li><code>npm test</code> runs the unit tests</li>
  </ul>

  <h2>Android app</h2>
  <p>The same pages run inside a Capacitor shell. Set <code>window.API_BASE</code> in <code>public/assets/config.js</code> to your Vercel address, then run <code>npm run android:add</code>, <code>android:sync</code> and <code>android:open</code>, and build the APK in Android Studio.</p>

  <h2>Real tokens</h2>
  <p>This deployment issues <b>demo</b> tokens: correct format, but random digits that a real meter will reject. Production tokens are IEC 62055-41 tokens encrypted with your vending and decoder keys, which belong in an HSM or a certified key management system — never in this repository.</p>
  <p>When you have your certified token engine, replace <code>generateToken()</code> in <code>lib/sts.js</code> with a call to it and keep the return shape <code>{ token, demo: false }</code>. Nothing else has to change, and the demo banner disappears on its own.</p>

  <h2>Everyday questions</h2>
  <ul>
    <li><b>A save was rejected because the library changed.</b> Someone else edited the same library. Reload the page, the newest data is kept.</li>
    <li><b>The same sale was submitted twice.</b> Retries are keyed, so the second request returns the original token instead of charging twice.</li>
    <li><b>Where did my token go?</b> Reports Center lists the latest 500 sales and can export them to CSV.</li>
    <li><b>Moving data in bulk?</b> Every library exports and imports CSV, which opens directly in Excel.</li>
  </ul>
</div></div>`;
}

/* -------------------------------------------------------------------- start */

function splash(message) {
  const root = $('#app');
  root.className = 'app';
  root.innerHTML = `<div class="loading">${esc(message)}</div>`;
}

function render() {
  const route = state.route;
  shell(route);
  if (route.page === 'library') libPage(route);
  else if (route.page === 'vending') vendPage(route);
  else if (route.page === 'report') reportPage();
  else if (route.page === 'password') passwordPage();
  else if (route.page === 'guide') guidePage();
  else advancedPage();
}

async function start(route) {
  if (!TOKEN) { location.replace('index.html'); return; }
  state.route = route && route.page ? route : { page: 'vending', title: 'Top-up Center' };

  splash('Loading…');
  const data = await request('GET', '/api/data', undefined, { quiet: true });
  if (!data || data.error) {
    const root = $('#app');
    root.className = 'app';
    root.innerHTML = `<div class="loading">
      <p>${esc((data && data.error) || 'Cannot load data.')}</p>
      <button class="btn btn-primary" type="button" onclick="location.reload()">Retry</button>
    </div>`;
    return;
  }

  state.libs = data.libs || {};
  state.vers = data.vers || {};
  state.tx = data.tx || [];
  state.user = data.user || '';
  state.company = data.company || '';
  state.demo = !!data.demo;

  render();

  MOBILE_MQ.addEventListener('change', () => {
    closeDialog();
    closeDrawer();
    if (state.route) render();
  });
}

function closeDrawer() {
  document.body.classList.remove('is-drawer');
}

window.STS = { start, login, hasToken: () => !!TOKEN };
})();


