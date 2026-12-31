import { query } from '../config/db.js';
import { genToken } from '../utils/ids.js';
import dotenv from 'dotenv';
dotenv.config();

// WhatsApp Business Cloud API integration layer.
// If WHATSAPP_TOKEN + WHATSAPP_PHONE_ID are configured, sends real messages
// via the Cloud API. Otherwise runs in SIMULATED mode and logs the message,
// storing delivery status for the dashboard.

const API_VERSION = process.env.WHATSAPP_API_VERSION || 'v20.0';
const PHONE_ID = process.env.WHATSAPP_PHONE_ID;
const TOKEN = process.env.WHATSAPP_TOKEN;

export const whatsappEnabled = Boolean(PHONE_ID && TOKEN);

export async function sendWhatsApp({ phone, templateName, messageType, relatedEntityType, relatedEntityId, bodyParams = [], userId = null }) {
  const secureToken = genToken(24);
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24); // 24h secure link
  const secureLink = `${process.env.CLIENT_URL || 'http://localhost:5173'}/report/${secureToken}`;

  const { rows } = await query(
    `INSERT INTO whatsapp_notifications
       (user_id, phone, template_name, message_type, related_entity_type, related_entity_id, secure_link, link_expires_at, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'queued') RETURNING id`,
    [userId, phone, templateName || null, messageType, relatedEntityType || null, relatedEntityId || null, secureLink, expires]
  );
  const notifId = rows[0].id;

  // No reachable number on file — record the attempt as failed instead of
  // crashing on the NOT NULL constraint or calling the API with a bad number.
  if (!phone) {
    await query(`UPDATE whatsapp_notifications SET status='failed' WHERE id=$1`, [notifId]);
    return { id: notifId, status: 'failed', error: 'No phone number on file' };
  }

  if (!whatsappEnabled) {
    console.log(`[WhatsApp SIMULATED] to=${phone} type=${messageType} link=${secureLink}`);
    await query(`UPDATE whatsapp_notifications SET status='delivered', sent_at=NOW(), provider_message_id=$2 WHERE id=$1`,
      [notifId, 'sim-' + Date.now()]);
    return { id: notifId, status: 'delivered', simulated: true, secure_link: secureLink };
  }

  try {
    const payload = templateName
      ? {
          messaging_product: 'whatsapp',
          to: phone.replace(/\D/g, ''),
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'en' },
            components: [{ type: 'body', parameters: bodyParams.map(p => ({ type: 'text', text: String(p) })) }],
          },
        }
      : {
          messaging_product: 'whatsapp',
          to: phone.replace(/\D/g, ''),
          type: 'text',
          text: { body: `${messageType}: ${secureLink}` },
        };

    const res = await fetch(`https://graph.facebook.com/${API_VERSION}/${PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    const ok = res.ok && data.messages?.[0]?.id;
    await query(
      `UPDATE whatsapp_notifications SET status=$2, sent_at=NOW(), provider_message_id=$3 WHERE id=$1`,
      [notifId, ok ? 'sent' : 'failed', data.messages?.[0]?.id || null]
    );
    return { id: notifId, status: ok ? 'sent' : 'failed', simulated: false };
  } catch (err) {
    await query(`UPDATE whatsapp_notifications SET status='failed' WHERE id=$1`, [notifId]);
    return { id: notifId, status: 'failed', error: err.message };
  }
}

// Notify patient that a lab report is ready; returns secure link details.
export async function notifyReportReady(patientUserId, phone, bookingId) {
  return sendWhatsApp({
    userId: patientUserId,
    phone,
    templateName: 'lab_report_ready',
    messageType: 'lab_report_ready',
    relatedEntityType: 'lab_test_booking',
    relatedEntityId: bookingId,
    bodyParams: [bookingId],
  });
}
