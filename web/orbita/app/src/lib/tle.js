'use strict';


const https = require('https');
const path = require('path');

const FALLBACK = require(path.join(__dirname, '..', 'db', 'tle-fallback.json'));


const META = {
  25544: { mission: 'Пилотируемая станция / эксперименты', band: 'S', kind: 'station' },
  48274: { mission: 'Орбитальная станция', band: 'S', kind: 'station' },
  20580: { mission: 'Космическая обсерватория', band: 'S', kind: 'science' },
  25994: { mission: 'Дистанционное зондирование Земли', band: 'X', kind: 'eo' },
  27424: { mission: 'Гидрология и климат', band: 'X', kind: 'eo' },
  33591: { mission: 'Метеонаблюдение (APT/HRPT)', band: 'S', kind: 'weather' },
  28654: { mission: 'Метеонаблюдение (APT/HRPT)', band: 'S', kind: 'weather' },
  43013: { mission: 'Метеонаблюдение (VIIRS)', band: 'X', kind: 'weather' },
  37849: { mission: 'Климат и погода (VIIRS)', band: 'X', kind: 'weather' },
  49260: { mission: 'Оптическая съёмка суши', band: 'X', kind: 'eo' },
  39084: { mission: 'Оптическая съёмка суши', band: 'X', kind: 'eo' },
  40697: { mission: 'Мультиспектральная съёмка', band: 'X', kind: 'eo' },
  25338: { mission: 'Метеонаблюдение (APT)', band: 'UHF', kind: 'weather' },
  7530: { mission: 'Любительская связь', band: 'UHF', kind: 'amateur' },
};

function slug(name, norad) {
  return 'sat-' + norad;
}

function httpGet(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: timeoutMs }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => resolve(d));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

async function fetchLive(norad) {
  const url = `https://celestrak.org/NORAD/elements/gp.php?CATNR=${norad}&FORMAT=tle`;
  const text = await httpGet(url);
  const lines = text.trim().split(/\r?\n/);
  if (lines.length >= 3 && lines[1].startsWith('1 ') && lines[2].startsWith('2 ')) {
    return { name: lines[0].trim(), l1: lines[1].trim(), l2: lines[2].trim() };
  }
  throw new Error('bad TLE');
}


async function loadFleet({ live = true } = {}) {
  const fleet = [];
  for (const norad of Object.keys(META)) {
    const meta = META[norad];
    const fb = FALLBACK[norad];
    let tle = null;
    if (live) {
      try { tle = await fetchLive(norad); } catch (_) { tle = null; }
    }
    if (!tle && fb) tle = { name: fb.name, l1: fb.l1, l2: fb.l2 };
    if (!tle) continue;
    fleet.push({
      id: slug(tle.name, norad),
      norad: Number(norad),
      name: (fb && fb.name) || tle.name,
      mission: meta.mission,
      band: meta.band,
      kind: meta.kind,
      tle1: tle.l1,
      tle2: tle.l2,
      source: tle && live ? 'celestrak' : 'cache',
    });
  }
  return fleet;
}

module.exports = { loadFleet, META };
