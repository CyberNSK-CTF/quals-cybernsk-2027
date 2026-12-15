'use strict';




const https = require('https');

const BBOX = { lamin: 35, lomin: -15, lamax: 72, lomax: 110 };
const REFRESH_MS = 25000;
const CAP = 600;

let cache = { time: 0, fetchedAt: 0, flights: [] };
let fetching = false;

function httpJson(url, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: timeoutMs, headers: { 'user-agent': 'orbita-gsaas/3.2' } }, (r) => {
      if (r.statusCode !== 200) { r.resume(); return reject(new Error('status ' + r.statusCode)); }
      let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

function parse(states) {
  const out = [];
  for (const s of states || []) {
    const lon = s[5], lat = s[6];
    if (lon == null || lat == null) continue;
    out.push({
      icao: s[0],
      callsign: (s[1] || '').trim() || '—',
      country: s[2] || '',
      lon, lat,
      altM: s[7] != null ? Math.round(s[7]) : (s[13] != null ? Math.round(s[13]) : 0),
      onGround: !!s[8],
      velMs: s[9] != null ? Math.round(s[9]) : 0,
      hdg: s[10] != null ? Math.round(s[10]) : 0,
      vr: s[11] || 0,
    });
    if (out.length >= CAP) break;
  }
  return out;
}

async function refresh() {
  if (fetching) return;
  fetching = true;
  try {
    const url = `https://opensky-network.org/api/states/all?lamin=${BBOX.lamin}&lomin=${BBOX.lomin}&lamax=${BBOX.lamax}&lomax=${BBOX.lomax}`;
    const j = await httpJson(url);
    cache = { time: j.time || Math.floor(Date.now() / 1000), fetchedAt: Date.now(), flights: parse(j.states) };
  } catch (_) {
    cache.fetchedAt = Date.now() - REFRESH_MS + 8000;
  } finally {
    fetching = false;
  }
}

async function get() {
  if (Date.now() - cache.fetchedAt > REFRESH_MS) refresh();
  if (!cache.flights.length && !fetching) await refresh();
  return cache;
}

module.exports = { get, BBOX };
