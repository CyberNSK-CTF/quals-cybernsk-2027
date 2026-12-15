'use strict';


const sat = require('satellite.js');

const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

function satrec(tle1, tle2) {
  return sat.twoline2satrec(tle1, tle2);
}


function subpoint(rec, date) {
  const pv = sat.propagate(rec, date);
  if (!pv || !pv.position) return null;
  const gmst = sat.gstime(date);
  const gd = sat.eciToGeodetic(pv.position, gmst);
  let v = 0;
  if (pv.velocity) {
    const { x, y, z } = pv.velocity;
    v = Math.sqrt(x * x + y * y + z * z);
  }
  return {
    lat: sat.degreesLat(gd.latitude),
    lon: sat.degreesLong(gd.longitude),
    altKm: gd.height,
    speedKms: v,
  };
}


function lookAngles(rec, station, date) {
  const pv = sat.propagate(rec, date);
  if (!pv || !pv.position) return null;
  const gmst = sat.gstime(date);
  const ecf = sat.eciToEcf(pv.position, gmst);
  const observer = {
    longitude: station.lon * RAD,
    latitude: station.lat * RAD,
    height: (station.alt || 0) / 1000,
  };
  const la = sat.ecfToLookAngles(observer, ecf);
  return {
    az: (la.azimuth * DEG + 360) % 360,
    el: la.elevation * DEG,
    rangeKm: la.rangeSat,
  };
}


function groundTrack(rec, date, minutes = 95, stepSec = 30) {
  const pts = [];
  for (let s = 0; s <= minutes * 60; s += stepSec) {
    const p = subpoint(rec, new Date(date.getTime() + s * 1000));
    if (p) pts.push([+p.lat.toFixed(3), +p.lon.toFixed(3)]);
  }
  return pts;
}


function predictPasses(rec, station, from, hours = 24, minEl = 5, stepSec = 30) {
  const passes = [];
  const end = from.getTime() + hours * 3600 * 1000;
  let inPass = false;
  let cur = null;
  for (let t = from.getTime(); t <= end; t += stepSec * 1000) {
    const d = new Date(t);
    const la = lookAngles(rec, station, d);
    if (!la) continue;
    if (la.el >= minEl) {
      if (!inPass) {
        inPass = true;
        cur = { aos: d, aosAz: la.az, maxEl: la.el, maxElAt: d, los: d, losAz: la.az };
      } else if (la.el > cur.maxEl) {
        cur.maxEl = la.el; cur.maxElAt = d;
      }
      cur.los = d; cur.losAz = la.az;
    } else if (inPass) {
      inPass = false;
      passes.push(cur);
      cur = null;
    }
  }
  if (inPass && cur) passes.push(cur);
  return passes.map((p) => ({
    aos: p.aos,
    los: p.los,
    aosAz: +p.aosAz.toFixed(1),
    losAz: +p.losAz.toFixed(1),
    maxEl: +p.maxEl.toFixed(1),
    durationS: Math.round((p.los - p.aos) / 1000),
  }));
}

module.exports = { satrec, subpoint, lookAngles, groundTrack, predictPasses };
