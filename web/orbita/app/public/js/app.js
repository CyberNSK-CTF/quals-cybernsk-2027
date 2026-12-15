const State = { user: null, fleet: [], stations: [], map: null, poll: null, clock: null };


async function boot() {
  try {
    const me = await API.get('/auth/me');
    State.user = me.user;
    renderShell();
    route();
  } catch (_) {
    renderAuth();
  }
}
window.addEventListener('hashchange', () => { if (State.user) route(); });
document.addEventListener('DOMContentLoaded', boot);


function renderAuth() {
  stopTimers();
  document.body.innerHTML = '';
  const msg = el('div', { class: 'msg' });
  const login = el('input', { id: 'l', placeholder: 'оператор', autocomplete: 'username' });
  const pass = el('input', { id: 'p', type: 'password', placeholder: '••••••••', autocomplete: 'current-password' });
  const submit = el('button', { class: 'btn block', style: 'margin-top:18px' }, 'Войти');
  submit.onclick = async () => {
    msg.className = 'msg'; msg.textContent = '';
    try {
      await API.post('/auth/login', { login: login.value, password: pass.value });
      location.reload();
    } catch (e) { msg.className = 'msg err'; msg.textContent = e.message; }
  };
  [login, pass].forEach((i) => i.addEventListener('keydown', (e) => e.key === 'Enter' && submit.click()));
  const card = el('div', { class: 'auth-card' },
    el('div', { class: 'auth-logo' }, el('span', { class: 'orbita-mark', 'aria-hidden': 'true', html: ICONS.mark }), el('div', { class: 'wm' }, 'Орбита')),
    el('h1', {}, 'Вход в диспетчерскую'),
    el('div', { class: 'sub' }, 'Управление сетью наземных станций'),
    el('label', { for: 'l' }, 'Логин'), login,
    el('label', { for: 'p' }, 'Пароль'), pass,
    submit, msg,
    el('div', { class: 'sm dim', style: 'margin-top:18px' }, 'Демо-доступ: ', el('span', { class: 'mono' }, 'demo / demo12345')));
  const hero = el('div', { class: 'auth-hero' },
    el('div', { style: 'position:relative;z-index:1' },
      el('div', { class: 'auth-logo' }, el('span', { class: 'orbita-mark', 'aria-hidden': 'true', html: ICONS.mark }), el('div', { class: 'wm' }, 'Орбита')),
      el('h2', {}, 'Наземный сегмент', el('br'), 'для орбитальных миссий'),
      el('p', {}, 'Слежение за космическими аппаратами в реальном времени, планирование сеансов связи, приём и декодирование телеметрии — на реальных орбитальных данных.')),
    el('div', { class: 'stat-row' },
      el('div', {}, el('div', { class: 'n' }, '14'), el('div', { class: 'l' }, 'аппаратов')),
      el('div', {}, el('div', { class: 'n' }, '4'), el('div', { class: 'l' }, 'станции')),
      el('div', {}, el('div', { class: 'n' }, 'SGP4'), el('div', { class: 'l' }, 'пропагатор'))));
  document.body.append(el('div', { class: 'auth' }, hero, el('div', { class: 'auth-form' }, card)));
}


const NAV = [
  { g: 'Оперативно' },
  { id: '', ic: 'overview', t: 'Обзор' },
  { id: 'fleet', ic: 'fleet', t: 'Флот' },
  { id: 'passes', ic: 'passes', t: 'Пролёты' },
  { id: 'console', ic: 'console', t: 'Консоль' },
  { g: 'Данные' },
  { id: 'flights', ic: 'flights', t: 'Авиатрафик' },
  { id: 'telemetry', ic: 'telemetry', t: 'Телеметрия' },
  { id: 'stations', ic: 'stations', t: 'Станции' },
  { id: 'analytics', ic: 'analytics', t: 'Аналитика' },
  { g: 'Аккаунт' },
  { id: 'profile', ic: 'profile', t: 'Профиль' },
  { id: 'tokens', ic: 'tokens', t: 'API-токены' },
  { id: 'settings', ic: 'settings', t: 'Настройки' },
];
function renderShell() {
  document.body.innerHTML = '';
  const nav = el('nav', { class: 'nav', 'aria-label': 'Разделы Орбиты' });
  for (const n of NAV) {
    if (n.g) { nav.append(el('div', { class: 'grp' }, n.g)); continue; }
    nav.append(el('a', { class: 'nav-link', 'data-id': n.id, href: '#/' + n.id, html: ICONS[n.ic] + `<span>${n.t}</span>` }));
  }
  const u = State.user;
  const side = el('aside', { class: 'side' },
    el('div', { class: 'brand' }, el('span', { class: 'orbita-mark', 'aria-hidden': 'true', html: ICONS.mark }),
      el('div', { class: 'name' }, 'Орбита')),
    nav,
    el('div', { class: 'who' },
      el('div', { class: 'av' }, (u.display_name || u.login)[0].toUpperCase()),
      el('div', {}, el('div', { class: 'nm' }, u.display_name || u.login),
        el('div', { class: 'role' }, roleName(u.role) + ' · ' + u.org)),
      el('a', { class: 'sm', style: 'margin-left:auto', href: '#', onclick: logout }, 'выход')));
  const main = el('main', { class: 'main' },
    el('div', { class: 'top' },
      el('h1', { id: 'view-title' }, 'Обзор'),
      el('div', { class: 'crumb', id: 'view-crumb' }, ''),
      el('div', { class: 'spacer' }),
      el('div', { class: 'clock', id: 'clock' }),
      el('div', { class: 'pill', id: 'net-pill' }, el('span', { class: 'dot' }), 'Сеть в норме')),
    el('div', { class: 'content', id: 'view' }));
  document.body.append(el('div', { class: 'app' }, side, main));
  startClock();
}
const roleName = (r) => ({ operator: 'Оператор', master: 'Флайт-директор' }[r] || r);
async function logout(e) { if (e) e.preventDefault(); try { await API.post('/auth/logout'); } catch (_) {} location.hash = ''; location.reload(); }

