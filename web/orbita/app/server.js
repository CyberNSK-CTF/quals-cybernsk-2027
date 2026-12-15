'use strict';

const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');

const config = require('./src/config');
const ch = require('./src/db/clickhouse');
const { migrate } = require('./src/db/migrate');
const { seed } = require('./src/db/seed');
const tracking = require('./src/services/tracking');
const tokenVault = require('./src/services/tokenVault');
const apiRouter = require('./src/routes');
const { notFound, errorHandler } = require('./src/middleware/errors');

const app = express();
app.disable('x-powered-by');
app.disable('etag');
app.set('trust proxy', true);

app.use(express.json({ limit: '512kb' }));
app.use(cookieParser());


app.get('/static/css/tabler.min.css', (_req, res) => {
  res.sendFile(require.resolve('@tabler/core/dist/css/tabler.min.css'));
});
app.use('/static', express.static(path.join(__dirname, 'public'), {
  etag: false,
  setHeaders: (res) => res.setHeader('Cache-Control', 'no-store'),
}));


app.get('/healthz', async (req, res) => {
  res.json({ ok: true, db: await ch.ping(), fleet: tracking.getFleet().length });
});


app.use('/api', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
app.use('/api', apiRouter);
app.use('/api', notFound);


const fs = require('fs');
const BUILD = String(Date.now());
let INDEX_HTML = '';
try { INDEX_HTML = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8').replace(/__BUILD__/g, BUILD); } catch (_) {}
app.get('*', (req, res) => {
  if (!INDEX_HTML) return res.sendFile(path.join(__dirname, 'public', 'index.html'));
  res.setHeader('Cache-Control', 'no-store');
  res.type('html').send(INDEX_HTML);
});

app.use(errorHandler);

async function bootstrap() {

  for (let i = 0; i < 60; i++) {
    if (await ch.ping()) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  await migrate();


  let needSeed = true;
  try {
    const row = await ch.queryOne('SELECT count() c FROM satellites FINAL');
    needSeed = !row || Number(row.c) === 0;
  } catch (_) { needSeed = true; }
  if (needSeed || process.env.FORCE_SEED === '1') {
    console.log('bootstrap: seeding…');
    await seed();
  }

  await tracking.warm();
  tokenVault.warm();


  setInterval(() => { tracking.warm().catch(() => {}); }, 6 * 3600 * 1000);

  app.listen(config.port, () => console.log(`ОРБИТА GSaaS on :${config.port}`));
}

bootstrap().catch((e) => { console.error('bootstrap failed:', e); process.exit(1); });
