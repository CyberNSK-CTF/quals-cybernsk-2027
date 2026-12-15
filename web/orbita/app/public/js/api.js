
const API = {
  async req(method, url, body) {
    const opt = { method, headers: {}, cache: 'no-store' };
    if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const r = await fetch('/api' + url, opt);
    let data = null;
    try { data = await r.json(); } catch (_) {}
    if (!r.ok) throw Object.assign(new Error((data && data.error) || r.statusText), { status: r.status, data });
    return data;
  },
  get(u) { return this.req('GET', u); },
  post(u, b) { return this.req('POST', u, b); },
  del(u) { return this.req('DELETE', u); },
};

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    if (k === 'class') n.className = attrs[k];
    else if (k === 'html') n.innerHTML = attrs[k];
    else if (k.startsWith('on') && typeof attrs[k] === 'function') n.addEventListener(k.slice(2), attrs[k]);
    else if (attrs[k] != null) n.setAttribute(k, attrs[k]);
  }
  if (tag === 'table') n.classList.add('table', 'table-sm', 'table-vcenter');
  if (tag === 'select') n.classList.add('form-select');
  if (tag === 'textarea' || (tag === 'input' && !['checkbox','radio','file','hidden'].includes(n.type))) {
    n.classList.add('form-control');
  }
  for (const kid of kids.flat()) { if (kid == null) continue; n.append(kid.nodeType ? kid : document.createTextNode(kid)); }
  return n;
}
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function toast(msg, kind = '') {
  let box = $('.toast'); if (!box) { box = el('div', { class: 'toast' }); document.body.append(box); }
  const t = el('div', { class: 't ' + kind }, msg); box.append(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 300); }, 3200);
}

function fmtTime(s) { const d = new Date(s.includes ? s.replace(' ', 'T') + (s.endsWith('Z') ? '' : 'Z') : s); return d; }
function hhmm(d) { return d.toISOString().slice(11, 16); }
function shortDT(s) { const d = fmtTime(s); return d.toISOString().slice(5, 16).replace('T', ' '); }
function countdown(toStr) {
  const d = fmtTime(toStr).getTime() - Date.now();
  if (d < 0) return '—';
  const m = Math.floor(d / 60000), h = Math.floor(m / 60);
  const s = Math.floor((d % 60000) / 1000);
  return h > 0 ? `${h}ч ${m % 60}м` : `${m}м ${String(s).padStart(2, '0')}с`;
}


const ICONS = {
  overview: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
  fleet: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',
  map: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
  passes: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M8 3v4M16 3v4"/></svg>',
  stations: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21V9M8 21h8"/><circle cx="12" cy="6" r="3"/><path d="M5 9a9 9 0 0 1 14 0"/></svg>',
  telemetry: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12h3l2-7 4 14 2-7h5"/></svg>',
  flights: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L11 19v-5.5z"/></svg>',
  console: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/></svg>',
  analytics: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  profile: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  tokens: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8" cy="12" r="4"/><path d="M12 12h9M17 12v4M20 12v3"/></svg>',
  settings: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.3 1a7 7 0 0 0-1.7-1l-.4-2.6h-4l-.4 2.6a7 7 0 0 0-1.7 1l-2.3-1-2 3.4L5 11a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7 7 0 0 0 1.7-1l2.3 1 2-3.4-2-1.5a7 7 0 0 0 .1-1z"/></svg>',
  mark: '<svg viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="5" fill="currentColor"/><ellipse cx="16" cy="16" rx="13" ry="6" stroke="currentColor" stroke-width="1.6" transform="rotate(30 16 16)"/></svg>',
};
const KIND_COLOR = { station: '#45c0e0', weather: '#ffb020', eo: '#4a9eff', science: '#9d8bff', amateur: '#37d39a' };
const kindIcon = (k) => ({ station: '🛰', weather: '🌦', eo: '🌍', science: '🔭', amateur: '📡' }[k] || '🛰');
const kindDot = (k) => el('span', { class: 'kdot', style: `background:${KIND_COLOR[k] || '#4a9eff'}` });
