// api/admin/settings.js
// Yönetim Paneli Paket Ayarları Uç Noktası (yalnızca sistem yöneticisi).

import { requireManager } from '../_managerAuth.js';

const DEFAULTS = { pricing: { trial: 0, basic: 7500, premium: 15000, currency: 'TRY' } };

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  const manager = await requireManager(req, res);
  if (!manager) return;

  const supabaseUrl = process.env.SUPABASE_URL || 'https://lbcjdzqbkyspxhdxghwc.supabase.co';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return res.status(503).json({ error: 'Sunucu servis anahtarı yapılandırılmamış.' });

  if (req.method === 'GET') {
    try {
      const resp = await fetch(`${supabaseUrl}/rest/v1/system_settings?select=key,value&key=eq.pricing&limit=1`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
      });
      if (!resp.ok) return res.status(200).json(DEFAULTS);
      const data = await resp.json();
      return res.status(200).json({ pricing: data[0]?.value || DEFAULTS.pricing });
    } catch (e) {
      return res.status(200).json(DEFAULTS);
    }
  }

  if (req.method === 'POST') {
    const { key, value } = req.body || {};
    if (key !== 'pricing' || !value || typeof value !== 'object') {
      return res.status(400).json({ error: 'Geçersiz ayar isteği.' });
    }
    try {
      const resp = await fetch(`${supabaseUrl}/rest/v1/system_settings?on_conflict=key`, {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=representation'
        },
        body: JSON.stringify({ key: 'pricing', value, updated_at: new Date().toISOString() })
      });
      if (!resp.ok) {
        const detail = await resp.text();
        return res.status(503).json({ error: 'Ayarlar kaydedilemedi.', detail });
      }
      return res.status(200).json({ success: true, pricing: value });
    } catch (err) {
      return res.status(500).json({ error: 'Ayarlar kaydedilemedi.' });
    }
  }

  return res.status(405).json({ error: 'Metod desteklenmiyor.' });
}
