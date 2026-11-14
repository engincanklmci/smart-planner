// api/admin/whatsapp.js
// WhatsApp entegrasyon merkezi. Yalnızca sistem yöneticisi okur/yazar; token asla istemciye dönmez.

import { requireManager } from '../_managerAuth.js';
import { loadWhatsAppConfig } from '../_whatsapp.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  const manager = await requireManager(req, res);
  if (!manager) return;

  const url = process.env.SUPABASE_URL || 'https://lbcjdzqbkyspxhdxghwc.supabase.co';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (req.method === 'GET') {
    const cfg = await loadWhatsAppConfig();
    return res.status(200).json({
      enabled: Boolean(cfg.saved?.enabled),
      configured: cfg.configured,
      provider: 'Meta WhatsApp Business Cloud API',
      phone_number_id: cfg.saved?.phone_number_id || '',
      business_account_id: cfg.saved?.business_account_id || '',
      template_name: cfg.saved?.template_name || 'appointment_reminder',
      token_set: Boolean(cfg.saved?.access_token || process.env.WHATSAPP_TOKEN),
      updated_at: cfg.saved?.updated_at || null,
      message: cfg.configured ? 'Gönderime hazır.' : 'Yapılandırma bekleniyor.'
    });
  }

  if (req.method === 'POST') {
    if (!key) return res.status(503).json({ error: 'Sunucu servis anahtarı yapılandırılmamış.' });
    const body = req.body || {};
    const current = await loadWhatsAppConfig();
    const next = {
      id: 'primary',
      enabled: Boolean(body.enabled),
      phone_number_id: String(body.phone_number_id || '').trim(),
      business_account_id: String(body.business_account_id || '').trim(),
      template_name: String(body.template_name || 'appointment_reminder').trim() || 'appointment_reminder',
      access_token: String(body.access_token || '').trim() || current.saved?.access_token || process.env.WHATSAPP_TOKEN || '',
      updated_at: new Date().toISOString()
    };
    if (next.enabled && (!next.phone_number_id || !next.access_token)) {
      return res.status(400).json({ error: 'Etkinleştirmek için Phone Number ID ve erişim anahtarı gereklidir.' });
    }

    try {
      const saveRes = await fetch(`${url}/rest/v1/whatsapp_settings?on_conflict=id`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=representation'
        },
        body: JSON.stringify(next)
      });
      if (!saveRes.ok) {
        const detail = await saveRes.text();
        return res.status(503).json({ error: 'WhatsApp ayarları kaydedilemedi. Veritabanı kurulumunu kontrol edin.', detail });
      }
      const configured = Boolean(next.enabled && next.phone_number_id && next.access_token);
      return res.status(200).json({
        success: true,
        enabled: next.enabled,
        configured,
        token_set: Boolean(next.access_token),
        message: configured ? 'WhatsApp bağlantısı etkin.' : 'Ayarlar kaydedildi; etkinleştirmek için bilgileri tamamlayın.'
      });
    } catch (err) {
      return res.status(503).json({ error: 'WhatsApp ayarları kaydedilemedi.' });
    }
  }

  return res.status(405).json({ error: 'Metod desteklenmiyor.' });
}