function startClock() {
  stopClock();
  const upd = () => { const d = new Date(); const c = $('#clock'); if (c) c.innerHTML = '<b>UTC</b>' + d.toISOString().slice(11, 19); };
  upd(); State.clock = setInterval(upd, 1000);
}
function stopClock() { if (State.clock) clearInterval(State.clock); State.clock = null; }
function stopPoll() { if (State.poll) clearInterval(State.poll); State.poll = null; State.map = null; State.globe = null; if (State.dash) clearInterval(State.dash); State.dash = null; }
function stopTimers() { stopClock(); stopPoll(); }

function setHeader(title, crumb) { const t = $('#view-title'); if (t) t.textContent = title; const c = $('#view-crumb'); if (c) c.textContent = crumb || ''; }
function setActive(id) {
  for (const link of $$('.nav a')) {
    const active = link.getAttribute('data-id') === id;
    link.classList.toggle('on', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}


function route() {
  stopPoll();
  const hash = location.hash.replace(/^#\/?/, '');
  const [seg, arg] = hash.split('/');
  const view = $('#view');
  view.innerHTML = '<div class="loading"><div class="spin"></div></div>';
  const map = {
    '': viewDashboard, fleet: viewFleet, sat: () => viewSat(arg), passes: viewPasses,
    stations: viewStations, telemetry: () => viewTelemetry(arg), console: viewConsole,
    flights: viewFlights, analytics: viewAnalytics, profile: viewProfile, tokens: viewTokens, settings: viewSettings,
  };
  setActive(seg === 'sat' ? 'fleet' : seg);
  (map[seg] || viewDashboard)(view).catch((e) => {
    view.innerHTML = ''; view.append(el('div', { class: 'card' }, el('div', { class: 'empty' }, 'Ошибка загрузки: ' + e.message)));
  });
}


async function ensureFleet() { if (!State.fleet.length) State.fleet = (await API.get('/fleet')).satellites; return State.fleet; }
async function ensureStations() { if (!State.stations.length) State.stations = (await API.get('/stations')).stations; return State.stations; }

function makeMap(container, opts = {}) {
  const canvas = el('canvas');
  const wrap = el('div', { class: 'mapwrap' }, canvas,
    el('div', { class: 'map-hud', id: 'map-hud' }, '—'),
    el('div', { class: 'map-legend' },
      leg('#37d6d0', 'станции'), leg('#4d8dff', 'ДЗЗ'), leg('#ffc234', 'метео'), leg('#a37bff', 'наука'), leg('#37e0a0', 'любит.')));
  container.append(wrap);
  const m = new OrbitMap(canvas); m.pollMs = 3000; State.map = m;
  poll();
  State.poll = setInterval(poll, 3000);
  async function poll() {
    try {
      const s = await API.get('/tracking/snapshot');
      m.setSnapshot(s.sats);
      const hud = $('#map-hud'); if (hud) hud.textContent = `AOS-трек · ${s.sats.length} КА · ${new Date(s.t).toISOString().slice(11, 19)} UTC`;
      if (opts.onSnap) opts.onSnap(s.sats);
    } catch (_) {}
  }
  ensureStations().then((st) => m.setStations(st));
  return m;
}
const leg = (c, t) => el('div', { class: 'k' }, el('span', { class: 'sw', style: `background:${c}` }), t);

function startGlobe(canvas, opts = {}) {
  const g = new OrbitGlobe(canvas); g.pollMs = 3000; State.globe = g;
  const poll = async () => {
    try {
      const s = await API.get('/tracking/snapshot');
      g.setSnapshot(s.sats);
      const hud = $('#globe-hud'); if (hud) hud.textContent = `${s.sats.length} КА на орбите · ${new Date(s.t).toISOString().slice(11, 19)} UTC`;
      if (opts.onSnap) opts.onSnap(s.sats);
    } catch (_) {}
  };
  poll(); State.poll = setInterval(poll, 3000);
  ensureStations().then((st) => g.setStations(st));
  return g;
}

function startMap(canvas, opts = {}) {
  const m = new OrbitMap(canvas); m.pollMs = 3000; State.map = m;
  const poll = async () => {
    try { const s = await API.get('/tracking/snapshot'); m.setSnapshot(s.sats); if (opts.onSnap) opts.onSnap(s.sats); } catch (_) {}
  };
  poll(); State.poll = setInterval(poll, 3000);
  ensureStations().then((st) => m.setStations(st));
  return m;
}

function makeGlobe(container, opts = {}) {
  const canvas = el('canvas');
  const wrap = el('div', { class: 'mapwrap globe' }, canvas,
    el('div', { class: 'map-hud', id: 'globe-hud' }, '—'),
    el('div', { class: 'map-legend' }, el('div', { class: 'k' }, 'перетащите — вращать · колесо — зум')));
  container.append(wrap);
  const g = new OrbitGlobe(canvas); g.pollMs = 3000; State.globe = g;
  const poll = async () => {
    try {
      const s = await API.get('/tracking/snapshot');
      g.setSnapshot(s.sats);
      const hud = $('#globe-hud'); if (hud) hud.textContent = `${s.sats.length} КА на орбите · ${new Date(s.t).toISOString().slice(11, 19)} UTC`;
      if (opts.onSnap) opts.onSnap(s.sats);
    } catch (_) {}
  };
  poll(); State.poll = setInterval(poll, 3000);
  ensureStations().then((st) => g.setStations(st));
  return g;
}


async function viewDashboard(view) {
  setHeader('Диспетчерская', 'обстановка сети в реальном времени');
  const [ov, fleet] = await Promise.all([API.get('/analytics/overview'), ensureFleet()]);
  await ensureStations();
  view.innerHTML = '';

  const canvas = el('canvas', { 'data-fill': '1' });
  const metric = (label, val) => { const v = el('div', { class: 'v' }, String(val)); return { node: el('div', { class: 'm' }, v, el('div', { class: 'l' }, label)), set: (x) => (v.textContent = String(x)) }; };
  const mSat = metric('Аппаратов', ov.satellites), mP = metric('Пролётов / 24ч', ov.passesNext24h),
    mF = metric('Кадров ТМ', ov.telemetryFrames.toLocaleString('ru')), mS = metric('Станции', ov.stationsOnline);
  const strip = el('div', { class: 'hud tl' }, el('div', { class: 'statstrip' }, mSat.node, mP.node, mF.node, mS.node));

  const passBd = el('div', { class: 'bd' });
  const passPanel = el('section', { class: 'card mission-panel mission-passes' },
    el('h2', { class: 'mission-panel-title' }, 'Ближайшие пролёты', el('span', { class: 'dim' }, 'Москва')), passBd);
  const evBd = el('div', { class: 'bd feed' });
  const evPanel = el('section', { class: 'card mission-panel mission-events' },
    el('h2', { class: 'mission-panel-title' }, 'Журнал событий'), evBd);
  const legend = el('div', { class: 'orbit-key' },
    leg('#45c0e0', 'Станции'), leg('#4a9eff', 'ДЗЗ'), leg('#ffb020', 'Метео'), leg('#9d8bff', 'Наука'));
  const orbit = el('section', { class: 'orbit-view' },
    el('h2', {}, 'Орбитальная обстановка'), canvas, legend,
    el('p', { class: 'orbit-help' }, 'Потяните глобус, чтобы повернуть · колесо меняет масштаб'));
  view.append(el('div', { class: 'mission-workspace' }, strip, orbit, passPanel, evPanel));

  const g = startGlobe(canvas);
  const paintPasses = (passes) => {
    const body = el('tbody');
    const table = el('table', { class: 'pass-table' },
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col' }, 'Аппарат'),
        el('th', { scope: 'col' }, 'UTC'),
        el('th', { scope: 'col' }, 'До пролёта'))), body);
    for (const p of passes) {
      body.append(el('tr', {},
        el('td', {}, el('button', { type: 'button', class: 'pass-select', onclick: () => selectOnGlobe(p.sat_id) }, p.sat_name),
          el('div', { class: 'dim xs' }, `${Math.round(p.max_elevation)}° · ${p.duration_s} с`)),
        el('td', { class: 'mono' }, hhmm(fmtTime(p.aos))),
        el('td', { class: 'countdown', 'data-aos': p.aos }, countdown(p.aos))));
    }
    passBd.replaceChildren(passes.length ? table : el('div', { class: 'empty' }, 'Нет ближайших пролётов'));
    tickCountdowns();
  };
  const paintFeed = (events) => {
    evBd.innerHTML = '';
    for (const e of events.slice(0, 5)) evBd.append(el('div', { class: 'it' }, el('div', { class: 'dot ' + e.severity }),
      el('div', {}, el('div', {}, e.message), el('div', { class: 'tm' }, shortDT(e.ts) + ' UTC'))));
  };
  async function selectOnGlobe(id) { try { const tr = await API.get('/tracking/' + id + '/track?minutes=100'); g.setSelected(id, tr.track); } catch (_) {} }

  const passes0 = (await API.get('/passes?stationId=gs-msk&upcoming=1&limit=5')).passes;
  const events0 = (await API.get('/events')).events;
  paintPasses(passes0); paintFeed(events0);
  if (passes0[0]) selectOnGlobe(passes0[0].sat_id);

  State.dash = setInterval(async () => {
    try {
      const [ov2, fleet2, p2, e2] = await Promise.all([
        API.get('/analytics/overview'), API.get('/fleet'),
        API.get('/passes?stationId=gs-msk&upcoming=1&limit=5'), API.get('/events'),
      ]);
      State.fleet = fleet2.satellites;
      mSat.set(ov2.satellites); mP.set(ov2.passesNext24h); mF.set(ov2.telemetryFrames.toLocaleString('ru')); mS.set(ov2.stationsOnline);
      paintPasses(p2.passes); paintFeed(e2.events);
    } catch (_) {}
  }, 12000);
}
function setKpi(card, v) { const n = card.querySelector('.v'); if (n) n.textContent = String(v); }
function kpi(label, value) {
  return el('div', { class: 'card kpi' }, el('div', { class: 'v' }, String(value)), el('div', { class: 'l' }, label));
}
function bars(n) {
  const b = el('div', { class: 'bars' });
  for (let i = 0; i < 5; i++) b.append(el('i', { class: i < n ? 'on' : '', style: `height:${4 + i * 2}px` }));
  return b;
}
let cdTimer = null;
function tickCountdowns() {
  if (cdTimer) clearInterval(cdTimer);
  const upd = () => $$('.countdown[data-aos]').forEach((n) => (n.textContent = countdown(n.getAttribute('data-aos'))));
  upd(); cdTimer = setInterval(upd, 1000);
}


async function viewFleet(view) {
  setHeader('Флот', 'группировка космических аппаратов');
  const fleet = await API.get('/fleet');
  State.fleet = fleet.satellites;
  view.innerHTML = '';
  const grid = el('div', { class: 'grid g-3' });
  for (const s of fleet.satellites) {
    grid.append(el('div', { class: 'card', style: 'cursor:pointer', onclick: () => (location.hash = '#/sat/' + s.id) },
      el('div', { class: 'between' },
        el('div', { style: 'display:flex;gap:11px;align-items:center' }, el('div', { class: 'ico' }, kindDot(s.kind)),
          el('div', {}, el('div', { class: 'nm', style: 'font-weight:700' }, s.name), el('div', { class: 'sub dim' }, 'NORAD ' + s.norad))),
        el('span', { class: 'tag ' + bandClass(s.band) }, s.band)),
      el('div', { class: 'sm mut', style: 'margin:10px 0' }, s.mission),
      el('div', { class: 'kv sm' },
        el('div', { class: 'k' }, 'Широта'), el('div', { class: 'v' }, (s.lat ?? '—') + '°'),
        el('div', { class: 'k' }, 'Долгота'), el('div', { class: 'v' }, (s.lon ?? '—') + '°'),
        el('div', { class: 'k' }, 'Высота'), el('div', { class: 'v' }, (s.altKm ?? '—') + ' км'),
        el('div', { class: 'k' }, 'Скорость'), el('div', { class: 'v' }, (s.speedKms ?? '—') + ' км/с'))));
  }
  view.append(grid);
}
const bandClass = (b) => ({ X: 'info', S: 'cyan', UHF: 'violet', Ka: 'warn' }[b] || 'info');


async function viewSat(id) {
  const view = $('#view');
  const d = await API.get('/fleet/' + id);
  const s = d.satellite;
  setHeader(s.name, 'NORAD ' + s.norad + ' · ' + s.mission);
  view.innerHTML = '';

  const mapCard = el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.map }), 'Наземный трек'));
  const mapHost = el('div'); mapCard.append(mapHost);

  const info = el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.fleet }), 'Параметры'),
    el('div', { class: 'kv' },
      row('Международный код', s.norad),
      row('Диапазон', s.band), row('Тип', kindRu(s.kind)),
      row('Высота', d.position ? d.position.altKm.toFixed(0) + ' км' : '—'),
      row('Скорость', d.position ? d.position.speedKms.toFixed(2) + ' км/с' : '—'),
      row('Подспутниковая точка', d.position ? `${d.position.lat.toFixed(2)}, ${d.position.lon.toFixed(2)}` : '—')),
    el('div', { class: 'divider' }),
    el('h2', {}, 'TLE'),
    el('div', { class: 'term' }, el('div', { class: 'ln' }, s.tle1), el('div', { class: 'ln' }, s.tle2)));

  const lookCard = el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.stations }), 'Видимость со станций'));
  const lt = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Станция'), el('th', {}, 'Азимут'), el('th', {}, 'Угол места'), el('th', {}, 'Дальность'), el('th', {}, ''))));
  const ltb = el('tbody'); lt.append(ltb);
  for (const l of d.look) {
    ltb.append(el('tr', {}, el('td', {}, l.station), el('td', { class: 'mono' }, l.az + '°'),
      el('td', { class: 'mono' }, l.el.toFixed(1) + '°'), el('td', { class: 'mono' }, l.rangeKm + ' км'),
      el('td', {}, l.visible ? el('span', { class: 'tag ok' }, 'в зоне') : el('span', { class: 'tag' }, 'за горизонтом'))));
  }
  lookCard.append(lt);

  const passCard = el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.passes }), 'Ближайшие пролёты'));
  const pt = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Станция'), el('th', {}, 'AOS'), el('th', {}, 'До AOS'), el('th', {}, 'max °'), el('th', {}, ''))));
  const ptb = el('tbody'); pt.append(ptb);
  for (const p of d.upcoming) {
    ptb.append(el('tr', {}, el('td', {}, p.station_id),
      el('td', { class: 'mono sm' }, shortDT(p.aos)),
      el('td', {}, el('span', { class: 'countdown', 'data-aos': p.aos }, countdown(p.aos))),
      el('td', { class: 'mono' }, Math.round(p.max_elevation)),
      el('td', {}, el('button', { class: 'btn sm ghost', onclick: () => (location.hash = '#/telemetry/' + p.id) }, 'телеметрия'))));
  }
  passCard.append(pt);

  view.append(el('div', { class: 'detail-grid' }, mapCard, info),
    el('div', { class: 'grid g-2', style: 'margin-top:16px' }, lookCard, passCard));

  const m = makeMap(mapHost);
  const tr = await API.get('/tracking/' + id + '/track?minutes=100');
  m.setSelected(id, tr.track, d.position && d.position.altKm);
  tickCountdowns();
}
const row = (k, v) => [el('div', { class: 'k' }, k), el('div', { class: 'v' }, String(v))];
const kindRu = (k) => ({ station: 'Орбитальная станция', weather: 'Метео', eo: 'ДЗЗ', science: 'Наука', amateur: 'Любительский' }[k] || k);


