import { query } from '../config/db.js';

export function audit(action, entityType) {
  return async (req, res, next) => {
    try {
      const entityId = req.params.id || req.body?.id || null;
      await query(
        'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, ip_address) VALUES ($1,$2,$3,$4,$5)',
        [req.user?.id || null, action, entityType, entityId, req.ip]
      );
    } catch (e) { /* audit failures must not break requests */ }
    next();
  };
}

export function notFound(req, res) {
  console.log(`[404] ${req.method} ${req.originalUrl}`);
  res.status(404).json({ error: 'Endpoint not found' });
}

export function errorHandler(err, req, res, next) {
  console.error(`[${new Date().toISOString()}]`, err.code || '', err.message);
  const status = err.status || 500;
  res.status(status).json({
    error: status === 500 ? 'Internal server error' : err.message,
    ...(err.code ? { code: String(err.code) } : {}),
  });
}
