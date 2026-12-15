'use strict';

const crypto = require('crypto');

module.exports = {
  port: Number(process.env.PORT || 8080),
  env: process.env.NODE_ENV || 'production',
  sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(24).toString('hex'),
  clickhouse: {
    url: process.env.CLICKHOUSE_URL || 'http://localhost:8123',
    username: process.env.CLICKHOUSE_USER || 'orbita',
    password: process.env.CLICKHOUSE_PASSWORD || 'orbita_dev',
    database: process.env.CLICKHOUSE_DB || 'orbita',
  },
  flag: process.env.FLAG || 'SSL_CTF{local_dev_flag_do_not_ship}',

  homeStation: { lat: 55.75, lon: 37.62 },

  serviceOperator: {
    login: 'Olga_Oreshnikova',
    displayName: 'О. Орешникова',
    org: 'ЦУП',


    tokenId: process.env.SERVICE_TOKEN_ID || 'tk-8f2a4c1e9d7b6053',
    tokenName: 'Интеграция ЦУП · сервисный шлюз',
    token: process.env.SERVICE_KEY_OLGA || 'orb_9c1f5e2ad74b8630f2ee61c045a7b9d1',
  },
};
