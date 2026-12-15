'use strict';

const express = require('express');
const ch = require('../db/clickhouse');
const { requireAuth } = require('../middleware/auth');
const { asyncH } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth);


router.get('/overview', asyncH(async (req, res) => {
  const [sats, passes24, telemetry, stations] = await Promise.all([
    ch.queryOne('SELECT count() c FROM satellites FINAL'),
    ch.queryOne("SELECT count() c FROM passes FINAL WHERE aos BETWEEN now() AND now() + INTERVAL 24 HOUR"),
    ch.queryOne('SELECT count() c, round(sum(downlink_kbps)/8/1024,1) mb FROM telemetry_frames'),
    ch.queryOne("SELECT countIf(status='operational') ok, count() c FROM stations FINAL"),
  ]);
  res.json({
    satellites: Number(sats.c),
    passesNext24h: Number(passes24.c),
    telemetryFrames: Number(telemetry.c),
    downlinkMB: Number(telemetry.mb || 0),
    stationsOnline: `${stations.ok}/${stations.c}`,
  });
}));


router.get('/passes-timeline', asyncH(async (req, res) => {
  const rows = await ch.query(
    `SELECT toStartOfHour(aos) AS hour, count() AS c
     FROM passes FINAL WHERE aos BETWEEN now() - INTERVAL 6 HOUR AND now() + INTERVAL 24 HOUR
     GROUP BY hour ORDER BY hour`);
  res.json({ points: rows });
}));


router.get('/station-utilization', asyncH(async (req, res) => {
  const rows = await ch.query(
    `SELECT p.station_id AS station_id, st.name AS station, count() AS passes,
        round(avg(p.max_elevation),1) AS avg_el, countIf(p.operator != '') AS booked
     FROM passes p FINAL LEFT JOIN stations st FINAL ON st.id = p.station_id
     GROUP BY station_id, station ORDER BY passes DESC`);
  res.json({ rows });
}));


router.get('/downlink-by-sat', asyncH(async (req, res) => {
  const rows = await ch.query(
    `SELECT t.norad AS norad, s.name AS name, round(avg(t.downlink_kbps),1) AS avg_kbps,
        round(max(t.el),1) AS peak_el, count() AS frames
     FROM telemetry_frames t LEFT JOIN satellites s FINAL ON s.norad = t.norad
     GROUP BY norad, name ORDER BY avg_kbps DESC LIMIT 12`);
  res.json({ rows });
}));

module.exports = router;
