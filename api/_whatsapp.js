// api/_whatsapp.js
// WhatsApp yapılandırmasını yalnızca sunucu tarafında okur.

export async function loadWhatsAppConfig() {
  const supabaseUrl = process.env.SUPABASE_URL || 'https://lbcjdzqbkyspxhdxghwc.supabase.co';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let saved = null;

  if (serviceKey) {
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/whatsapp_settings?select=*&id=eq.primary&limit=1`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
      });
      if (res.ok) {
        const rows = await res.json();
        saved = Array.isArray(rows) ? rows[0] : null;
      }
    } catch (e) {
      saved = null;
    }
  }

  const token = saved?.access_token || process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_API_KEY || '';
  const phoneId = saved?.phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const businessId = saved?.business_account_id || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';
  const enabled = saved ? Boolean(saved.enabled) : Boolean(token && phoneId);

  return {
    configured: Boolean(enabled && token && phoneId),
    enabled,
    token,
    phoneId,
    businessId,
    template: saved?.template_name || 'appointment_reminder',
    saved,
    supabaseUrl,
    serviceKey
  };
}
