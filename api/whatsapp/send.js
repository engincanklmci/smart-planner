// api/whatsapp/send.js
// Meta WhatsApp Cloud API gönderim katmanı. Yalnızca sistem yöneticisi tetikleyebilir.

import { requireManager } from '../_managerAuth.js';
import { loadWhatsAppConfig } from '../_whatsapp.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Sadece POST istekleri kabul edilir.' });
  }

  const manager = await requireManager(req, res);
  if (!manager) return;

  const cfg = await loadWhatsAppConfig();
  const { to, templateName, components, parameters } = req.body || {};

  if (!cfg.configured) {
    return res.status(503).json({
      success: false,
      status: 'unconfigured',
      error: 'WhatsApp sağlayıcısı yapılandırılmamış. Yönetim panelinden bağlantıyı etkinleştirin.',
      queued: true
    });
  }

  if (!to) return res.status(400).json({ error: 'Alıcı telefon numarası zorunludur.' });

  let cleanPhone = to.toString().replace(/\D/g, '');
  if (cleanPhone.startsWith('0')) {
    cleanPhone = '90' + cleanPhone.slice(1);
  } else if (!cleanPhone.startsWith('90') && cleanPhone.length === 10) {
    cleanPhone = '90' + cleanPhone;
  }

  try {
    const payload = {
      messaging_product: 'whatsapp',
      to: cleanPhone,
      type: 'template',
      template: {
        name: templateName || cfg.template,
        language: { code: 'tr' },
        components: components || [
          {
            type: 'body',
            parameters: (parameters || []).map(p => ({ type: 'text', text: String(p) }))
          }
        ]
      }
    };

    const graphRes = await fetch(`https://graph.facebook.com/v19.0/${cfg.phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const responseData = await graphRes.json();
    if (!graphRes.ok) {
      return res.status(graphRes.status).json({
        success: false,
        status: 'failed',
        error: responseData.error?.message || 'WhatsApp API hatası',
        details: responseData
      });
    }

    return res.status(200).json({
      success: true,
      status: 'sent',
      messageId: responseData.messages?.[0]?.id,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return res.status(500).json({ success: false, status: 'failed', error: err.message });
  }
}