async function viewPasses(view) {
  setHeader('Пролёты', 'расписание сеансов связи');
  const stations = await ensureStations();
  let filter = { stationId: '', upcoming: true, mine: false };
  const chipBox = el('div', { class: 'chips' });
  const tableCard = el('div', { class: 'card', style: 'margin-top:14px' });
  let rebuild = async () => {
    const qs = new URLSearchParams();
    if (filter.stationId) qs.set('stationId', filter.stationId);
    if (filter.upcoming) qs.set('upcoming', '1');
    if (filter.mine) qs.set('mine', '1');
    qs.set('limit', '80');
    tableCard.innerHTML = '<div class="loading"><div class="spin"></div></div>';
    const { passes } = await API.get('/passes?' + qs.toString());
    tableCard.innerHTML = '';
    const t = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Спутник'), el('th', {}, 'Станция'), el('th', {}, 'AOS'), el('th', {}, 'LOS'), el('th', {}, 'До AOS'), el('th', {}, 'max °'), el('th', {}, 'Статус'), el('th', {}, ''))));
    const tb = el('tbody'); t.append(tb);
    for (const p of passes) {
      const booked = p.operator === State.user.login;
      tb.append(el('tr', {},
        el('td', {}, el('a', { href: '#/sat/' + p.sat_id }, p.sat_name)),
        el('td', {}, p.station_name),
        el('td', { class: 'mono sm' }, shortDT(p.aos)),
        el('td', { class: 'mono sm' }, hhmm(fmtTime(p.los))),
        el('td', {}, new Date(fmtTime(p.aos)) > Date.now() ? el('span', { class: 'countdown', 'data-aos': p.aos }, countdown(p.aos)) : el('span', { class: 'dim' }, '—')),
        el('td', { class: 'mono' }, Math.round(p.max_elevation)),
        el('td', {}, passTag(p)),
        el('td', {}, booked ? el('span', { class: 'tag ok' }, 'вы') :
          (p.operator ? el('span', { class: 'dim sm' }, p.operator) :
            el('button', { class: 'btn sm', onclick: () => book(p.id) }, 'Забронировать')))));
    }
    if (!passes.length) tb.append(el('tr', {}, el('td', { colspan: 8 }, el('div', { class: 'empty' }, 'нет пролётов'))));
    tableCard.append(t); tickCountdowns();
  };
  async function book(id) { try { await API.post('/passes/' + id + '/book'); toast('Слот забронирован', 'ok'); rebuild(); } catch (e) { toast(e.message, 'err'); } }
  function chip(label, on, fn) { const c = el('div', { class: 'chip' + (on ? ' on' : ''), onclick: () => { fn(); [...chipBox.children].forEach(refreshChips); rebuild(); } }, label); return c; }
  function refreshChips() {}
  const build = () => {
    chipBox.innerHTML = '';
    chipBox.append(chip('Все станции', !filter.stationId, () => (filter.stationId = '')));
    for (const st of stations) chipBox.append(chip(st.name, filter.stationId === st.id, () => (filter.stationId = st.id)));
    chipBox.append(el('div', { style: 'width:1px;background:var(--line);margin:0 4px' }));
    chipBox.append(chip('Предстоящие', filter.upcoming, () => (filter.upcoming = !filter.upcoming)));
    chipBox.append(chip('Мои', filter.mine, () => (filter.mine = !filter.mine)));
  };
  view.innerHTML = ''; view.append(el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.passes }), 'Фильтр'), chipBox), tableCard);

  const _rebuild = rebuild; rebuild = async () => { build(); await _rebuild(); };
  await rebuild();
}
function passTag(p) {
  const map = { completed: ['', 'завершён'], active: ['ok', 'сеанс идёт'], booked: ['info', 'забронирован'], predicted: ['', 'прогноз'] };
  const [c, t] = map[p.status] || ['', p.status];
  return el('span', { class: 'tag ' + c }, t);
}


