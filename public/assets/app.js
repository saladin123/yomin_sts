/* Yomin STS Vending System - shared frontend used by every page. */
(() => {
'use strict';

const $ = sel => document.querySelector(sel);
const API = (window.API_BASE || '').replace(/\/+$/, '');
const TOKEN_KEY = 'sts_t';
const PAGE_SIZES = [20, 50, 100, 500];
const METER_TYPES = ['Energy Meter', 'Water Meter', 'Gas Meter'];

let TOKEN = sessionStorage.getItem(TOKEN_KEY) || '';

const state = {
  libs: {},
  vers: {},
  tx: [],
  user: '',
  company: '',
  demo: false,
};

const esc = value => String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const money = (value, currency) => `${Number(value || 0).toFixed(2)}${currency ? ' ' + currency : ''}`;
const stamp = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || '') : date.toLocaleString();
};
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `r${Date.now()}${Math.random().toString(16).slice(2)}`);

/* ------------------------------------------------------------------- toasts */

function toast(message, kind) {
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

function toCsv(rows) {
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}

function downloadCsv(filename, rows) {
  const blob = new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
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
    icon: '📟', href: 'meters.html', cols: ['Id', 'Type'], formTitle: 'Meter Info',
    fields: [
      { key: 'range', label: 'Meter Number', type: 'text', required: true },
      { key: 'type', label: 'Type', type: 'select', required: true, options: METER_TYPES },
    ],
    toForm: row => ({ range: row[0], type: row[2] || METER_TYPES[0] }),
    toRow: values => [values.range.trim(), values.range.trim(), values.type],
    display: row => [row[0], row[2]],
    fromCsv: cells => [cells[0] || '', cells[0] || '', cells[1] || ''],
  },
  'Price Library': {
    icon: '💲', href: 'prices.html', cols: ['Id', 'Categories', 'Price', 'VAT', 'Currency'], formTitle: 'Price Info',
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
    fromCsv: cells => cells,
  },
  'Customer Library': {
    icon: '👤', href: 'customers.html', cols: ['Id', 'Name', 'Address', 'Phone', 'Email'], formTitle: 'Customer Info',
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
    fromCsv: cells => cells,
  },
  'District Library': {
    icon: '🏘️', href: 'districts.html', cols: ['Id', 'District'], formTitle: 'District Info',
    fields: [
      { key: 'id', label: 'Id', type: 'text', required: true, autoId: 'Dis-' },
      { key: 'name', label: 'District', type: 'text', required: true },
    ],
    toForm: row => ({ id: row[0], name: row[1] }),
    toRow: values => [values.id, values.name],
    display: row => row,
    fromCsv: cells => cells,
  },
  'Sales Station Library': {
    icon: '🏪', href: 'stations.html', cols: ['Id', 'Sales Station', 'District'], formTitle: 'Sales Station Info',
    fields: [
      { key: 'id', label: 'Id', type: 'text', required: true, autoId: 'Sta-' },
      { key: 'name', label: 'Sales Station', type: 'text', required: true },
      { key: 'district', label: 'District', type: 'ref', required: true, ref: { lib: 'District Library', index: 1 } },
    ],
    toForm: row => ({ id: row[0], name: row[1], district: row[2] }),
    toRow: values => [values.id, values.name, values.district],
    display: row => row,
    fromCsv: cells => cells,
  },
  'Account Library': {
    icon: '💼', href: 'accounts.html', cols: ['Account Id', 'Customer No.', 'Meter No.', 'Price Categories', 'Sales Station Id'], formTitle: 'Account Info',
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
    fromCsv: cells => cells,
  },
};

const TOPS = [
  ['Top-up Center', '💲', 'topup.html'],
  ['Library Center', '📚', 'meters.html'],
  ['Advanced Center', '🖥️', 'advanced.html'],
  ['Reports Center', '📊', 'reports.html'],
  ['Password Center', '🔑', 'password.html'],
  ['Quit Center', '❌', ''],
];

