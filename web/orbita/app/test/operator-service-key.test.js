'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const config = require('../src/config');
const vault = require('../src/services/tokenVault');


const posts = new Map();
const router = { use() {}, get() {}, post(route, ...handlers) { posts.set(route, handlers); } };
const noop = () => {};
const dependencies = {
  express: { Router: () => router, json: () => noop },
  multer: Object.assign(() => ({ single: () => noop }), { memoryStorage: () => ({}) }),
  '../db/clickhouse': {},
  '../lib/ids': { rid: noop },
  '../lib/rpc': { runManifest: noop },
  '../middleware/auth': { requireAuth: noop },
  '../middleware/errors': { asyncH: (fn) => fn },
  '../services/tokenVault': vault,
  '../config': config,
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/routes/operator.js'), 'utf8'), {
  require(name) { assert.ok(Object.hasOwn(dependencies, name), name); return dependencies[name]; },
  module: { exports: {} },
});

vault.warm();
vault.add({ id: 'test-demo', login: 'demo', token: 'test-demo-key' });
for (const route of ['/pipeline', '/import']) {
  for (const header of ['x-service-key', 'authorization']) {
    test(route + ' checks token owner through ' + header, () => {
      for (const [key, allowed] of [
        ['', false], ['unknown', false], ['test-demo-key', false],
        [config.serviceOperator.token, true],
      ]) {
        let passed = false;
        let status;
        const req = { get(name) { return name === header ? (header === 'authorization' ? 'Bearer ' : '') + key : ''; } };
        const res = { status(code) { status = code; return this; }, json() {} };
        posts.get(route)[0](req, res, () => { passed = true; });
        assert.equal(passed, allowed);
        if (!allowed) assert.equal(status, 403);
        else assert.equal(req.serviceOp.login, config.serviceOperator.login);
      }
    });
  }
}
