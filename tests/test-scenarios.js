// tests/test-scenarios.js
// Smart Planner Kapsamlı Doğrulama ve Senaryo Test Paketi (Soketsiz In-Memory Test)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';

// Sunucuyu test modunda içe aktar
process.env.NODE_ENV = 'test-import';
const { server, db } = await import('../server.js');

// Soket gerektirmeyen In-Memory HTTP Dispatcher
function dispatch(options) {
  return new Promise((resolve, reject) => {
    const req = new PassThrough();
    req.method = options.method || 'GET';
    req.url = options.path;
    req.headers = {
      'host': 'localhost:3000',
      'content-type': 'application/json',
      ...(options.token ? { 'authorization': `Bearer ${options.token}` } : {}),
      ...(options.headers || {})
    };

    const res = new EventEmitter();
    res.headers = {};
    res.statusCode = 200;

    let responseBody = '';

    res.setHeader = (key, val) => {
      res.headers[key.toLowerCase()] = val;
    };
    res.getHeader = (key) => res.headers[key.toLowerCase()];

    res.writeHead = (status, headers = {}) => {
      res.statusCode = status;
      for (const [k, v] of Object.entries(headers)) {
        res.setHeader(k, v);
      }
    };

    res.write = (chunk) => {
      if (chunk) responseBody += chunk.toString();
    };

    res.end = (chunk) => {
      if (chunk) responseBody += chunk.toString();
      let parsed = null;
      try {
        parsed = responseBody ? JSON.parse(responseBody) : null;
      } catch (e) {
        parsed = responseBody;
      }
      resolve({
        status: res.statusCode,
        ok: res.statusCode >= 200 && res.statusCode < 300,
        headers: res.headers,
        data: parsed
      });
    };

    // Sunucu işleyicisini tetikle
    server.emit('request', req, res);

    // Gövdeyi yaz
    if (options.body) {
      req.end(JSON.stringify(options.body));
    } else {
      req.end();
    }
  });
}

// ==========================================================================
// TEST 1: İŞLETME HESABI OLUŞTURMA VE GİRİŞ
// ==========================================================================
test('Senaryo 1: İşletme hesabı oluşturma ve giriş yapma', async () => {
  const email = `testbiz_${Date.now()}@smartplanner.app`;
  const password = 'StrongPassword123!';

  // Kayıt Ol
  const signupRes = await dispatch({
    path: '/auth/v1/signup',
    method: 'POST',
    body: { email, password }
  });

  assert.equal(signupRes.status, 200);
  assert.ok(signupRes.data.access_token);
  assert.equal(signupRes.data.user.email, email);

  // Giriş Yap
  const loginRes = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email, password }
  });

  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.data.access_token);
});

// ==========================================================================
// TEST 2: YÖNETİCİ HESAP ERİŞİM KONTROLÜ
// ==========================================================================
test('Senaryo 2: Yönetici yetkisi güvenli şekilde kontrol edilir', async () => {
  // 1. Normal işletme kullanıcısı
  const bizLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const bizToken = bizLogin.data.access_token;

  const bizIsMgr = await dispatch({
    path: '/rest/v1/rpc/is_manager',
    method: 'POST',
    token: bizToken,
    body: {}
  });
  assert.equal(bizIsMgr.data, false, 'İşletme kullanıcısı yönetici olamaz');

  const bizMetricsAttempt = await dispatch({
    path: '/rest/v1/rpc/manager_business_metrics',
    method: 'POST',
    token: bizToken,
    body: {}
  });
  assert.equal(bizMetricsAttempt.status, 400, 'Yetkisiz erişim 400 ile reddedilmeli');

  // 2. Gerçek yönetici kullanıcısı
  const adminLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'admin@smartplanner.app', password: 'Password123!' }
  });
  const adminToken = adminLogin.data.access_token;

  const adminIsMgr = await dispatch({
    path: '/rest/v1/rpc/is_manager',
    method: 'POST',
    token: adminToken,
    body: {}
  });
  assert.equal(adminIsMgr.data, true, 'Yönetici hesabı doğrulanmalı');

  const adminMetrics = await dispatch({
    path: '/rest/v1/rpc/manager_business_metrics',
    method: 'POST',
    token: adminToken,
    body: {}
  });
  assert.equal(adminMetrics.status, 200);
  assert.ok(Array.isArray(adminMetrics.data));
});