/** Next free "<prefix>00007" style id, based on the highest number already used. */
function nextId(prefix, rows) {
  let max = 0;
  for (const row of rows) {
    const match = String(row[0] || '').match(new RegExp('^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)$', 'i'));
    if (match) max = Math.max(max, Number(match[1]));
  }
  return prefix + String(max + 1).padStart(5, '0');
}

/* --------------------------------------------------------------------- shell */

function shell(options) {
  const who = state.company ? `${state.user} (${state.company})` : state.user;
  $('#app').innerHTML = `<header>
  <div class="logo"><img src="logo-icon.png" alt="Yomin"></div>
  <nav id="tops">${TOPS.map(([label, icon, href]) => `<a href="${href || '#'}"${href ? '' : ' data-quit="1"'} class="${label === options.top ? 'on' : ''}"><i>${icon}</i>${label}</a>`).join('')}</nav>
  <div id="who" title="${esc(who)}">👤 ${esc(who)}</div>
</header>
<div class="body">
  <aside><h4>MAIN NAVIGATION</h4><div class="grp">${esc(options.top)}</div><div id="side"></div></aside>
  <main><div class="tabs"><span>${esc(options.title)}</span>${state.demo ? '<span class="badge">DEMO TOKENS</span>' : ''}</div><div id="view"></div></main>
</div>
<div id="ov"></div>`;

  $('#tops').addEventListener('click', event => {
    const link = event.target.closest('a');
    if (link && link.dataset.quit) { event.preventDefault(); logout(); }
  });

  let side = '';
  if (options.top === 'Top-up Center') side = [['Money', '💰'], ['Unit', '🔋'], ['Refresh', '🔄']].map(([label, icon]) => `<button type="button" data-v="${label}"><i>${icon}</i>${label}</button>`).join('');
  else if (options.top === 'Library Center') side = Object.keys(LIBS).map(name => `<a href="${LIBS[name].href}" class="${name === options.lib ? 'on' : ''}"><i>${LIBS[name].icon}</i>${name}</a>`).join('');
  else side = `<a href="#" class="on" onclick="return false"><i>${options.icon || '📄'}</i>${esc(options.title)}</a>`;
  $('#side').innerHTML = side;
}

/* ------------------------------------------------------------ dialog helpers */

let dialogKeyHandler = null;

function closeDialog() {
  $('#ov').innerHTML = '';
  if (dialogKeyHandler) {
    document.removeEventListener('keydown', dialogKeyHandler);
    dialogKeyHandler = null;
  }
}

