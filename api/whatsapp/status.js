// api/whatsapp/status.js
// WhatsApp Cloud API Entegrasyon Durumu Kontrolü

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  
  const token = process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_API_KEY;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const businessId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;

  const isConfigured = Boolean(token && phoneId);

  return res.status(200).json({
    configured: isConfigured,
    provider: 'Meta WhatsApp Business Cloud API',
    phone_number_id_set: Boolean(phoneId),
    token_set: Boolean(token),
    business_id_set: Boolean(businessId),
    status: isConfigured ? 'connected' : 'unconfigured',
    message: isConfigured 
      ? 'WhatsApp Cloud API bağlantısı hazır.' 
      : 'WhatsApp sağlayıcı anahtarları ortam değişkenlerinde (WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID) henüz yapılandırılmadı. Sistem mesajları simülasyon/kuyruk modunda tutmaktadır.'
  });
}
