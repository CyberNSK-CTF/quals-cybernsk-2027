'use strict';

const express = require('express');
const multer = require('multer');
const ch = require('../db/clickhouse');
const { rid } = require('../lib/ids');
const { runManifest } = require('../lib/rpc');
const { requireAuth } = require('../middleware/auth');
const { asyncH } = require('../middleware/errors');
const vault = require('../services/tokenVault');
const config = require('../config');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 512 * 1024 } });
router.use(requireAuth);


function requireServiceKey(req, res, next) {
  const key = req.get('x-service-key') || (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const e = key && vault.resolve(key);
  if (!e || e.login !== config.serviceOperator.login) {
    return res.status(403).json({ error: 'warning! demo account!' });
  }
  req.serviceOp = e;
  next();
}

const OPS = {
  track: 'Наведение антенны и сопровождение',
  downlink: 'Сброс телеметрии',
  'uplink-beacon': 'Отправка служебного маяка',
  snapshot: 'Заказ снимка полезной нагрузки',
};

router.get('/ops', (req, res) => res.json({ ops: Object.entries(OPS).map(([id, name]) => ({ id, name })) }));

router.post('/dispatch', asyncH(async (req, res) => {
  const { op, satId, passId, params } = req.body || {};
  if (!OPS[op]) return res.status(400).json({ error: 'Неизвестная операция' });
  const rec = {
    id: rid('op'), operator: req.user.login, op, op_name: OPS[op],
    sat_id: satId || '', pass_id: passId || '',
    params: JSON.stringify(params || {}), status: 'accepted',
    ts: new Date().toISOString().slice(0, 19).replace('T', ' '),
  };
  await ch.insert('dispatches', [rec]);
  res.json({ ok: true, dispatch: rec, ack: `ACK ${rec.id} · ${OPS[op]} · очередь ЦУП` });
}));

router.get('/log', asyncH(async (req, res) => {
  const log = await ch.query(
    'SELECT id, op, op_name, sat_id, pass_id, params, status, ts FROM dispatches WHERE operator = {op:String} ORDER BY ts DESC LIMIT 50',
    { op: req.user.login });
  res.json({ log });
}));


router.get('/audit', asyncH(async (req, res) => {
  const field = String(req.query.field != null ? req.query.field : 'severity').slice(0, 600);
  const sql = `SELECT ${field} AS k, count() AS n FROM events GROUP BY k ORDER BY n DESC LIMIT 200`;
  try {
    const rows = await ch.query(sql);
    res.json({ ok: true, rows });
  } catch (e) {
    res.status(400).json({ ok: false, error: 'Не удалось построить сводку' });
  }
}));









function manifestApproved(node, depth = 0) {
  if (depth > 40 || node === null || typeof node !== 'object') return true;
  if (Array.isArray(node)) return node.every((n) => manifestApproved(n, depth + 1));
  if (node.$t === 'Template' && node.engine && node.engine !== 'text') return false;
  return Object.keys(node).every((k) => k === '$t' || manifestApproved(node[k], depth + 1));
}

router.post('/pipeline', requireServiceKey, express.json({ limit: '512kb' }), (req, res) => {
  const manifest = req.body;
  if (manifest == null || typeof manifest !== 'object') return res.status(400).json({ error: 'Пустой манифест' });
  if (!manifestApproved(manifest)) return res.status(422).json({ error: 'Манифест отклонён' });
  try {
    const result = runManifest(manifest);
    res.json({ ok: true, result });
  } catch (e) {
    res.status(400).json({ ok: false, error: 'Не удалось применить манифест' });
  }
});


router.post('/import', requireServiceKey, upload.single('manifest'), (req, res) => {
  try {
    let raw = '';
    if (req.file) raw = req.file.buffer.toString('utf8');
    else if (req.body && req.body.manifest) raw = String(req.body.manifest);
    if (!raw) return res.status(400).json({ error: 'Профиль не передан (поле manifest)' });
    const manifest = JSON.parse(raw);
    const result = runManifest(manifest);
    res.json({ ok: true, applied: true, result });
  } catch (e) {
    res.status(400).json({ ok: false, error: 'Не удалось применить профиль' });
  }
});

module.exports = router;
