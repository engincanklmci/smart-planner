// server.js - Smart Planner Yerel Geliştirme, Mock ve API Sunucusu
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3000;

// ==========================================
// YEREL BELLEK İÇİ GELİŞTİRME VERİTABANI
// ==========================================
class MemoryDB {
  constructor() {
    this.reset();
  }

  reset() {
    // Özel Yönetici ve İşletme Kullanıcıları
    this.users = [
      {
        id: 'usr-admin-owner',
        email: 'kelemciengincan@gmail.com',
        password: 'enogce3943',
        role: 'manager'
      },
      {
        id: 'usr-admin-1',
        email: 'admin@smartplanner.app',
        password: 'Password123!',
        role: 'manager'
      },
      {
        id: 'usr-biz-1',
        email: 'kuafor@smartplanner.app',
        password: 'Password123!',
        role: 'business'
      },
      {
        id: 'usr-biz-2',
        email: 'klinik@smartplanner.app',
        password: 'Password123!',
        role: 'business'
      }
    ];

    this.managers = [
      'usr-admin-owner',
      'kelemciengincan@gmail.com',
      'usr-admin-1',
      'admin@smartplanner.app'
    ];

    // Yöneticiye Anlık Bildirimler (Live Admin Notifications Feed)
    this.admin_notifications = [
      {
        id: 'notif-1',
        type: 'signup',
        title: 'Yeni İşletme Kaydı',
        message: 'Elit Saç & Güzellik Stüdyosu (kuafor@smartplanner.app) sisteme başarıyla kaydoldu.',
        meta: { email: 'kuafor@smartplanner.app', orgName: 'Elit Saç & Güzellik Stüdyosu' },
        is_read: false,
        created_at: new Date(Date.now() - 3600000).toISOString()
      },
      {
        id: 'notif-2',
        type: 'login',
        title: 'İşletme Giriş Yaptı',
        message: 'Nova Danışmanlık ve Terapi Merkezi (klinik@smartplanner.app) az önce oturum açtı.',
        meta: { email: 'klinik@smartplanner.app', orgName: 'Nova Danışmanlık ve Terapi Merkezi' },
        is_read: false,
        created_at: new Date(Date.now() - 1800000).toISOString()
      }
    ];

    this.organizations = [
      {
        id: 'org-biz-1',
        name: 'Elit Saç & Güzellik Stüdyosu',
        booking_link: '8a9b3c4d-1234-5678-9abc-def012345678',
        owner_id: 'usr-biz-1',
        phone: '+90 532 100 20 30',
        email: 'kuafor@smartplanner.app',
        address: 'Bağdat Caddesi No:142 Kadıköy / İstanbul',
        city: 'İstanbul',
        district: 'Kadıköy',
        category: 'Güzellik & Saç Tasarım',
        description: '20 yılı aşkın tecrübemizle modern saç tasarımı, profesyonel renklendirme ve organik bakım ritüelleri sunuyoruz. Randevulu ve hijyenik hizmet anlayışı.',
        logo_url: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=300&q=80',
        cover_url: 'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1200&q=80',
        instagram: '@elitsacguzellik',
        website: 'https://elitsacguzellik.com',
        features: ['Randevulu Çalışma', 'Kredi Kartı Geçerli', 'Klimalı Salon', 'Ücretsiz WiFi', 'İkram & Kahve', 'Otopark'],
        gallery: [
          'https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1605497788044-5a32c7078486?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=800&q=80'
        ],
        timezone: 'Europe/Istanbul',
        plan: 'trial',
        license_status: 'active',
        trial_started_at: new Date(Date.now() - 2 * 86400000).toISOString(),
        trial_expires_at: new Date(Date.now() + 13 * 86400000).toISOString(),
        auto_whatsapp_reminder: true,
        created_at: new Date(Date.now() - 2 * 86400000).toISOString()
      },
      {
        id: 'org-biz-2',
        name: 'Nova Danışmanlık ve Terapi Merkezi',
        booking_link: '9b0c1d2e-2345-6789-0bcd-ef0123456789',
        owner_id: 'usr-biz-2',
        phone: '+90 555 987 65 43',
        email: 'klinik@smartplanner.app',
        address: 'Levent Mah. Cömert Sok. No:5 Beşiktaş / İstanbul',
        city: 'İstanbul',
        district: 'Beşiktaş',
        category: 'Danışmanlık & Sağlık',
        description: 'Bireysel terapi, çift terapisi ve kurumsal gelişim danışmanlığı alanlarında uzman psikolog kadromuzla yanınızdayız.',
        logo_url: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=300&q=80',
        cover_url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80',
        instagram: '@novaterapimerkezi',
        website: 'https://novaterapi.com',
        features: ['Online & Yüz Yüze', 'Kredi Kartı Geçerli', 'Sessiz Terapi Odaları', 'Engelli Erişimi'],
        gallery: [
          'https://images.unsplash.com/photo-1527689368864-3a821dbccc34?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=800&q=80'
        ],
        timezone: 'Europe/Istanbul',
        plan: 'basic',
        license_status: 'active',
        trial_started_at: new Date(Date.now() - 30 * 86400000).toISOString(),
        trial_expires_at: null,
        auto_whatsapp_reminder: true,
        created_at: new Date(Date.now() - 30 * 86400000).toISOString()
      }
    ];

    this.services = [
      { id: 'svc-1', organization_id: 'org-biz-1', name: 'Saç Kesimi & Fön', duration_minutes: 45, price: 450, is_active: true },
      { id: 'svc-2', organization_id: 'org-biz-1', name: 'Keratin Bakımı', duration_minutes: 90, price: 1200, is_active: true },
      { id: 'svc-3', organization_id: 'org-biz-1', name: 'Manikür & Pedikür', duration_minutes: 60, price: 500, is_active: true },
      { id: 'svc-4', organization_id: 'org-biz-2', name: 'Bireysel Danışmanlık Seansı', duration_minutes: 50, price: 1800, is_active: true }
    ];

    this.business_hours = [];
    for (let i = 0; i < 7; i++) {
      this.business_hours.push({
        id: `bh-1-${i}`,
        organization_id: 'org-biz-1',
        weekday: i,
        opens_at: '09:00',
        closes_at: '19:00',
        is_closed: i === 0
      });
      this.business_hours.push({
        id: `bh-2-${i}`,
        organization_id: 'org-biz-2',
        weekday: i,
        opens_at: '10:00',
        closes_at: '18:00',
        is_closed: i === 0 || i === 6
      });
    }

    this.break_times = [
      {
        id: 'brk-1',
        organization_id: 'org-biz-1',
        date: null,
        weekday: null,
        start_time: '12:30',
        end_time: '13:30',
        reason: 'Öğle Molası'
      }
    ];

    this.customers = [
      { id: 'cust-1', organization_id: 'org-biz-1', name: 'Ayşe Yılmaz', phone: '+90 532 555 11 22', email: 'ayse@example.com', consent_given: true, notes: 'Alerjik reaksiyon geçmişi yok.' },
      { id: 'cust-2', organization_id: 'org-biz-1', name: 'Burak Demir', phone: '+90 544 333 44 55', email: 'burak@example.com', consent_given: true, notes: 'Hafta içi akşamları tercih ediyor.' }
    ];

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowDateStr = tomorrow.toISOString().split('T')[0];

    this.appointments = [
      {
        id: 'apt-1',
        organization_id: 'org-biz-1',
        service_id: 'svc-1',
        customer_id: 'cust-1',
        service_name: 'Saç Kesimi & Fön',
        customer_name: 'Ayşe Yılmaz',
        customer_phone: '+90 532 555 11 22',
        starts_at: `${tomorrowDateStr}T10:00:00+03:00`,
        ends_at: `${tomorrowDateStr}T10:45:00+03:00`,
        status: 'Onaylandı',
        notes: 'Özel şampuan talep edildi.',
        booking_code: 'SP-AY102',
        consent_given: true,
        created_at: new Date(Date.now() - 86400000).toISOString()
      },
      {
        id: 'apt-2',
        organization_id: 'org-biz-1',
        service_id: 'svc-2',
        customer_id: 'cust-2',
        service_name: 'Keratin Bakımı',
        customer_name: 'Burak Demir',
        customer_phone: '+90 544 333 44 55',
        starts_at: `${tomorrowDateStr}T14:00:00+03:00`,
        ends_at: `${tomorrowDateStr}T15:30:00+03:00`,
        status: 'Bekliyor',
        notes: '',
        booking_code: 'SP-BD204',
        consent_given: true,
        created_at: new Date().toISOString()
      }
    ];

    this.reviews = [
      {
        id: 'rev-1',
        organization_id: 'org-biz-1',
        reviewer: 'Selin Kaya',
        rating: 5,
        comment: 'Hizmet kalitesi ve hijyen harikaydı, tam vaktinde alındım. Teşekkürler!',
        reply: 'Ziyaretiniz için biz teşekkür ederiz, her zaman bekleriz Selin Hanım.',
        replied_at: new Date().toISOString(),
        created_at: new Date(Date.now() - 3 * 86400000).toISOString()
      },
      {
        id: 'rev-2',
        organization_id: 'org-biz-1',
        reviewer: 'Mert Aksoy',
        rating: 4,
        comment: 'Gayet memnun kaldım, randevu sistemi çok pratik.',
        reply: null,
        replied_at: null,
        created_at: new Date(Date.now() - 1 * 86400000).toISOString()
      }
    ];

    this.license_keys = [
      {
        id: 'lic-1',
        customer: 'Elit Saç & Güzellik',
        plan: 'trial',
        key_code: 'SP-TR-ELIT-2026',
        key_prefix: 'SP-TR-ELIT',
        status: 'active',
        activated_by_org_id: 'org-biz-1',
        activated_at: new Date(Date.now() - 2 * 86400000).toISOString(),
        expires_at: new Date(Date.now() + 13 * 86400000).toISOString(),
        created_at: new Date(Date.now() - 5 * 86400000).toISOString()
      },
      {
        id: 'lic-2',
        customer: 'Nova Danışmanlık',
        plan: 'basic',
        key_code: 'SP-BS-NOVA-9988',
        key_prefix: 'SP-BS-NOVA',
        status: 'active',
        activated_by_org_id: 'org-biz-2',
        activated_at: new Date(Date.now() - 30 * 86400000).toISOString(),
        expires_at: null,
        created_at: new Date(Date.now() - 35 * 86400000).toISOString()
      }
    ];

    this.settings = {
      pricing: { trial: 0, basic: 7500, premium: 15000, currency: 'TRY' },
      whatsapp: {
        enabled: false,
        provider: 'whatsapp_cloud_api',
        phone_number_id: '',
        business_account_id: '',
        access_token: '',
        template_name: 'appointment_reminder',
        status: 'unconfigured',
        updated_at: null
      }
    };

    this.support_tickets = [];

    this.whatsapp_logs = [
      {
        id: 'wal-1',
        organization_id: 'org-biz-1',
        appointment_id: 'apt-1',
        recipient_phone: '+90 532 555 11 22',
        recipient_name: 'Ayşe Yılmaz',
        message_type: 'reminder',
        scheduled_for: new Date(Date.now() + 3600000).toISOString(),
        status: 'pending',
        template_name: 'appointment_reminder',
        payload: { business: 'Elit Saç & Güzellik', service: 'Saç Kesimi & Fön' },
        created_at: new Date().toISOString()
      }
    ];
  }

