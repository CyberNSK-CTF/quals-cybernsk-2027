'use strict';

const express = require('express');
const router = express.Router();

router.use('/auth', require('./auth'));
router.use('/fleet', require('./fleet'));
router.use('/tracking', require('./tracking'));
router.use('/passes', require('./passes'));
router.use('/stations', require('./stations'));
router.use('/telemetry', require('./telemetry'));
router.use('/flights', require('./flights'));
router.use('/operator', require('./operator'));
router.use('/analytics', require('./analytics'));
router.use('/', require('./misc'));

module.exports = router;
