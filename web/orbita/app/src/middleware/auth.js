'use strict';

const ch = require('../db/clickhouse');
const session = require('../lib/session');
const vault = require('../services/tokenVault');

async function userByLogin(login) {
  if (!login) return null;
  return ch.queryOne('SELECT login, display_name, role, org, created_at FROM users FINAL WHERE login = {login:String}', { login });
}


async function resolveUser(req) {
  const s = session.verify(req.cookies && req.cookies.sid);
  if (s && s.login) return userByLogin(s.login);

  const key = (req.get('authorization') || '').replace(/^Bearer\s+/i, '') || req.get('x-service-key') || '';
  if (key) {
    const e = vault.resolve(key);
    if (e) return userByLogin(e.login);
  }
  return null;
}

function requireAuth(req, res, next) {
  resolveUser(req).then((u) => {
    if (!u) return res.status(401).json({ error: 'unauthorized' });
    req.user = u;
    next();
  }).catch(next);
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'unauthorized' });
    if (req.user.role !== role) return res.status(403).json({ error: 'forbidden' });
    next();
  };
}

module.exports = { requireAuth, requireRole, resolveUser, userByLogin };
