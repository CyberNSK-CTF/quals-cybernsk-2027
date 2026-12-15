'use strict';


const ch = require('../db/clickhouse');
const orbit = require('../lib/orbit');

let fleet = [];
let recs = new Map();
let stations = [];

async function warm() {
  fleet = await ch.query('SELECT id, norad, name, mission, band, kind, tle1, tle2 FROM satellites FINAL ORDER BY name');
  recs = new Map();
  for (const s of fleet) {
    try { recs.set(s.id, orbit.satrec(s.tle1, s.tle2)); } catch (_) {}
  }
  stations = await ch.query('SELECT * FROM stations FINAL ORDER BY name');
  return { sats: fleet.length, stations: stations.length };
}

function getFleet() { return fleet; }
function getStations() { return stations; }
function getSat(id) { return fleet.find((s) => s.id === id) || null; }

function positionOf(id, date = new Date()) {
  const rec = recs.get(id);
  if (!rec) return null;
  return orbit.subpoint(rec, date);
}


function snapshot(date = new Date()) {
  return fleet.map((s) => {
    const p = orbit.subpoint(recs.get(s.id), date);
    return p ? { id: s.id, norad: s.norad, name: s.name, kind: s.kind, band: s.band, lat: +p.lat.toFixed(3), lon: +p.lon.toFixed(3), altKm: +p.altKm.toFixed(1), speedKms: +p.speedKms.toFixed(2) } : null;
  }).filter(Boolean);
}

function track(id, date = new Date(), minutes = 95, stepSec = 30) {
  const rec = recs.get(id);
  if (!rec) return [];
  return orbit.groundTrack(rec, date, minutes, stepSec);
}


function lookAnglesAll(id, date = new Date()) {
  const rec = recs.get(id);
  if (!rec) return [];
  return stations.map((st) => {
    const la = orbit.lookAngles(rec, st, date);
    return la ? { stationId: st.id, station: st.name, az: +la.az.toFixed(1), el: +la.el.toFixed(1), rangeKm: +la.rangeKm.toFixed(0), visible: la.el > 0 } : null;
  }).filter(Boolean);
}

module.exports = { warm, getFleet, getStations, getSat, positionOf, snapshot, track, lookAnglesAll };
