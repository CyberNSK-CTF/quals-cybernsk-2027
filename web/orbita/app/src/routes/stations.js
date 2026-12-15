'use strict';

const express = require('express');
const ch = require('../db/clickhouse');
const { requireAuth } = require('../middleware/auth');
const { asyncH } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth);

router.get('/', asyncH(async (req, res) => {
  const stations = await ch.query('SELECT * FROM stations FINAL ORDER BY name');
  const util = await ch.query(
    `SELECT station_id, count() AS booked FROM passes FINAL WHERE operator != '' GROUP BY station_id`);
  const byId = Object.fromEntries(util.map((u) => [u.station_id, u.booked]));
  res.json({ stations: stations.map((s) => ({ ...s, booked: Number(byId[s.id] || 0) })) });
}));

module.exports = router;
