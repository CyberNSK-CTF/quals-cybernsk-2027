'use strict';

const config = require('../config');
const ch = require('./clickhouse');

const DDL = [
  `CREATE DATABASE IF NOT EXISTS ${config.clickhouse.database}`,


  `DROP TABLE IF EXISTS mission_secrets`,

  `CREATE TABLE IF NOT EXISTS users (
     login        String,
     pass_hash    String,
     display_name String,
     role         String,
     org          String,
     created_at    DateTime DEFAULT now(),
     updated_at    DateTime DEFAULT now()
   ) ENGINE = ReplacingMergeTree(updated_at) ORDER BY login`,

  `CREATE TABLE IF NOT EXISTS api_tokens (
     id         String,
     login      String,
     name       String,
     token      String,
     revoked    UInt8 DEFAULT 0,
     created_at  DateTime DEFAULT now()
   ) ENGINE = ReplacingMergeTree(created_at) ORDER BY (login, id)`,

  `CREATE TABLE IF NOT EXISTS user_settings (
     login      String,
     units      String,
     tz         String,
     theme      String,
     updated_at  DateTime DEFAULT now()
   ) ENGINE = ReplacingMergeTree(updated_at) ORDER BY login`,

  `CREATE TABLE IF NOT EXISTS stations (
     id       String,
     name     String,
     code     String,
     lat      Float64,
     lon      Float64,
     alt      Float64,
     status   String,
     antenna  String,
     gpt      UInt16
   ) ENGINE = ReplacingMergeTree ORDER BY id`,

  `CREATE TABLE IF NOT EXISTS satellites (
     id           String,
     norad        UInt32,
     name         String,
     mission      String,
     band         String,
     kind         String,
     tle1         String,
     tle2         String,
     updated_at    DateTime DEFAULT now()
   ) ENGINE = ReplacingMergeTree(updated_at) ORDER BY id`,

  `CREATE TABLE IF NOT EXISTS passes (
     id            String,
     norad         UInt32,
     sat_id        String,
     station_id    String,
     aos           DateTime,
     los           DateTime,
     max_elevation Float64,
     aos_az        Float64,
     los_az        Float64,
     duration_s    UInt32,
     status        String,
     operator      String,
     updated_at     DateTime DEFAULT now()
   ) ENGINE = ReplacingMergeTree(updated_at) ORDER BY id`,

  `CREATE TABLE IF NOT EXISTS telemetry_frames (
     pass_id  String,
     norad    UInt32,
     t        UInt16,
     ts       DateTime,
     el       Float64,
     az       Float64,
     rssi     Float64,
     batt     Float64,
     temp     Float64,
     att_x    Float64,
     att_y    Float64,
     att_z    Float64,
     ber      Float64,
     downlink_kbps Float64
   ) ENGINE = MergeTree ORDER BY (pass_id, t)`,

  `CREATE TABLE IF NOT EXISTS dispatches (
     id       String,
     operator String,
     op       String,
     op_name  String,
     sat_id   String,
     pass_id  String,
     params   String,
     status   String,
     ts       DateTime DEFAULT now()
   ) ENGINE = MergeTree ORDER BY (operator, ts)`,

  `CREATE TABLE IF NOT EXISTS events (
     id       String,
     ts       DateTime DEFAULT now(),
     severity String,
     source   String,
     sat_id   String,
     message  String
   ) ENGINE = MergeTree ORDER BY ts`,
];

async function migrate() {
  for (const stmt of DDL) {
    await ch.command(stmt);
  }
}

if (require.main === module) {
  migrate().then(() => { console.log('migrate: ok'); process.exit(0); })
    .catch((e) => { console.error('migrate failed:', e.message); process.exit(1); });
}

module.exports = { migrate };