async function viewStations(view) {
  setHeader('Станции', 'наземный сегмент сети');
  const { stations } = await API.get('/stations');
  view.innerHTML = '';
  const grid = el('div', { class: 'grid g-2' });
  for (const s of stations) {
    grid.append(el('div', { class: 'card' },
      el('div', { class: 'between' },
        el('div', {}, el('div', { class: 'nm', style: 'font-weight:700;font-size:15px' }, s.name), el('div', { class: 'sub dim' }, s.code + ' · ' + s.antenna)),
        el('span', { class: 'tag ' + (s.status === 'operational' ? 'ok' : 'warn') }, s.status === 'operational' ? 'операционна' : 'деградация')),
      el('div', { class: 'kv sm', style: 'margin-top:14px' },
        row('Координаты', `${s.lat.toFixed(2)}, ${s.lon.toFixed(2)}`),
        row('Высота', s.alt + ' м'), row('G/T', s.gpt + ' дБ/K'),
        row('Забронировано пролётов', s.booked))));
  }
  view.append(grid);
}


async function viewTelemetry(passId) {
  const view = $('#view');
  setHeader('Телеметрия', 'приём и декодирование кадров');

  if (!passId) {
    const { passes } = await API.get('/passes?limit=200');
    const done = passes.filter((p) => p.status === 'completed').slice(-1)[0] || passes[0];
    passId = done && done.id;
  }
  view.innerHTML = '';
  const selWrap = el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.telemetry }), 'Выбор пролёта'));
  const sel = el('select');
  const { passes } = await API.get('/passes?limit=200');
  const withTm = passes.filter((p) => p.status === 'completed' || p.status === 'active');
  for (const p of withTm) sel.append(el('option', { value: p.id, selected: p.id === passId ? '' : null }, `${p.sat_name} · ${p.station_name} · ${shortDT(p.aos)}`));
  sel.onchange = () => (location.hash = '#/telemetry/' + sel.value);
  selWrap.append(sel);
  const chartCard = el('div', { class: 'card', style: 'margin-top:14px' });
  const framesCard = el('div', { class: 'card', style: 'margin-top:14px' });
  view.append(selWrap, chartCard, framesCard);
  if (!passId) { chartCard.append(el('div', { class: 'empty' }, 'нет данных')); return; }

  const tm = await API.get('/telemetry/' + passId);
  chartCard.innerHTML = '';
  chartCard.append(el('h2', {}, el('span', { class: 'hicon', html: ICONS.telemetry }), `${tm.satName} · ${tm.station}`));
  const g = el('div', { class: 'grid g-2' });
  const mk = (title, series, dp) => { const c = el('div', { class: 'card' }, el('h2', { class: 'sm' }, title)); const cv = el('canvas'); c.append(cv); g.append(c); setTimeout(() => Charts.line(cv, series, { height: 170, dp, legend: true }), 0); };
  const F = tm.frames;
  mk('Угол места, °', [{ label: 'el', color: '#4d8dff', data: F.map((f) => f.el), fill: true }], 0);
  mk('RSSI, дБм', [{ label: 'rssi', color: '#37d6d0', data: F.map((f) => f.rssi) }], 0);
  mk('Нисходящий поток, кбит/с', [{ label: 'downlink', color: '#a37bff', data: F.map((f) => f.downlink_kbps), fill: true }], 0);
  mk('Питание / температура', [{ label: 'АКБ %', color: '#37e0a0', data: F.map((f) => f.batt) }, { label: 'T °C', color: '#ffc234', data: F.map((f) => f.temp) }], 1);
  chartCard.append(g);

  framesCard.append(el('h2', {}, 'Кадры (' + F.length + ')'));
  const t = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, '#'), el('th', {}, 'Время'), el('th', {}, 'el°'), el('th', {}, 'RSSI'), el('th', {}, 'кбит/с'), el('th', {}, 'АКБ'), el('th', {}, 'T°'), el('th', {}, 'BER'))));
  const tb = el('tbody'); t.append(tb);
  for (const f of F.filter((_, i) => i % 6 === 0)) {
    tb.append(el('tr', {}, el('td', { class: 'mono' }, f.t), el('td', { class: 'mono sm' }, (f.ts || '').slice(11, 19)),
      el('td', { class: 'mono' }, f.el), el('td', { class: 'mono' }, f.rssi), el('td', { class: 'mono' }, f.downlink_kbps),
      el('td', { class: 'mono' }, f.batt), el('td', { class: 'mono' }, f.temp), el('td', { class: 'mono sm' }, Number(f.ber).toExponential(1))));
  }
  framesCard.append(el('div', { style: 'overflow:auto' }, t));
}


