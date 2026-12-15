'use strict';

const express = require('express');
const flights = require('../services/flights');
const { requireAuth } = require('../middleware/auth');
const { asyncH } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth);

router.get('/', asyncH(async (req, res) => {
  const c = await flights.get();
  res.json({ time: c.time, count: c.flights.length, bbox: flights.BBOX, flights: c.flights });
}));

router.get('/stats', asyncH(async (req, res) => {
  const c = await flights.get();
  const air = c.flights.filter((f) => !f.onGround);
  const byCountry = {};
  for (const f of c.flights) byCountry[f.country] = (byCountry[f.country] || 0) + 1;
  const top = Object.entries(byCountry).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([country, n]) => ({ country, n }));
  res.json({
    total: c.flights.length,
    airborne: air.length,
    onGround: c.flights.length - air.length,
    avgAltM: air.length ? Math.round(air.reduce((s, f) => s + f.altM, 0) / air.length) : 0,
    avgSpeedMs: air.length ? Math.round(air.reduce((s, f) => s + f.velMs, 0) / air.length) : 0,
    topCountries: top,
  });
}));

module.exports = router;
