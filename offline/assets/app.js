/* Yomin STS Vending System - shared frontend used by every page.
   Layout follows the reference vending system: icon toolbar on top, navigation
   rail on the left, tab strip, data grid and a pager footer. Icons are inline
   SVG so the app has no font or emoji dependency. */
(() => {
'use strict';

const $ = sel => document.querySelector(sel);
const API = (window.API_BASE || '').replace(/\/+$/, '');
const TOKEN_KEY = 'sts_t';
const PAGE_SIZES = [20, 50, 100, 500, 3000];
const METER_TYPES = ['Energy Meter', 'Water Meter', 'Gas Meter'];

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
  vend: { sel: null, q: '' },
};

/* ------------------------------------------------------------------ icons -- */

const ICONS = {
  topup: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.6" y="5.4" width="20.8" height="13.2" rx="2.2" fill="currentColor"/><rect x="3.6" y="7.4" width="16.8" height="9.2" rx="1.2" fill="#fff" opacity=".26"/><path d="M12 9.1v5.8M9.1 12h5.8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  library: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.2" y="4" width="4.8" height="16" rx="1.1" fill="currentColor"/><rect x="9.6" y="4" width="4.8" height="16" rx="1.1" fill="currentColor" opacity=".74"/><rect x="16" y="4" width="4.8" height="16" rx="1.1" fill="currentColor" opacity=".52"/><path d="M4.6 7.6h2M11 7.6h2M17.4 7.6h2" stroke="#fff" stroke-width="1.3" opacity=".85"/></svg>',
  advanced: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="12.5" rx="1.6" fill="currentColor"/><rect x="4.3" y="5.8" width="15.4" height="8.9" rx=".8" fill="#fff" opacity=".38"/><path d="M12 16.5v2.4" stroke="currentColor" stroke-width="2"/><rect x="7.5" y="19" width="9" height="1.8" rx=".9" fill="currentColor"/></svg>',
  report: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="12.5" width="4.2" height="7.5" rx=".8" fill="currentColor" opacity=".55"/><rect x="9.9" y="8.5" width="4.2" height="11.5" rx=".8" fill="currentColor" opacity=".8"/><rect x="16.8" y="4" width="4.2" height="16" rx=".8" fill="currentColor"/><rect x="3" y="21" width="18" height="1.4" rx=".7" fill="currentColor" opacity=".6"/></svg>',
  password: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8.2" cy="9" r="4.3" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M11.4 12.2l6.4 6.4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M15.6 16.4l1.9-1.9 1.9 1.9 1.6-1.6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  quit: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#fff" opacity=".55"/><path d="M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8" stroke="#b3352b" stroke-width="2.6" stroke-linecap="round"/></svg>',
  meter: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor"/><circle cx="12" cy="12" r="6.4" fill="#fff" opacity=".93"/><path d="M12 12l3.8-3" stroke="#3a3a3a" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="1.5" fill="#3a3a3a"/></svg>',
  price: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12.4V4.6A1.6 1.6 0 014.6 3h7.8c.42 0 .83.17 1.13.47l7 7c.62.62.62 1.63 0 2.25l-7.3 7.3a1.6 1.6 0 01-2.25 0l-7-7A1.6 1.6 0 013 12.4z" fill="currentColor"/><circle cx="8" cy="8" r="2" fill="#fff" opacity=".9"/></svg>',
  customer: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4.1" fill="currentColor"/><path d="M4 20.5c0-4.2 3.6-6.6 8-6.6s8 2.4 8 6.6z" fill="currentColor" opacity=".88"/><circle cx="10.5" cy="7" r="1.2" fill="#fff" opacity=".5"/></svg>',
  district: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="8" height="12" fill="currentColor" opacity=".72"/><rect x="13" y="4" width="8" height="17" fill="currentColor"/><path d="M5.2 11.5h1.4M5.2 14.5h1.4M5.2 17.5h1.4M15.2 7h1.4M15.2 10h1.4M15.2 13h1.4M15.2 16h1.4" stroke="#fff" stroke-width="1.3" opacity=".85"/></svg>',
  station: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.4L4.8 4h14.4L21 8.4z" fill="currentColor"/><rect x="4.4" y="8.4" width="15.2" height="12" rx="1" fill="currentColor" opacity=".85"/><rect x="8.6" y="13" width="6.8" height="7.4" fill="#fff" opacity=".88"/></svg>',
  account: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2" fill="currentColor"/><rect x="2.5" y="8" width="19" height="3" fill="#fff" opacity=".75"/><rect x="5" y="14" width="6" height="2" rx="1" fill="#fff" opacity=".85"/></svg>',
  money: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2" fill="currentColor"/><circle cx="12" cy="12" r="2.7" fill="#fff" opacity=".85"/><rect x="4.8" y="10.6" width="3" height="2.8" rx=".7" fill="#fff" opacity=".6"/><rect x="16.2" y="10.6" width="3" height="2.8" rx=".7" fill="#fff" opacity=".6"/></svg>',
  unit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.4 2L5 13.4h5.2L9 22l8.6-11.6h-5.3z" fill="currentColor"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 11-2.4-5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M19.8 5.2v5.4h-5.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  add: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M12 7.6v8.8M7.6 12h8.8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.6L15.4 5.2l3.4 3.4L7.4 20H4z" fill="currentColor"/><path d="M14 6.6l3.4 3.4" stroke="#fff" stroke-width="1.5"/></svg>',
  remove: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#b3352b"/><path d="M7.6 12h8.8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
  clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.6 7.2h12.8l-1 13H6.6z" fill="currentColor" opacity=".9"/><rect x="4" y="4.4" width="16" height="2" rx="1" fill="currentColor"/><path d="M9.6 10v6.6M14.4 10v6.6" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>',
  export: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4v9.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M8 9.4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 15.6V19.5h15v-3.9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  import: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 13.4V3.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M8 7.6l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 15.6V19.5h15v-3.9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  print: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="3" width="11" height="5" rx="1" fill="currentColor" opacity=".85"/><rect x="3" y="8" width="18" height="8" rx="1.4" fill="currentColor"/><rect x="6.5" y="14" width="11" height="7" rx="1" fill="#fff" stroke="currentColor" stroke-width="1.4"/></svg>',
  guide: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.6h6.4c.9 0 1.6.7 1.6 1.6v13.4c0-.9-.7-1.6-1.6-1.6H4z" fill="currentColor"/><path d="M20 4.6h-6.4c-.9 0-1.6.7-1.6 1.6v13.4c0-.9.7-1.6 1.6-1.6H20z" fill="currentColor" opacity=".72"/></svg>',
  remote: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="17.4" r="2.6" fill="currentColor"/><path d="M12 14.8V5.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7.6 8.4a6.4 6.4 0 018.8 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4.6 5.4a10.6 10.6 0 0114.8 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  management: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2 1.2 2.3-.4 1 2.1 2 1.2-.7 2.2.7 2.2-2 1.2-1 2.1-2.3-.4-2 1.2-2-1.2-2.3.4-1-2.1-2-1.2.7-2.2-.7-2.2 2-1.2 1-2.1 2.3.4z" fill="currentColor"/><circle cx="12" cy="10.2" r="2.6" fill="#fff" opacity=".9"/></svg>',
};

const icon = (name, cls) => `<i class="ic${cls ? ' ' + cls : ''}">${ICONS[name] || ''}</i>`;

/* ---------------------------------------------------------------- helpers -- */

const esc = value => String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const stamp = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || '') : date.toLocaleString();
};
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `r${Date.now()}${Math.random().toString(16).slice(2)}`);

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

