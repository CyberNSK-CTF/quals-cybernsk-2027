'use strict';

const crypto = require('crypto');

const rid = (prefix, n = 4) => `${prefix}-${crypto.randomBytes(n).toString('hex')}`;
const hashPass = (p) => crypto.createHash('sha256').update(String(p), 'utf8').digest('hex');


function seededRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (const c of String(seedStr)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

module.exports = { rid, hashPass, seededRng };
