// tests/test-scenarios.js
// Smart Planner Kapsamlı Doğrulama ve Senaryo Test Paketi (Apple HIG Edition)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';

process.env.NODE_ENV = 'test-import';
const { server, db } = await import('../server.js');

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

    server.emit('request', req, res);

    if (options.body) {
      req.end(JSON.stringify(options.body));
    } else {
      req.end();
    }
  });
}

// ==========================================================================
// TEST 1: KULLANICIYA ÖZEL YÖNETİCİ HESABI VE YETKİ KONTROLÜ
// ==========================================================================
test('Senaryo 1: Kullanıcıya özel yönetici hesabı (kelemciengincan@gmail.com / enogce3943)', async () => {
  const adminLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kelemciengincan@gmail.com', password: 'enogce3943' }
  });

  assert.equal(adminLogin.status, 200, 'Özel yönetici hesabı başarıyla giriş yapmalı');
  assert.ok(adminLogin.data.access_token);
  assert.equal(adminLogin.data.user.email, 'kelemciengincan@gmail.com');

  const adminToken = adminLogin.data.access_token;

  // Yönetici yetki doğrulaması
  const isMgr = await dispatch({
    path: '/rest/v1/rpc/is_manager',
    method: 'POST',
    token: adminToken,
    body: {}
  });
  assert.equal(isMgr.data, true, 'kelemciengincan@gmail.com yönetici olarak doğrulanmalı');

  // Yanlış şifre testi
  const failLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kelemciengincan@gmail.com', password: 'wrongpassword' }
  });
  assert.equal(failLogin.status, 400);
});

// ==========================================================================
// TEST 2: İŞLETME KAYDI VE GİRİŞİNDE YÖNETİCİYE ANLIK BİLDİRİM DÜŞMESİ
// ==========================================================================
test('Senaryo 2: İşletme kaydı ve girişinde yöneticiye anlık bildirim iletilmesi', async () => {
  const email = `berber_${Date.now()}@smartplanner.app`;
  const password = 'Password123!';
  const orgName = 'Vip Erkek Kuaförü';

  // 1. İşletme Kayıt Olur
  const signupRes = await dispatch({
    path: '/auth/v1/signup',
    method: 'POST',
    body: { email, password, orgName }
  });
  assert.equal(signupRes.status, 200);

  // 2. İşletme Giriş Yapar
  const loginRes = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email, password }
  });
  assert.equal(loginRes.status, 200);

  // 3. Yönetici Bildirimleri Çeker
  const adminLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kelemciengincan@gmail.com', password: 'enogce3943' }
  });
  const adminToken = adminLogin.data.access_token;

  const notifsRes = await dispatch({
    path: '/rest/v1/rpc/manager_notifications',
    method: 'POST',
    token: adminToken,
    body: {}
  });
  assert.equal(notifsRes.status, 200);
  assert.ok(Array.isArray(notifsRes.data));

  // Yeni kayıt bildirimi var mı?
  const signupNotif = notifsRes.data.find(n => n.type === 'signup' && n.message.includes(email));
  assert.ok(signupNotif, 'Yöneticiye işletme kayıt bildirimi düşmeli');

  // Giriş bildirimi var mı?
  const loginNotif = notifsRes.data.find(n => n.type === 'login' && n.message.includes(email));
  assert.ok(loginNotif, 'Yöneticiye işletme giriş bildirimi düşmeli');
});

