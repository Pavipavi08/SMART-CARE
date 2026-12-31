import { query } from '../config/db.js';

export async function notify(userId, title, message, type = 'info', entityType = null, entityId = null) {
  await query(
    `INSERT INTO notifications (user_id, title, message, type, related_entity_type, related_entity_id)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [userId, title, message, type, entityType, entityId]
  );
}

export async function notifyRole(role, title, message, type = 'info') {
  const { rows } = await query('SELECT id FROM users WHERE role = $1 AND is_active = TRUE', [role]);
  for (const u of rows) await notify(u.id, title, message, type);
}
