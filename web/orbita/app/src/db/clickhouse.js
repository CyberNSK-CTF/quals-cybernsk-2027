'use strict';

const { createClient } = require('@clickhouse/client');
const config = require('../config');

let client = null;

function getClient() {
  if (!client) {
    client = createClient({
      url: config.clickhouse.url,
      username: config.clickhouse.username,
      password: config.clickhouse.password,
      database: config.clickhouse.database,
      clickhouse_settings: {

        max_execution_time: 20,
        async_insert: 0,
      },
    });
  }
  return client;
}


async function query(sql, params) {
  const rs = await getClient().query({
    query: sql,
    query_params: params || {},
    format: 'JSONEachRow',
  });
  return rs.json();
}


async function queryOne(sql, params) {
  const rows = await query(sql, params);
  return rows.length ? rows[0] : null;
}


async function command(sql, params) {
  return getClient().command({ query: sql, query_params: params || {} });
}


async function insert(table, values) {
  if (!values || !values.length) return;
  return getClient().insert({ table, values, format: 'JSONEachRow' });
}

async function ping() {
  try {
    const r = await getClient().ping();
    return !!r.success;
  } catch (_) {
    return false;
  }
}

module.exports = { getClient, query, queryOne, command, insert, ping };