async function viewConsole(view) {
  setHeader('Консоль оператора', 'диспетчеризация команд');
  const [fleet, ops, log] = await Promise.all([ensureFleet(), API.get('/operator/ops'), API.get('/operator/log')]);
  view.innerHTML = '';
  const satSel = el('select'); for (const s of fleet) satSel.append(el('option', { value: s.id }, s.name));
  const opBox = el('div', { class: 'chips', style: 'margin-top:6px' });
  let curOp = ops.ops[0].id;
  for (const o of ops.ops) opBox.append(el('div', { class: 'chip' + (o.id === curOp ? ' on' : ''), onclick: (e) => { curOp = o.id; $$('.chip', opBox).forEach((c) => c.classList.remove('on')); e.target.classList.add('on'); } }, o.name));
  const term = el('div', { class: 'term' });
  const renderLog = (items) => { term.innerHTML = ''; for (const d of items) term.append(el('div', { class: 'ln' }, el('span', { class: 'cmd' }, `[${(d.ts || '').slice(11, 19)}] `), `${d.op_name} → ${d.sat_id || '—'} `, el('span', { class: 'ok' }, d.status))); };
  renderLog(log.log);
  const dispatch = async () => {
    try {
      const r = await API.post('/operator/dispatch', { op: curOp, satId: satSel.value });
      term.prepend(el('div', { class: 'ln' }, el('span', { class: 'ok' }, r.ack)));
      toast('Команда принята', 'ok');
    } catch (e) { term.prepend(el('div', { class: 'ln err' }, 'ОШИБКА: ' + e.message)); toast(e.message, 'err'); }
  };
  view.append(el('div', { class: 'grid g-2' },
    el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.console }), 'Новая команда'),
      el('label', {}, 'Космический аппарат'), satSel,
      el('label', {}, 'Операция'), opBox,
      el('button', { class: 'btn', style: 'margin-top:16px', onclick: dispatch }, 'Отправить в ЦУП')),
    el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.overview }), 'Журнал диспетчеризации'), term)));





  const buildSummaryManifest = (station) => ({
    $t: 'Report', title: 'Сводка станции',
    template: { $t: 'Template', engine: 'text', source: 'станция ' + station + ': телеметрия принята, отклонений нет' },
  });
  const pterm = el('div', { class: 'term', style: 'margin-top:12px;max-height:160px' });
  const runPipeline = async () => {
    pterm.innerHTML = '';
    try {
      const r = await API.post('/operator/pipeline', buildSummaryManifest(State.user.org || 'ОП-3'));
      const rendered = (r.result && r.result.rendered) || JSON.stringify(r.result);
      pterm.append(el('div', { class: 'ln ok' }, '✓ ' + rendered));
    } catch (e) { pterm.append(el('div', { class: 'ln err' }, (e.data && e.data.error) || e.message)); }
  };
  view.append(el('div', { class: 'card', style: 'margin-top:14px' },
    el('h2', {}, el('span', { class: 'hicon', html: ICONS.console }), 'Конвейер обслуживания ', el('span', { class: 'mut' }, '· формирование сводки станции')),
    el('p', { class: 'sm mut', style: 'margin:0 0 4px' }, 'Формирует сводку станции через конвейер обработки манифестов.'),
    el('button', { class: 'btn', style: 'margin-top:8px', onclick: runPipeline }, 'Сформировать сводку'),
    pterm));


  const aq = el('input', { value: 'severity' });
  const aout = el('div', { style: 'margin-top:12px;overflow:auto;max-height:320px' });
  const runBreakdown = async () => {
    aout.innerHTML = '';
    try {
      const r = await API.get('/operator/audit?field=' + encodeURIComponent(aq.value));
      if (!r.ok) { aout.append(el('div', { class: 'msg err' }, r.error || 'Ошибка')); return; }
      const t = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Значение'), el('th', {}, 'Событий'))));
      const tb = el('tbody'); t.append(tb);
      for (const row of r.rows) tb.append(el('tr', {}, el('td', { class: 'mono sm' }, String(row.k)), el('td', { class: 'mono' }, row.n)));
      if (!r.rows.length) tb.append(el('tr', {}, el('td', { colspan: 2 }, el('div', { class: 'empty' }, 'пусто'))));
      aout.append(t);
    } catch (e) { aout.append(el('div', { class: 'msg err' }, (e.data && e.data.error) || e.message)); }
  };
  aq.addEventListener('keydown', (ev) => ev.key === 'Enter' && runBreakdown());
  view.append(el('div', { class: 'card', style: 'margin-top:14px' },
    el('h2', {}, el('span', { class: 'hicon', html: ICONS.overview }), 'Сводка событий ', el('span', { class: 'mut' }, '· распределение по полю')),
    el('div', { class: 'row', style: 'align-items:flex-end' },
      el('div', { style: 'flex:2' }, el('label', {}, 'Поле группировки'), aq),
      el('div', { style: 'flex:0 0 auto' }, el('button', { class: 'btn', onclick: runBreakdown }, 'Построить'))),
    aout));
}


