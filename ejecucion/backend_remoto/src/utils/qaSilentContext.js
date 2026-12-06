const { AsyncLocalStorage } = require('async_hooks');

const qaSilentStorage = new AsyncLocalStorage();

function qaSilentMiddleware(req, res, next) {
  const raw = req.headers && (req.headers['x-qa-silent'] || req.headers['X-QA-Silent']);
  if (raw === '1' || raw === 'true') {
    return qaSilentStorage.run({ silent: true }, next);
  }
  return next();
}

function isQaSilentActive() {
  return Boolean(qaSilentStorage.getStore()?.silent);
}

module.exports = { qaSilentMiddleware, isQaSilentActive };
