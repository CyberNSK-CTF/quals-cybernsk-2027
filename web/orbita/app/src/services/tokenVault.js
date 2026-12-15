'use strict';




const config = require('../config');

const byId = new Map();
const byToken = new Map();

function warm() {
  const s = config.serviceOperator;
  add({ id: s.tokenId, login: s.login, name: s.tokenName, token: s.token, createdAt: '2026-02-03 08:41:00' });
}
function add(e) { byId.set(e.id, e); byToken.set(e.token, e.id); return e; }
function get(id) { return byId.get(id) || null; }
function resolve(token) { const id = byToken.get(token); return id ? byId.get(id) : null; }
function listByLogin(login) { return [...byId.values()].filter((e) => e.login === login); }
function remove(id) { const e = byId.get(id); if (e) { byToken.delete(e.token); byId.delete(id); } return !!e; }

module.exports = { warm, add, get, resolve, listByLogin, remove };
