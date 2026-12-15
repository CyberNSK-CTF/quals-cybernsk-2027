'use strict';

const ch = require('./clickhouse');
const config = require('../config');
const { migrate } = require('./migrate');
const { loadFleet } = require('../lib/tle');
const orbit = require('../lib/orbit');
const { generateFrames } = require('../lib/telemetry');
const { hashPass, rid } = require('../lib/ids');
const crypto = require('crypto');

const fmt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

const STATIONS = [
  { id: 'gs-msk', name: 'Москва-Центр', code: 'RU-MSK', lat: 55.75, lon: 37.62, alt: 180, status: 'operational', antenna: '3.7m X/S', gpt: 12 },
  { id: 'gs-nsk', name: 'Новосибирск', code: 'RU-NSK', lat: 55.03, lon: 82.92, alt: 150, status: 'operational', antenna: '5.0m S/UHF', gpt: 8 },
  { id: 'gs-bkn', name: 'Байконур-9', code: 'KZ-BKN', lat: 45.96, lon: 63.31, alt: 90, status: 'degraded', antenna: '2.4m UHF', gpt: 4 },
  { id: 'gs-svl', name: 'Свальбард-N', code: 'NO-SVL', lat: 78.23, lon: 15.39, alt: 450, status: 'operational', antenna: '7.3m Ka', gpt: 20 },
];

async function truncate(tables) {
  for (const t of tables) {
    try { await ch.command(`TRUNCATE TABLE IF EXISTS ${t}`); } catch (_) {}
  }
}

async function seed() {
  await migrate();
  await truncate(['users', 'stations', 'satellites', 'passes', 'telemetry_frames', 'dispatches', 'events', 'user_settings', 'api_tokens']);


  await ch.insert('stations', STATIONS);


  const flightPass = crypto.randomBytes(9).toString('hex');
  const svc = config.serviceOperator;
  const users = [
    { login: 'demo', pass_hash: hashPass('demo12345'), display_name: 'Оператор Демо', role: 'operator', org: 'ОП-3', created_at: '2026-01-11 09:20:00', updated_at: fmt(Date.now()) },
    { login: 'flight', pass_hash: hashPass(flightPass), display_name: 'Флайт-директор', role: 'master', org: 'ЦУП', created_at: '2025-12-02 07:00:00', updated_at: fmt(Date.now()) },
    { login: 'a.orlova', pass_hash: hashPass(crypto.randomBytes(8).toString('hex')), display_name: 'А. Орлова', role: 'operator', org: 'ОП-5', created_at: '2026-02-18 12:03:00', updated_at: fmt(Date.now()) },
    { login: svc.login, pass_hash: hashPass(crypto.randomBytes(10).toString('hex')), display_name: svc.displayName, role: 'engineer', org: svc.org, created_at: '2026-02-03 08:40:00', updated_at: fmt(Date.now()) },
  ];
  await ch.insert('users', users);
  await ch.insert('user_settings', users.map((u) => ({ login: u.login, units: 'metric', tz: 'UTC', theme: 'mission', updated_at: fmt(Date.now()) })));


  await ch.insert('api_tokens', [{ id: svc.tokenId, login: svc.login, name: svc.tokenName, token: '', revoked: 0, created_at: '2026-02-03 08:41:00' }]);


  const fleet = await loadFleet({ live: process.env.SEED_LIVE !== '0' });
  await ch.insert('satellites', fleet.map((s) => ({
    id: s.id, norad: s.norad, name: s.name, mission: s.mission, band: s.band, kind: s.kind,
    tle1: s.tle1, tle2: s.tle2, updated_at: fmt(Date.now()),
  })));
  console.log(`seed: fleet ${fleet.length} sats (${fleet[0] && fleet[0].source})`);


  const nowMs = Date.now();
  const from = new Date(nowMs - 8 * 3600 * 1000);
  const passRows = [];
  for (const s of fleet) {
    const rec = orbit.satrec(s.tle1, s.tle2);
    for (const st of STATIONS) {
      let preds;
      try { preds = orbit.predictPasses(rec, st, from, 40, 5, 30); } catch (_) { continue; }
      for (const p of preds) {
        const aosMs = p.aos.getTime(), losMs = p.los.getTime();
        let status = 'predicted';
        if (losMs < nowMs) status = 'completed';
        else if (aosMs <= nowMs && nowMs <= losMs) status = 'active';
        passRows.push({
          id: `pass-${s.norad}-${st.id}-${Math.floor(aosMs / 1000)}`,
          norad: s.norad, sat_id: s.id, station_id: st.id,
          aos: fmt(aosMs), los: fmt(losMs),
          max_elevation: p.maxEl, aos_az: p.aosAz, los_az: p.losAz,
          duration_s: p.durationS, status, operator: '', updated_at: fmt(Date.now()),
        });
      }
    }
  }
  await ch.insert('passes', passRows);
  console.log(`seed: passes ${passRows.length}`);


  const completed = passRows.filter((p) => p.status === 'completed')
    .sort((a, b) => new Date(b.aos) - new Date(a.aos)).slice(0, 60);
  let frameCount = 0;
  for (const p of completed) {
    const frames = generateFrames(p, 90);
    await ch.insert('telemetry_frames', frames);
    frameCount += frames.length;
  }
  console.log(`seed: telemetry ${frameCount} frames over ${completed.length} passes`);


  const ops = [
    ['track', 'Наведение антенны и сопровождение'],
    ['downlink', 'Сброс телеметрии'],
    ['uplink-beacon', 'Отправка служебного маяка'],
    ['snapshot', 'Заказ снимка полезной нагрузки'],
  ];
  const disp = [];
  for (let i = 0; i < 14; i++) {
    const [op, name] = ops[i % ops.length];
    const s = fleet[i % fleet.length];
    disp.push({ id: rid('op'), operator: 'demo', op, op_name: name, sat_id: s.id, pass_id: '', params: '{}', status: 'accepted', ts: fmt(nowMs - i * 1900 * 1000) });
  }
  await ch.insert('dispatches', disp);


  const sev = ['info', 'warning', 'critical'];
  const evMsgs = [
    ['info', 'gs-svl', 'Станция Свальбард-N: приём HRPT завершён без ошибок'],
    ['warning', '', 'Станция Байконур-9 в состоянии degraded: снижена доступность UHF'],
    ['info', '', 'Обновлены эфемериды флота из каталога NORAD'],
    ['warning', 'sat-25338', 'NOAA 15: повышенная температура АКБ на теневом участке'],
    ['critical', 'sat-7530', 'AO-7: потеря несущей на нисходящем канале, требуется диагностика'],
    ['info', '', 'Плановое ТО антенны 3.7m на Москва-Центр перенесено'],
    ['info', 'sat-25544', 'ISS: подтверждён следующий сеанс связи'],
  ];
  const events = evMsgs.map((m, i) => ({ id: rid('ev'), ts: fmt(nowMs - i * 2600 * 1000), severity: m[0], source: m[1] ? 'sat' : 'network', sat_id: m[1], message: m[2] }));
  await ch.insert('events', events);

  if (process.env.NODE_ENV !== 'production') console.log('flight master password (dev):', flightPass);
  console.log('seed: done');
}

if (require.main === module) {
  seed().then(() => process.exit(0)).catch((e) => { console.error('seed failed:', e); process.exit(1); });
}

module.exports = { seed, STATIONS };