  // Yöneticiye anlık bildirim ekleme yardımcısı
  notifyAdmin(type, title, message, meta = {}) {
    const notif = {
      id: 'notif-' + crypto.randomUUID().slice(0, 8),
      type,
      title,
      message,
      meta,
      is_read: false,
      created_at: new Date().toISOString()
    };
    this.admin_notifications.unshift(notif);
    return notif;
  }
}

const db = new MemoryDB();
const SUPPORT_STATUS_MAP = { open: true, in_progress: true, resolved: true, closed: true };
const SUPPORT_PRIORITY_MAP = { low: true, normal: true, high: true, urgent: true };
const SUPPORT_CATEGORY_MAP = { setup: true, billing: true, whatsapp: true, technical: true, other: true };

function isManagerUser(user) {
  return Boolean(user) && (
    db.managers.includes(user.id) ||
    db.managers.includes(user.email) ||
    user.role === 'manager'
  );
}

function whatsappConfig() {
  const saved = db.settings.whatsapp || {};
  const token = saved.access_token || process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_API_KEY || '';
  const phoneId = saved.phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const businessId = saved.business_account_id || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';
  const enabled = saved.enabled === true;
  return {
    enabled,
    configured: Boolean(enabled && token && phoneId),
    provider: 'Meta WhatsApp Business Cloud API',
    token,
    phone_id: phoneId,
    business_id: businessId,
    template: saved.template_name || 'appointment_reminder'
  };
}

// Basit oturum tablosu
const sessions = new Map();

function createToken(user) {
  const token = 'mock-jwt-' + crypto.randomUUID();
  sessions.set(token, { user, expires: Date.now() + 24 * 3600 * 1000 });
  return token;
}

function getUserFromToken(authHeader) {
  if (!authHeader) return null;
  const token = authHeader.replace(/^Bearer\s+/, '').trim();
  const session = sessions.get(token);
  if (session && session.expires > Date.now()) {
    return session.user;
  }
  return null;
}

