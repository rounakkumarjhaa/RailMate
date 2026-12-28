const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function getThreshold() {
  const raw = (process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'error' : 'info')).toLowerCase();
  return LEVELS[raw] ?? LEVELS.info;
}

export function createLogger(serviceName) {
  const emit = (level, message, meta = undefined) => {
    if (LEVELS[level] < getThreshold()) return;
    const entry = {
      ts: new Date().toISOString(),
      level,
      service: serviceName,
      msg: message,
      ...(meta && Object.keys(meta).length > 0 ? { meta } : {}),
    };
    const line = JSON.stringify(entry);
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  };

  return {
    debug: (msg, meta) => emit('debug', msg, meta),
    info: (msg, meta) => emit('info', msg, meta),
    warn: (msg, meta) => emit('warn', msg, meta),
    error: (msg, meta) => emit('error', msg, meta),
  };
}

export function requestLogger(logger) {
  return (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      if (req.path === '/health') return;
      logger.info('http_request', {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl || req.url,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  };
}
