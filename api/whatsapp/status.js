// api/whatsapp/status.js
// İşletme panelinin görebildiği sınırlı WhatsApp durumu. Anahtar bilgisi dönmez.

import { loadWhatsAppConfig } from '../_whatsapp.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  const cfg = await loadWhatsAppConfig();
  return res.status(200).json({
    configured: cfg.configured,
    enabled: cfg.enabled,
    provider: 'Meta WhatsApp Business Cloud API',
    status: cfg.configured ? 'configured_unverified' : 'unconfigured',
    message: cfg.configured
      ? 'Kimlik bilgileri tanımlı; bağlantı ve otomatik gönderim doğrulanmadı.'
      : 'WhatsApp servisi yönetici tarafından henüz etkinleştirilmedi. Mesajlar kuyrukta bekletilir.'
  });
}
