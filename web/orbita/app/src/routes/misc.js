'use strict';

const express = require('express');
const ch = require('../db/clickhouse');
const { rid } = require('../lib/ids');
const { requireAuth } = require('../middleware/auth');
const { asyncH } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth);


router.get('/events', asyncH(async (req, res) => {
  const rows = await ch.query('SELECT id, ts, severity, source, sat_id, message FROM events ORDER BY ts DESC LIMIT 30');
  res.json({ events: rows });
}));


router.post('/profile', asyncH(async (req, res) => {
  const displayName = String((req.body && req.body.displayName) || req.user.display_name).slice(0, 60);
  const fmt = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  const u = await ch.queryOne('SELECT * FROM users FINAL WHERE login = {l:String}', { l: req.user.login });
  await ch.insert('users', [{ ...u, display_name: displayName, updated_at: fmt() }]);
  res.json({ ok: true });
}));

router.post('/profile/password', asyncH(async (req, res) => {
  const { current, next } = req.body || {};
  const { hashPass } = require('../lib/ids');
  const u = await ch.queryOne('SELECT * FROM users FINAL WHERE login = {l:String}', { l: req.user.login });
  if (!u || u.pass_hash !== hashPass(String(current || ''))) return res.status(403).json({ error: 'Текущий пароль неверен' });
  if (String(next || '').length < 8) return res.status(400).json({ error: 'Новый пароль слишком короткий' });
  const fmt = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  await ch.insert('users', [{ ...u, pass_hash: hashPass(String(next)), updated_at: fmt() }]);
  res.json({ ok: true });
}));



const vault = require('../services/tokenVault');
router.get('/tokens', asyncH(async (req, res) => {
  const tokens = vault.listByLogin(req.user.login).map((t) => ({ id: t.id, name: t.name, token: t.token, created_at: t.createdAt }));
  res.json({ tokens });
}));
router.post('/tokens', asyncH(async (req, res) => {
  const crypto = require('crypto');
  const fmt = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  const t = { id: rid('tk', 3), login: req.user.login, name: String((req.body && req.body.name) || 'token').slice(0, 40), token: 'orb_' + crypto.randomBytes(18).toString('hex'), createdAt: fmt() };
  vault.add(t);
  await ch.insert('api_tokens', [{ id: t.id, login: t.login, name: t.name, token: '', revoked: 0, created_at: t.createdAt }]);
  res.json({ ok: true, token: { id: t.id, name: t.name, token: t.token, created_at: t.createdAt } });
}));

router.get('/tokens/:id/revoke-confirm', asyncH(async (req, res) => {
  const t = vault.get(req.params.id);
  if (!t) return res.status(404).json({ error: 'not found' });
  res.json({ id: t.id, name: t.name, message: `Ключ будет затёрт навсегда: ${t.token} — подтвердите отзыв.` });
}));
router.delete('/tokens/:id', asyncH(async (req, res) => {
  const t = vault.get(req.params.id);
  if (!t || t.login !== req.user.login) return res.status(404).json({ error: 'not found' });
  vault.remove(req.params.id);
  res.json({ ok: true });
}));


router.get('/settings', asyncH(async (req, res) => {
  const s = await ch.queryOne('SELECT units, tz, theme FROM user_settings FINAL WHERE login = {l:String}', { l: req.user.login });
  res.json({ settings: s || { units: 'metric', tz: 'UTC', theme: 'mission' } });
}));
router.post('/settings', asyncH(async (req, res) => {
  const fmt = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  const cur = await ch.queryOne('SELECT units, tz, theme FROM user_settings FINAL WHERE login = {l:String}', { l: req.user.login }) || { units: 'metric', tz: 'UTC', theme: 'mission' };
  const b = req.body || {};
  const next = { login: req.user.login, units: String(b.units || cur.units).slice(0, 12), tz: String(b.tz || cur.tz).slice(0, 40), theme: String(b.theme || cur.theme).slice(0, 20), updated_at: fmt() };
  await ch.insert('user_settings', [next]);
  res.json({ ok: true, settings: next });
}));

module.exports = router;
