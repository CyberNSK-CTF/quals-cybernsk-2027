'use strict';

const { seededRng } = require('./ids');




function generateFrames(pass, frames = 90) {
  const rnd = seededRng(pass.id);
  const out = [];
  const aos = new Date(pass.aos).getTime();
  const dur = (new Date(pass.los).getTime() - aos) / 1000;
  let batt = 72 + rnd() * 22;
  let temp = -12 + rnd() * 10;
  for (let i = 0; i < frames; i++) {
    const frac = i / (frames - 1);
    const el = pass.max_elevation * Math.sin(frac * Math.PI);
    const az = (pass.aos_az + (pass.los_az - pass.aos_az) * frac + 360) % 360;
    const rssi = -122 + el * 0.62 + (rnd() - 0.5) * 3.5;
    const dl = Math.max(0, el * 22 + (rnd() - 0.5) * 40);
    batt += (rnd() - 0.46) * 0.12;
    temp += (rnd() - 0.5) * 0.35;
    out.push({
      pass_id: pass.id,
      norad: pass.norad,
      t: i,
      ts: fmt(aos + frac * dur * 1000),
      el: +el.toFixed(2),
      az: +az.toFixed(1),
      rssi: +rssi.toFixed(1),
      batt: +batt.toFixed(2),
      temp: +temp.toFixed(2),
      att_x: +((rnd() - 0.5) * 2).toFixed(3),
      att_y: +((rnd() - 0.5) * 2).toFixed(3),
      att_z: +((rnd() - 0.5) * 2).toFixed(3),
      ber: +(rnd() * 1e-5).toFixed(9),
      downlink_kbps: +dl.toFixed(1),
    });
  }
  return out;
}

function fmt(ms) {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

module.exports = { generateFrames };