async function viewAnalytics(view) {
  setHeader('Аналитика', 'агрегации по сети');
  const [ov, tl, util, dl] = await Promise.all([
    API.get('/analytics/overview'), API.get('/analytics/passes-timeline'),
    API.get('/analytics/station-utilization'), API.get('/analytics/downlink-by-sat'),
  ]);
  view.innerHTML = '';
  view.append(el('div', { class: 'grid g-4' },
    kpi('Спутников', ov.satellites), kpi('Пролётов / 24ч', ov.passesNext24h),
    kpi('Нисходящий объём', ov.downlinkMB + ' МБ'), kpi('Кадров', ov.telemetryFrames.toLocaleString('ru'))));

  const tlCard = el('div', { class: 'card span-2' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.analytics }), 'Пролёты по часам (−6ч … +24ч)'));
  const tlCv = el('canvas'); tlCard.append(tlCv);
  const dlCard = el('div', { class: 'card' }, el('h2', {}, 'Средний нисходящий поток по КА'));
  const dlCv = el('canvas'); dlCard.append(dlCv);
  view.append(el('div', { class: 'grid g-3', style: 'margin-top:16px' }, tlCard, dlCard));

  const utilCard = el('div', { class: 'card', style: 'margin-top:16px' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.stations }), 'Загрузка станций'));
  const t = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Станция'), el('th', {}, 'Пролётов'), el('th', {}, 'Средний угол'), el('th', {}, 'Забронировано'), el('th', {}, ''))));
  const tb = el('tbody'); t.append(tb);
  const maxP = Math.max(...util.rows.map((r) => Number(r.passes)), 1);
  for (const r of util.rows) {
    tb.append(el('tr', {}, el('td', {}, r.station), el('td', { class: 'mono' }, r.passes),
      el('td', { class: 'mono' }, r.avg_el + '°'), el('td', { class: 'mono' }, r.booked),
      el('td', {}, el('div', { style: 'height:8px;background:var(--line);border-radius:4px;overflow:hidden' },
        el('div', { style: `height:100%;width:${(r.passes / maxP * 100).toFixed(0)}%;background:var(--acc)` })))));
  }
  utilCard.append(t);
  view.append(utilCard);

  setTimeout(() => {
    Charts.bars(tlCv, tl.points.map((p) => ({ label: (p.hour || '').slice(11, 16), value: Number(p.c), color: '#ffc400' })), { height: 220 });
    Charts.bars(dlCv, dl.rows.slice(0, 8).map((r) => ({ label: (r.name || '').split(' ')[0], value: Math.round(r.avg_kbps), color: '#4a9eff' })), { height: 220 });
  }, 0);
}