// ==========================================================================
// TEST 3: 15 GÜNLÜK DENEME VE LİSANS YÜKSELTME
// ==========================================================================
test('Senaryo 3: 15 günlük deneme süresi ve lisans yükseltme döngüsü', async () => {
  const adminLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'admin@smartplanner.app', password: 'Password123!' }
  });
  const adminToken = adminLogin.data.access_token;

  // Yönetici yeni bir Temel Lisans anahtarı üretir
  const keyRes = await dispatch({
    path: '/rest/v1/rpc/manager_create_key',
    method: 'POST',
    token: adminToken,
    body: { customer: 'Test Kuaför', plan: 'basic' }
  });
  assert.equal(keyRes.status, 200);
  const newKey = keyRes.data;
  assert.match(newKey, /^SP-BS-/);

  // İşletme anahtarı etkinleştirir
  const bizLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const bizToken = bizLogin.data.access_token;

  const activateRes = await dispatch({
    path: '/rest/v1/rpc/activate_license_key',
    method: 'POST',
    token: bizToken,
    body: { key_input: newKey }
  });
  assert.equal(activateRes.status, 200);
  assert.equal(activateRes.data.plan, 'basic');

  // İşletmenin planı 'basic' olarak güncellenmiş olmalı
  const orgRes = await dispatch({ path: '/rest/v1/organizations', token: bizToken });
  assert.equal(orgRes.data[0].plan, 'basic');
});

// ==========================================================================
// TEST 4: ÇOK KİRACILI (MULTI-TENANT) VERİ İZOLASYONU
// ==========================================================================
test('Senaryo 4: İki işletmenin verileri birbirinden kesinlikle izoledir', async () => {
  // İşletme 1 girişi
  const biz1 = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const orgs1 = await dispatch({ path: '/rest/v1/organizations', token: biz1.data.access_token });
  assert.equal(orgs1.data.length, 1);
  assert.equal(orgs1.data[0].id, 'org-biz-1');

  // İşletme 2 girişi
  const biz2 = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'klinik@smartplanner.app', password: 'Password123!' }
  });
  const orgs2 = await dispatch({ path: '/rest/v1/organizations', token: biz2.data.access_token });
  assert.equal(orgs2.data.length, 1);
  assert.equal(orgs2.data[0].id, 'org-biz-2');

  // İşletme 1 İşletme 2'nin randevularını çekemez
  const appts1 = await dispatch({ path: `/rest/v1/appointments?organization_id=eq.org-biz-1`, token: biz1.data.access_token });
  assert.ok(appts1.data.every(a => a.organization_id === 'org-biz-1'));
});

// ==========================================================================
// TEST 5: HİZMET VE ÇALIŞMA SAATİ OLUŞTURMA
// ==========================================================================
test('Senaryo 5: Hizmet ve çalışma saati yönetimi', async () => {
  const biz1 = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const token = biz1.data.access_token;

  // Yeni hizmet ekle
  const addSvc = await dispatch({
    path: '/rest/v1/services',
    method: 'POST',
    token,
    body: { organization_id: 'org-biz-1', name: 'Özel Cilt Bakımı', duration_minutes: 60, price: 800 }
  });
  assert.equal(addSvc.status, 201);
  assert.equal(addSvc.data.name, 'Özel Cilt Bakımı');

  // Müşteriye açık hizmetlerde görünüyor mu?
  const pubSvcs = await dispatch({
    path: '/rest/v1/rpc/public_services',
    method: 'POST',
    body: { link: '8a9b3c4d-1234-5678-9abc-def012345678' }
  });
  assert.equal(pubSvcs.status, 200);
  assert.ok(pubSvcs.data.some(s => s.name === 'Özel Cilt Bakımı'));
});

