export function sendSuccess(res, payload = {}, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    ...payload,
  });
}

export function sendError(res, message, statusCode = 400, code = 'BAD_REQUEST', extra = {}) {
  return res.status(statusCode).json({
    success: false,
    error: message,
    code,
    ...extra,
  });
}

export function buildHealthPayload(serviceName, port, extra = {}) {
  return {
    service: serviceName,
    status: 'healthy',
    port: Number(port),
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    ...extra,
  };
}
