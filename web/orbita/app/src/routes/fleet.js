'use strict';

const express = require('express');
const ch = require('../db/clickhouse');
const tracking = require('../services/tracking');
const { requireAuth } = require('../middleware/auth');
const { asyncH } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth);

router.get('/', asyncH(async (req, res) => {
  const sats = await ch.query('SELECT id, norad, name, mission, band, kind, tle1, tle2 FROM satellites FINAL ORDER BY name');
  const now = new Date();
  res.json({
    satellites: sats.map((s) => {
      const p = tracking.positionOf(s.id, now) || {};
      return {
        id: s.id, norad: s.norad, name: s.name, mission: s.mission, band: s.band, kind: s.kind,
        lat: p.lat != null ? +p.lat.toFixed(2) : null,
        lon: p.lon != null ? +p.lon.toFixed(2) : null,
        altKm: p.altKm != null ? +p.altKm.toFixed(0) : null,
        speedKms: p.speedKms != null ? +p.speedKms.toFixed(2) : null,
      };
    }),
  });
}));

router.get('/:id', asyncH(async (req, res) => {
  const s = await ch.queryOne('SELECT * FROM satellites FINAL WHERE id = {id:String}', { id: req.params.id });
  if (!s) return res.status(404).json({ error: 'not found' });
  const pos = tracking.positionOf(s.id) || null;
  const look = tracking.lookAnglesAll(s.id);
  const passes = await ch.query(
    'SELECT id, station_id, aos, los, max_elevation, duration_s, status, operator FROM passes FINAL WHERE sat_id = {id:String} AND los > now() ORDER BY aos LIMIT 8',
    { id: s.id });
  res.json({ satellite: s, position: pos, look, upcoming: passes });
}));

module.exports = router;