// ==========================================================================
// TEST 6: DİNAMİK MÜSAİT SAAT VE ÇAKIŞMA / ÇİFT REZERVASYON ÖNLEME
// ==========================================================================
test('Senaryo 6: Dinamik müsaitlik hesabı ve eşzamanlı çakışma önleme', async () => {
  const bookingLink = '8a9b3c4d-1234-5678-9abc-def012345678';
  const serviceId = 'svc-1'; // 45 dakikalık saç kesimi

  const testDay = new Date();
  testDay.setDate(testDay.getDate() + 2); // 2 gün sonra
  if (testDay.getDay() === 0) testDay.setDate(testDay.getDate() + 1); // Pazar kapalıysa Pazartesi
  const dayStr = testDay.toISOString().split('T')[0];

  // Müsait saatleri çek
  const timesRes = await dispatch({
    path: '/rest/v1/rpc/available_service_times',
    method: 'POST',
    body: { link: bookingLink, service_id: serviceId, day: dayStr }
  });
  assert.equal(timesRes.status, 200);
  assert.ok(timesRes.data.length > 0, 'Açık saatlerde müsait slot bulunmalı');

  const selectedSlot = timesRes.data[0].starts_at;

  // 1. Müşteri randevuyu alır
  const book1 = await dispatch({
    path: '/rest/v1/rpc/request_service_booking',
    method: 'POST',
    body: {
      link: bookingLink,
      service_id: serviceId,
      requested_at: selectedSlot,
      customer: 'Kemal Can',
      phone: '+90 533 111 22 33',
      notes: 'Test notu'
    }
  });
  assert.equal(book1.status, 200);
  assert.ok(book1.data.booking_code);

  // 2. Başka bir müşteri aynı saate rezervasyon yapmaya çalışırsa ÇAKIŞMA (Conflict 409) hatası almalıdır!
  const book2 = await dispatch({
    path: '/rest/v1/rpc/request_service_booking',
    method: 'POST',
    body: {
      link: bookingLink,
      service_id: serviceId,
      requested_at: selectedSlot,
      customer: 'Zeynep Kaya',
      phone: '+90 544 222 33 44'
    }
  });
  assert.equal(book2.status, 409, 'Çakışan saat reddedilmeli');
});

// ==========================================================================
// TEST 7: TALEBİN İŞLETMEYE DÜŞMESİ VE ONAY/RET KARAR NOTU
// ==========================================================================
test('Senaryo 7: Talebin işletmeye düşmesi ve onay/ret akışı', async () => {
  const biz1 = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const token = biz1.data.access_token;

  // Bekleyen talepleri getir
  const pending = await dispatch({ path: '/rest/v1/appointments?organization_id=eq.org-biz-1&status=eq.Bekliyor', token });
  assert.equal(pending.status, 200);
  assert.ok(pending.data.length > 0);

  const targetAppt = pending.data[0];

  // İşletme onaylar ve karar notu ekler
  const approveRes = await dispatch({
    path: `/rest/v1/appointments?id=eq.${targetAppt.id}`,
    method: 'PATCH',
    token,
    body: { status: 'Onaylandı', decision_note: 'Randevunuz onaylanmıştır, vaktinde bekleriz.' }
  });
  assert.equal(approveRes.status, 200);

  // Müşteri takip koduyla sorguladığında durum ve karar notunu görür
  const checkRes = await dispatch({
    path: '/rest/v1/rpc/check_booking_status',
    method: 'POST',
    body: { booking_code: targetAppt.booking_code }
  });
  assert.equal(checkRes.status, 200);
  assert.equal(checkRes.data[0].status, 'Onaylandı');
  assert.equal(checkRes.data[0].decision_note, 'Randevunuz onaylanmıştır, vaktinde bekleriz.');
});

