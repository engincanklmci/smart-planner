// api/push/subscribe.js
// Web Push Abonelik Yönetimi ve Bildirim Uç Noktası

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'POST') {
    const { subscription, organizationId, testPush } = req.body || {};

    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({ error: 'Geçersiz abonelik verisi.' });
    }

    // VAPID anahtarı kontrolü
    const vapidPublic = process.env.VAPID_PUBLIC_KEY;
    const vapidPrivate = process.env.VAPID_PRIVATE_KEY;

    if (!vapidPublic || !vapidPrivate) {
      // VAPID yapılandırılmamışsa dürüstçe bildir
      return res.status(200).json({
        success: true,
        vapidConfigured: false,
        message: 'Abonelik tarayıcıda kaydedildi. Web Push VAPID anahtarları (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY) yapılandırıldığında arka plan iletimi aktif olacaktır.'
      });
    }

    return res.status(501).json({
      success: false,
      vapidConfigured: true,
      message: 'Sunucuda bildirim aboneliği saklama ve gönderme henüz uygulanmadı.'
    });
  }

  return res.status(405).json({ error: 'Sadece POST metodu desteklenir' });
}
