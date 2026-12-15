'use strict';

const express = require('express');
const tracking = require('../services/tracking');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);


router.get('/snapshot', (req, res) => {
  const t = req.query.t ? new Date(Number(req.query.t)) : new Date();
  res.json({ t: t.toISOString(), sats: tracking.snapshot(t) });
});


router.get('/:id/track', (req, res) => {
  const minutes = Math.min(Number(req.query.minutes) || 95, 200);
  const track = tracking.track(req.params.id, new Date(), minutes, 30);
  if (!track.length) return res.status(404).json({ error: 'not found' });
  res.json({ id: req.params.id, track });
});


router.get('/:id/look', (req, res) => {
  const look = tracking.lookAnglesAll(req.params.id);
  res.json({ id: req.params.id, look });
});

router.get('/:id/position', (req, res) => {
  const p = tracking.positionOf(req.params.id);
  if (!p) return res.status(404).json({ error: 'not found' });
  res.json({ id: req.params.id, position: p });
});

module.exports = router;