// ==========================================
// HTTP İSTEK İŞLEYİCİSİ
// ==========================================
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, apikey, Prefer');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  const readJson = () => new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        resolve({});
      }
    });
  });

  const sendJson = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
  };

  const user = getUserFromToken(req.headers.authorization);

  try {
    // ----------------------------------------------------
    // AUTH UÇ NOKTALARI
    // ----------------------------------------------------
    if (pathname === '/auth/v1/signup' && req.method === 'POST') {
      const { email, password, orgName } = await readJson();
      if (!email || !password) return sendJson(400, { message: 'E-posta ve şifre zorunludur' });

      const existing = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
      if (existing) return sendJson(400, { message: 'Bu e-posta adresi ile kayıtlı bir hesap zaten var.' });

      const newUser = {
        id: 'usr-' + crypto.randomUUID().slice(0, 8),
        email: email.trim(),
        password,
        role: 'business'
      };
      db.users.push(newUser);

      // Yöneticiye anlık bildirim kaydı
      db.notifyAdmin(
        'signup',
        'Yeni İşletme Kaydı',
        `${orgName || 'Yeni İşletme'} (${email}) sisteme kaydoldu ve 15 günlük deneme başlattı.`,
        { email, orgName }
      );

      const token = createToken(newUser);
      return sendJson(200, { access_token: token, user: { id: newUser.id, email: newUser.email, role: newUser.role } });
    }

    if (pathname === '/auth/v1/token' && req.method === 'POST') {
      const { email, password } = await readJson();
      const found = db.users.find(u => u.email.toLowerCase() === (email || '').toLowerCase() && u.password === password);
      if (!found) {
        return sendJson(400, { message: 'Geçersiz e-posta veya şifre.' });
      }

      // Eğer işletme kullanıcısı giriş yapıyorsa yöneticiye bildirim ekle
      if (found.role === 'business') {
        const userOrg = db.organizations.find(o => o.owner_id === found.id);
        db.notifyAdmin(
          'login',
          'İşletme Giriş Yaptı',
          `${userOrg?.name || 'Kayıtlı İşletme'} (${found.email}) sisteme giriş yaptı.`,
          { email: found.email, orgId: userOrg?.id }
        );
      }

      const token = createToken(found);
      return sendJson(200, { access_token: token, user: { id: found.id, email: found.email, role: found.role } });
    }

    if (pathname === '/auth/v1/logout' && req.method === 'POST') {
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/, '').trim();
      sessions.delete(token);
      return sendJson(200, { message: 'Çıkış yapıldı' });
    }

    // ----------------------------------------------------
    // RPC UÇ NOKTALARI (/rest/v1/rpc/...)
    // ----------------------------------------------------
    if (pathname.startsWith('/rest/v1/rpc/')) {
      const rpcName = pathname.replace('/rest/v1/rpc/', '');
      const body = await readJson();

      if (rpcName === 'is_manager') {
        if (!user) return sendJson(200, false);
        const isMgr = db.managers.includes(user.id) || db.managers.includes(user.email) || user.role === 'manager';
        return sendJson(200, isMgr);
      }

      if (rpcName === 'manager_notifications') {
        if (!user || (!db.managers.includes(user.id) && !db.managers.includes(user.email))) {
          return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        }
        return sendJson(200, db.admin_notifications);
      }

      if (rpcName === 'manager_mark_notifications_read') {
        if (!user || (!db.managers.includes(user.id) && !db.managers.includes(user.email))) {
          return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        }
        db.admin_notifications.forEach(n => { n.is_read = true; });
        return sendJson(200, { success: true });
      }

      if (rpcName === 'manager_business_metrics') {
        if (!user || (!db.managers.includes(user.id) && !db.managers.includes(user.email))) {
          return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        }
        const metrics = db.organizations.map(org => {
          const appts = db.appointments.filter(a => a.organization_id === org.id);
          const revs = db.reviews.filter(r => r.organization_id === org.id);
          const custs = db.customers.filter(c => c.organization_id === org.id);
          const total = appts.length;
          const completed = appts.filter(a => ['Tamamlandı', 'Geldi'].includes(a.status)).length;
          const cancelled = appts.filter(a => a.status === 'İptal').length;
          const pending = appts.filter(a => a.status === 'Bekliyor').length;
          const avgRating = revs.length ? Number((revs.reduce((acc, r) => acc + r.rating, 0) / revs.length).toFixed(1)) : 0;
          return {
            business_id: org.id,
            business_name: org.name,
            owner_email: db.users.find(u => u.id === org.owner_id)?.email || 'Belirtilmedi',
            category: org.category,
            plan: org.plan,
            license_status: org.license_status,
            trial_expires_at: org.trial_expires_at,
            total,
            completed,
            cancelled,
            pending,
            customer_count: custs.length,
            avg_rating: avgRating,
            review_count: revs.length,
            last_activity: org.created_at
          };
        });
        return sendJson(200, metrics);
      }

      if (rpcName === 'manager_keys') {
        if (!user || (!db.managers.includes(user.id) && !db.managers.includes(user.email))) {
          return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        }
        const keys = db.license_keys.map(k => ({
          ...k,
          business_name: db.organizations.find(o => o.id === k.activated_by_org_id)?.name || null
        }));
        return sendJson(200, keys);
      }

      if (rpcName === 'manager_create_key') {
        if (!user || (!db.managers.includes(user.id) && !db.managers.includes(user.email))) {
          return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        }
        const { customer, plan } = body;
        const prefix = 'SP-' + (plan === 'trial' ? 'TR' : (plan === 'basic' ? 'BS' : 'PR'));
        const randPart = crypto.randomUUID().slice(0, 4).toUpperCase() + '-' + crypto.randomUUID().slice(4, 8).toUpperCase();
        const fullKey = `${prefix}-${randPart}`;
        const newLic = {
          id: 'lic-' + crypto.randomUUID().slice(0, 8),
          customer: customer || 'İsimsiz Müşteri',
          plan: plan || 'trial',
          key_code: fullKey,
          key_prefix: `${prefix}-${randPart.slice(0, 4)}`,
          status: 'unused',
          activated_by_org_id: null,
          activated_at: null,
          expires_at: null,
          created_at: new Date().toISOString()
        };
        db.license_keys.unshift(newLic);
        return sendJson(200, fullKey);
      }

      if (rpcName === 'manager_business_detail') {
        if (!isManagerUser(user)) return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        const org = db.organizations.find(o => o.id === body.p_org_id);
        if (!org) return sendJson(404, { message: 'İşletme bulunamadı.' });

        const services = db.services.filter(s => s.organization_id === org.id);
        const hours = db.business_hours.filter(h => h.organization_id === org.id).sort((a, b) => a.weekday - b.weekday);
        const tickets = db.support_tickets.filter(t => t.organization_id === org.id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        const appts = db.appointments.filter(a => a.organization_id === org.id);
        const revs = db.reviews.filter(r => r.organization_id === org.id);
        const customers = db.customers.filter(c => c.organization_id === org.id);
        const latest = appts.reduce((max, a) => Math.max(max, new Date(a.created_at || 0).getTime()), new Date(org.created_at || 0).getTime());
        const avg = revs.length ? Number((revs.reduce((sum, r) => sum + Number(r.rating || 0), 0) / revs.length).toFixed(1)) : 0;

        return sendJson(200, {
          organization: {
            ...org,
            owner_email: db.users.find(u => u.id === org.owner_id)?.email || 'Belirtilmedi'
          },
          services,
          hours,
          tickets,
          stats: {
            total: appts.length,
            completed: appts.filter(a => ['Tamamlandı', 'Geldi'].includes(a.status)).length,
            cancelled: appts.filter(a => a.status === 'İptal').length,
            pending: appts.filter(a => a.status === 'Bekliyor').length,
            upcoming: appts.filter(a => new Date(a.starts_at).getTime() >= Date.now() && !['İptal', 'Gelmedi', 'Tamamlandı'].includes(a.status)).length,
            customers: customers.length,
            reviews: revs.length,
            avg_rating: avg,
            unanswered_reviews: revs.filter(r => r.reply === null || r.reply === undefined || r.reply === '').length,
            last_activity: latest ? new Date(latest).toISOString() : null
          }
        });
      }

      if (rpcName === 'manager_update_business') {
        if (!isManagerUser(user)) return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        const org = db.organizations.find(o => o.id === body.p_org_id);
        if (!org) return sendJson(404, { message: 'İşletme bulunamadı.' });
        const patch = body.p_patch && typeof body.p_patch === 'object' ? body.p_patch : {};
        if (patch.plan && !['trial', 'basic', 'premium'].includes(patch.plan)) {
          return sendJson(400, { message: 'Geçersiz paket.' });
        }
        if (patch.license_status && !['active', 'expired', 'cancelled'].includes(patch.license_status)) {
          return sendJson(400, { message: 'Geçersiz lisans durumu.' });
        }
        const textFields = ['name', 'category', 'phone', 'email', 'address', 'city', 'district', 'description', 'logo_url', 'cover_url', 'instagram', 'website'];
        for (const key of textFields) {
          if (Object.prototype.hasOwnProperty.call(patch, key)) org[key] = String(patch[key] ?? '').trim();
        }
        if (!org.name) return sendJson(400, { message: 'İşletme adı zorunludur.' });
        if (Array.isArray(patch.features)) org.features = patch.features.map(f => String(f).trim()).filter(Boolean);
        if (Object.prototype.hasOwnProperty.call(patch, 'plan')) org.plan = patch.plan;
        if (Object.prototype.hasOwnProperty.call(patch, 'license_status')) org.license_status = patch.license_status;
        if (Object.prototype.hasOwnProperty.call(patch, 'trial_expires_at')) {
          org.trial_expires_at = patch.trial_expires_at ? new Date(patch.trial_expires_at).toISOString() : null;
        }
        if (Object.prototype.hasOwnProperty.call(patch, 'auto_whatsapp_reminder')) {
          org.auto_whatsapp_reminder = Boolean(patch.auto_whatsapp_reminder);
        }
        org.updated_at = new Date().toISOString();
        return sendJson(200, { success: true, organization: org });
      }

      if (rpcName === 'manager_complete_business_setup') {
        if (!isManagerUser(user)) return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        const org = db.organizations.find(o => o.id === body.p_org_id);
        if (!org) return sendJson(404, { message: 'İşletme bulunamadı.' });

        let createdHours = 0;
        for (let weekday = 0; weekday < 7; weekday++) {
          if (db.business_hours.some(h => h.organization_id === org.id && h.weekday === weekday)) continue;
          db.business_hours.push({
            id: 'bh-' + crypto.randomUUID().slice(0, 6),
            organization_id: org.id,
            weekday,
            opens_at: weekday === 0 ? '10:00' : '09:00',
            closes_at: weekday === 0 ? '17:00' : '18:00',
            is_closed: weekday === 6
          });
          createdHours++;
        }

        let createdService = 0;
        if (!db.services.some(s => s.organization_id === org.id && s.is_active)) {
          db.services.push({
            id: 'svc-' + crypto.randomUUID().slice(0, 8),
            organization_id: org.id,
            name: 'Standart Randevu',
            duration_minutes: 30,
            price: 0,
            is_active: true
          });
          createdService = 1;
        }

        org.license_status = 'active';
        if (org.plan === 'trial' && !org.trial_expires_at) {
          org.trial_expires_at = new Date(Date.now() + 15 * 86400000).toISOString();
        }
        org.updated_at = new Date().toISOString();
        return sendJson(200, { success: true, created_hours: createdHours, created_service: createdService });
      }

      if (rpcName === 'manager_add_service') {
        if (!isManagerUser(user)) return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        const org = db.organizations.find(o => o.id === body.p_org_id);
        if (!org) return sendJson(404, { message: 'İşletme bulunamadı.' });
        const name = String(body.p_name || '').trim();
        const duration = Number(body.p_duration);
        const price = Number(body.p_price);
        if (name.length < 2) return sendJson(400, { message: 'Hizmet adı zorunludur.' });
        if (!Number.isFinite(duration) || duration < 5 || duration > 480) return sendJson(400, { message: 'Süre 5-480 dakika arasında olmalıdır.' });
        if (!Number.isFinite(price) || price < 0) return sendJson(400, { message: 'Geçerli bir fiyat girin.' });
        const service = {
          id: 'svc-' + crypto.randomUUID().slice(0, 8),
          organization_id: org.id,
          name,
          duration_minutes: duration,
          price,
          is_active: true
        };
        db.services.push(service);
        return sendJson(200, service);
      }

      if (rpcName === 'manager_delete_service') {
        if (!isManagerUser(user)) return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        const before = db.services.length;
        db.services = db.services.filter(s => s.id !== body.p_service_id);
        return sendJson(200, { success: true, deleted: before - db.services.length });
      }

      if (rpcName === 'manager_support_tickets') {
        if (!isManagerUser(user)) return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        const list = db.support_tickets.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(t => {
          const org = db.organizations.find(o => o.id === t.organization_id);
          return {
            ...t,
            business_name: org?.name || 'İşletme',
            owner_email: db.users.find(u => u.id === org?.owner_id)?.email || org?.email || ''
          };
        });
        return sendJson(200, list);
      }

      if (rpcName === 'manager_reply_support') {
        if (!isManagerUser(user)) return sendJson(400, { code: 'P0001', message: 'Yetkisiz erişim' });
        const ticket = db.support_tickets.find(t => t.id === body.p_ticket_id);
        if (!ticket) return sendJson(404, { message: 'Destek talebi bulunamadı.' });
        if (body.p_status && !Object.keys(SUPPORT_STATUS_MAP).includes(body.p_status)) {
          return sendJson(400, { message: 'Geçersiz destek durumu.' });
        }
        if (typeof body.p_reply === 'string') ticket.admin_reply = body.p_reply.trim();
        if (body.p_status) ticket.status = body.p_status;
        ticket.resolved_at = ['resolved', 'closed'].includes(ticket.status) ? (ticket.resolved_at || new Date().toISOString()) : null;
        ticket.updated_at = new Date().toISOString();
        return sendJson(200, { success: true, ticket });
      }

      if (rpcName === 'activate_license_key') {
        if (!user) return sendJson(401, { message: 'Giriş yapmalısınız' });
        const { key_input } = body;
        const org = db.organizations.find(o => o.owner_id === user.id);
        if (!org) return sendJson(400, { message: 'İşletme kaydınız bulunamadı.' });

        const lic = db.license_keys.find(k => k.key_code.trim().toUpperCase() === (key_input || '').trim().toUpperCase());
        if (!lic) return sendJson(400, { message: 'Geçersiz lisans anahtarı.' });
        if (lic.status === 'cancelled') return sendJson(400, { message: 'Bu lisans anahtarı iptal edilmiştir.' });
        if (lic.status === 'expired') return sendJson(400, { message: 'Bu lisans anahtarının süresi dolmuştur.' });
        if (lic.status === 'active' && lic.activated_by_org_id !== org.id) {
          return sendJson(400, { message: 'Bu lisans anahtarı başka bir işletme tarafından kullanılmış.' });
        }

        let newExpires = null;
        if (lic.plan === 'trial') {
          newExpires = new Date(Date.now() + 15 * 86400000).toISOString();
        }

        lic.status = 'active';
        lic.activated_by_org_id = org.id;
        lic.activated_at = new Date().toISOString();
        lic.expires_at = newExpires;

        org.plan = lic.plan;
        org.license_status = 'active';
        org.trial_expires_at = newExpires;

        return sendJson(200, { success: true, plan: lic.plan, expires_at: newExpires, message: 'Lisans başarıyla etkinleştirildi.' });
      }

      // ==========================================
      // KEŞFET & GENEL İŞLETME REHBERİ (EXPLORE)
      // ==========================================
      if (rpcName === 'public_directory') {
        const { p_query, p_category, p_city, query, category, city } = body || {};
        const searchQuery = p_query ?? query;
        const searchCategory = p_category ?? category;
        const searchCity = p_city ?? city;
        let list = db.organizations.filter(o => o.license_status === 'active');

        if (searchCategory && searchCategory !== 'Tümü') {
          list = list.filter(o => o.category === searchCategory);
        }

        if (searchCity && searchCity !== 'Tümü') {
          list = list.filter(o => o.city === searchCity);
        }

        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          list = list.filter(o => 
            o.name.toLowerCase().includes(q) || 
            (o.description || '').toLowerCase().includes(q) ||
            (o.district || '').toLowerCase().includes(q) ||
            (o.category || '').toLowerCase().includes(q)
          );
        }

        const enriched = list.map(org => {
          const svcs = db.services.filter(s => s.organization_id === org.id && s.is_active);
          const revs = db.reviews.filter(r => r.organization_id === org.id);
          const avgRating = revs.length ? Number((revs.reduce((acc, r) => acc + r.rating, 0) / revs.length).toFixed(1)) : 5.0;
          const minPrice = svcs.length ? Math.min(...svcs.map(s => s.price || 0)) : 0;

          return {
            id: org.id,
            name: org.name,
            booking_link: org.booking_link,
            category: org.category || 'Hizmet & Bakım',
            description: org.description || '',
            logo_url: org.logo_url || '',
            cover_url: org.cover_url || '',
            address: org.address || '',
            city: org.city || 'İstanbul',
            district: org.district || '',
            phone: org.phone || '',
            features: org.features || [],
            gallery: org.gallery || [],
            avg_rating: avgRating,
            review_count: revs.length,
            services_count: svcs.length,
            min_price: minPrice
          };
        });

        return sendJson(200, enriched);
      }

      if (rpcName === 'public_services') {
        const { link } = body;
        const org = db.organizations.find(o => o.booking_link === link);
        if (!org) return sendJson(200, []);
        const svcs = db.services.filter(s => s.organization_id === org.id && s.is_active);
        return sendJson(200, svcs.map(s => ({
          id: s.id,
          firm: org.name,
          phone: org.phone,
          address: org.address,
          description_firm: org.description,
          logo_url: org.logo_url,
          cover_url: org.cover_url,
          gallery: org.gallery || [],
          features: org.features || [],
          name: s.name,
          duration_minutes: s.duration_minutes,
          price: s.price,
          description: s.description || ''
        })));
      }

      if (rpcName === 'available_service_times') {
        const { link, service_id, day } = body;
        const org = db.organizations.find(o => o.booking_link === link);
        if (!org) return sendJson(200, []);
        const svc = db.services.find(s => s.id === service_id && s.organization_id === org.id);
        if (!svc) return sendJson(200, []);

        const targetDate = new Date(day + 'T00:00:00+03:00');
        const weekday = targetDate.getDay();

        const bh = db.business_hours.find(b => b.organization_id === org.id && b.weekday === weekday);
        if (!bh || bh.is_closed || bh.opens_at >= bh.closes_at) {
          return sendJson(200, []);
        }

        const durationMin = svc.duration_minutes;
        const slots = [];
        let [curH, curM] = bh.opens_at.split(':').map(Number);
        const [closeH, closeM] = bh.closes_at.split(':').map(Number);
        const closeTotal = closeH * 60 + closeM;

        const now = new Date();

        while (curH * 60 + curM + durationMin <= closeTotal) {
          const hh = String(curH).padStart(2, '0');
          const mm = String(curM).padStart(2, '0');
          const slotStart = new Date(`${day}T${hh}:${mm}:00+03:00`);
          const slotEnd = new Date(slotStart.getTime() + durationMin * 60000);

          if (slotStart > now) {
            const inBreak = db.break_times.some(b => {
              if (b.organization_id !== org.id) return false;
              if (b.date && b.date !== day) return false;
              if (!b.date && b.weekday !== null && b.weekday !== weekday) return false;
              const [bStartH, bStartM] = b.start_time.split(':').map(Number);
              const [bEndH, bEndM] = b.end_time.split(':').map(Number);
              const slotTimeMin = curH * 60 + curM;
              return slotTimeMin < (bEndH * 60 + bEndM) && (bStartH * 60 + bStartM) < (slotTimeMin + durationMin);
            });

            if (!inBreak) {
              const conflict = db.appointments.some(a => {
                if (a.organization_id !== org.id || a.status === 'İptal') return false;
                const aStart = new Date(a.starts_at);
                const aEnd = new Date(a.ends_at);
                return aStart < slotEnd && slotStart < aEnd;
              });

              if (!conflict) {
                slots.push({ starts_at: slotStart.toISOString() });
              }
            }
          }

          curM += 30;
          if (curM >= 60) {
            curH += Math.floor(curM / 60);
            curM %= 60;
          }
        }

        return sendJson(200, slots);
      }

      if (rpcName === 'request_service_booking') {
        const { link, service_id, requested_at, customer, phone, notes, consent } = body;
        const org = db.organizations.find(o => o.booking_link === link);
        if (!org) return sendJson(400, { message: 'İşletme bulunamadı.' });

        if (org.license_status === 'expired' || (org.plan === 'trial' && new Date(org.trial_expires_at) < new Date())) {
          return sendJson(400, { message: 'Bu işletmenin randevu alma lisansı şu anda aktif değil.' });
        }

        const svc = db.services.find(s => s.id === service_id && s.organization_id === org.id);
        if (!svc) return sendJson(400, { message: 'Geçersiz hizmet.' });

        const startT = new Date(requested_at);
        const endT = new Date(startT.getTime() + svc.duration_minutes * 60000);

        const conflict = db.appointments.some(a => {
          if (a.organization_id !== org.id || a.status === 'İptal') return false;
          const aStart = new Date(a.starts_at);
          const aEnd = new Date(a.ends_at);
          return aStart < endT && startT < aEnd;
        });

        if (conflict) {
          return sendJson(409, { message: 'Seçtiğiniz saat az önce rezerve edildi veya çakışıyor. Lütfen başka bir saat seçin.' });
        }

        let cust = db.customers.find(c => c.organization_id === org.id && c.phone === phone.trim());
        if (!cust) {
          cust = {
            id: 'cust-' + crypto.randomUUID().slice(0, 8),
            organization_id: org.id,
            name: customer.trim(),
            phone: phone.trim(),
            consent_given: Boolean(consent),
            notes: ''
          };
          db.customers.push(cust);
        } else {
          cust.name = customer.trim();
        }

        const bookingCode = 'SP-' + crypto.randomUUID().slice(0, 6).toUpperCase();
        const newAppt = {
          id: 'apt-' + crypto.randomUUID().slice(0, 8),
          organization_id: org.id,
          service_id: svc.id,
          customer_id: cust.id,
          service_name: svc.name,
          customer_name: customer.trim(),
          customer_phone: phone.trim(),
          starts_at: startT.toISOString(),
          ends_at: endT.toISOString(),
          status: 'Bekliyor',
          notes: notes || '',
          booking_code: bookingCode,
          consent_given: Boolean(consent),
          created_at: new Date().toISOString()
        };
        db.appointments.push(newAppt);

        // Yöneticiye anlık bildirim
        db.notifyAdmin(
          'booking',
          'Yeni Randevu Talebi',
          `${customer.trim()} -> ${org.name} için "${svc.name}" randevusu talep etti (${bookingCode}).`,
          { orgId: org.id, code: bookingCode }
        );

        if (org.auto_whatsapp_reminder) {
          db.whatsapp_logs.push({
            id: 'wal-' + crypto.randomUUID().slice(0, 8),
            organization_id: org.id,
            appointment_id: newAppt.id,
            recipient_phone: phone.trim(),
            recipient_name: customer.trim(),
            message_type: 'reminder',
            scheduled_for: new Date(startT.getTime() - 24 * 3600000).toISOString(),
            status: 'pending',
            payload: { business: org.name, service: svc.name, starts_at: startT.toISOString(), code: bookingCode }
          });
        }

        return sendJson(200, {
          success: true,
          booking_code: bookingCode,
          message: 'Talebiniz başarıyla iletildi. İşletme onayını bekliyor.'
        });
      }

      if (rpcName === 'check_booking_status') {
        const { booking_code } = body;
        const appt = db.appointments.find(a => (a.booking_code || '').toUpperCase() === (booking_code || '').trim().toUpperCase());
        if (!appt) return sendJson(200, []);
        const org = db.organizations.find(o => o.id === appt.organization_id);
        return sendJson(200, [{
          firm_name: org?.name || 'Smart Planner İşletmesi',
          service_name: appt.service_name,
          customer_name: appt.customer_name,
          starts_at: appt.starts_at,
          status: appt.status,
          decision_note: appt.decision_note || ''
        }]);
      }

      if (rpcName === 'submit_review') {
        const { link, reviewer, rating, comment } = body;
        const org = db.organizations.find(o => o.booking_link === link);
        if (!org) return sendJson(400, { message: 'İşletme bulunamadı.' });

        const numRating = Number(rating);
        if (numRating < 1 || numRating > 5) return sendJson(400, { message: 'Puan 1 ile 5 arasında olmalıdır.' });

        const newRev = {
          id: 'rev-' + crypto.randomUUID().slice(0, 8),
          organization_id: org.id,
          reviewer: (reviewer || 'Misafir').trim(),
          rating: numRating,
          comment: (comment || '').trim(),
          reply: null,
          created_at: new Date().toISOString()
        };
        db.reviews.unshift(newRev);

        // Yöneticiye anlık bildirim
        db.notifyAdmin(
          'review',
          'Yeni Değerlendirme',
          `${reviewer} -> ${org.name} için ${numRating} yıldızlı değerlendirme bıraktı.`,
          { orgId: org.id, rating: numRating }
        );

        return sendJson(200, { success: true, message: 'Değerlendirmeniz kaydedildi.' });
      }

      if (rpcName === 'reply_to_review') {
        if (!user) return sendJson(401, { message: 'Yetkisiz erişim' });
        const { review_id, reply_text } = body;
        const rev = db.reviews.find(r => r.id === review_id);
        if (!rev) return sendJson(404, { message: 'Yorum bulunamadı' });

        // Yalnızca yorumun ait olduğu işletmenin sahibi veya platform yöneticisi yanıtlayabilir.
        const reviewOrg = db.organizations.find(o => o.id === rev.organization_id);
        const canReply = db.managers.includes(user.id) || db.managers.includes(user.email) || reviewOrg?.owner_id === user.id;
        if (!canReply) return sendJson(403, { message: 'Bu yoruma yanıt verme yetkiniz yok.' });

        rev.reply = reply_text;
        rev.replied_at = new Date().toISOString();
        return sendJson(200, { success: true, message: 'Yanıt kaydedildi' });
      }
    }

    // ----------------------------------------------------
    // REST TABLO İŞLEMLERİ
    // ----------------------------------------------------
    if (pathname.startsWith('/rest/v1/')) {
      const table = pathname.replace('/rest/v1/', '').split('?')[0];
      const params = parsedUrl.searchParams;

      // ORGANIZATIONS
      if (table === 'organizations') {
        if (req.method === 'GET') {
          if (!user) return sendJson(401, { message: 'Oturum açın' });
          const isMgr = db.managers.includes(user.id) || db.managers.includes(user.email);
          const list = isMgr ? db.organizations : db.organizations.filter(o => o.owner_id === user.id);
          return sendJson(200, list);
        }
        if (req.method === 'POST') {
          if (!user) return sendJson(401, { message: 'Oturum açın' });
          const body = await readJson();
          const newOrg = {
            id: 'org-' + crypto.randomUUID().slice(0, 8),
            name: body.name || 'Yeni İşletme',
            booking_link: crypto.randomUUID(),
            owner_id: user.id,
            phone: body.phone || '',
            email: user.email,
            address: body.address || '',
            city: body.city || 'İstanbul',
            district: body.district || 'Kadıköy',
            category: body.category || 'Güzellik & Bakım',
            description: body.description || '',
            logo_url: body.logo_url || 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=300&q=80',
            cover_url: body.cover_url || 'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1200&q=80',
            instagram: body.instagram || '',
            website: body.website || '',
            features: body.features || ['Randevulu Çalışma', 'Kredi Kartı'],
            gallery: body.gallery || [],
            timezone: 'Europe/Istanbul',
            plan: 'trial',
            license_status: 'active',
            trial_started_at: new Date().toISOString(),
            trial_expires_at: new Date(Date.now() + 15 * 86400000).toISOString(),
            auto_whatsapp_reminder: true,
            created_at: new Date().toISOString()
          };
          db.organizations.push(newOrg);
          for (let i = 0; i < 7; i++) {
            db.business_hours.push({
              id: 'bh-' + crypto.randomUUID().slice(0, 6),
              organization_id: newOrg.id,
              weekday: i,
              opens_at: '09:00',
              closes_at: '18:00',
              is_closed: i === 0
            });
          }
          return sendJson(201, newOrg);
        }
        if (req.method === 'PATCH') {
          const body = await readJson();
          const orgId = params.get('id')?.replace('eq.', '');
          const org = db.organizations.find(o => o.id === orgId);
          if (org) Object.assign(org, body);
          return sendJson(200, org);
        }
      }

      // SERVICES
      if (table === 'services') {
        if (req.method === 'GET') {
          const orgId = params.get('organization_id')?.replace('eq.', '');
          const resSvcs = orgId ? db.services.filter(s => s.organization_id === orgId) : db.services;
          return sendJson(200, resSvcs);
        }
        if (req.method === 'POST') {
          const body = await readJson();
          const newSvc = {
            id: 'svc-' + crypto.randomUUID().slice(0, 8),
            organization_id: body.organization_id,
            name: body.name,
            duration_minutes: Number(body.duration_minutes) || 30,
            price: Number(body.price) || 0,
            is_active: true
          };
          db.services.push(newSvc);
          return sendJson(201, newSvc);
        }
        if (req.method === 'DELETE') {
          const id = params.get('id')?.replace('eq.', '');
          db.services = db.services.filter(s => s.id !== id);
          return sendJson(200, { success: true });
        }
      }

      // BUSINESS HOURS
      if (table === 'business_hours') {
        if (req.method === 'GET') {
          const orgId = params.get('organization_id')?.replace('eq.', '');
          const hours = orgId ? db.business_hours.filter(b => b.organization_id === orgId) : db.business_hours;
          return sendJson(200, hours);
        }
        if (req.method === 'POST') {
          const body = await readJson();
          const newBh = { id: 'bh-' + crypto.randomUUID().slice(0, 6), ...body };
          db.business_hours.push(newBh);
          return sendJson(201, newBh);
        }
        if (req.method === 'PATCH') {
          const body = await readJson();
          const orgId = params.get('organization_id')?.replace('eq.', '');
          const weekday = Number(params.get('weekday')?.replace('eq.', ''));
          const found = db.business_hours.find(b => b.organization_id === orgId && b.weekday === weekday);
          if (found) Object.assign(found, body);
          return sendJson(200, found);
        }
      }

      // BREAK TIMES
      if (table === 'break_times') {
        if (req.method === 'GET') {
          const orgId = params.get('organization_id')?.replace('eq.', '');
          return sendJson(200, db.break_times.filter(b => b.organization_id === orgId));
        }
        if (req.method === 'POST') {
          const body = await readJson();
          const newBrk = { id: 'brk-' + crypto.randomUUID().slice(0, 6), ...body };
          db.break_times.push(newBrk);
          return sendJson(201, newBrk);
        }
        if (req.method === 'DELETE') {
          const id = params.get('id')?.replace('eq.', '');
          db.break_times = db.break_times.filter(b => b.id !== id);
          return sendJson(200, { success: true });
        }
      }

      // APPOINTMENTS
      if (table === 'appointments') {
        if (req.method === 'GET') {
          const orgId = params.get('organization_id')?.replace('eq.', '');
          const status = params.get('status')?.replace('eq.', '');
          let list = orgId ? db.appointments.filter(a => a.organization_id === orgId) : db.appointments;
          if (status) list = list.filter(a => a.status === status);
          return sendJson(200, list);
        }
        if (req.method === 'POST') {
          const body = await readJson();
          const newAppt = {
            id: 'apt-' + crypto.randomUUID().slice(0, 8),
            organization_id: body.organization_id,
            service_id: body.service_id || null,
            service_name: body.service_name || 'Hizmet',
            customer_name: body.customer_name || 'Müşteri',
            customer_phone: body.customer_phone || '',
            starts_at: body.starts_at,
            ends_at: body.ends_at,
            status: body.status || 'Bekliyor',
            notes: body.notes || '',
            decision_note: body.decision_note || '',
            booking_code: 'SP-' + crypto.randomUUID().slice(0, 6).toUpperCase(),
            created_at: new Date().toISOString()
          };
          db.appointments.push(newAppt);

          // Aynı telefonla müşteri kaydı yoksa CRM listesine ekle
          if (newAppt.customer_phone && !db.customers.some(c => c.organization_id === newAppt.organization_id && c.phone === newAppt.customer_phone)) {
            db.customers.push({
              id: 'cust-' + crypto.randomUUID().slice(0, 8),
              organization_id: newAppt.organization_id,
              name: newAppt.customer_name,
              phone: newAppt.customer_phone,
              email: '',
              consent_given: true,
              notes: '',
              created_at: new Date().toISOString()
            });
          }

          return sendJson(201, newAppt);
        }
        if (req.method === 'PATCH') {
          const body = await readJson();
          const id = params.get('id')?.replace('eq.', '');
          const appt = db.appointments.find(a => a.id === id);
          if (appt) Object.assign(appt, body);
          return sendJson(200, appt);
        }
        if (req.method === 'DELETE') {
          const id = params.get('id')?.replace('eq.', '');
          const before = db.appointments.length;
          db.appointments = db.appointments.filter(a => a.id !== id);
          return sendJson(200, { success: true, deleted: before - db.appointments.length });
        }
      }

      // CUSTOMERS
      if (table === 'customers') {
        if (req.method === 'GET') {
          const orgId = params.get('organization_id')?.replace('eq.', '');
          const custs = orgId ? db.customers.filter(c => c.organization_id === orgId) : db.customers;
          return sendJson(200, custs);
        }
        if (req.method === 'PATCH') {
          const body = await readJson();
          const id = params.get('id')?.replace('eq.', '');
          const cust = db.customers.find(c => c.id === id);
          if (cust) Object.assign(cust, body);
          return sendJson(200, cust);
        }
      }

      // REVIEWS
      if (table === 'reviews') {
        if (req.method === 'GET') {
          const orgId = params.get('organization_id')?.replace('eq.', '');
          const revs = orgId ? db.reviews.filter(r => r.organization_id === orgId) : db.reviews;
          return sendJson(200, revs);
        }
      }

      // WHATSAPP LOGS
      if (table === 'whatsapp_logs') {
        if (req.method === 'GET') {
          const orgId = params.get('organization_id')?.replace('eq.', '');
          const logs = orgId ? db.whatsapp_logs.filter(w => w.organization_id === orgId) : db.whatsapp_logs;
          return sendJson(200, logs);
        }
      }

      // SUPPORT TICKETS
      if (table === 'support_tickets') {
        if (!user) return sendJson(401, { message: 'Oturum açın' });
        const managerUser = isManagerUser(user);
        const ownOrg = db.organizations.find(o => o.owner_id === user.id);

        if (req.method === 'GET') {
          const requestedOrg = params.get('organization_id')?.replace('eq.', '');
          const orgId = managerUser ? requestedOrg : ownOrg?.id;
          if (!managerUser && !orgId) return sendJson(200, []);
          let list = db.support_tickets.filter(t => !orgId || t.organization_id === orgId);
          const status = params.get('status')?.replace('eq.', '');
          if (status) list = list.filter(t => t.status === status);
          list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
          return sendJson(200, list);
        }

        if (req.method === 'POST') {
          const body = await readJson();
          if (!managerUser && body.organization_id !== ownOrg?.id) {
            return sendJson(403, { message: 'Bu işletme için destek talebi oluşturamazsınız.' });
          }
          const subject = String(body.subject || '').trim();
          const message = String(body.message || '').trim();
          const category = SUPPORT_CATEGORY_MAP[body.category] ? body.category : 'other';
          const priority = SUPPORT_PRIORITY_MAP[body.priority] ? body.priority : 'normal';
          if (subject.length < 3 || subject.length > 160) return sendJson(400, { message: 'Konu 3-160 karakter arasında olmalıdır.' });
          if (message.length < 5 || message.length > 4000) return sendJson(400, { message: 'Mesaj 5-4000 karakter arasında olmalıdır.' });
          const ticket = {
            id: 'ticket-' + crypto.randomUUID().slice(0, 8),
            organization_id: body.organization_id,
            subject,
            message,
            category,
            priority,
            status: 'open',
            admin_reply: '',
            created_by: user.email || body.created_by || '',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            resolved_at: null
          };
          db.support_tickets.unshift(ticket);
          const orgName = db.organizations.find(o => o.id === ticket.organization_id)?.name || 'İşletme';
          db.notifyAdmin('system', 'Yeni Destek Talebi', `${orgName} (${ticket.created_by}) destek talebi oluşturdu: ${subject}`, { ticketId: ticket.id, orgId: ticket.organization_id, priority: ticket.priority });
          return sendJson(201, ticket);
        }

        if (req.method === 'PATCH') {
          if (!managerUser) return sendJson(403, { message: 'Destek taleplerini yalnızca yönetici güncelleyebilir.' });
          const body = await readJson();
          const id = params.get('id')?.replace('eq.', '');
          const ticket = db.support_tickets.find(t => t.id === id);
          if (!ticket) return sendJson(404, { message: 'Destek talebi bulunamadı.' });
          if (typeof body.admin_reply === 'string') ticket.admin_reply = body.admin_reply.trim();
          if (body.status && SUPPORT_STATUS_MAP[body.status]) ticket.status = body.status;
          ticket.resolved_at = ['resolved', 'closed'].includes(ticket.status) ? (ticket.resolved_at || new Date().toISOString()) : null;
          ticket.updated_at = new Date().toISOString();
          return sendJson(200, ticket);
        }
      }

      // SYSTEM SETTINGS
      if (table === 'system_settings') {
        return sendJson(200, [
          { key: 'pricing', value: db.settings.pricing },
          { key: 'whatsapp', value: db.settings.whatsapp }
        ]);
      }
    }

    // ----------------------------------------------------
    // API UÇ NOKTALARI
    // ----------------------------------------------------
    if (pathname === '/api/whatsapp/status') {
      const cfg = whatsappConfig();
      return sendJson(200, {
        configured: cfg.configured,
        enabled: cfg.enabled,
        provider: cfg.provider,
        status: cfg.configured ? 'connected' : 'unconfigured',
        message: cfg.configured
          ? 'WhatsApp Cloud API bağlantısı aktif.'
          : 'WhatsApp servisi yönetici tarafından henüz etkinleştirilmedi. Mesajlar kuyrukta bekletilir.'
      });
    }

    if (pathname === '/api/whatsapp/send' && req.method === 'POST') {
      if (!isManagerUser(user)) return sendJson(403, { message: 'WhatsApp gönderimi yalnızca yöneticiye açıktır.' });
      const body = await readJson();
      const cfg = whatsappConfig();
      if (!cfg.configured) {
        return sendJson(503, {
          success: false,
          status: 'unconfigured',
          error: 'WhatsApp servisi yapılandırılmamış. Mesaj gönderilmedi.',
          queued: true
        });
      }
      if (!body.to) return sendJson(400, { message: 'Alıcı telefon numarası zorunludur.' });
      let cleanPhone = String(body.to).replace(/\D/g, '');
      if (cleanPhone.startsWith('0')) cleanPhone = '90' + cleanPhone.slice(1);
      else if (!cleanPhone.startsWith('90') && cleanPhone.length === 10) cleanPhone = '90' + cleanPhone;
      try {
        const graphRes = await fetch(`https://graph.facebook.com/v19.0/${cfg.phone_id}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: cleanPhone,
            type: 'template',
            template: {
              name: body.templateName || cfg.template,
              language: { code: 'tr' },
              components: body.components || [{ type: 'body', parameters: (body.parameters || []).map(p => ({ type: 'text', text: String(p) })) }]
            }
          })
        });
        const data = await graphRes.json();
        if (!graphRes.ok) return sendJson(graphRes.status, { success: false, status: 'failed', error: data.error?.message || 'WhatsApp API hatası', details: data });
        return sendJson(200, { success: true, status: 'sent', messageId: data.messages?.[0]?.id || null });
      } catch (err) {
        return sendJson(502, { success: false, status: 'failed', error: err.message });
      }
    }

    if (pathname === '/api/cron/whatsapp-reminders') {
      return sendJson(200, {
        success: true,
        processed: db.whatsapp_logs.length,
        message: 'Kuyruktaki hatırlatmalar kontrol edildi.'
      });
    }

    if (pathname === '/api/admin/settings') {
      if (!isManagerUser(user)) return sendJson(403, { message: 'Bu ayarlar yalnızca yöneticiye açıktır.' });
      if (req.method === 'GET') {
        return sendJson(200, { pricing: db.settings.pricing });
      }
      if (req.method === 'POST') {
        const body = await readJson();
        if (body.pricing) db.settings.pricing = body.pricing;
        return sendJson(200, { success: true, pricing: db.settings.pricing });
      }
    }

    if (pathname === '/api/admin/whatsapp') {
      if (!isManagerUser(user)) return sendJson(403, { message: 'WhatsApp ayarları yalnızca yöneticiye açıktır.' });
      const cfg = db.settings.whatsapp || {};
      if (req.method === 'GET') {
        const current = whatsappConfig();
        return sendJson(200, {
          enabled: Boolean(cfg.enabled),
          configured: current.configured,
          provider: 'Meta WhatsApp Business Cloud API',
          phone_number_id: cfg.phone_number_id || '',
          business_account_id: cfg.business_account_id || '',
          template_name: cfg.template_name || 'appointment_reminder',
          token_set: Boolean(cfg.access_token),
          updated_at: cfg.updated_at || null,
          message: current.configured ? 'Gönderime hazır.' : 'Yapılandırma bekleniyor.'
        });
      }
      if (req.method === 'POST') {
        const body = await readJson();
        const next = { ...cfg };
        next.enabled = Boolean(body.enabled);
        next.phone_number_id = String(body.phone_number_id || '').trim();
        next.business_account_id = String(body.business_account_id || '').trim();
        next.template_name = String(body.template_name || 'appointment_reminder').trim() || 'appointment_reminder';
        const incomingToken = String(body.access_token || '').trim();
        if (incomingToken) next.access_token = incomingToken;
        if (next.enabled && (!next.phone_number_id || !next.access_token)) {
          return sendJson(400, { message: 'Etkinleştirmek için Phone Number ID ve erişim anahtarı gereklidir.' });
        }
        next.provider = 'whatsapp_cloud_api';
        next.status = next.enabled && next.phone_number_id && next.access_token ? 'configured' : 'unconfigured';
        next.updated_at = new Date().toISOString();
        db.settings.whatsapp = next;
        const current = whatsappConfig();
        return sendJson(200, {
          success: true,
          enabled: next.enabled,
          configured: current.configured,
          token_set: Boolean(next.access_token),
          message: current.configured ? 'WhatsApp bağlantısı etkin.' : 'Ayarlar kaydedildi; etkinleştirmek için bilgileri tamamlayın.'
        });
      }
    }

    if (pathname === '/api/push/subscribe') {
      return sendJson(200, {
        success: true,
        vapidConfigured: Boolean(process.env.VAPID_PUBLIC_KEY),
        message: 'Abonelik kaydedildi.'
      });
    }

    // ----------------------------------------------------
    // STATİK DOSYA SUNUMU
    // ----------------------------------------------------
    let filePath = path.join(__dirname, pathname === '/' ? 'index.html' : pathname);
    if (!fs.existsSync(filePath)) {
      filePath = path.join(__dirname, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.json': 'application/json',
      '.webmanifest': 'application/manifest+json',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.ico': 'image/x-icon'
    };

    const contentType = mimeTypes[ext] || 'application/octet-stream';
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);

  } catch (err) {
    console.error('Sunucu Hatası:', err);
    sendJson(500, { error: err.message });
  }
});

if (process.env.NODE_ENV !== 'test-import') {
  server.listen(PORT, () => {
    console.log(`[Smart Planner] Sunucu çalışıyor: http://localhost:${PORT}`);
  });
}

export { server, db };