/** Creates an account and signs it in. Returns '' on success, or an error message. */
async function register(company, username, password) {
  const data = await request('POST', '/api/register', { company, username, password }, { quiet: true });
  if (!data || data.error) return (data && data.error) || 'Registration failed.';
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
    icon: 'meter', href: 'meters.html', cols: ['Id', 'Type'], formTitle: 'Meter',
    fields: [
      { key: 'range', label: 'Meter Number', type: 'text', required: true, placeholder: 'e.g. 58100096823' },
      { key: 'type', label: 'Type', type: 'select', required: true, options: METER_TYPES },
    ],
    toForm: row => ({ range: row[0], type: row[2] || METER_TYPES[0] }),
    toRow: values => [values.range.trim(), values.range.trim(), values.type],
    display: row => [row[0], row[2]],
    fromCsv: cells => [cells[0] || '', cells[0] || '', cells[1] || ''],
  },
  'Price Library': {
    icon: 'price', href: 'prices.html', cols: ['Id', 'Categories', 'Price', 'VAT', 'Currency'], formTitle: 'Price',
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
    icon: 'customer', href: 'customers.html', cols: ['Id', 'Name', 'Address', 'Phone', 'Email'], formTitle: 'Customer',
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
    icon: 'district', href: 'districts.html', cols: ['Id', 'District'], formTitle: 'District',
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
    icon: 'station', href: 'stations.html', cols: ['Id', 'Sales Station', 'District'], formTitle: 'Sales Station',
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
    icon: 'account', href: 'accounts.html', cols: ['Account Id', 'Customer No.', 'Meter No.', 'Price Categories', 'Sales Station Id'], formTitle: 'Account',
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

const NAV = [
  { key: 'topup', label: 'Top-up Center', icon: 'topup', href: 'topup.html' },
  { key: 'library', label: 'Library Center', icon: 'library', href: 'meters.html' },
  { key: 'advanced', label: 'Advanced Center', icon: 'advanced', href: 'advanced.html' },
  { key: 'remote', label: 'Remote Center', icon: 'remote', href: 'remote.html' },
  { key: 'report', label: 'Report Center', icon: 'report', href: 'reports.html' },
  { key: 'management', label: 'Management Center', icon: 'management', href: 'management.html' },
];

const SECTION_TITLE = {
  topup: 'Top-up Center',
  library: 'Library Center',
  advanced: 'Advanced Center',
  remote: 'Remote Center',
  report: 'Report Center',
  management: 'Management Center',
};

/* Left rail contents, one list per centre - same items and order as the reference. */
const RAILS = {
  topup: [
    { view: 'money', label: 'Money', icon: 'money' },
    { view: 'unit', label: 'Unit', icon: 'unit' },
    { view: 'refresh', label: 'Refresh', icon: 'refresh' },
  ],
  advanced: [
    { view: 'clear-credit', label: 'Clear Credit', icon: 'clear' },
    { view: 'clear-tamper', label: 'Clear Tamper', icon: 'remove' },
    { view: 'credit-record', label: 'Clear Credit Record', icon: 'report' },
    { view: 'tamper-record', label: 'Clear Tamper Record', icon: 'report' },
    { view: 'login-history', label: 'Login History', icon: 'advanced' },
  ],
  remote: [
    { view: 'reading', label: 'Remote Reading', icon: 'meter' },
    { view: 'concentrator', label: 'Remote Concentrator', icon: 'station' },
    { view: 'meter', label: 'Remote Meter', icon: 'meter' },
    { view: 'organization', label: 'Remote Organization', icon: 'district' },
    { view: 'control', label: 'Remote Control', icon: 'refresh' },
  ],
  report: [
    { view: 'receipt', label: 'Receipt Report', icon: 'report' },
    { view: 'monthly', label: 'Monthly Summery Report', icon: 'report' },
    { view: 'payment', label: 'Customers Payment Report', icon: 'money' },
    { view: 'transaction', label: 'Transaction Number Report', icon: 'report' },
    { view: 'district', label: 'District Sales Report', icon: 'district' },
    { view: 'nonvending', label: 'Non VendingMeter Report', icon: 'meter' },
  ],
  management: [
    { view: 'password', label: 'Login Password Change', icon: 'password' },
    { view: 'role', label: 'Role Management', icon: 'customer' },
    { view: 'user', label: 'User Management', icon: 'customer' },
    { view: 'version', label: 'Software Verion', icon: 'advanced' },
  ],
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
  document.body.classList.remove('drawer');

  const navLink = item => `<a href="${item.href}" class="${item.key === active ? 'on' : ''}">${icon(item.icon)}<span>${item.label}</span></a>`;
  const root = $('#app');

  root.innerHTML = `
<header>
  <button class="burger" type="button" data-drawer aria-label="Menu">${icon('menu')}</button>
  <div class="logo"><img src="logo-icon.png" alt="Yomin"><b>YOMIN</b></div>
  <nav id="tops">${NAV.map(navLink).join('')}<a href="#" class="quit" data-quit>${icon('quit')}<span>Quit</span></a></nav>
  <div id="who"><span class="who-name">Welcome, ${esc(state.user)}${state.company ? ` (${esc(state.company)})` : ''}</span><a href="#" class="logout" data-quit>Logout</a></div>
</header>
<div class="body">
  <aside id="rail">${railFor(route)}</aside>
  <div class="scrim" data-scrim></div>
  <main>
    <div class="tabs"><span class="tab" id="tabTitle">${icon('library', 'sm')}<span>${esc(route.title || SECTION_TITLE[route.page] || '')}</span><b data-tabclose aria-label="Close tab">✕</b></span><em id="tabMeta"></em></div>
    <div id="view"></div>
  </main>
</div>
<div id="ov"></div>`;

  $('[data-drawer]')?.addEventListener('click', () => document.body.classList.toggle('drawer'));
  $('[data-scrim]')?.addEventListener('click', () => document.body.classList.remove('drawer'));

  document.querySelectorAll('[data-quit]').forEach(node => node.addEventListener('click', event => {
    event.preventDefault();
    logout();
  }));

  document.querySelectorAll('[data-tabclose]').forEach(node => node.addEventListener('click', () => {
    location.href = 'topup.html';
  }));
}

function railFor(route) {
  const libs = Object.keys(LIBS).map(name => {
    const cfg = LIBS[name];
    return `<a href="${cfg.href}" class="${route.lib === name ? 'on' : ''}">${icon(cfg.icon)}<span>${name.replace(' Library', '')}</span></a>`;
  }).join('');

  let items = '';
  if (route.page === 'library') {
    items = libs;
  } else if (route.page === 'topup') {
    items = `<button type="button" data-v="Money">${icon('money')}<span>Money</span></button>
<button type="button" data-v="Unit">${icon('unit')}<span>Unit</span></button>
<button type="button" data-v="Refresh">${icon('refresh')}<span>Refresh</span></button>`;
  } else {
    const centre = NAV.find(entry => entry.key === route.page);
    const rail = RAILS[route.page] || [];
    const active = route.view || (rail[0] && rail[0].view);
    items = rail.map(item => `<a href="${centre ? centre.href : '#'}?view=${encodeURIComponent(item.view)}" class="${active === item.view ? 'on' : ''}">${icon(item.icon)}<span>${item.label}</span></a>`).join('');
  }

  return `<h4>MAIN NAVIGATION</h4><div class="grp">${esc(SECTION_TITLE[route.page] || route.title || '')}</div>${items}`;
}

/* -------------------------------------------------------------------- dialog */

let dialogKeyHandler = null;

function closeDialog() {
  const host = $('#ov');
  if (host) host.innerHTML = '';
  if (dialogKeyHandler) {
    document.removeEventListener('keydown', dialogKeyHandler);
    dialogKeyHandler = null;
  }
}

function openDialog(title, body, footer, wide) {
  closeDialog();
  const host = $('#ov');
  host.innerHTML = `<div class="ov"><div class="dlg${wide ? ' w' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
  <div class="t"><span>${esc(title)}</span><b data-close aria-label="Close">${icon('close')}</b></div>
  <div class="c">${body}</div>
  <div class="f">${footer || '<button class="btn alt" type="button" data-close>Close</button>'}</div>
</div></div>`;

  const overlay = host.querySelector('.ov');
  overlay.addEventListener('mousedown', event => { if (event.target === overlay) closeDialog(); });
  overlay.addEventListener('click', event => { if (event.target.closest('[data-close]')) closeDialog(); });
  dialogKeyHandler = event => { if (event.key === 'Escape') closeDialog(); };
  document.addEventListener('keydown', dialogKeyHandler);

  const first = overlay.querySelector('input:not([readonly]), select');
  if (first) first.focus();
}

/* ------------------------------------------------------------ library pages */

async function persist(name, rows) {
  const data = await request('PUT', '/api/lib', { name, rows, ver: state.vers[name] });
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

const isPhone = () => window.matchMedia('(max-width: 860px)').matches;

/** Bottom-sheet style menu used on phones, in the same beige dialog shell. */
function actionSheet(title, actions) {
  openDialog(title, `<div class="sheet">${actions.map(action => `<button type="button" class="sheet-row${action.danger ? ' danger' : ''}" data-choice="${action.key}">${icon(action.icon, 'sm')}<span>${esc(action.label)}</span></button>`).join('')}</div>`,
    '<button class="btn alt" type="button" data-close>Cancel</button>');
  document.querySelectorAll('#ov [data-choice]').forEach(button => {
    button.onclick = () => {
      const key = button.dataset.choice;
      closeDialog();
      const action = actions.find(item => item.key === key);
      if (action && action.run) action.run();
    };
  });
}

function footMarkup(searchPlaceholder, withPager) {
  return `<div class="foot">
  <select id="ps" aria-label="Rows per page">${PAGE_SIZES.map(size => `<option value="${size}">${size}</option>`).join('')}</select>
  ${withPager ? '<div class="pager"><button type="button" id="prev" aria-label="Previous page">‹</button><span id="pageno"></span><button type="button" id="next" aria-label="Next page">›</button></div>' : ''}
  <input id="q" type="search" placeholder="Please input the key word to search" aria-label="Search">
  <span class="count r" id="count"></span>
</div>`;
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

  $('#view').innerHTML = `<div class="tool">
  <button type="button" data-act="new">${icon('add', 'sm')} New</button>
  <button type="button" data-act="edit">${icon('edit', 'sm')} Edit</button>
  <button type="button" class="danger" data-act="del">${icon('remove', 'sm')} Remove</button>
  <button type="button" class="danger" data-act="clear">${icon('clear', 'sm')} RemoveAll</button>
  <button type="button" data-act="export">${icon('export', 'sm')} Export to Excel</button>
  <button type="button" data-act="import">${icon('import', 'sm')} Import to Excel</button>
  <span class="sep"></span>
</div>
<div class="gridw">
  <table>
    <thead><tr>${cfg.cols.map(col => `<th>${esc(col)}</th>`).join('')}</tr></thead>
    <tbody id="rows"></tbody>
  </table>
</div>
<div class="cards" id="cards"></div>
${footMarkup(`Search ${name.replace(' Library', '').toLowerCase()}`, true)}
<input type="file" id="csvFile" accept=".csv,text/csv" hidden>
<div class="actionbar">
  <button type="button" class="primary" data-act="new">${icon('add', 'sm')} New</button>
  <button type="button" data-act="more">${icon('menu', 'sm')} More</button>
</div>`;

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
        const cells = cfg.display(row);
        const side = cells.slice(1).filter(Boolean).join('  ·  ');
        return `<div class="row-card${ui.lib.sel === idx ? ' sel' : ''}" data-idx="${idx}">
          <div class="rc-main"><b>${esc(cells[0])}</b><small>${esc(side || '—')}</small></div>
          <div class="rc-chev">›</div>
        </div>`;
      }).join('')
      : `<div class="empty-state">${ui.lib.q ? 'No matches for this search.' : 'No records yet. Tap New to add the first one.'}</div>`;

    $('#ps').value = String(ui.lib.ps);
    $('#pageno').textContent = list.length ? `Page ${ui.lib.page} of ${pages}` : 'Page 0 of 0';
    $('#prev').disabled = ui.lib.page <= 1;
    $('#next').disabled = ui.lib.page >= pages;
    $('#count').textContent = `Displaying ${list.length ? start + 1 : 0} to ${list.length ? Math.min(start + ui.lib.ps, list.length) : 0} of ${list.length} items`;
    const meta = $('#tabMeta');
    if (meta) meta.textContent = `${rows().length} records`;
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
        return `<label>${esc(field.label)} :</label><select data-k="${field.key}">${field.options.map(option => `<option ${String(values[field.key]) === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select>`;
      }
      if (field.type === 'ref') {
        const options = [...new Set((state.libs[field.ref.lib] || []).map(row => row[field.ref.index]).filter(Boolean))];
        if (!options.length) return `<label>${esc(field.label)} :</label><p class="hint bad">Add records to ${esc(field.ref.lib)} first.</p>`;
        return `<label>${esc(field.label)} :</label><select data-k="${field.key}"><option value=""></option>${options.map(option => `<option ${String(values[field.key]) === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select>`;
      }
      return `<label>${esc(field.label)} :</label><input data-k="${field.key}" type="${field.type === 'number' ? 'number' : 'text'}"${field.type === 'number' ? ' step="any" min="0" inputmode="decimal"' : ''} value="${esc(values[field.key])}"${field.placeholder ? ` placeholder="${esc(field.placeholder)}"` : ''}>`;
    };

    openDialog(`${existing ? 'Edit' : 'New'} ${cfg.formTitle}`, `<h5>${esc(cfg.formTitle)} Info</h5>${cfg.fields.map(control).join('')}`,
      `<button class="btn alt" type="button" data-close>Cancel</button><button class="btn" type="button" data-save>Save</button>`);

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

  const rowMenu = () => actionSheet('Record', [
    { key: 'edit', icon: 'edit', label: 'Edit this record', run: () => openForm(ui.lib.sel) },
    { key: 'del', icon: 'remove', label: 'Remove this record', danger: true, run: removeSelected },
  ]);

  function runAction(action) {
    if (action === 'new') return openForm(null);
    if (action === 'edit') {
      if (ui.lib.sel == null) return toast('Select a record first.', 'bad');
      return openForm(ui.lib.sel);
    }
    if (action === 'del') return removeSelected();
    if (action === 'clear') return removeAll();
    if (action === 'export') return exportCsv();
    if (action === 'import') return $('#csvFile').click();
    if (action === 'more') return actionSheet('Library actions', [
      { key: 'edit', icon: 'edit', label: 'Edit selected', run: () => runAction('edit') },
      { key: 'del', icon: 'remove', label: 'Remove selected', danger: true, run: removeSelected },
      { key: 'export', icon: 'export', label: 'Export CSV', run: exportCsv },
      { key: 'import', icon: 'import', label: 'Import CSV', run: () => $('#csvFile').click() },
      { key: 'clear', icon: 'clear', label: 'Remove all rows', danger: true, run: removeAll },
    ]);
  }

  $('#view').addEventListener('click', event => {
    const action = event.target.closest('[data-act]');
    if (action) return runAction(action.dataset.act);
    const row = event.target.closest('tr[data-idx]');
    if (row) {
      ui.lib.sel = Number(row.dataset.idx);
      paint();
      return;
    }
    const card = event.target.closest('.row-card[data-idx]');
    if (card) {
      ui.lib.sel = Number(card.dataset.idx);
      paint();
      if (isPhone()) rowMenu();
    }
  });
  $('#view').addEventListener('dblclick', event => {
    const row = event.target.closest('tr[data-idx]');
    if (row) openForm(Number(row.dataset.idx));
  });

  $('#ps').onchange = event => { ui.lib.ps = Number(event.target.value); ui.lib.page = 1; paint(); };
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

function vendPage() {
  const accountRows = () => state.libs['Account Library'] || [];
  const find = (lib, key) => (state.libs[lib] || []).find(row => row[0] === key) || [];
  const priceOf = category => (state.libs['Price Library'] || []).find(row => row[1] === category) || [];

  const info = account => {
    const customer = find('Customer Library', account[1]);
    const meter = find('Meter Library', account[2]);
    const price = priceOf(account[3]);
    return { customer, meter, price, name: customer[1] || account[1], currency: price[4] || 'USD', rate: Number(price[2]) > 0 ? Number(price[2]) : 0.5, vat: Number(price[3]) || 0 };
  };

  $('#view').innerHTML = `<div class="tool">
  <button type="button" data-v="Money">${icon('money', 'sm')} Sell by Amount</button>
  <button type="button" data-v="Unit">${icon('unit', 'sm')} Sell by Units</button>
  <button type="button" data-v="Refresh">${icon('refresh', 'sm')} Refresh</button>
  <span class="sep"></span>
</div>
<div class="gridw">
  <table>
    <thead><tr>${['Customer No.', 'User Coder', 'Meter No.', 'Sales Station', 'Meter Type', 'Categories', 'Currency', 'Tax (%)'].map(head => `<th>${head}</th>`).join('')}</tr></thead>
    <tbody id="rows"></tbody>
  </table>
</div>
<div class="cards" id="cards"></div>
${footMarkup('Search customer, meter or station', true)}
<div class="actionbar">
  <button type="button" class="primary" data-v="Money">${icon('money', 'sm')} Sell Amount</button>
  <button type="button" data-v="Unit">${icon('unit', 'sm')} Sell Units</button>
  <button type="button" class="icon-only" data-v="Refresh" aria-label="Refresh">${icon('refresh', 'sm')}</button>
</div>`;

  function paint() {
    const search = ui.vend.q.trim().toLowerCase();
    const list = accountRows().map((row, idx) => ({ row, idx })).filter(({ row }) => {
      if (!search) return true;
      const detail = info(row);
      return [row[1], detail.name, row[2], row[4], row[3]].join(' ').toLowerCase().includes(search);
    });

    $('#rows').innerHTML = list.length
      ? list.map(({ row, idx }) => {
        const detail = info(row);
        return `<tr data-idx="${idx}" class="${ui.vend.sel === idx ? 'sel' : ''}"><td>${esc(row[1])}</td><td>${esc(detail.name)}</td><td>${esc(row[2])}</td><td>${esc(row[4])}</td><td>${esc(detail.meter[2])}</td><td>${esc(row[3])}</td><td>${esc(detail.currency)}</td><td>${esc(detail.vat)}</td></tr>`;
      }).join('')
      : `<tr class="empty"><td colspan="8">${accountRows().length ? 'No matches for this search.' : 'No customer accounts yet. Create one in the Account Library.'}</td></tr>`;

    $('#cards').innerHTML = list.length
      ? list.map(({ row, idx }) => {
        const detail = info(row);
        return `<div class="row-card${ui.vend.sel === idx ? ' sel' : ''}" data-idx="${idx}">
          <div class="rc-main">
            <b>${esc(detail.name)}</b>
            <small>${esc(row[1])}  ·  Meter ${esc(row[2])}</small>
            <small>${esc(row[4])}  ·  ${esc(row[3])}  ·  ${esc(detail.currency)} ${esc(detail.rate)}/kWh</small>
          </div>
          <div class="rc-chev">›</div>
        </div>`;
      }).join('')
      : `<div class="empty-state">${accountRows().length ? 'No matches for this search.' : 'No customer accounts yet. Create one in the Account Library.'}</div>`;

    $('#count').textContent = `${list.length} account${list.length === 1 ? '' : 's'}`;
    const meta = $('#tabMeta');
    if (meta) meta.textContent = `${accountRows().length} accounts`;
  }

  const current = () => (ui.vend.sel == null ? null : accountRows()[ui.vend.sel] || null);

  function sell(mode) {
    const account = current();
    if (!account) return toast('Select a customer account first.', 'bad');
    vendDialog(mode, account, paint);
  }

  const handle = mode => {
    if (document.body.classList.contains('drawer')) document.body.classList.remove('drawer');
    sell(mode);
  };

  const sellSheet = () => actionSheet('Sell credit', [
    { key: 'Money', icon: 'money', label: 'Sell by amount', run: () => sell('Money') },
    { key: 'Unit', icon: 'unit', label: 'Sell by units', run: () => sell('Unit') },
  ]);

  $('#view').addEventListener('click', event => {
    const action = event.target.closest('[data-v]');
    if (action) return action.dataset.v === 'Refresh' ? location.reload() : handle(action.dataset.v);
    const row = event.target.closest('tr[data-idx]');
    if (row) {
      ui.vend.sel = Number(row.dataset.idx);
      paint();
      return;
    }
    const card = event.target.closest('.row-card[data-idx]');
    if (card) {
      ui.vend.sel = Number(card.dataset.idx);
      paint();
      if (isPhone()) sellSheet();
    }
  });
  $('#view').addEventListener('dblclick', event => {
    if (event.target.closest('tr[data-idx]')) sell('Money');
  });

  $('#rail')?.addEventListener('click', event => {
    const action = event.target.closest('[data-v]');
    if (!action) return;
    if (action.dataset.v === 'Refresh') return location.reload();
    handle(action.dataset.v);
  });

  let timer = null;
  $('#q').addEventListener('input', event => {
    const value = event.target.value;
    clearTimeout(timer);
    timer = setTimeout(() => { ui.vend.q = value; paint(); }, 160);
  });

  if ($('#ps')) $('#ps').style.display = 'none';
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
  const readOnly = (label, value) => `<label>${esc(label)} :</label><input value="${esc(value)}" readonly tabindex="-1">`;

  openDialog(`Vending Info By ${isMoney ? 'Money' : 'Units'}`, `<h5>Vending Info By ${isMoney ? 'Money' : 'Units'}</h5>
<div class="two">
  <div>${readOnly('Customer No.', account[1])}${readOnly('Customer', customer[1] || '')}${readOnly('Meter No.', account[2])}${readOnly('Meter Type', meter[2] || '')}</div>
  <div>${readOnly('Sales Station', account[4])}${readOnly('Price', `${price[2] || ''} ${currency}/kWh`)}${readOnly('VAT', `${price[3] || 0} %`)}
    <label>${isMoney ? `Amount (${currency})` : 'Units (kWh)'} :</label>
    <div class="two"><input id="amt" type="number" min="0.01" step="any" inputmode="decimal" value="${isMoney ? '5' : (5 / rate).toFixed(2)}"><input value="${esc(isMoney ? currency : 'kWh')}" readonly tabindex="-1"></div>
  </div>
</div>
<p class="hint" id="preview"></p>`,
  `<button class="btn alt" type="button" data-close>Cancel</button><button class="btn" type="button" data-go>Generate</button>`, true);

  const input = $('#amt');
  const preview = $('#preview');
  const update = () => {
    const value = Number(input.value);
    if (!Number.isFinite(value) || value <= 0) { preview.textContent = ''; return; }
    const kwh = isMoney ? value / rate : value;
    const amount = isMoney ? value : value * rate;
    preview.textContent = `About ${kwh.toFixed(2)} kWh for ${amount.toFixed(2)} ${currency}.`;
  };
  input.addEventListener('input', update);
  update();
  input.focus();

  $('[data-go]').onclick = async () => {
    const value = Number(input.value);
    if (!Number.isFinite(value) || value <= 0) { input.classList.add('bad'); return toast('Enter an amount greater than zero.', 'bad'); }
    const button = $('[data-go]');
    button.disabled = true;
    button.textContent = 'Working…';
    const result = await request('POST', '/api/vend', { accountId: account[0], mode: isMoney ? 'money' : 'unit', value, requestId });
    if (!result || result.error) {
      button.disabled = false;
      button.textContent = 'Generate';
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
    ['User Coder', customer[1] || account[1]],
    ['Customer No.', account[1]],
    ['Meter No.', account[2]],
    ['Categories', account[3]],
    ['Sales Station', account[4]],
    ['Units', `${kwh.toFixed(2)} kWh`],
    ['VAT', `${vat.toFixed(2)} ${currency}`.trim()],
    ['Amount Paid', `${amount.toFixed(2)} ${currency}`.trim()],
    ['Net Value', `${net.toFixed(2)} ${currency}`.trim()],
  ];

  openDialog('Selling Card', `<div class="rcpt">
  <h3>Selling Card</h3>
  ${lines.map(([label, value]) => `<div class="row"><span>${esc(label)}</span><span>${esc(value)}</span></div>`).join('')}
  <div class="token"><small>Token</small><b>${esc(result.token)}</b></div>
  ${result.demo ? '<p class="note">Demo token. It will not work in a real meter until a certified STS token engine is connected.</p>' : ''}
  ${result.replay ? '<p class="note">This request was already processed, the original token is shown.</p>' : ''}
</div>`,
  `<button class="btn alt" type="button" data-print>${icon('print', 'sm')} Print</button><button class="btn" type="button" data-done>Done</button>`);

  $('[data-print]').onclick = () => window.print();
  $('[data-done]').onclick = () => { closeDialog(); if (repaint) repaint(); };
}

/* ------------------------------------------------------------------- report */

function salesReportPage() {
  const all = () => state.tx || [];
  ui.report = { page: 1, ps: ui.report.ps || 50, q: '' };

  const filtered = () => {
    const term = ui.report.q.trim().toLowerCase();
    if (!term) return all();
    return all().filter(sale => [sale.time, sale.cust, sale.coder, sale.meter, sale.sta, sale.token].join(' ').toLowerCase().includes(term));
  };

  $('#view').innerHTML = `<div class="tool">
  <button type="button" data-export>${icon('export', 'sm')} Export to Excel</button>
  <span class="sep"></span>
</div>
<div class="gridw">
  <table>
    <thead><tr>${['Time', 'User Coder', 'Customer No.', 'Meter No.', 'Sales Station', 'Amount', 'Units', 'Token'].map(head => `<th>${head}</th>`).join('')}</tr></thead>
    <tbody id="rows"></tbody>
  </table>
</div>
<div class="cards" id="cards"></div>
${footMarkup('Search customer, meter or token', true)}
<div class="actionbar">
  <button type="button" class="primary" data-export>${icon('export', 'sm')} Export to Excel</button>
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
      ? slice.map(sale => `<tr><td>${esc(stamp(sale.time))}</td><td>${esc(sale.coder || '')}</td><td>${esc(sale.cust)}</td><td>${esc(sale.meter)}</td><td>${esc(sale.sta)}</td><td>${esc(num(sale.amount).toFixed(2))} ${esc(sale.cur || '')}</td><td>${esc(num(sale.kwh).toFixed(2))}</td><td class="mono">${esc(sale.token)}</td></tr>`).join('')
      : '<tr class="empty"><td colspan="8">No sales yet.</td></tr>';

    $('#cards').innerHTML = slice.length
      ? slice.map(sale => `<div class="row-card">
          <div class="rc-main">
            <b>${esc(sale.coder || sale.cust)}</b>
            <small>Meter ${esc(sale.meter)}  ·  ${esc(stamp(sale.time))}</small>
            <small class="mono">${esc(sale.token)}</small>
          </div>
          <div class="rc-side"><b>${esc(num(sale.amount).toFixed(2))}</b><small>${esc(num(sale.kwh).toFixed(2))} kWh</small></div>
        </div>`).join('')
      : '<div class="empty-state">No sales yet.</div>';

    $('#ps').value = String(ui.report.ps);
    $('#pageno').textContent = list.length ? `Page ${ui.report.page} of ${pages}` : 'Page 0 of 0';
    $('#prev').disabled = ui.report.page <= 1;
    $('#next').disabled = ui.report.page >= pages;
    $('#count').textContent = `${list.length} sales, ${totalAmount.toFixed(2)} total, ${totalKwh.toFixed(2)} kWh`;
  }

  $('#prev').onclick = () => { ui.report.page--; paint(); };
  $('#next').onclick = () => { ui.report.page++; paint(); };
  $('#ps').onchange = event => { ui.report.ps = Number(event.target.value); ui.report.page = 1; paint(); };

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
      ['Time', 'User Coder', 'Customer No.', 'Meter No.', 'Sales Station', 'Amount', 'VAT', 'Net', 'kWh', 'Currency', 'Token'],
      ...list.map(sale => [stamp(sale.time), sale.coder, sale.cust, sale.meter, sale.sta, num(sale.amount).toFixed(2), num(sale.vat).toFixed(2), num(sale.net).toFixed(2), num(sale.kwh).toFixed(2), sale.cur || '', sale.token]),
    ]);
  };

  paint();
}

/* ----------------------------------------------------------------- password */

function passwordPage() {
  $('#view').innerHTML = `<div class="pane"><div class="pw">
  <h3>Change Password</h3>
  <label>Old Password</label><input id="old" type="password" autocomplete="current-password">
  <label>New Password (8+ characters)</label><input id="new" type="password" autocomplete="new-password">
  <label>Repeat New Password</label><input id="repeat" type="password" autocomplete="new-password">
  <button class="btn big" id="save" type="button">Save</button>
  <p class="hint">Changing the password signs out every other device.</p>
</div></div>`;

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
    button.textContent = 'Save';
    if (!result || result.error) return;
    if (result.token) { TOKEN = result.token; sessionStorage.setItem(TOKEN_KEY, TOKEN); }
    $('#old').value = $('#new').value = $('#repeat').value = '';
    toast('Password changed.');
  };
}

/* ----------------------------------------------------------------- advanced */

async function systemPage() {
  const counts = Object.keys(LIBS).map(name => `<div class="stat"><span>${esc(name.replace(' Library', ''))}</span><b>${(state.libs[name] || []).length}</b></div>`).join('');

  $('#view').innerHTML = `<div class="pane">
  <div class="stats">${counts}<div class="stat"><span>Sales (latest 500)</span><b>${(state.tx || []).length}</b></div></div>
  <h5 style="margin:0 0 8px;font-size:12px;text-transform:uppercase;color:#6b6250">Service</h5>
  <div class="stat" id="health" style="max-width:420px"><span>Status</span><b>Checking…</b></div>
</div>`;

  const health = await request('GET', '/api/health', undefined, { quiet: true, timeout: 8000 });
  const host = $('#health');
  if (!host) return;
  if (!health) {
    host.innerHTML = '<span>Status</span><b>Unreachable</b>';
    return;
  }
  const demo = health.tokenEngine === 'demo';
  host.innerHTML = `<span>Service status</span><b>${health.ok ? 'Healthy' : 'Degraded'}</b>
    <p class="hint">Database ${esc(health.database || '?')} · token engine ${esc(health.tokenEngine || '?')}</p>
    ${demo ? '<p class="warn">Demo tokens are active. They will not work in real meters until lib/sts.js is connected to a certified STS token engine.</p>' : ''}`;
}

/* -------------------------------------------------------------------- guide */

function guidePage() {
  const steps = [
    ['Sign In', 'Open the site and sign in with your company name, user name and password.', 'The company name is not case sensitive.'],
    ['Register A Meter', 'Library Center → Meter Library → New. Enter the meter number exactly as printed on the meter and choose its type: energy, water or gas.', 'Meter numbers are 6-20 digits.'],
    ['Register A Customer', 'Library Center → Customer Library → New. Name is required, address, phone and e-mail are optional.', 'One customer can own several meters.'],
    ['Set A Price', 'Library Center → Price Library → New. Enter the price per kWh, the VAT percentage and the currency.', 'Prices are VAT inclusive: the customer pays the amount and VAT is shown as the included portion.'],
    ['Create A Sales Station', 'Optional. Library Center → District Library, then Sales Station Library, to record where the sale happened.', 'Useful for per-station reporting.'],
    ['Open An Account', 'Library Center → Account Library → New. Link the customer, the meter, the price category and the sales station.', 'Vending only works for accounts that exist here.'],
    ['Sell Credit', 'Top-up Center, select the customer, then Sell by Amount or Sell by Units. Enter the value and press Generate.', 'Each sale creates a 20 digit token and a selling card.'],
    ['Hand Over The Token', 'Print the selling card or read the token to the customer. The customer types the 20 digits on the meter keypad to load the credit.', 'The token is meant for that meter only.'],
  ];

  $('#view').innerHTML = `<div class="pane"><div class="prose">
  <p>Yomin STS is a prepaid vending back office for electricity, water and gas meters. You keep meters, customers, prices and sales stations in one place, then sell credit and issue a token that the customer types into the meter.</p>

  <h2>Daily Workflow</h2>
  <ol class="steps">
    ${steps.map(([title, body, note]) => `<li><h3>${esc(title)}</h3><p>${esc(body)}</p>${note ? `<p class="hint">${esc(note)}</p>` : ''}</li>`).join('')}
  </ol>

  <h2>Installing And Hosting</h2>
  <p>The system is a static website plus one serverless API, so it runs on any Node hosting. The supported setup is Vercel with a Neon (Postgres) database.</p>
  <ul>
    <li>Create a Neon database and copy its connection string.</li>
    <li>Import this repository in Vercel, framework preset <b>Other</b>, root directory <code>./</code>.</li>
    <li>Add the environment variables <code>DATABASE_URL</code>, <code>AUTH_SECRET</code> and <code>ADMIN_PASSWORD</code>, then deploy.</li>
    <li>Sign in as company <code>yomin</code>, user <code>admin61</code> with the password you set, then change it on the Password page.</li>
  </ul>
  <p class="note">Tables are created automatically on the first request. <code>ADMIN_PASSWORD</code> is only read while the users table is empty.</p>

  <h2>Running It Locally</h2>
  <ul>
    <li><code>npm install</code> once</li>
    <li>copy <code>.env.example</code> to <code>.env</code> and fill in the database URL and the secret</li>
    <li><code>npm run dev</code> and open <code>http://localhost:3000</code></li>
    <li><code>npm test</code> runs the unit tests</li>
  </ul>

  <h2>Android App</h2>
  <p>The same pages run inside a Capacitor shell. Set <code>window.API_BASE</code> in <code>public/assets/config.js</code> to your Vercel address, then run <code>npm run android:add</code>, <code>android:sync</code> and <code>android:open</code>, and build the APK in Android Studio.</p>

  <h2>Real Tokens</h2>
  <p>This deployment issues <b>demo</b> tokens: correct format, but random digits that a real meter will reject. Production tokens are IEC 62055-41 tokens encrypted with your vending and decoder keys, which belong in an HSM or a certified key management system, never in this repository.</p>
  <p>When you have your certified token engine, replace <code>generateToken()</code> in <code>lib/sts.js</code> with a call to it and keep the return shape <code>{ token, demo: false }</code>. Nothing else has to change, and the demo warning disappears on its own.</p>

  <h2>Everyday Questions</h2>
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
  $('#app').innerHTML = `<div class="loading">${esc(message)}</div>`;
}

function render() {
  const route = state.route;
  shell(route);
  if (route.page === 'library') libPage(route);
  else if (route.page === 'topup') vendPage();
  else if (route.page === 'report') reportPage(route);
  else if (route.page === 'advanced') advancedPage(route);
  else if (route.page === 'remote') remotePage(route);
  else if (route.page === 'management') managementPage(route);
  else if (route.page === 'guide') guidePage();
  else systemPage();
}

async function start(route) {
  if (!TOKEN) { location.replace('index.html'); return; }
  const requested = route && route.page ? route : { page: 'topup', title: 'Top-up Center' };
  const view = new URLSearchParams(location.search).get('view');
  state.route = { ...requested, view: view || requested.view };

  splash('Loading…');
  const data = await request('GET', '/api/data', undefined, { quiet: true });
  if (!data || data.error) {
    $('#app').innerHTML = `<div class="loading">
      <p>${esc((data && data.error) || 'Cannot load data.')}</p>
      <button class="btn" type="button" onclick="location.reload()">Retry</button>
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
}


/* ------------------------------------------------------- shared page pieces */

const APP_VERSION = '2.1.0';
const NO_LINK = 'No concentrator or meter link is configured for this deployment, so nothing was sent. Connect a gateway first.';

function gridTable(cols, rows, emptyText) {
  return `<div class="gridw"><table>
    <thead><tr>${cols.map(col => `<th>${esc(col)}</th>`).join('')}</tr></thead>
    <tbody>${rows.length
      ? rows.map(cells => `<tr>${cells.map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')
      : `<tr class="empty"><td colspan="${cols.length}">${esc(emptyText)}</td></tr>`}</tbody>
  </table></div>`;
}

function pageShell(title, subtitle, toolbar, body, foot) {
  $('#view').innerHTML = `<div class="tool">${toolbar}<span class="sep"></span></div>${body}${foot || ''}`;
  const meta = $('#tabMeta');
  if (meta) meta.textContent = subtitle || '';
}

/* ------------------------------------------------------------- report centre */

function reportPage(route) {
  const view = route.view || 'receipt';
  if (view === 'receipt') return salesReportPage();

  const sales = (state.tx || []).slice();
  const nameOf = id => ((state.libs['Customer Library'] || []).find(row => row[0] === id) || [])[1] || id;

  const group = (keyFn, labelFn) => {
    const map = new Map();
    for (const sale of sales) {
      const key = keyFn(sale);
      if (!map.has(key)) map.set(key, { label: labelFn(key), sales: 0, kwh: 0, amount: 0, last: sale.time });
      const entry = map.get(key);
      entry.sales += 1;
      entry.kwh += num(sale.kwh);
      entry.amount += num(sale.amount);
      if (new Date(sale.time) > new Date(entry.last)) entry.last = sale.time;
    }
    return [...map.values()];
  };

  const exportRows = (cols, rows) => downloadCsv(`${view}-${fileStamp()}.csv`, [cols, ...rows]);

  if (view === 'monthly') {
    const rows = group(sale => String(sale.time).slice(0, 7), key => key)
      .map(entry => [entry.label, entry.sales, entry.kwh.toFixed(2), entry.amount.toFixed(2)]);
    pageShell('Monthly Summery Report', `${rows.length} months`,
      `<button type="button" data-export>${icon('export', 'sm')} Export to Excel</button>`,
      gridTable(['Month', 'Sales', 'Units (kWh)', 'Amount'], rows, 'No sales yet.'),
      `<div class="foot"><span class="count r">Displaying ${rows.length ? 1 : 0} to ${rows.length} of ${rows.length} items</span></div>`);
    $('[data-export]').onclick = () => exportRows(['Month', 'Sales', 'Units', 'Amount'], rows);
    return;
  }

  if (view === 'payment') {
    const rows = group(sale => sale.cust, nameOf)
      .map(entry => [entry.label, entry.sales, entry.amount.toFixed(2), stamp(entry.last)]);
    pageShell('Customers Payment Report', `${rows.length} customers`,
      `<button type="button" data-export>${icon('export', 'sm')} Export to Excel</button>`,
      gridTable(['Customer', 'Payments', 'Amount', 'Last Payment'], rows, 'No payments yet.'),
      `<div class="foot"><span class="count r">Displaying ${rows.length ? 1 : 0} to ${rows.length} of ${rows.length} items</span></div>`);
    $('[data-export]').onclick = () => exportRows(['Customer', 'Payments', 'Amount', 'Last Payment'], rows);
    return;
  }

  if (view === 'transaction') {
    const rows = sales.map(sale => [sale.token, stamp(sale.time), sale.meter, num(sale.amount).toFixed(2), sale.cur || '']);
    pageShell('Transaction Number Report', `${rows.length} tokens`,
      `<button type="button" data-export>${icon('export', 'sm')} Export to Excel</button>`,
      gridTable(['Token', 'Time', 'Meter No.', 'Amount', 'Currency'], rows, 'No transactions yet.'),
      `<div class="foot"><span class="count r">Displaying ${rows.length ? 1 : 0} to ${rows.length} of ${rows.length} items</span></div>`);
    $('[data-export]').onclick = () => exportRows(['Token', 'Time', 'Meter No.', 'Amount', 'Currency'], rows);
    return;
  }

  if (view === 'district') {
    const rows = group(sale => sale.sta, key => key || '—')
      .map(entry => [entry.label, entry.sales, entry.kwh.toFixed(2), entry.amount.toFixed(2)]);
    pageShell('District Sales Report', `${rows.length} stations`,
      `<button type="button" data-export>${icon('export', 'sm')} Export to Excel</button>`,
      gridTable(['Sales Station', 'Sales', 'Units (kWh)', 'Amount'], rows, 'No sales yet.'),
      `<div class="foot"><span class="count r">Displaying ${rows.length ? 1 : 0} to ${rows.length} of ${rows.length} items</span></div>`);
    $('[data-export]').onclick = () => exportRows(['Sales Station', 'Sales', 'Units', 'Amount'], rows);
    return;
  }

  // nonvending
  const sold = new Set(sales.map(sale => sale.meter));
  const rows = (state.libs['Account Library'] || [])
    .filter(account => !sold.has(account[2]))
    .map(account => [account[0], nameOf(account[1]), account[2], account[3], account[4]]);
  pageShell('Non VendingMeter Report', `${rows.length} meters without sales`,
    `<button type="button" data-export>${icon('export', 'sm')} Export to Excel</button>`,
    gridTable(['Account Id', 'Customer', 'Meter No.', 'Price Categories', 'Sales Station'], rows, 'Every meter has sold at least once.'),
    `<div class="foot"><span class="count r">Displaying ${rows.length ? 1 : 0} to ${rows.length} of ${rows.length} items</span></div>`);
  $('[data-export]').onclick = () => exportRows(['Account Id', 'Customer', 'Meter No.', 'Price Categories', 'Sales Station'], rows);
}

/* ----------------------------------------------------------- advanced centre */

function advancedPage(route) {
  const view = route.view || 'clear-credit';
  const meters = (state.libs['Meter Library'] || []).map(row => row[0]);
  const options = meters.map(meter => `<option>${esc(meter)}</option>`).join('');

  if (view === 'login-history') {
    const rows = [[state.user, state.company, new Date().toLocaleString(), 'current session']];
    pageShell('Login History', 'latest sign-in', '',
      gridTable(['User', 'Company', 'Signed In', 'Note'], rows, 'No sign-ins recorded.'),
      '<div class="foot"><span class="count r">Displaying 1 to 1 of 1 items</span></div>');
    return;
  }

  const isRecord = view === 'credit-record' || view === 'tamper-record';
  const label = {
    'clear-credit': 'Clear Credit',
    'clear-tamper': 'Clear Tamper',
    'credit-record': 'Clear Credit Record',
    'tamper-record': 'Clear Tamper Record',
  }[view];

  if (isRecord) {
    pageShell(label, 'records returned by the meter', '',
      gridTable(['Meter No.', 'Date', 'Value', 'Status'], [], 'No records. These are read back from a meter over the concentrator link.'),
      '<div class="foot"><span class="count r">Displaying 0 to 0 of 0 items</span></div><div class="pane" style="flex:none"><p class="hint">' + esc(NO_LINK) + '</p></div>');
    return;
  }

  pageShell(label, 'send a command to a meter',
    `<button type="button" data-send>${icon('clear', 'sm')} Send</button>`,
    `<div class="pane"><div class="pw" style="max-width:min(420px,100%)">
      <h3>${esc(label)}</h3>
      <label>Meter No. :</label>${meters.length ? `<select id="advMeter">${options}</select>` : '<p class="hint bad">Add a meter in the Meter Library first.</p>'}
      <label>Reason :</label><input id="advReason" placeholder="optional note">
      <p class="warn">${esc(NO_LINK)}</p>
    </div></div>`);

  $('[data-send]').onclick = () => toast(NO_LINK, 'bad');
}

/* ------------------------------------------------------------- remote centre */

function remotePage(route) {
  const view = route.view || 'reading';
  const meta = {
    reading: ['Remote Reading', 'read registers from a meter', ['Meter No.', 'Reading', 'Time', 'Status']],
    concentrator: ['Remote Concentrator', 'gateway connection', ['Concentrator', 'Address', 'Port', 'Status']],
    meter: ['Remote Meter', 'meter inventory on the link', ['Meter No.', 'Type', 'Last Seen', 'Status']],
    organization: ['Remote Organization', 'grouping of remote devices', ['Group', 'Devices', 'Parent', 'Status']],
    control: ['Remote Control', 'relay and disconnect commands', ['Meter No.', 'Command', 'Sent', 'Result']],
  }[view] || ['Remote', '', ['Item', 'Value']];

  pageShell(meta[0], meta[1],
    `<button type="button" data-connect>${icon('refresh', 'sm')} Connect</button>`,
    `${gridTable(meta[2], [], 'Nothing connected.')}<div class="pane" style="flex:none"><p class="warn">${esc(NO_LINK)}</p></div>`,
    '<div class="foot"><span class="count r">Displaying 0 to 0 of 0 items</span></div>');

  $('[data-connect]').onclick = () => toast(NO_LINK, 'bad');
}

/* --------------------------------------------------------- management centre */

function managementPage(route) {
  const view = route.view || 'password';
  if (view === 'password') return passwordPage();

  if (view === 'role') {
    pageShell('Role Management', 'roles available in this build', '',
      gridTable(['Role', 'Rights', 'Users'], [
        ['Administrator', 'Everything, including user and password management', '1'],
        ['Operator', 'Top-up and libraries', '0'],
        ['Viewer', 'Reports only', '0'],
      ], 'No roles.'),
      '<div class="foot"><span class="count r">Displaying 1 to 3 of 3 items</span></div><div class="pane" style="flex:none"><p class="hint">Roles are shown for reference. Assigning them needs the multi-user build.</p></div>');
    return;
  }

  if (view === 'user') {
    pageShell('User Management', 'accounts on this installation', '',
      gridTable(['User', 'Company', 'Role', 'Last Sign In'], [[state.user, state.company, 'Administrator', new Date().toLocaleString()]], 'No users.'),
      '<div class="foot"><span class="count r">Displaying 1 to 1 of 1 items</span></div><div class="pane" style="flex:none"><p class="hint">This deployment keeps one account per company. Create more in a multi-user build.</p></div>');
    return;
  }

  pageShell('Software Verion', 'about this installation', '',
    `<div class="pane"><div class="stats">
      <div class="stat"><span>Application</span><b>${APP_VERSION}</b></div>
      <div class="stat"><span>Build</span><b>web</b></div>
      <div class="stat"><span>Token engine</span><b>demo</b></div>
      <div class="stat"><span>Signed in as</span><b>${esc(state.user)}</b></div>
      <div class="stat"><span>Company</span><b>${esc(state.company)}</b></div>
      <div class="stat"><span>Libraries</span><b>${Object.keys(LIBS).length}</b></div>
    </div>
    <p class="hint">Demo token engine: tokens have the right format but a real meter will reject them until a certified STS engine is connected.</p></div>`);
}


window.STS = { start, login, register, hasToken: () => !!TOKEN };
})();

