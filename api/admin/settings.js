// api/admin/settings.js
// Yönetim Paneli Sistem ve Paket Ayarları Uç Noktası

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');

  const supabaseUrl = process.env.SUPABASE_URL || 'https://lbcjdzqbkyspxhdxghwc.supabase.co';
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (req.method === 'GET') {
    try {
      const resp = await fetch(`${supabaseUrl}/rest/v1/system_settings?select=key,value,description`, {
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`
        }
      });
      if (!resp.ok) {
        return res.status(200).json({
          pricing: { trial: 0, basic: 7500, premium: 15000, currency: 'TRY' },
          whatsapp: { enabled: false, provider: 'whatsapp_cloud_api', status: 'unconfigured' }
        });
      }
      const data = await resp.json();
      const mapped = {};
      data.forEach(d => { mapped[d.key] = d.value; });
      return res.status(200).json(mapped);
    } catch (e) {
      return res.status(200).json({
        pricing: { trial: 0, basic: 7500, premium: 15000, currency: 'TRY' },
        whatsapp: { enabled: false, provider: 'whatsapp_cloud_api', status: 'unconfigured' }
      });
    }
  }

  if (req.method === 'POST') {
    // Paket fiyatlarını güncelleme
    const { key, value } = req.body || {};
    if (!key || !value) {
      return res.status(400).json({ error: 'Ayar anahtarı ve değeri zorunludur.' });
    }

    try {
      const resp = await fetch(`${supabaseUrl}/rest/v1/system_settings?key=eq.${key}`, {
        method: 'PATCH',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify({ value, updated_at: new Date().toISOString() })
      });
      const updated = await resp.json();
      return res.status(200).json({ success: true, setting: updated });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.status(405).json({ error: 'Metod desteklenmiyor' });
}
