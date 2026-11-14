// api/_managerAuth.js
// Yönetim API'leri için sunucu tarafı oturum + sistem yöneticisi doğrulaması.

export async function requireManager(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL || 'https://lbcjdzqbkyspxhdxghwc.supabase.co';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.SUPABASE_ANON_KEY;

  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    res.status(401).json({ error: 'Oturum gerekli.' });
    return null;
  }
  if (!serviceKey) {
    res.status(503).json({ error: 'Sunucu yönetici doğrulaması için yapılandırılmamış.' });
    return null;
  }

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: anonKey || serviceKey,
        Authorization: `Bearer ${token}`
      }
    });
    if (!userRes.ok) {
      res.status(401).json({ error: 'Geçersiz veya süresi dolmuş oturum.' });
      return null;
    }
    const user = await userRes.json();
    if (!user?.id || !user?.email) {
      res.status(401).json({ error: 'Oturum sahibi doğrulanamadı.' });
      return null;
    }

    const query = `select=email&or=(email.eq.${encodeURIComponent(user.email)},user_id.eq.${encodeURIComponent(user.id)})&limit=1`;
    const managerRes = await fetch(`${supabaseUrl}/rest/v1/system_managers?${query}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      }
    });
    if (!managerRes.ok) {
      res.status(503).json({ error: 'Yönetici kaydı doğrulanamadı.' });
      return null;
    }
    const rows = await managerRes.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(403).json({ error: 'Bu işlem yalnızca sistem yöneticisine açıktır.' });
      return null;
    }
    return user;
  } catch (err) {
    res.status(503).json({ error: 'Yönetici doğrulaması tamamlanamadı.' });
    return null;
  }
}
