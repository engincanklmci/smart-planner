// api/cron/whatsapp-reminders.js
// Zamanlanmış WhatsApp Hatırlatma Arka Plan Görevi (Cron Job)

import { loadWhatsAppConfig } from '../_whatsapp.js';

export default async function handler(req, res) {
  // CRON_SECRET koruması
  const authHeader = req.headers.authorization;
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Yetkisiz cron çağrısı' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || 'https://lbcjdzqbkyspxhdxghwc.supabase.co';
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseServiceKey) {
    return res.status(500).json({
      error: 'SUPABASE_SERVICE_ROLE_KEY ortam değişkeni tanımlanmadı.'
    });
  }

  const waConfig = await loadWhatsAppConfig();
  const waToken = waConfig.token;
  const waPhoneId = waConfig.phoneId;
  const nowIso = new Date().toISOString();

  try {
    // 1. Gönderim zamanı gelmiş 'pending' durumundaki bildirimleri çek
    const fetchUrl = `${supabaseUrl}/rest/v1/whatsapp_logs?status=eq.pending&scheduled_for=lte.${encodeURIComponent(nowIso)}&select=id,organization_id,appointment_id,recipient_phone,recipient_name,message_type,payload,appointments(id,status,service_name,starts_at,decision_note)&limit=50`;

    const logsRes = await fetch(fetchUrl, {
      headers: {
        'apikey': supabaseServiceKey,
        'Authorization': `Bearer ${supabaseServiceKey}`,
        'Content-Type': 'application/json'
      }
    });

    if (!logsRes.ok) {
      const errText = await logsRes.text();
      return res.status(logsRes.status).json({ error: 'Loglar çekilemedi', details: errText });
    }

    const pendingLogs = await logsRes.json();
    const results = [];

    for (const item of pendingLogs) {
      // 2. İptal edilmiş randevuları gönderme!
      if (item.appointments && item.appointments.status === 'İptal') {
        await updateLogStatus(supabaseUrl, supabaseServiceKey, item.id, 'cancelled', 'Randevu iptal edildiği için hatırlatma iptal edildi.');
        results.push({ id: item.id, status: 'cancelled', reason: 'appointment_cancelled' });
        continue;
      }

      // 3. WhatsApp Sağlayıcısı Bağlı mı?
      if (!waConfig.configured || !waToken || !waPhoneId) {
        await updateLogStatus(supabaseUrl, supabaseServiceKey, item.id, 'unconfigured', 'WhatsApp Cloud API anahtarları tanımlı değil.');
        results.push({ id: item.id, status: 'unconfigured' });
        continue;
      }

      // 4. WhatsApp Cloud API ile Gönder
      const cleanPhone = item.recipient_phone.replace(/\D/g, '');
      const toPhone = cleanPhone.startsWith('90') ? cleanPhone : (cleanPhone.startsWith('0') ? '90' + cleanPhone.slice(1) : '90' + cleanPhone);

      const appt = item.appointments || item.payload;
      const startsDate = appt.starts_at ? new Date(appt.starts_at).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' }) : '';

      const waRes = await fetch(`https://graph.facebook.com/v19.0/${waPhoneId}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${waToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toPhone,
          type: 'template',
          template: {
            name: 'appointment_reminder',
            language: { code: 'tr' },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: item.recipient_name },
                  { type: 'text', text: appt.service_name || 'Randevu' },
                  { type: 'text', text: startsDate }
                ]
              }
            ]
          }
        })
      });

      const waData = await waRes.json();

      if (waRes.ok) {
        await updateLogStatus(supabaseUrl, supabaseServiceKey, item.id, 'sent', JSON.stringify(waData));
        results.push({ id: item.id, status: 'sent', messageId: waData.messages?.[0]?.id });
      } else {
        await updateLogStatus(supabaseUrl, supabaseServiceKey, item.id, 'failed', JSON.stringify(waData));
        results.push({ id: item.id, status: 'failed', error: waData.error?.message });
      }
    }

    return res.status(200).json({
      success: true,
      processed: results.length,
      results
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

async function updateLogStatus(supabaseUrl, key, id, status, logText) {
  await fetch(`${supabaseUrl}/rest/v1/whatsapp_logs?id=eq.${id}`, {
    method: 'PATCH',
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      status,
      response_log: logText,
      sent_at: status === 'sent' ? new Date().toISOString() : null
    })
  });
}
