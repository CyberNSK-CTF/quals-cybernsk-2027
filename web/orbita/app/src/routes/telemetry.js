'use strict';

const express = require('express');
const ch = require('../db/clickhouse');
const { generateFrames } = require('../lib/telemetry');
const { requireAuth } = require('../middleware/auth');
const { asyncH } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth);


router.get('/:passId', asyncH(async (req, res) => {
  const p = await ch.queryOne(
    `SELECT p.*, s.name AS sat_name, st.name AS station_name
     FROM passes p FINAL LEFT JOIN satellites s FINAL ON s.id=p.sat_id
     LEFT JOIN stations st FINAL ON st.id=p.station_id WHERE p.id = {id:String}`,
    { id: req.params.passId });
  if (!p) return res.status(404).json({ error: 'not found' });

  let frames = await ch.query(
    'SELECT t, ts, el, az, rssi, batt, temp, att_x, att_y, att_z, ber, downlink_kbps FROM telemetry_frames WHERE pass_id = {id:String} ORDER BY t',
    { id: req.params.passId });
  let source = 'archive';
  if (!frames.length) { frames = generateFrames(p, 90); source = 'model'; }

  res.json({ passId: p.id, satName: p.sat_name, station: p.station_name, status: p.status, source, frames });
}));

module.exports = router;