// ==========================================================================
// TEST 3: İŞLETME PROFİLİ & SAYFA DÜZENLEME (LOGO, KAPAK, AÇIKLAMA, ETİKETLER)
// ==========================================================================
test('Senaryo 3: İşletme profili düzenleme (logo, kapak fotoğrafı, açıklama, etiketler)', async () => {
  const bizLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const token = bizLogin.data.access_token;

  const orgId = 'org-biz-1';
  const updateRes = await dispatch({
    path: `/rest/v1/organizations?id=eq.${orgId}`,
    method: 'PATCH',
    token,
    body: {
      description: 'Bağdat Caddesinin en seçkin saç ve güzellik stüdyosu.',
      logo_url: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=300',
      cover_url: 'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?w=1200',
      category: 'Güzellik & Saç Tasarım',
      city: 'İstanbul',
      district: 'Kadıköy',
      features: ['Randevulu Çalışma', 'Kredi Kartı Geçerli', 'Klimalı Salon', 'Otopark']
    }
  });

  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.data.description, 'Bağdat Caddesinin en seçkin saç ve güzellik stüdyosu.');
  assert.ok(updateRes.data.features.includes('Otopark'));
});

// ==========================================================================
// TEST 4: PAZAR YERİ VE İŞLETMELERİ KEŞFET (EXPLORE DIRECTORY)
// ==========================================================================
test('Senaryo 4: Pazar yeri keşfet (public directory) işletmeleri listeler ve filtreler', async () => {
  // Tüm işletmeleri listele
  const dirAll = await dispatch({
    path: '/rest/v1/rpc/public_directory',
    method: 'POST',
    body: {}
  });
  assert.equal(dirAll.status, 200);
  assert.ok(dirAll.data.length >= 2, 'Kayıtlı işletmeler listelenmeli');

  const first = dirAll.data[0];
  assert.ok(first.name);
  assert.ok(first.category);
  assert.ok(first.booking_link);
  assert.ok(typeof first.avg_rating === 'number');

  // Kategoriye göre filtrele
  const dirFiltered = await dispatch({
    path: '/rest/v1/rpc/public_directory',
    method: 'POST',
    body: { category: 'Danışmanlık & Sağlık' }
  });
  assert.equal(dirFiltered.status, 200);
  assert.ok(dirFiltered.data.every(o => o.category === 'Danışmanlık & Sağlık'));
});

// ==========================================================================
// TEST 5: DİNAMİK MÜSAİTLİK VE ÇAKIŞMA ÖNLEME
// ==========================================================================
test('Senaryo 5: Dinamik randevu hesaplama ve çift rezervasyon önleme', async () => {
  const bookingLink = '8a9b3c4d-1234-5678-9abc-def012345678';
  const serviceId = 'svc-1';

  const testDay = new Date();
  testDay.setDate(testDay.getDate() + 2);
  if (testDay.getDay() === 0) testDay.setDate(testDay.getDate() + 1);
  const dayStr = testDay.toISOString().split('T')[0];

  const timesRes = await dispatch({
    path: '/rest/v1/rpc/available_service_times',
    method: 'POST',
    body: { link: bookingLink, service_id: serviceId, day: dayStr }
  });
  assert.equal(timesRes.status, 200);
  assert.ok(timesRes.data.length > 0);

  const selectedSlot = timesRes.data[0].starts_at;

  const book1 = await dispatch({
    path: '/rest/v1/rpc/request_service_booking',
    method: 'POST',
    body: {
      link: bookingLink,
      service_id: serviceId,
      requested_at: selectedSlot,
      customer: 'Selin Yıldız',
      phone: '+90 533 888 99 00'
    }
  });
  assert.equal(book1.status, 200);
  assert.ok(book1.data.booking_code);

  // Çakışan rezervasyon reddedilmeli
  const bookConflict = await dispatch({
    path: '/rest/v1/rpc/request_service_booking',
    method: 'POST',
    body: {
      link: bookingLink,
      service_id: serviceId,
      requested_at: selectedSlot,
      customer: 'Ahmet Kaya',
      phone: '+90 544 777 66 55'
    }
  });
  assert.equal(bookConflict.status, 409, 'Çakışan saat 409 Conflict döndürmeli');
});