function openDialog(html, wide) {
  closeDialog();
  $('#ov').innerHTML = `<div class="ov"><div class="dlg${wide ? ' w' : ''}">${html}</div></div>`;
  const overlay = $('#ov .ov');
  overlay.addEventListener('mousedown', event => { if (event.target === overlay) closeDialog(); });
  overlay.addEventListener('click', event => { if (event.target.closest('[data-close]')) closeDialog(); });
  dialogKeyHandler = event => { if (event.key === 'Escape') closeDialog(); };
  document.addEventListener('keydown', dialogKeyHandler);
  const first = overlay.querySelector('input:not([readonly]), select');
  if (first) first.focus();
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

function libPage(name) {
  const cfg = LIBS[name];
  const ui = { page: 1, ps: 20, q: '', sel: null };
  const rowsOf = () => state.libs[name] || [];

  $('#view').innerHTML = `
<div class="tool">
  <button type="button" data-act="new">➕ New</button>
  <button type="button" data-act="edit">✏️ Edit</button>
  <button type="button" data-act="del">➖ Remove</button>
  <button type="button" data-act="clear">🗑️ Remove all</button>
  <button type="button" data-act="export">⬇️ Export CSV</button>
  <button type="button" data-act="import">⬆️ Import CSV</button>
  <input type="file" id="csvFile" accept=".csv,text/csv" hidden>
</div>
<div class="gridw"><table><thead><tr>${cfg.cols.map(col => `<th>${esc(col)}</th>`).join('')}</tr></thead><tbody id="rows"></tbody></table></div>
<div class="foot">
  <select id="ps" aria-label="Rows per page">${PAGE_SIZES.map(size => `<option ${size === ui.ps ? 'selected' : ''}>${size}</option>`).join('')}</select>
  <div class="pager"><button type="button" id="prev" aria-label="Previous page">‹</button><span id="pageno"></span><button type="button" id="next" aria-label="Next page">›</button></div>
  <input id="q" type="search" placeholder="Search this library" aria-label="Search">
  <span class="r" id="count"></span>
</div>`;

  const filtered = () => {
    const term = ui.q.trim().toLowerCase();
    return rowsOf().map((row, idx) => ({ row, idx })).filter(({ row }) => !term || row.join(' ').toLowerCase().includes(term));
  };

  function paint() {
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / ui.ps));
    ui.page = Math.min(Math.max(ui.page, 1), pages);
    const start = (ui.page - 1) * ui.ps;
    const slice = list.slice(start, start + ui.ps);
    $('#rows').innerHTML = slice.length
      ? slice.map(({ row, idx }) => `<tr data-idx="${idx}" class="${ui.sel === idx ? 'sel' : ''}">${cfg.display(row).map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')
      : `<tr class="empty"><td colspan="${cfg.cols.length}">${ui.q ? 'No matches for this search.' : 'No records yet. Use New to add the first one.'}</td></tr>`;
    $('#pageno').textContent = `${ui.page} / ${pages}`;
    $('#prev').disabled = ui.page <= 1;
    $('#next').disabled = ui.page >= pages;
    $('#count').textContent = list.length ? `Showing ${start + 1}-${Math.min(start + ui.ps, list.length)} of ${list.length}` : 'Nothing to show';
  }

  const selectedRow = () => (ui.sel == null ? null : rowsOf()[ui.sel] || null);

  function openForm(index) {
    const existing = index == null ? null : rowsOf()[index];
    const values = existing ? cfg.toForm(existing) : {};
    if (!existing) {
      for (const field of cfg.fields) {
        if (field.type === 'select') values[field.key] = field.options[0];
        else if (field.type === 'ref') values[field.key] = (state.libs[field.ref.lib] || [])[0]?.[field.ref.index] || '';
        else if (field.autoId) values[field.key] = nextId(field.autoId, rowsOf());
        else values[field.key] = '';
      }
    }

    const control = field => {
      const tip = '<span class="tip hide">Required</span>';
      const required = field.required ? ' data-req="1"' : '';
      if (field.type === 'select') {
        return `<label>${esc(field.label)} :${tip}</label><select data-k="${field.key}"${required}>${field.options.map(option => `<option ${String(values[field.key]) === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select>`;
      }
      if (field.type === 'ref') {
        const options = [...new Set((state.libs[field.ref.lib] || []).map(row => row[field.ref.index]).filter(Boolean))];
        if (!options.length) return `<label>${esc(field.label)} :</label><div class="hint bad">Add records to ${esc(field.ref.lib)} first.</div>`;
        return `<label>${esc(field.label)} :${tip}</label><select data-k="${field.key}"${required}><option value=""></option>${options.map(option => `<option ${String(values[field.key]) === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select>`;
      }
      return `<label>${esc(field.label)} :${tip}</label><input data-k="${field.key}" type="${field.type === 'number' ? 'number' : 'text'}"${field.type === 'number' ? ' step="any" min="0"' : ''} value="${esc(values[field.key])}"${required}${field.placeholder ? ` placeholder="${esc(field.placeholder)}"` : ''}>`;
    };

    openDialog(`<div class="t"><span>${existing ? 'Edit' : 'New'} ${esc(cfg.formTitle)}</span><b data-close>✖</b></div>
<div class="c"><h5>${esc(cfg.formTitle)}</h5>${cfg.fields.map(control).join('')}</div>
<div class="f"><button class="btn" type="button" data-save>✔ Save</button><button class="btn c" type="button" data-close>✖ Cancel</button></div>`);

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
      if (name === 'Meter Library' && !/^\d{6,20}$/.test(collected.range.replace(/[\s-]/g, ''))) return toast('Meter number must contain 6-20 digits.', 'bad');

      const row = cfg.toRow(collected);
      const next = rowsOf().slice();
      if (existing) next[index] = row; else next.push(row);
      if (next.filter(item => item[0] === row[0]).length > 1) return toast(`Id ${row[0]} is already used.`, 'bad');

      const button = $('[data-save]');
      button.disabled = true;
      if (await persist(name, next)) {
        closeDialog();
        ui.sel = next.indexOf(row);
        paint();
        toast('Saved.');
      } else {
        button.disabled = false;
        paint();
      }
    };
  }

  $('#rows').addEventListener('click', event => {
    const tr = event.target.closest('tr[data-idx]');
    if (!tr) return;
    ui.sel = Number(tr.dataset.idx);
    paint();
  });
  $('#rows').addEventListener('dblclick', event => {
    const tr = event.target.closest('tr[data-idx]');
    if (tr) openForm(Number(tr.dataset.idx));
  });

  $('#ps').onchange = event => { ui.ps = Number(event.target.value); ui.page = 1; paint(); };
  $('#prev').onclick = () => { ui.page--; paint(); };
  $('#next').onclick = () => { ui.page++; paint(); };

  let searchTimer = null;
  $('#q').addEventListener('input', event => {
    const value = event.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { ui.q = value; ui.page = 1; paint(); }, 180);
  });

  $('.tool').addEventListener('click', async event => {
    const action = event.target.closest('button')?.dataset.act;
    if (!action) return;

    if (action === 'new') return openForm(null);
    if (action === 'edit') {
      if (ui.sel == null) return toast('Select a row first.', 'bad');
      return openForm(ui.sel);
    }
    if (action === 'del') {
      if (ui.sel == null) return toast('Select a row first.', 'bad');
      if (!confirm(`Remove ${rowsOf()[ui.sel][0]} from ${name}?`)) return;
      const next = rowsOf().slice();
      next.splice(ui.sel, 1);
      if (await persist(name, next)) { ui.sel = null; paint(); toast('Removed.'); }
      return;
    }
    if (action === 'clear') {
      if (!rowsOf().length) return toast('This library is already empty.');
      if (!confirm(`Remove all ${rowsOf().length} rows from ${name}?`)) return;
      if (await persist(name, [])) { ui.sel = null; ui.page = 1; paint(); toast('All rows removed.'); }
      return;
    }
    if (action === 'export') {
      const list = filtered().map(({ row }) => cfg.display(row));
      if (!list.length) return toast('Nothing to export.');
      downloadCsv(`${name.toLowerCase().replace(/\s+/g, '-')}-${fileStamp()}.csv`, [cfg.cols, ...list]);
      return;
    }
    if (action === 'import') return $('#csvFile').click();
  });

  $('#csvFile').onchange = async event => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    let table;
    try {
      table = parseCsv(await file.text());
    } catch {
      return toast('Could not read that file.', 'bad');
    }
    if (!table.length) return toast('The file is empty.', 'bad');

    const header = table[0].map(cell => cell.trim().toLowerCase());
    const looksLikeHeader = header.includes(cfg.cols[0].toLowerCase()) || header.includes('id');
    const body = looksLikeHeader ? table.slice(1) : table;

    const next = rowsOf().slice();
    const known = new Set(next.map(row => row[0]));
    let added = 0, skipped = 0, invalid = 0;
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
  };

  paint();
}

/* ------------------------------------------------------------------ vending */

function vendPage() {
  let selected = null;
  const accounts = () => state.libs['Account Library'] || [];
  const find = (lib, key) => (state.libs[lib] || []).find(row => row[0] === key) || [];
  const priceOf = category => (state.libs['Price Library'] || []).find(row => row[1] === category) || [];

  function paint() {
    const body = accounts().map((account, index) => {
      const customer = find('Customer Library', account[1]);
      const meter = find('Meter Library', account[2]);
      const price = priceOf(account[3]);
      const isSelected = selected && selected[0] === account[0];
      return `<tr data-i="${index}" class="${isSelected ? 'sel' : ''}"><td>${esc(account[1])}</td><td>${esc(customer[1])}</td><td>${esc(account[2])}</td><td>${esc(account[4])}</td><td>${esc(meter[2])}</td><td>${esc(account[3])}</td><td>${esc(price[4] || '')}</td><td>${esc(price[3] || 0)}</td></tr>`;
    }).join('');

    $('#view').innerHTML = `<div class="gridw"><table><thead><tr>${['Customer No.', 'User Coder', 'Meter No.', 'Sales Station Id', 'Meter Type', 'Categories', 'Currency', 'Tax (%)'].map(head => `<th>${head}</th>`).join('')}</tr></thead><tbody>${body || '<tr class="empty"><td colspan="8">No customer accounts yet. Create one in the Account Library.</td></tr>'}</tbody></table></div>
<div class="foot"><span class="r">Select a customer row, then choose Money or Unit on the left.</span></div>`;

    $('#view tbody').onclick = event => {
      const tr = event.target.closest('tr[data-i]');
      if (!tr) return;
      selected = accounts()[Number(tr.dataset.i)] || null;
      paint();
    };
  }

  $('#side').onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.v === 'Refresh') return location.reload();
    if (!selected) return toast('Select a customer row first.', 'bad');
    vendDialog(button.dataset.v, selected, paint);
  };

  paint();
}

function vendDialog(mode, account, repaint) {
  const customer = (state.libs['Customer Library'] || []).find(row => row[0] === account[1]) || [];
  const meter = (state.libs['Meter Library'] || []).find(row => row[0] === account[2]) || [];
  const price = (state.libs['Price Library'] || []).find(row => row[1] === account[3]) || [];
  const currency = price[4] || 'USD';
  const rate = Number(price[2]) > 0 ? Number(price[2]) : 0.5;
  const requestId = newId();
  const readOnly = (label, value) => `<label>${esc(label)} :</label><input value="${esc(value)}" readonly tabindex="-1">`;
  const unit = mode === 'Money' ? currency : 'kWh';

  openDialog(`<div class="t"><span>Confirm ${esc(mode)}</span><b data-close>✖</b></div>
<div class="c"><h5>Vending Info By ${esc(mode)}</h5>
<div class="two">
  <div class="col">${readOnly('Customer No.', account[1])}${readOnly('Meter No.', account[2])}${readOnly('Price', `${price[2] || ''} ${currency}/kWh`)}${readOnly('Sales Station Id', account[4])}</div>
  <div class="col">${readOnly('User Coder', customer[1] || '')}${readOnly('Meter Type', meter[2] || '')}
    <label for="amt">${mode === 'Money' ? 'Amount' : 'Units'} :<span class="tip hide">Required</span></label>
    <div class="two"><input id="amt" type="number" min="0.01" step="any" value="${mode === 'Money' ? '5' : (+(5 / rate).toFixed(2))}"><input value="${esc(unit)}" readonly tabindex="-1"></div>
  </div>
</div></div>
<div class="f"><button class="btn" type="button" data-go>✔ Generate</button><button class="btn c" type="button" data-close>✖ Cancel</button></div>`, true);

  $('[data-go]').onclick = async () => {
    const input = $('#amt');
    const value = Number(input.value);
    if (!Number.isFinite(value) || value <= 0) { input.classList.add('bad'); return toast('Enter an amount greater than zero.', 'bad'); }
    const button = $('[data-go]');
    button.disabled = true;
    button.textContent = 'Working…';
    const result = await request('POST', '/api/vend', {
      accountId: account[0],
      mode: mode === 'Money' ? 'money' : 'unit',
      value,
      requestId,
    });
    if (!result || result.error) {
      button.disabled = false;
      button.textContent = '✔ Generate';
      return;
    }
    receiptDialog(result, customer, account, repaint);
  };
}

function receiptDialog(result, customer, account, repaint) {
  const record = result.tx || {};
  const vat = Number(result.vat || 0);
  const net = Number(result.net || 0);
  const amount = Number(result.amount || 0);
  const kwh = Number(result.kwh || 0);
  const lines = [
    ['Date', stamp(result.time)],
    ['User Coder', customer[1] || ''],
    ['Customer No.', account[1]],
    ['Meter No.', account[2]],
    ['Activity', account[3]],
    ['Account No.', account[0]],
    ['Payment', 'Cash'],
    ['Address', customer[2] || ''],
    ['Value', `${kwh.toFixed(2)} kWh`],
    ['VAT', `${vat.toFixed(2)} ${result.currency || ''}`.trim()],
    ['Amount Paid', `${amount.toFixed(2)} ${result.currency || ''}`.trim()],
    ['Net Value', `${net.toFixed(2)} ${result.currency || ''}`.trim()],
  ];

  openDialog(`<div class="t"><span>Selling Card</span><b data-close>✖</b></div>
<div class="c"><div class="rcpt"><h3>Selling Card</h3>
${lines.map(([label, value]) => `<div class="row"><span>${esc(label)}</span><span>${esc(value)}</span></div>`).join('')}
<div class="token">Token : <b>${esc(result.token)}</b></div>
${result.demo ? '<small class="warn">Demo token. Connect a certified STS token engine before selling to real meters.</small>' : ''}
${result.replay ? '<small>This request was already processed - showing the original token.</small>' : ''}
</div></div>
<div class="f"><button class="btn c" type="button" data-print>🖨 Print</button><button class="btn" type="button" data-done>✔ Done</button></div>`);

  $('[data-print]').onclick = () => window.print();
  const done = $('[data-done]');
  if (done) done.onclick = () => { closeDialog(); if (repaint) repaint(); };
}

/* ------------------------------------------------------------------- report */

function reportPage() {
  const ui = { q: '', page: 1, ps: 50 };
  const all = () => state.tx || [];

  const filtered = () => {
    const term = ui.q.trim().toLowerCase();
    if (!term) return all();
    return all().filter(sale => [sale.time, sale.cust, sale.coder, sale.meter, sale.sta, sale.token].join(' ').toLowerCase().includes(term));
  };

  $('#view').innerHTML = `<div class="tool"><button type="button" data-export>⬇️ Export CSV</button></div>
<div class="gridw"><table><thead><tr>${['Time', 'Customer No.', 'User Coder', 'Meter No.', 'Sales Station', 'Amount', 'kWh', 'Token'].map(head => `<th>${head}</th>`).join('')}</tr></thead><tbody id="rows"></tbody></table></div>
<div class="foot"><div class="pager"><button type="button" id="prev" aria-label="Previous page">‹</button><span id="pageno"></span><button type="button" id="next" aria-label="Next page">›</button></div><input id="q" type="search" placeholder="Search sales" aria-label="Search sales"><span class="r" id="count"></span></div>`;

  function paint() {
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / ui.ps));
    ui.page = Math.min(Math.max(ui.page, 1), pages);
    const start = (ui.page - 1) * ui.ps;
    const slice = list.slice(start, start + ui.ps);
    const totalAmount = list.reduce((sum, sale) => sum + num(sale.amount), 0);
    const totalKwh = list.reduce((sum, sale) => sum + num(sale.kwh), 0);

    $('#rows').innerHTML = slice.length
      ? slice.map(sale => `<tr><td>${esc(stamp(sale.time))}</td><td>${esc(sale.cust)}</td><td>${esc(sale.coder)}</td><td>${esc(sale.meter)}</td><td>${esc(sale.sta)}</td><td>${esc(num(sale.amount).toFixed(2))}</td><td>${esc(num(sale.kwh).toFixed(2))}</td><td class="mono">${esc(sale.token)}</td></tr>`).join('')
      : '<tr class="empty"><td colspan="8">No sales yet.</td></tr>';

    $('#pageno').textContent = `${ui.page} / ${pages}`;
    $('#prev').disabled = ui.page <= 1;
    $('#next').disabled = ui.page >= pages;
    $('#count').textContent = `${list.length} sales · ${totalAmount.toFixed(2)} total · ${totalKwh.toFixed(2)} kWh`;
  }

  $('#prev').onclick = () => { ui.page--; paint(); };
  $('#next').onclick = () => { ui.page++; paint(); };
  let timer = null;
  $('#q').addEventListener('input', event => {
    const value = event.target.value;
    clearTimeout(timer);
    timer = setTimeout(() => { ui.q = value; ui.page = 1; paint(); }, 180);
  });
  $('[data-export]').onclick = () => {
    const list = filtered();
    if (!list.length) return toast('Nothing to export.');
    downloadCsv(`sales-${fileStamp()}.csv`, [
      ['Time', 'Customer No.', 'User Coder', 'Meter No.', 'Sales Station', 'Amount', 'VAT', 'Net', 'kWh', 'Currency', 'Token'],
      ...list.map(sale => [stamp(sale.time), sale.cust, sale.coder, sale.meter, sale.sta, num(sale.amount).toFixed(2), num(sale.vat).toFixed(2), num(sale.net).toFixed(2), num(sale.kwh).toFixed(2), sale.cur || '', sale.token]),
    ]);
  };

  paint();
}

/* ----------------------------------------------------------------- password */

function passwordPage() {
  $('#view').innerHTML = `<div class="pw"><h3>Change password</h3>
<label for="old">Old password</label><input id="old" type="password" autocomplete="current-password">
<label for="new">New password (8+ characters)</label><input id="new" type="password" autocomplete="new-password">
<label for="repeat">Repeat new password</label><input id="repeat" type="password" autocomplete="new-password">
<button class="btn big" id="save" type="button">Save</button>
<p class="hint">Changing the password signs out every other device.</p></div>`;

  $('#save').onclick = async () => {
    const oldPassword = $('#old').value;
    const newPassword = $('#new').value;
    if (newPassword.length < 8) return toast('Use at least 8 characters.', 'bad');
    if (newPassword !== $('#repeat').value) return toast('The new passwords do not match.', 'bad');
    const button = $('#save');
    button.disabled = true;
    const result = await request('POST', '/api/password', { oldPassword, newPassword });
    button.disabled = false;
    if (!result || result.error) return;
    if (result.token) { TOKEN = result.token; sessionStorage.setItem(TOKEN_KEY, TOKEN); }
    $('#old').value = $('#new').value = $('#repeat').value = '';
    toast('Password changed.');
  };
}

/* ----------------------------------------------------------------- advanced */

async function advancedPage() {
  const counts = Object.keys(LIBS).map(name => `<li><span>${esc(name)}</span><b>${(state.libs[name] || []).length}</b></li>`).join('');
  $('#view').innerHTML = `<div class="pw wide"><h3>System</h3>
<p>Signed in as <b>${esc(state.user)}</b>${state.company ? ` · ${esc(state.company)}` : ''}</p>
<ul class="stats">${counts}<li><span>Sales (latest 500)</span><b>${(state.tx || []).length}</b></li></ul>
<div id="health" class="hint">Checking service…</div></div>`;

  const health = await request('GET', '/api/health', undefined, { quiet: true, timeout: 8000 });
  if (!health) {
    $('#health').innerHTML = '<span class="badge bad">Service unreachable</span>';
    return;
  }
  $('#health').innerHTML = `Service <b>${health.ok ? 'healthy' : 'degraded'}</b> · database <b>${esc(health.database || '?')}</b> · token engine <b>${esc(health.tokenEngine || '?')}</b>`;
  if (health.tokenEngine === 'demo') {
    $('#health').insertAdjacentHTML('beforeend', '<p class="warn">Tokens are generated in demo mode and will not work in real meters. Replace generateToken() in lib/sts.js with a certified STS engine.</p>');
  }
}

/* -------------------------------------------------------------------- start */

async function start(options) {
  if (!TOKEN) { location.replace('index.html'); return; }
  $('#app').innerHTML = '<div class="loading">Loading…</div>';

  const data = await request('GET', '/api/data', undefined, { quiet: true });
  if (!data || data.error) {
    $('#app').innerHTML = `<div class="loading"><p>${esc((data && data.error) || 'Cannot load data.')}</p><button class="btn" type="button" onclick="location.reload()">Retry</button></div>`;
    return;
  }

  state.libs = data.libs || {};
  state.vers = data.vers || {};
  state.tx = data.tx || [];
  state.user = data.user || '';
  state.company = data.company || '';
  state.demo = !!data.demo;

  shell(options);

  if (options.page === 'library') libPage(options.lib);
  else if (options.page === 'vending') vendPage();
  else if (options.page === 'report') reportPage();
  else if (options.page === 'password') passwordPage();
  else advancedPage();
}

window.STS = { start, login, hasToken: () => !!TOKEN };
})();
