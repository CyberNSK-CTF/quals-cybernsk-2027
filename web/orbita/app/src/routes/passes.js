'use strict';

const express = require('express');
const ch = require('../db/clickhouse');
const { requireAuth } = require('../middleware/auth');
const { asyncH } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth);

router.get('/', asyncH(async (req, res) => {
  const where = [];
  const params = {};
  if (req.query.satId) { where.push('sat_id = {sat:String}'); params.sat = req.query.satId; }
  if (req.query.stationId) { where.push('station_id = {st:String}'); params.st = req.query.stationId; }
  if (req.query.upcoming) where.push('los > now()');
  if (req.query.mine) { where.push('operator = {op:String}'); params.op = req.user.login; }
  where.push('duration_s >= 60');
  const limit = Math.min(Number(req.query.limit) || 60, 300);
  const sql = `SELECT p.id AS id, p.sat_id AS sat_id, s.name AS sat_name, p.norad AS norad,
      p.station_id AS station_id, st.name AS station_name,
      p.aos AS aos, p.los AS los, p.max_elevation AS max_elevation,
      p.aos_az AS aos_az, p.los_az AS los_az, p.duration_s AS duration_s,
      p.status AS status, p.operator AS operator
    FROM passes p FINAL
    LEFT JOIN satellites s FINAL ON s.id = p.sat_id
    LEFT JOIN stations st FINAL ON st.id = p.station_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY p.aos LIMIT ${limit}`;
  res.json({ passes: await ch.query(sql, params) });
}));

router.get('/:id', asyncH(async (req, res) => {
  const p = await ch.queryOne(
    `SELECT p.*, s.name AS sat_name, st.name AS station_name
     FROM passes p FINAL LEFT JOIN satellites s FINAL ON s.id=p.sat_id
     LEFT JOIN stations st FINAL ON st.id=p.station_id WHERE p.id = {id:String}`,
    { id: req.params.id });
  if (!p) return res.status(404).json({ error: 'not found' });
  res.json({ pass: p });
}));

router.post('/:id/book', asyncH(async (req, res) => {
  const p = await ch.queryOne('SELECT * FROM passes FINAL WHERE id = {id:String}', { id: req.params.id });
  if (!p) return res.status(404).json({ error: 'not found' });
  if (p.operator && p.operator !== req.user.login) return res.status(409).json({ error: 'Слот уже забронирован' });
  const fmt = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  await ch.insert('passes', [{ ...p, operator: req.user.login, status: 'booked', updated_at: fmt() }]);
  res.json({ ok: true });
}));

module.exports = router;