// ==========================================================================
// TEST 6: TALEP TAKİBİ VE KARAR NOTU
// ==========================================================================
test('Senaryo 6: Rezervasyon takip koduyla durum sorgulama ve onay notu', async () => {
  const biz1 = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const token = biz1.data.access_token;

  const pending = await dispatch({ path: '/rest/v1/appointments?organization_id=eq.org-biz-1&status=eq.Bekliyor', token });
  assert.ok(pending.data.length > 0);
  const appt = pending.data[0];

  await dispatch({
    path: `/rest/v1/appointments?id=eq.${appt.id}`,
    method: 'PATCH',
    token,
    body: { status: 'Onaylandı', decision_note: 'Randevunuz teyit edildi.' }
  });

  const checkRes = await dispatch({
    path: '/rest/v1/rpc/check_booking_status',
    method: 'POST',
    body: { booking_code: appt.booking_code }
  });
  assert.equal(checkRes.status, 200);
  assert.equal(checkRes.data[0].status, 'Onaylandı');
  assert.equal(checkRes.data[0].decision_note, 'Randevunuz teyit edildi.');
});

// ==========================================================================
// TEST 7: STATİK DOSYALAR VE APPLE TEMASI
// ==========================================================================
test('Senaryo 7: Statik dosyalar, manifest ve tema seçenekleri sunulur', async () => {
  const indexRes = await dispatch({ path: '/' });
  assert.equal(indexRes.status, 200);
  assert.match(indexRes.data, /Aydınlık/i);
  assert.match(indexRes.data, /Titanyum/i);
  assert.match(indexRes.data, /logo-business\.svg/i);
  assert.doesNotMatch(indexRes.data, /Doğa/i, 'Doğa teması tamamen kaldırılmış olmalı');

  const swRes = await dispatch({ path: '/sw.js' });
  assert.equal(swRes.status, 200);

  const manifestRes = await dispatch({ path: '/manifest.webmanifest' });
  assert.equal(manifestRes.status, 200);
});

// ==========================================================================
// TEST 8: YÖNETİCİ İŞLETME 360, DÜZENLEME, HİZMET VE TEK TIK KURULUM
// ==========================================================================
test('Senaryo 8: Yönetici işletmeyi analiz eder, düzenler ve kurulumu tamamlar', async () => {
  const adminLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kelemciengincan@gmail.com', password: 'enogce3943' }
  });
  const adminToken = adminLogin.data.access_token;

  const detail = await dispatch({
    path: '/rest/v1/rpc/manager_business_detail',
    method: 'POST',
    token: adminToken,
    body: { p_org_id: 'org-biz-1' }
  });
  assert.equal(detail.status, 200);
  assert.equal(detail.data.organization.id, 'org-biz-1');
  assert.ok(detail.data.services.length >= 1);
  assert.ok(detail.data.stats.total >= 1);
  assert.ok(Array.isArray(detail.data.tickets));

  const updated = await dispatch({
    path: '/rest/v1/rpc/manager_update_business',
    method: 'POST',
    token: adminToken,
    body: {
      p_org_id: 'org-biz-1',
      p_patch: { description: 'Yönetici tarafından güncellenmiş gerçek işletme açıklaması.', city: 'İstanbul' }
    }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.organization.description, 'Yönetici tarafından güncellenmiş gerçek işletme açıklaması.');

  const added = await dispatch({
    path: '/rest/v1/rpc/manager_add_service',
    method: 'POST',
    token: adminToken,
    body: { p_org_id: 'org-biz-1', p_name: 'Yönetici Test Hizmeti', p_duration: 30, p_price: 100 }
  });
  assert.equal(added.status, 200);
  assert.ok(added.data.id);

  const deleted = await dispatch({
    path: '/rest/v1/rpc/manager_delete_service',
    method: 'POST',
    token: adminToken,
    body: { p_service_id: added.data.id }
  });
  assert.equal(deleted.status, 200);

  const setup = await dispatch({
    path: '/rest/v1/rpc/manager_complete_business_setup',
    method: 'POST',
    token: adminToken,
    body: { p_org_id: 'org-biz-2' }
  });
  assert.equal(setup.status, 200);
  assert.equal(setup.data.success, true);

  const forbidden = await dispatch({
    path: '/rest/v1/rpc/manager_business_detail',
    method: 'POST',
    body: { p_org_id: 'org-biz-1' }
  });
  assert.equal(forbidden.status, 400);
});