async function viewFlights(view) {
  setHeader('Авиатрафик', 'воздушно-космическая обстановка · OpenSky ADS-B');
  await ensureStations();
  view.innerHTML = '';
  const canvas = el('canvas', { 'data-fill': '1' });
  const metric = (label, val) => { const v = el('div', { class: 'v' }, String(val)); return { node: el('div', { class: 'm' }, v, el('div', { class: 'l' }, label)), set: (x) => (v.textContent = String(x)) }; };
  const mAir = metric('В воздухе', '—'), mGrd = metric('На земле', '—'), mAlt = metric('Ср. высота', '—'), mSpd = metric('Ср. скорость', '—'), mSat = metric('Спутников', '—');
  const strip = el('div', { class: 'hud tl' }, el('div', { class: 'statstrip' }, mAir.node, mGrd.node, mAlt.node, mSpd.node, mSat.node));

  const tblBd = el('div', { class: 'bd', style: 'max-height:calc(100vh - 250px);overflow:auto;padding-top:0' });
  const tblPanel = el('div', { class: 'hud tr' },
    el('div', { class: 'hd' }, 'Борта в воздухе', el('span', { class: 'live' }, el('i'), 'live')), tblBd);
  const legend = el('div', { class: 'map-legend', style: 'left:auto;right:14px;bottom:14px' },
    leg('#ffc400', 'самолёты'), leg('#45c0e0', 'станции'), leg('#4a9eff', 'спутники'));
  const stage = el('div', { class: 'stage flat' }, canvas, strip, tblPanel, legend);
  view.append(stage);

  const m = startMap(canvas, { onSnap: (sats) => mSat.set(sats.length) });
  const refresh = async () => {
    try {
      const [f, s] = await Promise.all([API.get('/flights'), API.get('/flights/stats')]);
      m.setPlanes(f.flights);
      mAir.set(s.airborne); mGrd.set(s.onGround);
      mAlt.set((s.avgAltM / 1000).toFixed(1) + ' км'); mSpd.set(Math.round(s.avgSpeedMs * 3.6) + ' км/ч');
      tblBd.innerHTML = '';
      const t = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Рейс'), el('th', {}, 'Страна'), el('th', {}, 'Выс.'), el('th', {}, 'Скор.'), el('th', {}, 'Курс'))));
      const tb = el('tbody'); t.append(tb);
      for (const fl of f.flights.filter((x) => !x.onGround).sort((a, b) => b.altM - a.altM).slice(0, 80)) {
        tb.append(el('tr', {}, el('td', { class: 'mono' }, fl.callsign), el('td', { class: 'sm mut' }, fl.country),
          el('td', { class: 'mono' }, (fl.altM / 1000).toFixed(1)), el('td', { class: 'mono' }, Math.round(fl.velMs * 3.6)),
          el('td', { class: 'mono' }, fl.hdg + '°')));
      }
      tblBd.append(t);
    } catch (_) {}
  };
  await refresh();
  State.dash = setInterval(refresh, 9000);
}


