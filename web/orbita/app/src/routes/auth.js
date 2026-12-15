'use strict';

const express = require('express');
const ch = require('../db/clickhouse');
const session = require('../lib/session');
const { hashPass } = require('../lib/ids');
const { requireAuth } = require('../middleware/auth');
const { asyncH } = require('../middleware/errors');

const router = express.Router();
const fmt = () => new Date().toISOString().slice(0, 19).replace('T', ' ');


router.post('/register', (req, res) => {
  res.status(403).json({ error: 'Регистрация закрыта. Обратитесь к администратору сети.' });
});

router.post('/login', asyncH(async (req, res) => {
  const { login, password } = req.body || {};
  const u = await ch.queryOne('SELECT login, pass_hash FROM users FINAL WHERE login = {l:String}', { l: String(login || '') });
  if (!u || u.pass_hash !== hashPass(String(password || ''))) return res.status(401).json({ error: 'Неверный логин или пароль' });
  res.cookie('sid', session.sign({ login: u.login }), { httpOnly: true, sameSite: 'lax' });
  res.json({ ok: true });
}));

router.post('/logout', (req, res) => { res.clearCookie('sid'); res.json({ ok: true }); });

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

module.exports = router;