// ==========================================================================
// TEST 9: İŞLETME DESTEK TALEBİ → YÖNETİCİ YANITI → İŞLETME GÖRÜNÜMÜ
// ==========================================================================
test('Senaryo 9: İşletme destek talebi oluşturur, yönetici yanıtlar', async () => {
  const bizLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const bizToken = bizLogin.data.access_token;

  const created = await dispatch({
    path: '/rest/v1/support_tickets',
    method: 'POST',
    token: bizToken,
    body: {
      organization_id: 'org-biz-1',
      subject: 'WhatsApp hatırlatma ayarı',
      message: 'Hatırlatma mesajlarının saatini değiştirmek istiyoruz.',
      category: 'whatsapp',
      priority: 'high'
    }
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.status, 'open');
  assert.ok(created.data.id);

  const ownList = await dispatch({
    path: '/rest/v1/support_tickets?organization_id=eq.org-biz-1',
    token: bizToken
  });
  assert.equal(ownList.status, 200);
  assert.ok(ownList.data.some(t => t.id === created.data.id));

  const adminLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kelemciengincan@gmail.com', password: 'enogce3943' }
  });
  const adminToken = adminLogin.data.access_token;

  const inbox = await dispatch({
    path: '/rest/v1/rpc/manager_support_tickets',
    method: 'POST',
    token: adminToken,
    body: {}
  });
  assert.equal(inbox.status, 200);
  assert.ok(inbox.data.some(t => t.id === created.data.id && t.business_name));

  const reply = await dispatch({
    path: '/rest/v1/rpc/manager_reply_support',
    method: 'POST',
    token: adminToken,
    body: { p_ticket_id: created.data.id, p_reply: 'Ayarları güncelledik, kontrol edebilirsiniz.', p_status: 'resolved' }
  });
  assert.equal(reply.status, 200);
  assert.equal(reply.data.ticket.status, 'resolved');

  const refreshed = await dispatch({
    path: '/rest/v1/support_tickets?organization_id=eq.org-biz-1',
    token: bizToken
  });
  const resolved = refreshed.data.find(t => t.id === created.data.id);
  assert.equal(resolved.admin_reply, 'Ayarları güncelledik, kontrol edebilirsiniz.');
  assert.equal(resolved.status, 'resolved');

  const forbidden = await dispatch({
    path: '/rest/v1/rpc/manager_support_tickets',
    method: 'POST',
    token: bizToken,
    body: {}
  });
  assert.equal(forbidden.status, 400);
});

// ==========================================================================
// TEST 10: WHATSAPP AYARLARI YALNIZCA YÖNETİCİDE, TOKEN İSTEMCİYE DÖNMEZ
// ==========================================================================
test('Senaryo 10: WhatsApp yapılandırması yalnızca yöneticiye açıktır', async () => {
  const adminLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kelemciengincan@gmail.com', password: 'enogce3943' }
  });
  const adminToken = adminLogin.data.access_token;

  const before = await dispatch({ path: '/api/admin/whatsapp', token: adminToken });
  assert.equal(before.status, 200);
  assert.equal(before.data.token_set, false);

  const saved = await dispatch({
    path: '/api/admin/whatsapp',
    method: 'POST',
    token: adminToken,
    body: {
      enabled: true,
      phone_number_id: '109876543210987',
      business_account_id: '1029384756',
      access_token: 'test-token-never-returned',
      template_name: 'appointment_reminder'
    }
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.configured, true);
  assert.doesNotMatch(JSON.stringify(saved.data), /test-token-never-returned/);

  const status = await dispatch({ path: '/api/whatsapp/status' });
  assert.equal(status.status, 200);
  assert.equal(status.data.configured, true);
  assert.equal(status.data.token_set, undefined);
  assert.doesNotMatch(JSON.stringify(status.data), /test-token-never-returned/);

  const bizLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const bizToken = bizLogin.data.access_token;
  const forbidden = await dispatch({ path: '/api/admin/whatsapp', token: bizToken });
  assert.equal(forbidden.status, 403);

  const pricingWithoutAuth = await dispatch({ path: '/api/admin/settings' });
  assert.equal(pricingWithoutAuth.status, 403);
  const pricing = await dispatch({ path: '/api/admin/settings', token: adminToken });
  assert.equal(pricing.status, 200);
  assert.equal(pricing.data.whatsapp, undefined);
});