async function viewProfile(view) {
  setHeader('Профиль', 'учётная запись');
  const u = State.user;
  view.innerHTML = '';
  const dn = el('input', { value: u.display_name });
  const cp = el('input', { type: 'password' }), np = el('input', { type: 'password' });
  const m1 = el('div', { class: 'msg' }), m2 = el('div', { class: 'msg' });
  view.append(el('div', { class: 'grid g-2' },
    el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.profile }), 'Данные'),
      el('label', {}, 'Логин'), el('input', { value: u.login, disabled: '' }),
      el('label', {}, 'Отображаемое имя'), dn,
      el('label', {}, 'Роль'), el('input', { value: roleName(u.role) + ' · ' + u.org, disabled: '' }),
      el('button', { class: 'btn', style: 'margin-top:14px', onclick: async () => { try { await API.post('/profile', { displayName: dn.value }); State.user.display_name = dn.value; m1.className = 'msg ok'; m1.textContent = 'Сохранено'; renderShell(); route(); } catch (e) { m1.className = 'msg err'; m1.textContent = e.message; } } }, 'Сохранить'), m1),
    el('div', { class: 'card' }, el('h2', {}, 'Смена пароля'),
      el('label', {}, 'Текущий пароль'), cp, el('label', {}, 'Новый пароль'), np,
      el('button', { class: 'btn', style: 'margin-top:14px', onclick: async () => { try { await API.post('/profile/password', { current: cp.value, next: np.value }); m2.className = 'msg ok'; m2.textContent = 'Пароль изменён'; cp.value = np.value = ''; } catch (e) { m2.className = 'msg err'; m2.textContent = e.message; } } }, 'Изменить'), m2)));
}
async function viewTokens(view) {
  setHeader('API-токены', 'программный доступ к сети');
  const render = async () => {
    const { tokens } = await API.get('/tokens');
    view.innerHTML = '';
    const t = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Название'), el('th', {}, 'Токен'), el('th', {}, 'Создан'), el('th', {}, ''))));
    const tb = el('tbody'); t.append(tb);
    for (const tk of tokens) tb.append(el('tr', {}, el('td', {}, tk.name), el('td', { class: 'mono sm' }, tk.token), el('td', { class: 'sm dim' }, tk.created_at),
      el('td', {}, el('button', {
        class: 'btn sm ghost',
        onclick: async () => {
          const c = await API.get('/tokens/' + tk.id + '/revoke-confirm');
          if (confirm(c.message)) { await API.del('/tokens/' + tk.id); toast('Токен отозван'); render(); }
        },
      }, 'Отозвать'))));
    if (!tokens.length) tb.append(el('tr', {}, el('td', { colspan: 4 }, el('div', { class: 'empty' }, 'токенов нет'))));
    const name = el('input', { placeholder: 'Интеграция ЦУП' });
    view.append(el('div', { class: 'card' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.tokens }), 'Токены'), el('div', { style: 'overflow:auto' }, t)),
      el('div', { class: 'card', style: 'margin-top:14px' }, el('h2', {}, 'Новый токен'), el('div', { class: 'row' }, name),
        el('button', { class: 'btn', style: 'margin-top:12px', onclick: async () => { const r = await API.post('/tokens', { name: name.value }); toast('Токен выпущен: ' + r.token.token, 'ok'); render(); } }, 'Выпустить')));
  };
  await render();
}
async function viewSettings(view) {
  setHeader('Настройки', 'параметры интерфейса');
  const { settings } = await API.get('/settings');
  view.innerHTML = '';
  const units = el('select'); ['metric', 'imperial'].forEach((u) => units.append(el('option', { value: u, selected: settings.units === u ? '' : null }, u === 'metric' ? 'Метрические' : 'Имперские')));
  const tz = el('input', { value: settings.tz });
  const theme = el('select'); ['mission', 'dark'].forEach((t) => theme.append(el('option', { value: t, selected: settings.theme === t ? '' : null }, t)));
  const m = el('div', { class: 'msg' });
  view.append(el('div', { class: 'card', style: 'max-width:560px' }, el('h2', {}, el('span', { class: 'hicon', html: ICONS.settings }), 'Параметры'),
    el('label', {}, 'Единицы'), units, el('label', {}, 'Часовой пояс'), tz, el('label', {}, 'Тема'), theme,
    el('button', { class: 'btn', style: 'margin-top:16px', onclick: async () => { try { await API.post('/settings', { units: units.value, tz: tz.value, theme: theme.value }); m.className = 'msg ok'; m.textContent = 'Сохранено'; } catch (e) { m.className = 'msg err'; m.textContent = e.message; } } }, 'Сохранить'), m));
}