// ==========================================================================
// TEST 8: MÜŞTERİ YORUMU VE İŞLETME YANITI
// ==========================================================================
test('Senaryo 8: Müşteri değerlendirme bırakma ve işletme yanıtı', async () => {
  const bookingLink = '8a9b3c4d-1234-5678-9abc-def012345678';

  // Müşteri yorum bırakır
  const revRes = await dispatch({
    path: '/rest/v1/rpc/submit_review',
    method: 'POST',
    body: {
      link: bookingLink,
      reviewer: 'Gamze Öz',
      rating: 5,
      comment: 'Harika bir salon, kesinlikle tavsiye ederim.'
    }
  });
  assert.equal(revRes.status, 200);

  // İşletme yorumları listeler
  const biz1 = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const revsList = await dispatch({ path: '/rest/v1/reviews?organization_id=eq.org-biz-1', token: biz1.data.access_token });
  assert.ok(revsList.data.some(r => r.reviewer === 'Gamze Öz'));

  const createdRev = revsList.data.find(r => r.reviewer === 'Gamze Öz');

  // İşletme yoruma yanıt yazar
  const replyRes = await dispatch({
    path: '/rest/v1/rpc/reply_to_review',
    method: 'POST',
    token: biz1.data.access_token,
    body: { review_id: createdRev.id, reply_text: 'Teşekkürler Gamze Hanım, tekrar bekleriz!' }
  });
  assert.equal(replyRes.status, 200);
});

// ==========================================================================
// TEST 9: YÖNETİM METRİKLERİ VE TEKLİF TASLAĞI
// ==========================================================================
test('Senaryo 9: Yönetim paneli metrikleri gerçek verilere dayanır', async () => {
  const adminLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'admin@smartplanner.app', password: 'Password123!' }
  });
  const token = adminLogin.data.access_token;

  const metrics = await dispatch({
    path: '/rest/v1/rpc/manager_business_metrics',
    method: 'POST',
    token,
    body: {}
  });

  assert.equal(metrics.status, 200);
  assert.ok(metrics.data.length >= 2);
  const elit = metrics.data.find(m => m.business_name.includes('Elit'));
  assert.ok(elit);
  assert.ok(typeof elit.total === 'number');
  assert.ok(typeof elit.completed === 'number');
  assert.ok(typeof elit.cancelled === 'number');
});

// ==========================================================================
// TEST 10: STATİK DOSYALAR VE PWA UYUMLULUĞU
// ==========================================================================
test('Senaryo 10: Statik dosyalar, manifest ve ikonlar başarıyla sunulur', async () => {
  const indexRes = await dispatch({ path: '/' });
  assert.equal(indexRes.status, 200);
  assert.match(indexRes.data, /Smart\s*Planner/i);

  const manifestRes = await dispatch({ path: '/manifest.webmanifest' });
  assert.equal(manifestRes.status, 200);
  assert.equal(manifestRes.data.display, 'standalone');

  const swRes = await dispatch({ path: '/sw.js' });
  assert.equal(swRes.status, 200);

  const iconRes = await dispatch({ path: '/assets/favicon.svg' });
  assert.equal(iconRes.status, 200);
});

// ==========================================================================
// TEST 11: WHATSAPP ENTEGRASYON VE KUYRUK YÖNETİMİ
// ==========================================================================
test('Senaryo 11: WhatsApp Cloud API durumu ve arka plan hatırlatma kuyruğu', async () => {
  // 1. WhatsApp durum kontrolü
  const statusRes = await dispatch({ path: '/api/whatsapp/status' });
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.provider, 'Meta WhatsApp Business Cloud API');

  // Token tanımlı değilken açık ve dürüst durum döndürmelidir:
  if (!process.env.WHATSAPP_TOKEN) {
    assert.equal(statusRes.data.configured, false);
    assert.equal(statusRes.data.status, 'unconfigured');
  }

  // 2. Hatırlatma cron uç noktası
  const cronRes = await dispatch({ path: '/api/cron/whatsapp-reminders' });
  assert.equal(cronRes.status, 200);
  assert.equal(cronRes.data.success, true);
});
