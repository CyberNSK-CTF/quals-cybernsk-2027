'use strict';


const asyncH = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function notFound(req, res) {
  res.status(404).json({ error: 'not found' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', req.method, req.path, '-', err.message);
  res.status(status).json({ error: status >= 500 ? 'internal error' : err.message });
}

module.exports = { asyncH, notFound, errorHandler };