// ==========================================================================
// TEST 11: LİSANS ANAHTARI ÜRETİMİ, DOĞRULAMA VE ETKİNLEŞTİRME
// ==========================================================================
test('Senaryo 11: Lisans anahtarı üretilir, doğrulanır ve işletme paketini günceller', async () => {
  const adminLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kelemciengincan@gmail.com', password: 'enogce3943' }
  });
  const adminToken = adminLogin.data.access_token;

  const bizLogin = await dispatch({
    path: '/auth/v1/token',
    method: 'POST',
    body: { email: 'kuafor@smartplanner.app', password: 'Password123!' }
  });
  const bizToken = bizLogin.data.access_token;

  const created = await dispatch({
    path: '/rest/v1/rpc/manager_create_key',
    method: 'POST',
    token: adminToken,
    body: { customer: 'Yeni Kuaför Stüdyosu', plan: 'premium' }
  });
  assert.equal(created.status, 200);
  const newKey = created.data;
  assert.match(newKey, /^SP-PR-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  const invalid = await dispatch({
    path: '/rest/v1/rpc/activate_license_key',
    method: 'POST',
    token: bizToken,
    body: { key_input: 'SP-XX-0000-0000' }
  });
  assert.equal(invalid.status, 400);
  assert.match(invalid.data.message, /Geçersiz lisans anahtarı/);

  const otherOrgKey = await dispatch({
    path: '/rest/v1/rpc/activate_license_key',
    method: 'POST',
    token: bizToken,
    body: { key_input: 'SP-BS-NOVA-9988' }
  });
  assert.equal(otherOrgKey.status, 400);
  assert.match(otherOrgKey.data.message, /başka bir işletme/);

  // Anahtar büyük/küçük harf duyarsız ve boşluklardan arındırılmış olarak kabul edilir.
  const activated = await dispatch({
    path: '/rest/v1/rpc/activate_license_key',
    method: 'POST',
    token: bizToken,
    body: { key_input: `  ${newKey.toLowerCase()}  ` }
  });
  assert.equal(activated.status, 200);
  assert.equal(activated.data.plan, 'premium');
  assert.equal(activated.data.success, true);

  const orgRes = await dispatch({ path: '/rest/v1/organizations?id=eq.org-biz-1', token: bizToken });
  const orgRow = Array.isArray(orgRes.data) ? orgRes.data[0] : orgRes.data;
  assert.equal(orgRow.plan, 'premium');
  assert.equal(orgRow.license_status, 'active');

  // Aynı işletme anahtarı tekrar kullanabilir (idempotent), liste tam anahtarı gösterir.
  const reactivated = await dispatch({
    path: '/rest/v1/rpc/activate_license_key',
    method: 'POST',
    token: bizToken,
    body: { key_input: newKey }
  });
  assert.equal(reactivated.status, 200);

  const keys = await dispatch({ path: '/rest/v1/rpc/manager_keys', method: 'POST', token: adminToken, body: {} });
  assert.equal(keys.status, 200);
  assert.ok(keys.data.some(k => k.key_code === newKey && k.status === 'active'));

  const forbidden = await dispatch({
    path: '/rest/v1/rpc/manager_create_key',
    method: 'POST',
    token: bizToken,
    body: { customer: 'Yetkisiz', plan: 'premium' }
  });
  assert.equal(forbidden.status, 400);
});
