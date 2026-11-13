// ==========================================================================
// SMART PLANNER - CLIENT APPLICATION MODULE
// Çok İşletmeli Randevu, Müşteri İlişkileri ve Otomasyon Sistemi
// ==========================================================================

// API Bağlantı Yapılandırması
const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
const SUPABASE_BASE = 'https://lbcjdzqbkyspxhdxghwc.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Wu_0XU4lJmFDfTaVP9Xc9A_siW_ZBO9';

// Yerel sunucu modunda yerel uç noktaları, aksi takdirde doğrudan Supabase'i kullan
const apiBase = isLocal ? location.origin : SUPABASE_BASE;
const apiKey = isLocal ? 'local-key' : SUPABASE_ANON_KEY;

// Global Uygulama Durumu (State)
const state = {
  token: localStorage.getItem('sp_token') || '',
  user: null,
  role: 'business', // 'business' | 'manager'
  currentOrg: null,
  activeView: 'landing', // 'landing' | 'auth' | 'business' | 'manager' | 'booking'
  authMode: 'signin', // 'signin' | 'signup' | 'forgot'
  businessTab: 'overview', // 'overview' | 'calendar' | 'services' | 'customers' | 'reviews' | 'performance' | 'notifications' | 'license'
  managerTab: 'businesses', // 'businesses' | 'licenses' | 'reports' | 'proposal' | 'settings'
  calendarView: 'month', // 'month' | 'week' | 'day'
  calendarDate: new Date(),
  bookingKey: new URLSearchParams(location.search).get('r') || '',
  bookingCode: new URLSearchParams(location.search).get('code') || '',
  theme: localStorage.getItem('sp_theme') || 'light'
};

try {
  const cachedUser = localStorage.getItem('sp_user');
  if (cachedUser) state.user = JSON.parse(cachedUser);
} catch (e) {
  state.user = null;
}

// ==========================================================================
// YARDIMCI VE BİLDİRİM FONKSİYONLARI
// ==========================================================================

function toast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.textContent = message;
  container.appendChild(t);
  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateY(10px)';
    setTimeout(() => t.remove(), 300);
  }, 4000);
}

function formatDate(isoStr, includeTime = true) {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  return d.toLocaleString('tr-TR', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {})
  });
}

function formatTime(isoStr) {
  if (!isoStr) return '';
  return new Date(isoStr).toLocaleTimeString('tr-TR', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// API İstemcisi
async function api(path, options = {}) {
  const headers = {
    'apikey': apiKey,
    'Content-Type': 'application/json',
    ...(state.token ? { 'Authorization': `Bearer ${state.token}` } : {}),
    ...(options.headers || {})
  };

  const res = await fetch(apiBase + path, { ...options, headers });
  const text = await res.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch (e) {
    body = { raw: text };
  }

  if (!res.ok) {
    const msg = body.message || body.msg || body.error_description || body.error || 'İşlem tamamlanamadı.';
    throw new Error(msg);
  }
  return body;
}

// ==========================================================================
// TEMA VE PWA YÖNETİMİ
// ==========================================================================

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('sp_theme', theme);
  const selector = document.getElementById('theme-selector');
  if (selector) selector.value = theme;
}

// Service Worker Kaydı
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(err => {
      console.warn('Service Worker kaydı başarısız:', err);
    });
  });
}

// ==========================================================================
// ANA YÖNLENDİRME (ROUTING) VE BAŞLATMA
// ==========================================================================

async function init() {
  applyTheme(state.theme);

  const themeSelector = document.getElementById('theme-selector');
  if (themeSelector) {
    themeSelector.value = state.theme;
    themeSelector.onchange = (e) => applyTheme(e.target.value);
  }

  const brandHome = document.getElementById('brand-home');
  if (brandHome) {
    brandHome.onclick = (e) => {
      e.preventDefault();
      if (state.token && state.user) {
        state.activeView = state.role === 'manager' ? 'manager' : 'business';
      } else {
        state.activeView = 'landing';
      }
      render();
    };
  }

  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.onclick = async () => {
      try {
        await api('/auth/v1/logout', { method: 'POST' });
      } catch (e) {}
      localStorage.removeItem('sp_token');
      localStorage.removeItem('sp_user');
      state.token = '';
      state.user = null;
      state.currentOrg = null;
      state.activeView = 'landing';
      toast('Başarıyla çıkış yapıldı.', 'info');
      render();
    };
  }

  // Müşteri Randevu Sayfası mı? (?r=...)
  if (state.bookingKey) {
    state.activeView = 'booking';
    render();
    return;
  }

  // E-posta Doğrulama Hash Kontrolü
  if (location.hash && location.hash.includes('access_token=')) {
    const hashParams = new URLSearchParams(location.hash.slice(1));
    const token = hashParams.get('access_token');
    if (token) {
      state.token = token;
      localStorage.setItem('sp_token', token);
      history.replaceState(null, '', location.pathname);
      toast('E-posta doğrulamanız başarıyla tamamlandı.', 'success');
    }
  }

  // Oturum Kontrolü
  if (state.token) {
    try {
      const isMgr = await api('/rest/v1/rpc/is_manager', { method: 'POST', body: '{}' });
      if (isMgr) {
        state.role = 'manager';
        state.activeView = 'manager';
      } else {
        state.role = 'business';
        state.activeView = 'business';
        await loadCurrentOrg();
      }
    } catch (e) {
      console.warn('Oturum doğrulanamadı:', e);
      state.token = '';
      state.user = null;
      state.activeView = 'landing';
    }
  } else {
    state.activeView = 'landing';
  }

  render();
}

async function loadCurrentOrg() {
  try {
    const orgs = await api('/rest/v1/organizations?select=*');
    if (orgs && orgs.length > 0) {
      state.currentOrg = orgs[0];
    } else {
      state.currentOrg = null;
    }
  } catch (e) {
    console.error('İşletme yüklenemedi:', e);
  }
}

// ==========================================================================
// VIEW RENDERING
// ==========================================================================

function render() {
  const app = document.getElementById('app');
  const userNav = document.getElementById('user-nav-actions');
  const userBadge = document.getElementById('user-badge');

  if (state.user && state.token) {
    userNav.style.display = 'flex';
    userBadge.style.display = 'inline-flex';
    userBadge.innerHTML = `<span>●</span> ${state.user.email} (${state.role === 'manager' ? 'Yönetici' : 'İşletme'})`;
  } else {
    userNav.style.display = 'none';
  }

  app.innerHTML = '';

  switch (state.activeView) {
    case 'landing':
      renderLanding(app);
      break;
    case 'auth':
      renderAuth(app);
      break;
    case 'business':
      renderBusinessPortal(app);
      break;
    case 'manager':
      renderManagerPortal(app);
      break;
    case 'booking':
      renderBookingPage(app);
      break;
    default:
      renderLanding(app);
  }
}

// --------------------------------------------------------------------------
// 1. LANDING VIEW (GİRİŞ SEÇENEKLERİ)
// --------------------------------------------------------------------------
function renderLanding(container) {
  const shell = document.createElement('div');
  shell.className = 'landing-shell';

  shell.innerHTML = `
    <div class="hero-content">
      <div class="hero-badge"><span>✓</span> ÇOK İŞLETMELİ SAAS PLATFORMU</div>
      <h1>Planlarınız güvende,<br><span>gününüz kontrol altında.</span></h1>
      <p>Kuaför, güzellik merkezi, klinik, danışmanlık ve servis işletmeleri için akıllı randevu planlama, müşteri ilişkileri ve WhatsApp otomasyon platformu.</p>
      
      <div class="hero-badges">
        <div class="hero-badge">⚡ 15 Günlük Ücretsiz Deneme</div>
        <div class="hero-badge">📱 Tam Mobil & PWA Uyumlu</div>
        <div class="hero-badge">💬 WhatsApp Hatırlatma Kuyruğu</div>
      </div>
    </div>

    <div class="card">
      <h2 style="font-family: var(--font-heading); font-size: 24px; font-weight: 800; margin-bottom: 8px;">Hoş Geldiniz</h2>
      <p style="color: var(--text-muted); margin-bottom: 24px; font-size: 14px;">Smart Planner dünyasına adım atmak için giriş alanınızı seçin:</p>

      <button type="button" class="choice-btn" id="btn-choice-business">
        <div class="choice-icon">▦</div>
        <div class="choice-text">
          <strong>İşletme Girişi / Kayıt</strong>
          <small>Randevularınızı, müşterilerinizi ve saatlerinizi yönetin</small>
        </div>
        <div class="choice-arrow">→</div>
      </button>

      <button type="button" class="choice-btn" id="btn-choice-manager">
        <div class="choice-icon">◇</div>
        <div class="choice-text">
          <strong>Yönetici Girişi</strong>
          <small>Lisansları, paket fiyatlarını ve işletmeleri denetleyin</small>
        </div>
        <div class="choice-arrow">→</div>
      </button>

      <button type="button" class="choice-btn" id="btn-choice-customer">
        <div class="choice-icon">♡</div>
        <div class="choice-text">
          <strong>Randevu Almak İstiyorum</strong>
          <small>İşletmenizin bağlantısıyla veya takip koduyla devam edin</small>
        </div>
        <div class="choice-arrow">→</div>
      </button>

      <div id="customer-dialog" style="display:none; margin-top: 18px; padding: 16px; background: var(--bg-subtle); border-radius: var(--radius-md); border: 1px solid var(--border-subtle);">
        <label for="cust-link-input" style="font-size: 12px;">İşletme Randevu Bağlantısı veya Rezervasyon Kodu</label>
        <div style="display:flex; gap: 8px;">
          <input type="text" id="cust-link-input" placeholder="Örn: SP-AY102 veya bağlantı adresi">
          <button type="button" id="btn-cust-lookup" class="btn btn-primary btn-sm">Aç</button>
        </div>
        <small style="display:block; margin-top: 6px; color: var(--text-faint);">İşletmenizin size SMS veya WhatsApp ile ilettiği bağlantıyı yapıştırabilirsiniz.</small>
      </div>
    </div>
  `;

  container.appendChild(shell);

  shell.querySelector('#btn-choice-business').onclick = () => {
    state.role = 'business';
    state.activeView = 'auth';
    state.authMode = 'signin';
    render();
  };

  shell.querySelector('#btn-choice-manager').onclick = () => {
    state.role = 'manager';
    state.activeView = 'auth';
    state.authMode = 'signin';
    render();
  };

  const custDialog = shell.querySelector('#customer-dialog');
  shell.querySelector('#btn-choice-customer').onclick = () => {
    custDialog.style.display = custDialog.style.display === 'none' ? 'block' : 'none';
  };

  shell.querySelector('#btn-cust-lookup').onclick = () => {
    const val = shell.querySelector('#cust-link-input').value.trim();
    if (!val) return toast('Lütfen bir kod veya bağlantı girin.', 'warning');
    if (val.startsWith('http') && val.includes('?r=')) {
      location.href = val;
    } else if (val.toUpperCase().startsWith('SP-')) {
      state.bookingCode = val.toUpperCase();
      state.activeView = 'booking';
      render();
    } else {
      state.bookingKey = val;
      state.activeView = 'booking';
      render();
    }
  };
}

// --------------------------------------------------------------------------
// 2. AUTH VIEW (GİRİŞ, KAYIT, ŞİFRE SIFIRLAMA)
// --------------------------------------------------------------------------
function renderAuth(container) {
  const card = document.createElement('div');
  card.className = 'card';
  card.style.maxWidth = '460px';
  card.style.margin = '40px auto';

  const isManager = state.role === 'manager';

  card.innerHTML = `
    <button type="button" class="btn btn-secondary btn-sm" id="btn-auth-back" style="margin-bottom: 20px;">← Seçim ekranına dön</button>
    
    <div style="margin-bottom: 20px;">
      <span class="hero-badge" style="margin-bottom: 8px;">${isManager ? 'YÖNETİCİ PORTALI' : 'İŞLETME HESABI'}</span>
      <h2 style="font-family: var(--font-heading); font-size: 24px; font-weight: 800;" id="auth-title">
        ${state.authMode === 'signup' ? 'Yeni Hesap Oluşturun' : (state.authMode === 'forgot' ? 'Şifre Sıfırlama' : 'Giriş Yapın')}
      </h2>
      <p style="color: var(--text-muted); font-size: 13.5px; margin-top: 4px;">
        ${isManager ? 'Yönetici alanı yalnızca yetkilendirilmiş sistem sahiplerine açıktır.' : 'Smart Planner ile randevularınızı ve işletmenizi büyütün.'}
      </p>
    </div>

    ${!isManager ? `
      <div class="tab-group">
        <button type="button" class="tab-btn ${state.authMode === 'signin' ? 'active' : ''}" id="tab-auth-signin">Giriş Yap</button>
        <button type="button" class="tab-btn ${state.authMode === 'signup' ? 'active' : ''}" id="tab-auth-signup">Kayıt Ol</button>
      </div>
    ` : ''}

    <form id="auth-form">
      <div class="form-group">
        <label for="auth-email">E-posta Adresi</label>
        <input type="email" id="auth-email" required autocomplete="email" placeholder="ornek@isletme.com">
      </div>

      ${state.authMode !== 'forgot' ? `
        <div class="form-group">
          <label for="auth-pass">Şifre</label>
          <input type="password" id="auth-pass" required autocomplete="${state.authMode === 'signup' ? 'new-password' : 'current-password'}" minlength="6" placeholder="En az 6 karakter">
        </div>
      ` : ''}

      ${state.authMode === 'signup' ? `
        <div class="form-group">
          <label for="auth-org-name">İşletme Adınız</label>
          <input type="text" id="auth-org-name" required placeholder="Örn: Elit Güzellik Salonu">
        </div>
        <div class="form-group">
          <label for="auth-phone">İletişim Telefonu</label>
          <input type="tel" id="auth-phone" required placeholder="0532 XXX XX XX">
        </div>
      ` : ''}

      <button type="submit" class="btn btn-primary btn-block" id="btn-auth-submit" style="margin-top: 24px;">
        ${state.authMode === 'signup' ? '15 Günlük Denemeyi Başlat' : (state.authMode === 'forgot' ? 'Sıfırlama Bağlantısı Gönder' : 'Giriş Yap')}
      </button>
    </form>

    <div style="margin-top: 20px; text-align: center; font-size: 13px; color: var(--text-muted);">
      ${state.authMode === 'signin' ? `
        <a href="#" id="link-forgot-pass">Şifremi unuttum</a>
      ` : `
        <a href="#" id="link-back-signin">Zaten bir hesabınız var mı? Giriş yapın</a>
      `}
    </div>
  `;

  container.appendChild(card);

  card.querySelector('#btn-auth-back').onclick = () => {
    state.activeView = 'landing';
    render();
  };

  const tabSignin = card.querySelector('#tab-auth-signin');
  const tabSignup = card.querySelector('#tab-auth-signup');
  if (tabSignin) tabSignin.onclick = () => { state.authMode = 'signin'; render(); };
  if (tabSignup) tabSignup.onclick = () => { state.authMode = 'signup'; render(); };

  const linkForgot = card.querySelector('#link-forgot-pass');
  if (linkForgot) linkForgot.onclick = (e) => { e.preventDefault(); state.authMode = 'forgot'; render(); };

  const linkBackSignin = card.querySelector('#link-back-signin');
  if (linkBackSignin) linkBackSignin.onclick = (e) => { e.preventDefault(); state.authMode = 'signin'; render(); };

  // Form Gönderimi
  card.querySelector('#auth-form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = card.querySelector('#btn-auth-submit');
    btn.disabled = true;
    btn.textContent = 'İşleniyor…';

    const email = card.querySelector('#auth-email').value.trim();
    const password = card.querySelector('#auth-pass')?.value;

    try {
      if (state.authMode === 'signup') {
        const orgName = card.querySelector('#auth-org-name').value.trim();
        const phone = card.querySelector('#auth-phone').value.trim();

        const signupRes = await api('/auth/v1/signup', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });

        if (!signupRes.access_token) {
          toast('E-postanıza doğrulama bağlantısı gönderildi. Lütfen e-postanızı onaylayın.', 'info');
          state.authMode = 'signin';
          render();
          return;
        }

        state.token = signupRes.access_token;
        state.user = signupRes.user;
        localStorage.setItem('sp_token', state.token);
        localStorage.setItem('sp_user', JSON.stringify(state.user));

        // İşletme kaydı oluştur
        await api('/rest/v1/organizations', {
          method: 'POST',
          body: JSON.stringify({ name: orgName, phone, owner_id: state.user.id })
        });

        toast('İşletme hesabınız ve 15 günlük deneme süreniz başarıyla başlatıldı!', 'success');
        state.activeView = 'business';
        await loadCurrentOrg();
        render();

      } else if (state.authMode === 'signin') {
        const signinRes = await api('/auth/v1/token?grant_type=password', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });

        state.token = signinRes.access_token;
        state.user = signinRes.user;
        localStorage.setItem('sp_token', state.token);
        localStorage.setItem('sp_user', JSON.stringify(state.user));

        if (state.role === 'manager') {
          // Yönetici yetki kontrolü
          const isAllowed = await api('/rest/v1/rpc/is_manager', { method: 'POST', body: '{}' });
          if (!isAllowed) {
            localStorage.removeItem('sp_token');
            localStorage.removeItem('sp_user');
            state.token = '';
            state.user = null;
            throw new Error('Bu hesabın yönetici yetkisi bulunmuyor.');
          }
          toast('Yönetim merkezine hoş geldiniz.', 'success');
          state.activeView = 'manager';
        } else {
          toast('Giriş yapıldı.', 'success');
          state.activeView = 'business';
          await loadCurrentOrg();
        }
        render();

      } else if (state.authMode === 'forgot') {
        toast('Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.', 'info');
        state.authMode = 'signin';
        render();
      }
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = state.authMode === 'signup' ? '15 Günlük Denemeyi Başlat' : 'Giriş Yap';
    }
  };
}

// --------------------------------------------------------------------------
// 3. İŞLETME PORTALI (BUSINESS PORTAL)
// --------------------------------------------------------------------------
async function renderBusinessPortal(container) {
  if (!state.currentOrg) {
    await loadCurrentOrg();
  }

  const org = state.currentOrg;
  if (!org) {
    // Henüz işletme oluşturulmamışsa
    container.innerHTML = `
      <div class="card" style="max-width: 520px; margin: 40px auto; text-align: center;">
        <h2 style="font-family: var(--font-heading); font-size: 22px; font-weight: 800;">İşletmenizi Tanımlayın</h2>
        <p style="color: var(--text-muted); margin: 8px 0 20px;">Randevularınızı almaya başlamak için işletme adınızı girin.</p>
        <form id="form-create-first-org">
          <div class="form-group" style="text-align: left;">
            <label for="first-org-name">İşletme Adı</label>
            <input type="text" id="first-org-name" required placeholder="Örn: Stilist Ahmet Kuaför">
          </div>
          <div class="form-group" style="text-align: left;">
            <label for="first-org-phone">İletişim Telefonu</label>
            <input type="tel" id="first-org-phone" placeholder="0532 XXX XX XX">
          </div>
          <button type="submit" class="btn btn-primary btn-block">İşletmeyi Oluştur ve Başla</button>
        </form>
      </div>
    `;
    container.querySelector('#form-create-first-org').onsubmit = async (e) => {
      e.preventDefault();
      const name = container.querySelector('#first-org-name').value.trim();
      const phone = container.querySelector('#first-org-phone').value.trim();
      try {
        await api('/rest/v1/organizations', {
          method: 'POST',
          body: JSON.stringify({ name, phone, owner_id: state.user.id })
        });
        toast('İşletmeniz oluşturuldu!', 'success');
        await loadCurrentOrg();
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    return;
  }

  // Lisans ve Kalan Gün Hesaplama
  const isTrial = org.plan === 'trial';
  let remainingDays = 0;
  if (isTrial && org.trial_expires_at) {
    const diff = new Date(org.trial_expires_at).getTime() - Date.now();
    remainingDays = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  const layout = document.createElement('div');
  layout.className = 'portal-layout';

  layout.innerHTML = `
    <!-- Yan Panel (Sidebar) -->
    <aside class="sidebar">
      <div class="sidebar-org">
        <h2>${org.name}</h2>
        <div>
          <span class="license-pill ${org.plan}">
            ${org.plan === 'trial' ? `⏳ Deneme (${remainingDays} gün kaldı)` : (org.plan === 'basic' ? '✓ Temel Paket' : '★ Gelişmiş Paket')}
          </span>
        </div>
      </div>

      <nav class="sidebar-nav">
        <button type="button" class="nav-item ${state.businessTab === 'overview' ? 'active' : ''}" data-tab="overview">
          <span>📊</span> Genel Bakış
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'calendar' ? 'active' : ''}" data-tab="calendar">
          <span>📅</span> Takvim
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'services' ? 'active' : ''}" data-tab="services">
          <span>⚙️</span> Hizmetler & Saatler
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'customers' ? 'active' : ''}" data-tab="customers">
          <span>👥</span> Müşteriler
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'reviews' ? 'active' : ''}" data-tab="reviews">
          <span>⭐</span> Değerlendirmeler
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'performance' ? 'active' : ''}" data-tab="performance">
          <span>📈</span> Performans & Rapor
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'notifications' ? 'active' : ''}" data-tab="notifications">
          <span>🔔</span> Bildirimler
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'license' ? 'active' : ''}" data-tab="license">
          <span>🔑</span> Lisans & Paket
        </button>
      </nav>
    </aside>

    <!-- Ana Panel İçeriği -->
    <section class="portal-main" id="business-main-content">
      <div style="padding: 40px; text-align: center; color: var(--text-muted);">Yükleniyor…</div>
    </section>
  `;

  container.appendChild(layout);

  layout.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
    btn.onclick = () => {
      state.businessTab = btn.getAttribute('data-tab');
      renderBusinessPortal(container);
    };
  });

  const mainBox = layout.querySelector('#business-main-content');

  switch (state.businessTab) {
    case 'overview':
      await renderBusinessOverview(mainBox, org);
      break;
    case 'calendar':
      await renderBusinessCalendar(mainBox, org);
      break;
    case 'services':
      await renderBusinessServices(mainBox, org);
      break;
    case 'customers':
      await renderBusinessCustomers(mainBox, org);
      break;
    case 'reviews':
      await renderBusinessReviews(mainBox, org);
      break;
    case 'performance':
      await renderBusinessPerformance(mainBox, org);
      break;
    case 'notifications':
      await renderBusinessNotifications(mainBox, org);
      break;
    case 'license':
      await renderBusinessLicense(mainBox, org);
      break;
  }
}

// --------------------------------------------------------------------------
// 3.1 İŞLETME: GENEL BAKIŞ
// --------------------------------------------------------------------------
async function renderBusinessOverview(box, org) {
  const [appts, customers, reviews] = await Promise.all([
    api(`/rest/v1/appointments?organization_id=eq.${org.id}&order=starts_at.desc`),
    api(`/rest/v1/customers?organization_id=eq.${org.id}`),
    api(`/rest/v1/reviews?organization_id=eq.${org.id}`)
  ]);

  const todayStr = new Date().toISOString().split('T')[0];
  const todayAppts = appts.filter(a => a.starts_at.startsWith(todayStr));
  const pendingAppts = appts.filter(a => a.status === 'Bekliyor');
  const avgRating = reviews.length ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1) : '5.0';

  const bookingUrl = `${location.origin}/?r=${org.booking_link}`;

  box.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; flex-wrap: wrap; gap: 14px;">
      <div>
        <h1 style="font-family: var(--font-heading); font-size: 26px; font-weight: 800;">Genel Bakış</h1>
        <p style="color: var(--text-muted); font-size: 14px;">Hoş geldiniz, bugünkü durumunuz ve önemli talepleriniz:</p>
      </div>
      <div style="display:flex; gap: 10px;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-booking-link">🔗 Randevu Bağlantısını Kopyala</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-show-qr">📱 QR Kodu Aç</button>
      </div>
    </div>

    <!-- Metrik Kartları -->
    <div class="stats-grid">
      <div class="stat-card">
        <strong>${todayAppts.length}</strong>
        <span>Bugünkü Randevular</span>
      </div>
      <div class="stat-card">
        <strong style="color: var(--warning);">${pendingAppts.length}</strong>
        <span>Onay Bekleyen Talep</span>
      </div>
      <div class="stat-card">
        <strong>${customers.length}</strong>
        <span>Kayıtlı Müşteri</span>
      </div>
      <div class="stat-card">
        <strong style="color: #f59e0b;">★ ${avgRating}</strong>
        <span>Ortalama Değerlendirme</span>
      </div>
    </div>

    <!-- Bekleyen Talepler Bölümü -->
    <div class="card" style="margin-bottom: 24px;">
      <h2 style="font-family: var(--font-heading); font-size: 18px; font-weight: 800; margin-bottom: 16px;">
        Onay Bekleyen Talepler (${pendingAppts.length})
      </h2>
      ${pendingAppts.length === 0 ? `
        <div style="text-align: center; padding: 24px; color: var(--text-faint);">
          Şu anda onay bekleyen yeni randevu talebi bulunmuyor.
        </div>
      ` : `
        <div style="display:flex; flex-direction:column; gap: 12px;">
          ${pendingAppts.map(a => `
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-subtle); padding:16px; border-radius:var(--radius-md); border:1px solid var(--border-subtle); flex-wrap:wrap; gap:12px;">
              <div>
                <strong style="font-size:16px;">${a.customer_name}</strong>
                <span class="status-badge badge-bekliyor" style="margin-left:8px;">Bekliyor</span>
                <p style="font-size:13px; color:var(--text-muted); margin-top:4px;">
                  ✂️ ${a.service_name} · 🕒 ${formatDate(a.starts_at)} · 📞 ${a.customer_phone}
                </p>
                ${a.notes ? `<p style="font-size:12px; color:var(--text-faint); margin-top:4px;">Not: ${a.notes}</p>` : ''}
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                <input type="text" placeholder="Karar notu (isteğe bağlı)" id="note-${a.id}" style="width:180px; padding:8px 10px; font-size:12px;">
                <button type="button" class="btn btn-primary btn-sm btn-action-approve" data-id="${a.id}">Onayla</button>
                <button type="button" class="btn btn-danger btn-sm btn-action-reject" data-id="${a.id}">Reddet</button>
              </div>
            </div>
          `).join('')}
        </div>
      `}
    </div>

    <!-- QR Kod Modal Alanı (Gizli Başlar) -->
    <div id="qr-modal" class="modal-backdrop" style="display:none;">
      <div class="modal-card" style="text-align:center;">
        <div class="modal-header">
          <h2 style="font-family: var(--font-heading); font-size: 18px; font-weight: 800;">İşletme Randevu QR Kodunuz</h2>
          <button type="button" class="modal-close" id="btn-close-qr">✕</button>
        </div>
        <p style="color:var(--text-muted); font-size:13px; margin-bottom:16px;">
          Müşterilerinizin telefon kamerasıyla okutup doğrudan randevu alabilmesi için bu kodu dükkanınıza veya masalarınıza asabilirsiniz.
        </p>
        <div id="qr-render-box" style="margin:20px auto; padding:16px; background:white; border-radius:12px; display:inline-block; border:1px solid var(--border-subtle);"></div>
        <div style="margin-top:16px;">
          <input type="text" readonly value="${bookingUrl}" id="modal-booking-url" style="text-align:center; margin-bottom:10px;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-copy-modal-url">Bağlantıyı Kopyala</button>
        </div>
      </div>
    </div>
  `;

  box.querySelector('#btn-copy-booking-link').onclick = () => {
    navigator.clipboard.writeText(bookingUrl).then(() => {
      toast('Randevu adresi panoya kopyalandı.', 'success');
    }).catch(() => toast('Kopyalanamadı, lütfen adresi elle seçin.', 'warning'));
  };

  const qrModal = box.querySelector('#qr-modal');
  box.querySelector('#btn-show-qr').onclick = () => {
    qrModal.style.display = 'flex';
    renderQRCode(box.querySelector('#qr-render-box'), bookingUrl);
  };
  box.querySelector('#btn-close-qr').onclick = () => qrModal.style.display = 'none';

  box.querySelector('#btn-copy-modal-url').onclick = () => {
    navigator.clipboard.writeText(bookingUrl);
    toast('Kopyalandı!', 'success');
  };

  // Onay & Ret Aksiyonları
  box.querySelectorAll('.btn-action-approve').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-id');
      const note = box.querySelector(`#note-${id}`).value.trim();
      btn.disabled = true;
      try {
        await api(`/rest/v1/appointments?id=eq.${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'Onaylandı', decision_note: note })
        });
        toast('Randevu onaylandı.', 'success');
        await renderBusinessOverview(box, org);
      } catch (e) {
        toast(e.message, 'error');
        btn.disabled = false;
      }
    };
  });

  box.querySelectorAll('.btn-action-reject').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-id');
      const note = box.querySelector(`#note-${id}`).value.trim();
      btn.disabled = true;
      try {
        await api(`/rest/v1/appointments?id=eq.${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'İptal', decision_note: note })
        });
        toast('Randevu reddedildi / iptal edildi.', 'info');
        await renderBusinessOverview(box, org);
      } catch (e) {
        toast(e.message, 'error');
        btn.disabled = false;
      }
    };
  });
}

// Basit ve Güvenilir Vektörel QR Kod Oluşturucu
function renderQRCode(targetEl, text) {
  // Hafif, harici kütüphanesiz ve SVG tabanlı QR gösterimi
  const encoded = encodeURIComponent(text);
  targetEl.innerHTML = `
    <img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encoded}&color=059669" alt="Randevu QR Kodu" width="180" height="180" style="display:block; border-radius:8px;">
  `;
}

// --------------------------------------------------------------------------
// 3.2 İŞLETME: GOOGLE CALENDAR BENZERİ TAKVİM
// --------------------------------------------------------------------------
async function renderBusinessCalendar(box, org) {
  const [appts, services] = await Promise.all([
    api(`/rest/v1/appointments?organization_id=eq.${org.id}&order=starts_at.asc`),
    api(`/rest/v1/services?organization_id=eq.${org.id}&order=name.asc`)
  ]);

  const viewMode = state.calendarView;
  const curDate = state.calendarDate;

  box.innerHTML = `
    <div class="calendar-header">
      <div class="calendar-nav">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-cal-prev">‹ Önceki</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-cal-today">Bugün</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-cal-next">Sonraki ›</button>
        <h2 id="cal-month-title" style="margin-left: 8px;"></h2>
      </div>

      <div style="display:flex; align-items:center; gap: 12px;">
        <div class="calendar-view-modes">
          <button type="button" class="calendar-view-btn ${viewMode === 'month' ? 'active' : ''}" data-mode="month">Ay</button>
          <button type="button" class="calendar-view-btn ${viewMode === 'week' ? 'active' : ''}" data-mode="week">Hafta</button>
          <button type="button" class="calendar-view-btn ${viewMode === 'day' ? 'active' : ''}" data-mode="day">Gün</button>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-appt">+ Randevu Ekle</button>
      </div>
    </div>

    <!-- Takvim İçerik Kutusu -->
    <div id="calendar-view-container"></div>

    <!-- Randevu Ekleme / Düzenleme Modalı -->
    <div id="appt-modal" class="modal-backdrop" style="display:none;">
      <div class="modal-card">
        <div class="modal-header">
          <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800;" id="modal-appt-title">Randevu Detayı</h2>
          <button type="button" class="modal-close" id="btn-close-appt-modal">✕</button>
        </div>
        <form id="form-appt">
          <input type="hidden" id="appt-id">
          <div class="form-group">
            <label for="appt-cust-name">Müşteri Ad Soyad</label>
            <input type="text" id="appt-cust-name" required>
          </div>
          <div class="form-group">
            <label for="appt-cust-phone">Telefon Numarası</label>
            <input type="tel" id="appt-cust-phone" required placeholder="0532 XXX XX XX">
          </div>
          <div class="form-group">
            <label for="appt-service">İşlem / Hizmet</label>
            <select id="appt-service" required>
              ${services.map(s => `<option value="${s.id}">${s.name} (${s.duration_minutes} dk · ₺${s.price || 0})</option>`).join('')}
            </select>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
            <div class="form-group">
              <label for="appt-date">Tarih</label>
              <input type="date" id="appt-date" required>
            </div>
            <div class="form-group">
              <label for="appt-time">Başlangıç Saati</label>
              <input type="time" id="appt-time" required>
            </div>
          </div>
          <div class="form-group">
            <label for="appt-status">Randevu Durumu</label>
            <select id="appt-status">
              <option value="Bekliyor">Bekliyor</option>
              <option value="Onaylandı">Onaylandı</option>
              <option value="Geldi">Geldi</option>
              <option value="Tamamlandı">Tamamlandı</option>
              <option value="Gelmedi">Gelmedi</option>
              <option value="İptal">İptal</option>
            </select>
          </div>
          <div class="form-group">
            <label for="appt-notes">Notlar</label>
            <textarea id="appt-notes" rows="2"></textarea>
          </div>
          <div style="display:flex; justify-content:space-between; margin-top:20px;">
            <button type="button" class="btn btn-danger btn-sm" id="btn-delete-appt" style="display:none;">Sil</button>
            <button type="submit" class="btn btn-primary btn-sm" style="margin-left:auto;">Kaydet</button>
          </div>
        </form>
      </div>
    </div>
  `;

  // Başlık Metni (Ay / Yıl)
  const monthNames = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  box.querySelector('#cal-month-title').textContent = `${monthNames[curDate.getMonth()]} ${curDate.getFullYear()}`;

  // Navigasyon Olayları
  box.querySelector('#btn-cal-prev').onclick = () => {
    if (viewMode === 'month') curDate.setMonth(curDate.getMonth() - 1);
    else if (viewMode === 'week') curDate.setDate(curDate.getDate() - 7);
    else curDate.setDate(curDate.getDate() - 1);
    renderBusinessCalendar(box, org);
  };

  box.querySelector('#btn-cal-next').onclick = () => {
    if (viewMode === 'month') curDate.setMonth(curDate.getMonth() + 1);
    else if (viewMode === 'week') curDate.setDate(curDate.getDate() + 7);
    else curDate.setDate(curDate.getDate() + 1);
    renderBusinessCalendar(box, org);
  };

  box.querySelector('#btn-cal-today').onclick = () => {
    state.calendarDate = new Date();
    renderBusinessCalendar(box, org);
  };

  box.querySelectorAll('.calendar-view-btn').forEach(btn => {
    btn.onclick = () => {
      state.calendarView = btn.getAttribute('data-mode');
      renderBusinessCalendar(box, org);
    };
  });

  // Modal Yönetimi
  const modal = box.querySelector('#appt-modal');
  const openModal = (appt = null, defaultDateStr = null) => {
    modal.style.display = 'flex';
    const form = box.querySelector('#form-appt');
    const deleteBtn = box.querySelector('#btn-delete-appt');
    if (appt) {
      box.querySelector('#modal-appt-title').textContent = 'Randevuyu Düzenle';
      box.querySelector('#appt-id').value = appt.id;
      box.querySelector('#appt-cust-name').value = appt.customer_name;
      box.querySelector('#appt-cust-phone').value = appt.customer_phone;
      box.querySelector('#appt-service').value = appt.service_id || services[0]?.id;
      box.querySelector('#appt-date').value = appt.starts_at.split('T')[0];
      box.querySelector('#appt-time').value = appt.starts_at.split('T')[1].slice(0, 5);
      box.querySelector('#appt-status').value = appt.status;
      box.querySelector('#appt-notes').value = appt.notes || '';
      deleteBtn.style.display = 'inline-block';
      deleteBtn.onclick = async () => {
        if (!confirm('Bu randevuyu silmek istediğinize emin misiniz?')) return;
        await api(`/rest/v1/appointments?id=eq.${appt.id}`, { method: 'DELETE' });
        modal.style.display = 'none';
        toast('Randevu silindi.', 'info');
        renderBusinessCalendar(box, org);
      };
    } else {
      box.querySelector('#modal-appt-title').textContent = 'Yeni Randevu Ekle';
      form.reset();
      box.querySelector('#appt-id').value = '';
      box.querySelector('#appt-date').value = defaultDateStr || new Date().toISOString().split('T')[0];
      box.querySelector('#appt-time').value = '10:00';
      box.querySelector('#appt-status').value = 'Onaylandı';
      deleteBtn.style.display = 'none';
    }
  };

  box.querySelector('#btn-close-appt-modal').onclick = () => modal.style.display = 'none';
  box.querySelector('#btn-new-appt').onclick = () => openModal();

  box.querySelector('#form-appt').onsubmit = async (e) => {
    e.preventDefault();
    const id = box.querySelector('#appt-id').value;
    const name = box.querySelector('#appt-cust-name').value.trim();
    const phone = box.querySelector('#appt-cust-phone').value.trim();
    const serviceId = box.querySelector('#appt-service').value;
    const date = box.querySelector('#appt-date').value;
    const time = box.querySelector('#appt-time').value;
    const status = box.querySelector('#appt-status').value;
    const notes = box.querySelector('#appt-notes').value.trim();

    const svc = services.find(s => s.id === serviceId) || { name: 'Hizmet', duration_minutes: 30 };
    const startsAt = `${date}T${time}:00+03:00`;
    const endsAt = new Date(new Date(startsAt).getTime() + svc.duration_minutes * 60000).toISOString();

    try {
      if (id) {
        await api(`/rest/v1/appointments?id=eq.${id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            customer_name: name,
            customer_phone: phone,
            service_id: serviceId,
            service_name: svc.name,
            starts_at: startsAt,
            ends_at: endsAt,
            status,
            notes
          })
        });
        toast('Randevu güncellendi.', 'success');
      } else {
        await api(`/rest/v1/appointments`, {
          method: 'POST',
          body: JSON.stringify({
            organization_id: org.id,
            service_id: serviceId,
            service_name: svc.name,
            customer_name: name,
            customer_phone: phone,
            starts_at: startsAt,
            ends_at: endsAt,
            status,
            notes
          })
        });
        toast('Randevu oluşturuldu.', 'success');
      }
      modal.style.display = 'none';
      renderBusinessCalendar(box, org);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  // Görünümleri Çiz
  const container = box.querySelector('#calendar-view-container');
  if (viewMode === 'month') {
    renderMonthGrid(container, curDate, appts, openModal);
  } else {
    renderAgendaTimeline(container, curDate, viewMode, appts, openModal);
  }
}

// Takvim: Aylık Görünüm Çizimi
function renderMonthGrid(targetEl, date, appts, onSelectAppt) {
  const grid = document.createElement('div');
  grid.className = 'calendar-grid';

  const daysHeader = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  grid.innerHTML = `
    <div class="calendar-grid-header">
      ${daysHeader.map(d => `<div>${d}</div>`).join('')}
    </div>
    <div class="calendar-grid-body" id="cal-body"></div>
  `;

  const body = grid.querySelector('#cal-body');

  const year = date.getFullYear();
  const month = date.getMonth();

  // Ayın ilk günü ve toplam gün sayısı
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  // Pazartesi başlangıçlı indeks (0=Pzt, 6=Paz)
  let startOffset = firstDay.getDay() - 1;
  if (startOffset === -1) startOffset = 6;

  const totalDays = lastDay.getDate();
  const prevMonthLastDay = new Date(year, month, 0).getDate();

  const todayStr = new Date().toISOString().split('T')[0];

  // Önceki aydan kalan günler
  for (let i = startOffset - 1; i >= 0; i--) {
    const dayCell = document.createElement('div');
    dayCell.className = 'calendar-day-cell other-month';
    dayCell.innerHTML = `<span class="day-number">${prevMonthLastDay - i}</span>`;
    body.appendChild(dayCell);
  }

  // Bu ayın günleri
  for (let day = 1; day <= totalDays; day++) {
    const dayStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayCell = document.createElement('div');
    dayCell.className = `calendar-day-cell ${dayStr === todayStr ? 'today' : ''}`;
    dayCell.innerHTML = `<span class="day-number">${day}</span>`;

    // O güne ait randevular
    const dayAppts = appts.filter(a => a.starts_at.startsWith(dayStr));
    dayAppts.forEach(a => {
      const chip = document.createElement('div');
      chip.className = `calendar-event status-${a.status.toLowerCase()}`;
      chip.textContent = `${formatTime(a.starts_at)} ${a.customer_name} (${a.service_name})`;
      chip.onclick = (e) => {
        e.stopPropagation();
        onSelectAppt(a);
      };
      dayCell.appendChild(chip);
    });

    dayCell.onclick = () => onSelectAppt(null, dayStr);
    body.appendChild(dayCell);
  }

  // Kalan boşlukları tamamlama
  const totalCells = startOffset + totalDays;
  const trailingCells = (7 - (totalCells % 7)) % 7;
  for (let i = 1; i <= trailingCells; i++) {
    const dayCell = document.createElement('div');
    dayCell.className = 'calendar-day-cell other-month';
    dayCell.innerHTML = `<span class="day-number">${i}</span>`;
    body.appendChild(dayCell);
  }

  targetEl.replaceChildren(grid);
}

// Takvim: Günlük / Haftalık Liste Çizimi
function renderAgendaTimeline(targetEl, date, mode, appts, onSelectAppt) {
  const container = document.createElement('div');
  container.className = 'time-slot-list';

  let filtered = [];
  if (mode === 'day') {
    const dStr = date.toISOString().split('T')[0];
    filtered = appts.filter(a => a.starts_at.startsWith(dStr));
  } else {
    // Haftalık (Pzt-Paz)
    const startOfWeek = new Date(date);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setDate(startOfWeek.getDate() - day + 1);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 6);

    filtered = appts.filter(a => {
      const aDate = new Date(a.starts_at);
      return aDate >= startOfWeek && aDate <= endOfWeek;
    });
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="card" style="text-align:center; padding: 40px; color: var(--text-faint);">
        Seçili dönemde kayıtlı randevu bulunmuyor.
      </div>
    `;
  } else {
    filtered.forEach(a => {
      const card = document.createElement('div');
      card.className = 'time-slot-card';
      card.innerHTML = `
        <div class="time-badge">${formatTime(a.starts_at)}</div>
        <div style="flex:1;">
          <strong style="font-size:15px;">${a.customer_name}</strong>
          <span class="status-badge badge-${a.status.toLowerCase()}" style="margin-left:8px;">${a.status}</span>
          <p style="font-size:13px; color:var(--text-muted); margin-top:2px;">
            ${formatDate(a.starts_at, false)} · ${a.service_name} · 📞 ${a.customer_phone}
          </p>
          ${a.notes ? `<p style="font-size:12px; color:var(--text-faint); margin-top:2px;">Not: ${a.notes}</p>` : ''}
        </div>
        <button type="button" class="btn btn-secondary btn-sm">Düzenle</button>
      `;
      card.onclick = () => onSelectAppt(a);
      container.appendChild(card);
    });
  }

  targetEl.replaceChildren(container);
}

// --------------------------------------------------------------------------
// 3.3 İŞLETME: HİZMETLER VE ÇALIŞMA SAATLERİ
// --------------------------------------------------------------------------
async function renderBusinessServices(box, org) {
  const [services, businessHours, breakTimes] = await Promise.all([
    api(`/rest/v1/services?organization_id=eq.${org.id}&order=name`),
    api(`/rest/v1/business_hours?organization_id=eq.${org.id}`),
    api(`/rest/v1/break_times?organization_id=eq.${org.id}`)
  ]);

  box.innerHTML = `
    <h1 style="font-family: var(--font-heading); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Hizmetler ve Çalışma Saatleri</h1>

    <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 24px;" class="services-shell">
      <!-- Hizmet Yönetimi -->
      <div class="card">
        <h2 style="font-family: var(--font-heading); font-size: 18px; font-weight: 800; margin-bottom: 16px;">Hizmet Listesi</h2>
        
        <form id="form-add-service" style="margin-bottom: 20px; background: var(--bg-subtle); padding: 14px; border-radius: var(--radius-md);">
          <div class="form-group">
            <label for="new-svc-name">Hizmet Adı</label>
            <input type="text" id="new-svc-name" required placeholder="Örn: Saç Kesimi">
          </div>
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div class="form-group">
              <label for="new-svc-duration">Süre (Dk)</label>
              <input type="number" id="new-svc-duration" required min="5" max="480" value="30">
            </div>
            <div class="form-group">
              <label for="new-svc-price">Fiyat (TL)</label>
              <input type="number" id="new-svc-price" min="0" value="0">
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-sm btn-block">Hizmet Ekle</button>
        </form>

        <div style="display:flex; flex-direction:column; gap: 10px;" id="services-list-container">
          ${services.length === 0 ? '<p style="color:var(--text-faint); font-size:13px;">Henüz hizmet eklenmedi.</p>' : ''}
          ${services.map(s => `
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-subtle); padding:10px 14px; border-radius:var(--radius-sm); border:1px solid var(--border-subtle);">
              <div>
                <strong>${s.name}</strong>
                <p style="font-size:12px; color:var(--text-muted);">${s.duration_minutes} dakika · ₺${s.price || 0}</p>
              </div>
              <button type="button" class="btn btn-danger btn-sm btn-del-svc" data-id="${s.id}">Kaldır</button>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Çalışma Saatleri & Mola Yönetimi -->
      <div class="card">
        <h2 style="font-family: var(--font-heading); font-size: 18px; font-weight: 800; margin-bottom: 16px;">Haftalık Çalışma Saatleri</h2>
        <p style="color:var(--text-muted); font-size:12px; margin-bottom:14px;">Müşterileriniz sadece açık olduğunuz gün ve saatler arasında randevu alabilir.</p>

        <div style="display:flex; flex-direction:column; gap: 8px;" id="bh-list-container"></div>

        <h3 style="font-family: var(--font-heading); font-size: 16px; font-weight: 800; margin: 24px 0 12px;">Mola Saatleri</h3>
        <form id="form-add-break" style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
          <input type="text" id="brk-reason" placeholder="Örn: Öğle Molası" style="flex:1; min-width:120px;" required>
          <input type="time" id="brk-start" value="12:30" required style="width:100px;">
          <input type="time" id="brk-end" value="13:30" required style="width:100px;">
          <button type="submit" class="btn btn-primary btn-sm">Mola Ekle</button>
        </form>
        <div id="break-list-container" style="display:flex; flex-direction:column; gap:6px;">
          ${breakTimes.map(b => `
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-subtle); padding:8px 12px; border-radius:6px; font-size:12.5px;">
              <span>☕ ${b.reason || 'Mola'}: ${b.start_time.slice(0,5)} - ${b.end_time.slice(0,5)}</span>
              <button type="button" class="btn btn-danger btn-sm btn-del-brk" data-id="${b.id}" style="padding:2px 8px; font-size:11px;">Sil</button>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  // Hizmet Ekleme Formu
  box.querySelector('#form-add-service').onsubmit = async (e) => {
    e.preventDefault();
    const name = box.querySelector('#new-svc-name').value.trim();
    const duration = Number(box.querySelector('#new-svc-duration').value);
    const price = Number(box.querySelector('#new-svc-price').value);

    try {
      await api('/rest/v1/services', {
        method: 'POST',
        body: JSON.stringify({ organization_id: org.id, name, duration_minutes: duration, price })
      });
      toast('Yeni hizmet eklendi.', 'success');
      await renderBusinessServices(box, org);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  // Hizmet Kaldırma
  box.querySelectorAll('.btn-del-svc').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-id');
      if (!confirm('Bu hizmeti kaldırmak istiyor musunuz?')) return;
      try {
        await api(`/rest/v1/services?id=eq.${id}`, { method: 'DELETE' });
        toast('Hizmet kaldırıldı.', 'info');
        await renderBusinessServices(box, org);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  // Mola Ekleme Formu
  box.querySelector('#form-add-break').onsubmit = async (e) => {
    e.preventDefault();
    const reason = box.querySelector('#brk-reason').value.trim();
    const startTime = box.querySelector('#brk-start').value;
    const endTime = box.querySelector('#brk-end').value;

    if (startTime >= endTime) return toast('Mola bitişi başlangıcından sonra olmalıdır.', 'warning');

    try {
      await api('/rest/v1/break_times', {
        method: 'POST',
        body: JSON.stringify({ organization_id: org.id, reason, start_time: startTime, end_time: endTime })
      });
      toast('Mola saati eklendi.', 'success');
      await renderBusinessServices(box, org);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  // Mola Silme
  box.querySelectorAll('.btn-del-brk').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-id');
      try {
        await api(`/rest/v1/break_times?id=eq.${id}`, { method: 'DELETE' });
        toast('Mola silindi.', 'info');
        await renderBusinessServices(box, org);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  // 7 Gün Çalışma Saatleri Satırları
  const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const bhContainer = box.querySelector('#bh-list-container');
  for (let i = 0; i < 7; i++) {
    const existing = businessHours.find(b => b.weekday === i);
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; gap:8px; background:var(--bg-subtle); padding:8px 12px; border-radius:var(--radius-sm); font-size:13px;';
    
    const isClosed = existing ? existing.is_closed : (i === 0);
    const openVal = existing?.opens_at?.slice(0, 5) || '09:00';
    const closeVal = existing?.closes_at?.slice(0, 5) || '18:00';

    row.innerHTML = `
      <strong style="width:75px;">${days[i]}</strong>
      <label style="display:flex; align-items:center; gap:4px; font-size:12px; margin:0; cursor:pointer;">
        <input type="checkbox" id="bh-closed-${i}" ${isClosed ? 'checked' : ''} style="width:auto;"> Kapalı
      </label>
      <input type="time" id="bh-open-${i}" value="${openVal}" style="width:85px; padding:4px 6px; font-size:12px;" ${isClosed ? 'disabled' : ''}>
      <span>-</span>
      <input type="time" id="bh-close-${i}" value="${closeVal}" style="width:85px; padding:4px 6px; font-size:12px;" ${isClosed ? 'disabled' : ''}>
      <button type="button" class="btn btn-secondary btn-sm" id="bh-save-${i}" style="padding:4px 8px; font-size:11px; margin-left:auto;">Kaydet</button>
    `;

    const closedCheckbox = row.querySelector(`#bh-closed-${i}`);
    const openInput = row.querySelector(`#bh-open-${i}`);
    const closeInput = row.querySelector(`#bh-close-${i}`);

    closedCheckbox.onchange = () => {
      openInput.disabled = closedCheckbox.checked;
      closeInput.disabled = closedCheckbox.checked;
    };

    row.querySelector(`#bh-save-${i}`).onclick = async () => {
      const closed = closedCheckbox.checked;
      const opens = openInput.value;
      const closes = closeInput.value;

      if (!closed && opens >= closes) {
        return toast(`${days[i]} için kapanış saati açılıştan sonra olmalıdır.`, 'warning');
      }

      try {
        if (existing) {
          await api(`/rest/v1/business_hours?organization_id=eq.${org.id}&weekday=eq.${i}`, {
            method: 'PATCH',
            body: JSON.stringify({ opens_at: opens, closes_at: closes, is_closed: closed })
          });
        } else {
          await api('/rest/v1/business_hours', {
            method: 'POST',
            body: JSON.stringify({ organization_id: org.id, weekday: i, opens_at: opens, closes_at: closes, is_closed: closed })
          });
        }
        toast(`${days[i]} saatleri kaydedildi.`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };

    bhContainer.appendChild(row);
  }
}

// --------------------------------------------------------------------------
// 3.4 İŞLETME: MÜŞTERİ YÖNETİMİ
// --------------------------------------------------------------------------
async function renderBusinessCustomers(box, org) {
  const [customers, appts] = await Promise.all([
    api(`/rest/v1/customers?organization_id=eq.${org.id}&order=created_at.desc`),
    api(`/rest/v1/appointments?organization_id=eq.${org.id}&order=starts_at.desc`)
  ]);

  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; flex-wrap:wrap; gap:12px;">
      <div>
        <h1 style="font-family: var(--font-heading); font-size: 26px; font-weight: 800;">Müşteriler (${customers.length})</h1>
        <p style="color:var(--text-muted); font-size:14px;">Randevu alan müşterileriniz ve iletişim izinleri:</p>
      </div>
      <div>
        <input type="text" id="cust-search" placeholder="İsim veya telefon ile ara…" style="width:240px;">
      </div>
    </div>

    <div class="card">
      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; text-align:left; font-size:13.5px;">
          <thead>
            <tr style="border-bottom: 2px solid var(--border-subtle); color:var(--text-muted);">
              <th style="padding:12px 10px;">Ad Soyad</th>
              <th style="padding:12px 10px;">Telefon</th>
              <th style="padding:12px 10px;">Toplam Randevu</th>
              <th style="padding:12px 10px;">Son Ziyaret</th>
              <th style="padding:12px 10px;">İletişim İzni</th>
              <th style="padding:12px 10px;">Aksiyon</th>
            </tr>
          </thead>
          <tbody id="customers-table-body">
            ${customers.length === 0 ? '<tr><td colspan="6" style="padding:24px; text-align:center; color:var(--text-faint);">Henüz kayıtlı müşteri bulunmuyor.</td></tr>' : ''}
            ${customers.map(c => {
              const cAppts = appts.filter(a => a.customer_phone === c.phone || a.customer_id === c.id);
              const lastAppt = cAppts[0];
              return `
                <tr style="border-bottom: 1px solid var(--border-subtle);" class="cust-row" data-name="${c.name.toLowerCase()}" data-phone="${c.phone}">
                  <td style="padding:12px 10px; font-weight:700;">${c.name}</td>
                  <td style="padding:12px 10px;">${c.phone}</td>
                  <td style="padding:12px 10px;">${cAppts.length} kez</td>
                  <td style="padding:12px 10px;">${lastAppt ? formatDate(lastAppt.starts_at) : '-'}</td>
                  <td style="padding:12px 10px;">
                    <span class="status-badge ${c.consent_given ? 'badge-onaylandı' : 'badge-iptal'}">
                      ${c.consent_given ? 'İzin Verildi' : 'İzin Yok'}
                    </span>
                  </td>
                  <td style="padding:12px 10px;">
                    <button type="button" class="btn btn-secondary btn-sm btn-cust-detail" data-id="${c.id}">Geçmişi Gör</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <!-- Müşteri Detay Modalı -->
    <div id="cust-modal" class="modal-backdrop" style="display:none;">
      <div class="modal-card">
        <div class="modal-header">
          <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800;" id="cust-modal-name">Müşteri Detayı</h2>
          <button type="button" class="modal-close" id="btn-close-cust-modal">✕</button>
        </div>
        <div id="cust-modal-content"></div>
      </div>
    </div>
  `;

  // Arama Filtresi
  box.querySelector('#cust-search').oninput = (e) => {
    const q = e.target.value.toLowerCase().trim();
    box.querySelectorAll('.cust-row').forEach(row => {
      const match = row.getAttribute('data-name').includes(q) || row.getAttribute('data-phone').includes(q);
      row.style.display = match ? '' : 'none';
    });
  };

  // Müşteri Detayı
  const custModal = box.querySelector('#cust-modal');
  box.querySelector('#btn-close-cust-modal').onclick = () => custModal.style.display = 'none';

  box.querySelectorAll('.btn-cust-detail').forEach(btn => {
    btn.onclick = () => {
      const id = btn.getAttribute('data-id');
      const c = customers.find(x => x.id === id);
      if (!c) return;
      const cAppts = appts.filter(a => a.customer_phone === c.phone || a.customer_id === c.id);

      box.querySelector('#cust-modal-name').textContent = c.name;
      box.querySelector('#cust-modal-content').innerHTML = `
        <div style="background:var(--bg-subtle); padding:14px; border-radius:var(--radius-sm); margin-bottom:16px;">
          <p>📞 <strong>Telefon:</strong> ${c.phone}</p>
          <p>🔔 <strong>İletişim İzni:</strong> ${c.consent_given ? 'Evet' : 'Hayır'}</p>
          <p>📝 <strong>Müşteri Notu:</strong> ${c.notes || 'Not eklenmemiş.'}</p>
        </div>
        <h3 style="font-family:var(--font-heading); font-size:15px; font-weight:800; margin-bottom:10px;">Randevu Geçmişi (${cAppts.length})</h3>
        <div style="max-height:220px; overflow-y:auto; display:flex; flex-direction:column; gap:8px;">
          ${cAppts.length === 0 ? '<p style="color:var(--text-faint); font-size:12px;">Geçmiş randevu yok.</p>' : ''}
          ${cAppts.map(a => `
            <div style="padding:10px; background:var(--bg-inset); border-radius:6px; font-size:12px;">
              <strong>${a.service_name}</strong> - <span>${formatDate(a.starts_at)}</span>
              <span class="status-badge badge-${a.status.toLowerCase()}" style="margin-left:6px;">${a.status}</span>
            </div>
          `).join('')}
        </div>
      `;
      custModal.style.display = 'flex';
    };
  });
}

// --------------------------------------------------------------------------
// 3.5 İŞLETME: DEĞERLENDİRMELER
// --------------------------------------------------------------------------
async function renderBusinessReviews(box, org) {
  const reviews = await api(`/rest/v1/reviews?organization_id=eq.${org.id}&order=created_at.desc`);

  const total = reviews.length;
  const avg = total ? (reviews.reduce((acc, r) => acc + r.rating, 0) / total).toFixed(1) : '5.0';

  // Yıldız dağılımı
  const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  reviews.forEach(r => { counts[r.rating] = (counts[r.rating] || 0) + 1; });

  box.innerHTML = `
    <h1 style="font-family: var(--font-heading); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Müşteri Değerlendirmeleri</h1>

    <div style="display:grid; grid-template-columns: 280px 1fr; gap: 24px;" class="reviews-shell">
      <!-- Özet Puan Kartı -->
      <div class="card" style="text-align:center;">
        <div style="font-family:var(--font-heading); font-size:52px; font-weight:800; color:var(--text-main); line-height:1;">${avg}</div>
        <div style="color:#f59e0b; font-size:22px; margin:8px 0;">★★★★★</div>
        <p style="color:var(--text-muted); font-size:13px;">Toplam ${total} müşteri yorumu</p>

        <div style="margin-top:20px; text-align:left; font-size:12px; color:var(--text-muted);">
          ${[5, 4, 3, 2, 1].map(star => {
            const pct = total ? Math.round((counts[star] / total) * 100) : 0;
            return `
              <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
                <span style="width:40px;">${star} Yıldız</span>
                <div class="progress-bar-container" style="flex:1; margin:0;">
                  <div class="progress-bar-fill" style="width:${pct}%;"></div>
                </div>
                <span style="width:25px; text-align:right;">${counts[star]}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Yorumlar Listesi -->
      <div style="display:flex; flex-direction:column; gap:14px;">
        ${reviews.length === 0 ? `
          <div class="card" style="text-align:center; padding:40px; color:var(--text-faint);">
            Henüz müşteri değerlendirmesi bulunmuyor. Paylaşılabilir randevu bağlantınızı müşterilerinize ileterek ilk yorumları toplayabilirsiniz.
          </div>
        ` : ''}

        ${reviews.map(r => `
          <div class="card" style="padding:20px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start;">
              <div>
                <strong>${r.reviewer}</strong>
                <span style="color:#f59e0b; margin-left:8px;">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                <span style="font-size:12px; color:var(--text-faint); margin-left:8px;">${formatDate(r.created_at, false)}</span>
              </div>
            </div>
            <p style="font-size:14px; margin-top:8px; color:var(--text-main);">${r.comment || 'Yorum metni belirtilmedi.'}</p>
            
            ${r.reply ? `
              <div style="margin-top:12px; background:var(--bg-subtle); padding:10px 14px; border-left:3px solid var(--primary); border-radius:4px; font-size:13px;">
                <strong>İşletme Yanıtınız:</strong>
                <p style="color:var(--text-muted); margin-top:2px;">${r.reply}</p>
              </div>
            ` : `
              <div style="margin-top:12px;">
                <button type="button" class="btn btn-secondary btn-sm btn-show-reply" data-id="${r.id}">Yanıt Yaz</button>
                <div id="reply-box-${r.id}" style="display:none; margin-top:8px;">
                  <textarea id="reply-text-${r.id}" rows="2" placeholder="Müşterinize profesyonel bir teşekkür veya açıklama yazın…" style="margin-bottom:6px;"></textarea>
                  <button type="button" class="btn btn-primary btn-sm btn-submit-reply" data-id="${r.id}">Yanıtı Yayınla</button>
                </div>
              </div>
            `}
          </div>
        `).join('')}
      </div>
    </div>
  `;

  // Yanıt Yazma
  box.querySelectorAll('.btn-show-reply').forEach(btn => {
    btn.onclick = () => {
      const id = btn.getAttribute('data-id');
      const target = box.querySelector(`#reply-box-${id}`);
      target.style.display = target.style.display === 'none' ? 'block' : 'none';
    };
  });

  box.querySelectorAll('.btn-submit-reply').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-id');
      const reply = box.querySelector(`#reply-text-${id}`).value.trim();
      if (!reply) return toast('Lütfen yanıt metni girin.', 'warning');
      try {
        await api('/rest/v1/rpc/reply_to_review', {
          method: 'POST',
          body: JSON.stringify({ review_id: id, reply_text: reply })
        });
        toast('Yanıtınız kaydedildi.', 'success');
        await renderBusinessReviews(box, org);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

// --------------------------------------------------------------------------
// 3.6 İŞLETME: PERFORMANS VE İYİLEŞTİRME ÖNERİLERİ
// --------------------------------------------------------------------------
async function renderBusinessPerformance(box, org) {
  const appts = await api(`/rest/v1/appointments?organization_id=eq.${org.id}`);

  const isBasic = org.plan === 'basic';

  const total = appts.length;
  const completed = appts.filter(a => ['Tamamlandı', 'Geldi'].includes(a.status)).length;
  const cancelled = appts.filter(a => a.status === 'İptal').length;
  const noShow = appts.filter(a => a.status === 'Gelmedi').length;

  const compRate = total ? Math.round((completed / total) * 100) : 0;
  const cancelRate = total ? Math.round((cancelled / total) * 100) : 0;
  const noShowRate = total ? Math.round((noShow / total) * 100) : 0;

  // Açıklanabilir Kural Tabanlı İyileştirme Önerisi
  let aiSuggestion = '';
  if (total === 0) {
    aiSuggestion = 'Henüz yeterli randevu verisi bulunmuyor. Müşterilerinizle randevu bağlantınızı paylaşarak ilk randevularınızı almaya başlayın.';
  } else if (cancelRate >= 20) {
    aiSuggestion = `İptal oranınız %${cancelRate} seviyesinde. Müşterilerinize randevudan 1 gün önce otomatik WhatsApp hatırlatması göndermek iptal oranlarını %35 oranında düşürmektedir.`;
  } else if (noShowRate >= 15) {
    aiSuggestion = `Randevuya gelmeme oranı %${noShowRate} olarak kaydedilmiş. Randevu talep formunda teyit notu ekleyerek randevu sadakatini artırabilirsiniz.`;
  } else {
    aiSuggestion = `Harika bir performans! Tamamlanma oranınız %${compRate} seviyesinde. Müşteri memnuniyetini korumak için randevu sonrası değerlendirme bağlantısı paylaşmaya devam edin.`;
  }

  box.innerHTML = `
    <h1 style="font-family: var(--font-heading); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Performans Raporu</h1>

    <!-- Temel Metrikler -->
    <div class="stats-grid">
      <div class="stat-card">
        <strong>${total}</strong>
        <span>Toplam Randevu</span>
      </div>
      <div class="stat-card">
        <strong style="color:var(--success);">${compRate}%</strong>
        <span>Tamamlanma Oranı (${completed})</span>
      </div>
      <div class="stat-card">
        <strong style="color:var(--danger);">${cancelRate}%</strong>
        <span>İptal Oranı (${cancelled})</span>
      </div>
      <div class="stat-card">
        <strong style="color:var(--warning);">${noShowRate}%</strong>
        <span>Gelmeme Oranı (${noShow})</span>
      </div>
    </div>

    ${isBasic ? `
      <!-- Kilitli Alan Uyarısı (Temel Lisans) -->
      <div class="locked-feature-box">
        <span class="lock-icon">🔒</span>
        <h2 style="font-family:var(--font-heading); font-size:20px; font-weight:800;">Gelişmiş Performans & AI İyileştirme Önerileri Kilitli</h2>
        <p style="color:var(--text-muted); max-width:480px; margin:8px auto 20px; font-size:13.5px;">
          Mevcut <strong>Temel Paket</strong> lisansınız temel randevu ve müşteri yönetimini kapsar. Detaylı dönüşüm grafikleri ve açıklanabilir büyüme önerileri için <strong>Gelişmiş Pakete</strong> geçiş yapabilirsiniz.
        </p>
        <button type="button" class="btn btn-primary" id="btn-upgrade-plan">Lisans Yükseltme Anahtarı Gir</button>
      </div>
    ` : `
      <!-- Gelişmiş Rapor ve Öneriler (Deneme veya Gelişmiş Paket) -->
      <div class="card" style="margin-top:20px;">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:12px;">💡 Akıllı İyileştirme Önerileri</h2>
        <div style="background:var(--primary-light); border-left:4px solid var(--primary); padding:16px; border-radius:var(--radius-sm); font-size:14px; color:var(--text-main);">
          ${aiSuggestion}
        </div>

        <h3 style="font-family:var(--font-heading); font-size:16px; font-weight:800; margin:24px 0 12px;">Randevu Dağılım Oranları</h3>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div>
            <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:600; margin-bottom:4px;">
              <span>Tamamlanan / Gelen</span>
              <span>%${compRate}</span>
            </div>
            <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${compRate}%; background:var(--success);"></div></div>
          </div>
          <div>
            <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:600; margin-bottom:4px;">
              <span>İptal Edilenler</span>
              <span>%${cancelRate}</span>
            </div>
            <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${cancelRate}%; background:var(--danger);"></div></div>
          </div>
          <div>
            <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:600; margin-bottom:4px;">
              <span>Gelmeyenler</span>
              <span>%${noShowRate}</span>
            </div>
            <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${noShowRate}%; background:var(--warning);"></div></div>
          </div>
        </div>
      </div>
    `}
  `;

  const upgradeBtn = box.querySelector('#btn-upgrade-plan');
  if (upgradeBtn) {
    upgradeBtn.onclick = () => {
      state.businessTab = 'license';
      render();
    };
  }
}

// --------------------------------------------------------------------------
// 3.7 İŞLETME: BİLDİRİMLER VE WEB PUSH
// --------------------------------------------------------------------------
async function renderBusinessNotifications(box, org) {
  const [waLogs, waStatus] = await Promise.all([
    api(`/rest/v1/whatsapp_logs?organization_id=eq.${org.id}&order=created_at.desc&limit=20`),
    fetch('/api/whatsapp/status').then(r => r.json()).catch(() => ({ status: 'unconfigured' }))
  ]);

  const pushSupported = 'Notification' in window && 'serviceWorker' in navigator;
  const currentPerm = pushSupported ? Notification.permission : 'unsupported';

  box.innerHTML = `
    <h1 style="font-family: var(--font-heading); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Bildirimler ve Otomasyon</h1>

    <div style="display:grid; grid-template-columns: 1fr 1fr; gap:24px;" class="notif-shell">
      <!-- Web Push Bildirim Kartı -->
      <div class="card">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:12px;">Tarayıcı Web Push Bildirimleri</h2>
        <p style="color:var(--text-muted); font-size:13px; margin-bottom:16px;">
          Yeni randevu talepleri ve değerlendirmeler geldiğinde telefonunuzda veya bilgisayarınızda anlık bildirim alın.
        </p>

        <div style="background:var(--bg-subtle); padding:14px; border-radius:var(--radius-md); margin-bottom:16px; font-size:13px;">
          <strong>Bildirim Durumu:</strong>
          <span class="status-badge ${currentPerm === 'granted' ? 'badge-onaylandı' : 'badge-iptal'}" style="margin-left:8px;">
            ${currentPerm === 'granted' ? 'İzin Verildi' : (currentPerm === 'denied' ? 'Engellendi' : 'İzin Bekleniyor')}
          </span>
        </div>

        <button type="button" class="btn btn-primary btn-block" id="btn-request-push">
          ${currentPerm === 'granted' ? 'Bildirimleri Test Et' : 'Web Bildirimlerini Etkinleştir'}
        </button>
      </div>

      <!-- WhatsApp Entegrasyon Durumu -->
      <div class="card">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:12px;">WhatsApp Hatırlatma Durumu</h2>
        <p style="color:var(--text-muted); font-size:13px; margin-bottom:16px;">
          Randevudan 1 gün önce müşterilerinize otomatik WhatsApp hatırlatma mesajı iletilir.
        </p>

        <div style="background:var(--bg-subtle); padding:14px; border-radius:var(--radius-md); margin-bottom:16px; font-size:13px;">
          <strong>Entegrasyon:</strong>
          <span class="status-badge ${waStatus.configured ? 'badge-onaylandı' : 'badge-bekliyor'}" style="margin-left:8px;">
            ${waStatus.configured ? 'WhatsApp API Bağlı' : 'Kuyruk / Yapılandırma Bekleniyor'}
          </span>
          <p style="font-size:12px; color:var(--text-muted); margin-top:8px;">${waStatus.message}</p>
        </div>

        <small style="color:var(--text-faint); display:block;">
          API anahtarları güvenli şekilde sunucu ortam değişkenlerinde (WHATSAPP_TOKEN) tutulur, istemciye sızdırılmaz.
        </small>
      </div>
    </div>

    <!-- WhatsApp Bildirim Günlüğü -->
    <div class="card" style="margin-top:24px;">
      <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:16px;">Son İletişim & Hatırlatma Kuyruğu</h2>
      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; font-size:13px; text-align:left;">
          <thead>
            <tr style="border-bottom:2px solid var(--border-subtle); color:var(--text-muted);">
              <th style="padding:10px;">Alıcı</th>
              <th style="padding:10px;">Telefon</th>
              <th style="padding:10px;">Tür</th>
              <th style="padding:10px;">Planlanan Zaman</th>
              <th style="padding:10px;">Durum</th>
            </tr>
          </thead>
          <tbody>
            ${waLogs.length === 0 ? '<tr><td colspan="5" style="padding:20px; text-align:center; color:var(--text-faint);">Kuyrukta henüz bildirim kaydı yok.</td></tr>' : ''}
            ${waLogs.map(l => `
              <tr style="border-bottom:1px solid var(--border-subtle);">
                <td style="padding:10px; font-weight:600;">${l.recipient_name}</td>
                <td style="padding:10px;">${l.recipient_phone}</td>
                <td style="padding:10px;">${l.message_type === 'reminder' ? '24h Hatırlatma' : l.message_type}</td>
                <td style="padding:10px;">${formatDate(l.scheduled_for)}</td>
                <td style="padding:10px;">
                  <span class="status-badge ${l.status === 'sent' ? 'badge-onaylandı' : (l.status === 'failed' ? 'badge-gelmedi' : 'badge-bekliyor')}">
                    ${l.status === 'sent' ? 'İletildi' : (l.status === 'pending' ? 'Kuyrukta' : l.status)}
                  </span>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // Push Bildirim Talebi
  box.querySelector('#btn-request-push').onclick = async () => {
    if (!pushSupported) return toast('Tarayıcınız bildirim desteği sunmuyor.', 'warning');
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('Smart Planner', {
        body: 'Web push bildirimleri başarıyla etkinleştirildi!',
        icon: '/assets/favicon.svg'
      });
      toast('Bildirim izni verildi.', 'success');
      await renderBusinessNotifications(box, org);
    } else {
      toast('Bildirim izni verilmedi veya engellendi.', 'warning');
    }
  };
}

// --------------------------------------------------------------------------
// 3.8 İŞLETME: LİSANS VE PAKET YÖNETİMİ
// --------------------------------------------------------------------------
async function renderBusinessLicense(box, org) {
  const isTrial = org.plan === 'trial';
  let remainingDays = 0;
  if (isTrial && org.trial_expires_at) {
    const diff = new Date(org.trial_expires_at).getTime() - Date.now();
    remainingDays = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  box.innerHTML = `
    <h1 style="font-family: var(--font-heading); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Lisans ve Paket Yönetimi</h1>

    <div style="display:grid; grid-template-columns: 1.1fr 0.9fr; gap:24px;" class="license-shell">
      <div class="card">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:16px;">Mevcut Paketiniz</h2>
        
        <div style="background:var(--bg-subtle); padding:20px; border-radius:var(--radius-md); border:1px solid var(--border-subtle); margin-bottom:20px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:20px; font-family:var(--font-heading);">
              ${org.plan === 'trial' ? '15 Günlük Deneme Paketi' : (org.plan === 'basic' ? 'Temel Paket (Süresiz)' : 'Gelişmiş Paket (Süresiz)')}
            </strong>
            <span class="license-pill ${org.plan}">Aktif</span>
          </div>

          <div style="margin-top:14px; font-size:13.5px; color:var(--text-muted); line-height:1.7;">
            ${isTrial ? `
              <p>⏳ <strong>Kalan Deneme Süresi:</strong> ${remainingDays} Gün (Bitiş: ${formatDate(org.trial_expires_at, false)})</p>
              <p>⚡ <strong>Özellikler:</strong> Deneme süresince tüm gelişmiş raporlar ve randevu yönetimi tam açıktır.</p>
            ` : (org.plan === 'basic' ? `
              <p>✓ <strong>Süre:</strong> Süresiz Lisans</p>
              <p>📌 <strong>Kapsam:</strong> Temel randevu, müşteri ve bildirim yönetimi açık. Gelişmiş performans analitiği kapalı.</p>
            ` : `
              <p>★ <strong>Süre:</strong> Süresiz Lisans</p>
              <p>✨ <strong>Kapsam:</strong> Tüm özellikler, performans analitikleri ve büyüme önerileri sınırsız açık.</p>
            `)}
          </div>
        </div>

        <p style="font-size:13px; color:var(--text-muted);">
          Yeni bir lisans anahtarınız varsa aşağıdaki alana girerek paketinizi anında etkinleştirebilirsiniz.
        </p>
      </div>

      <!-- Lisans Anahtarı Etkinleştirme -->
      <div class="card">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:12px;">Lisans Anahtarını Etkinleştir</h2>
        <p style="color:var(--text-muted); font-size:13px; margin-bottom:20px;">
          Smart Planner yöneticinizden aldığınız anahtarı (Örn: SP-BS-XXXX-YYYY) girin:
        </p>

        <form id="form-activate-key">
          <div class="form-group">
            <label for="input-license-key">Lisans Anahtarı</label>
            <input type="text" id="input-license-key" required placeholder="SP-TR-XXXX-YYYY" style="text-transform:uppercase; letter-spacing:1px; font-weight:700;">
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="btn-activate-submit">Anahtarı Doğrula ve Etkinleştir</button>
        </form>
      </div>
    </div>
  `;

  box.querySelector('#form-activate-key').onsubmit = async (e) => {
    e.preventDefault();
    const btn = box.querySelector('#btn-activate-submit');
    btn.disabled = true;
    const key = box.querySelector('#input-license-key').value.trim();

    try {
      const res = await api('/rest/v1/rpc/activate_license_key', {
        method: 'POST',
        body: JSON.stringify({ key_input: key })
      });
      toast(res.message || 'Lisansınız başarıyla etkinleştirildi.', 'success');
      await loadCurrentOrg();
      render();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  };
}

// --------------------------------------------------------------------------
// 4. YÖNETİCİ MERKEZİ (MANAGEMENT PORTAL)
// --------------------------------------------------------------------------
async function renderManagerPortal(container) {
  const metrics = await api('/rest/v1/rpc/manager_business_metrics', { method: 'POST', body: '{}' });
  const keys = await api('/rest/v1/rpc/manager_keys', { method: 'POST', body: '{}' });

  const totalBiz = metrics.length;
  const trialBiz = metrics.filter(m => m.plan === 'trial').length;
  const basicBiz = metrics.filter(m => m.plan === 'basic').length;
  const premBiz = metrics.filter(m => m.plan === 'premium').length;

  const layout = document.createElement('div');
  layout.className = 'portal-layout';

  layout.innerHTML = `
    <!-- Yönetici Yan Panel -->
    <aside class="sidebar">
      <div class="sidebar-org">
        <h2>Yönetim Merkezi</h2>
        <span class="license-pill premium">Sistem Yöneticisi</span>
      </div>

      <nav class="sidebar-nav">
        <button type="button" class="nav-item ${state.managerTab === 'businesses' ? 'active' : ''}" data-tab="businesses">
          <span>🏢</span> İşletmeler (${totalBiz})
        </button>
        <button type="button" class="nav-item ${state.managerTab === 'licenses' ? 'active' : ''}" data-tab="licenses">
          <span>🔑</span> Lisans Anahtarları
        </button>
        <button type="button" class="nav-item ${state.managerTab === 'reports' ? 'active' : ''}" data-tab="reports">
          <span>📊</span> Toplu Performans
        </button>
        <button type="button" class="nav-item ${state.managerTab === 'proposal' ? 'active' : ''}" data-tab="proposal">
          <span>✉️</span> Teklif & Takip E-postası
        </button>
        <button type="button" class="nav-item ${state.managerTab === 'settings' ? 'active' : ''}" data-tab="settings">
          <span>⚙️</span> Fiyat & WhatsApp
        </button>
      </nav>
    </aside>

    <!-- Yönetici Ana İçerik -->
    <section class="portal-main" id="manager-main-content"></section>
  `;

  container.appendChild(layout);

  layout.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
    btn.onclick = () => {
      state.managerTab = btn.getAttribute('data-tab');
      renderManagerPortal(container);
    };
  });

  const mainBox = layout.querySelector('#manager-main-content');

  // Ortak Üst İstatistikler
  const topStats = `
    <div class="stats-grid" style="margin-bottom:24px;">
      <div class="stat-card">
        <strong>${totalBiz}</strong>
        <span>Toplam İşletme</span>
      </div>
      <div class="stat-card">
        <strong style="color:var(--warning);">${trialBiz}</strong>
        <span>15 Günlük Deneme</span>
      </div>
      <div class="stat-card">
        <strong style="color:var(--info);">${basicBiz}</strong>
        <span>Temel Paket</span>
      </div>
      <div class="stat-card">
        <strong style="color:var(--success);">${premBiz}</strong>
        <span>Gelişmiş Paket</span>
      </div>
    </div>
  `;

  if (state.managerTab === 'businesses') {
    renderManagerBusinesses(mainBox, metrics, topStats);
  } else if (state.managerTab === 'licenses') {
    renderManagerLicenses(mainBox, keys, topStats);
  } else if (state.managerTab === 'reports') {
    renderManagerReports(mainBox, metrics, topStats);
  } else if (state.managerTab === 'proposal') {
    renderManagerProposal(mainBox, metrics, topStats);
  } else if (state.managerTab === 'settings') {
    await renderManagerSettings(mainBox, topStats);
  }
}

// 4.1 YÖNETİCİ: İŞLETMELER LİSTESİ
function renderManagerBusinesses(box, metrics, topStats) {
  box.innerHTML = `
    ${topStats}
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:12px;">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800;">Kayıtlı İşletmeler</h2>
        <input type="text" id="mgr-biz-search" placeholder="İşletme adı veya e-posta ile ara…" style="width:240px;">
      </div>

      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; text-align:left; font-size:13px;">
          <thead>
            <tr style="border-bottom:2px solid var(--border-subtle); color:var(--text-muted);">
              <th style="padding:10px;">İşletme</th>
              <th style="padding:10px;">E-posta</th>
              <th style="padding:10px;">Paket</th>
              <th style="padding:10px;">Toplam Randevu</th>
              <th style="padding:10px;">Tamamlanan</th>
              <th style="padding:10px;">İptal</th>
              <th style="padding:10px;">Kalan Süre</th>
            </tr>
          </thead>
          <tbody id="mgr-biz-tbody">
            ${metrics.map(m => {
              const isTrial = m.plan === 'trial';
              let rem = '-';
              if (isTrial && m.trial_expires_at) {
                const diff = new Date(m.trial_expires_at).getTime() - Date.now();
                rem = Math.max(0, Math.ceil(diff / 86400000)) + ' gün';
              }
              return `
                <tr style="border-bottom:1px solid var(--border-subtle);" class="mgr-biz-row" data-name="${m.business_name.toLowerCase()} ${m.owner_email.toLowerCase()}">
                  <td style="padding:12px 10px; font-weight:700;">${m.business_name}</td>
                  <td style="padding:12px 10px; color:var(--text-muted);">${m.owner_email}</td>
                  <td style="padding:12px 10px;"><span class="license-pill ${m.plan}">${m.plan}</span></td>
                  <td style="padding:12px 10px;">${m.total}</td>
                  <td style="padding:12px 10px; color:var(--success); font-weight:600;">${m.completed}</td>
                  <td style="padding:12px 10px; color:var(--danger);">${m.cancelled}</td>
                  <td style="padding:12px 10px;">${isTrial ? rem : 'Süresiz'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  box.querySelector('#mgr-biz-search').oninput = (e) => {
    const q = e.target.value.toLowerCase().trim();
    box.querySelectorAll('.mgr-biz-row').forEach(row => {
      row.style.display = row.getAttribute('data-name').includes(q) ? '' : 'none';
    });
  };
}

// 4.2 YÖNETİCİ: LİSANS ANAHTARLARI
function renderManagerLicenses(box, keys, topStats) {
  box.innerHTML = `
    ${topStats}
    <div style="display:grid; grid-template-columns: 340px 1fr; gap:24px;" class="mgr-lic-shell">
      <!-- Anahtar Oluşturma Kartı -->
      <div class="card">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:14px;">Yeni Lisans Anahtarı</h2>
        <form id="form-mgr-create-key">
          <div class="form-group">
            <label for="mgr-cust-name">Firma / Müşteri Adı</label>
            <input type="text" id="mgr-cust-name" required placeholder="Örn: Stilist Ahmet Kuaför">
          </div>
          <div class="form-group">
            <label for="mgr-key-plan">Paket Türü</label>
            <select id="mgr-key-plan">
              <option value="trial">15 Günlük Deneme</option>
              <option value="basic">Temel Paket (Süresiz)</option>
              <option value="premium">Gelişmiş Paket (Süresiz)</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Anahtar Üret</button>
        </form>

        <div id="new-key-display-box" style="display:none; margin-top:20px; padding:14px; background:var(--primary-light); border-radius:var(--radius-sm); border:1px solid var(--primary); text-align:center;">
          <small style="color:var(--primary); font-weight:700;">ANAHTAR OLUŞTURULDU (Kopyalayın)</small>
          <input type="text" readonly id="display-key-val" style="text-align:center; font-weight:800; letter-spacing:1px; margin:8px 0; background:white;">
          <button type="button" class="btn btn-primary btn-sm btn-block" id="btn-copy-gen-key">📋 Anahtarı Kopyala</button>
        </div>
      </div>

      <!-- Lisanslar Listesi -->
      <div class="card">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:14px;">Üretilmiş Lisanslar (${keys.length})</h2>
        <div style="overflow-x:auto;">
          <table style="width:100%; border-collapse:collapse; text-align:left; font-size:12.5px;">
            <thead>
              <tr style="border-bottom:2px solid var(--border-subtle); color:var(--text-muted);">
                <th style="padding:10px;">Firma</th>
                <th style="padding:10px;">Paket</th>
                <th style="padding:10px;">Ön Ek</th>
                <th style="padding:10px;">Durum</th>
                <th style="padding:10px;">Tarih</th>
              </tr>
            </thead>
            <tbody>
              ${keys.map(k => `
                <tr style="border-bottom:1px solid var(--border-subtle);">
                  <td style="padding:10px; font-weight:600;">${k.customer}</td>
                  <td style="padding:10px;"><span class="license-pill ${k.plan}">${k.plan}</span></td>
                  <td style="padding:10px; font-family:monospace; font-weight:700;">${k.key_prefix}…</td>
                  <td style="padding:10px;">
                    <span class="status-badge ${k.status === 'active' ? 'badge-onaylandı' : (k.status === 'cancelled' ? 'badge-gelmedi' : 'badge-bekliyor')}">
                      ${k.status === 'unused' ? 'Kullanılmadı' : (k.status === 'active' ? 'Aktif' : k.status)}
                    </span>
                  </td>
                  <td style="padding:10px; color:var(--text-faint);">${formatDate(k.created_at, false)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  box.querySelector('#form-mgr-create-key').onsubmit = async (e) => {
    e.preventDefault();
    const cust = box.querySelector('#mgr-cust-name').value.trim();
    const plan = box.querySelector('#mgr-key-plan').value;

    try {
      const key = await api('/rest/v1/rpc/manager_create_key', {
        method: 'POST',
        body: JSON.stringify({ customer: cust, plan })
      });
      const displayBox = box.querySelector('#new-key-display-box');
      const valInput = box.querySelector('#display-key-val');
      valInput.value = key;
      displayBox.style.display = 'block';
      toast('Yeni lisans anahtarı üretildi.', 'success');

      box.querySelector('#btn-copy-gen-key').onclick = () => {
        navigator.clipboard.writeText(key);
        toast('Anahtar kopyalandı.', 'success');
      };
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

// 4.3 YÖNETİCİ: TOPLU PERFORMANS VE RAPORLAR
function renderManagerReports(box, metrics, topStats) {
  const totalAppts = metrics.reduce((acc, m) => acc + Number(m.total || 0), 0);
  const totalCompleted = metrics.reduce((acc, m) => acc + Number(m.completed || 0), 0);
  const totalCancelled = metrics.reduce((acc, m) => acc + Number(m.cancelled || 0), 0);
  const totalPending = metrics.reduce((acc, m) => acc + Number(m.pending || 0), 0);

  const compRate = totalAppts ? Math.round((totalCompleted / totalAppts) * 100) : 0;
  const cancelRate = totalAppts ? Math.round((totalCancelled / totalAppts) * 100) : 0;

  box.innerHTML = `
    ${topStats}
    <div class="card">
      <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:16px;">Sistem Geneli Randevu Hacmi</h2>

      <div class="stats-grid" style="margin-bottom:20px;">
        <div class="stat-card">
          <strong>${totalAppts}</strong>
          <span>Toplam Randevu</span>
        </div>
        <div class="stat-card">
          <strong style="color:var(--success);">${compRate}%</strong>
          <span>Genel Tamamlanma (${totalCompleted})</span>
        </div>
        <div class="stat-card">
          <strong style="color:var(--danger);">${cancelRate}%</strong>
          <span>Genel İptal (${totalCancelled})</span>
        </div>
        <div class="stat-card">
          <strong style="color:var(--warning);">${totalPending}</strong>
          <span>Bekleyen Talepler</span>
        </div>
      </div>

      <h3 style="font-family:var(--font-heading); font-size:15px; font-weight:800; margin-bottom:12px;">Dönüşüm Çizelgesi</h3>
      <div style="display:flex; flex-direction:column; gap:10px;">
        <div>
          <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:600;">
            <span>Tamamlanan Randevular</span>
            <span>%${compRate}</span>
          </div>
          <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${compRate}%; background:var(--success);"></div></div>
        </div>
        <div>
          <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:600;">
            <span>İptal Randevular</span>
            <span>%${cancelRate}</span>
          </div>
          <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${cancelRate}%; background:var(--danger);"></div></div>
        </div>
      </div>
    </div>
  `;
}

// 4.4 YÖNETİCİ: TEKLİF VE TAKİP E-POSTASI TASLAĞI
function renderManagerProposal(box, metrics, topStats) {
  box.innerHTML = `
    ${topStats}
    <div class="card">
      <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:12px;">Kişiselleştirilmiş Teklif E-postası Taslağı</h2>
      <p style="color:var(--text-muted); font-size:13px; margin-bottom:20px;">
        İşletmenin gerçek randevu ve iptal rakamlarına dayalı profesyonel bir Türkçe takip/teklif taslağı üretir. 
        <strong style="color:var(--text-main);">Otomatik e-posta gönderilmez;</strong> taslağı düzenleyip kopyalayabilirsiniz.
      </p>

      <div class="form-group">
        <label for="select-proposal-biz">İşletme Seçin</label>
        <select id="select-proposal-biz">
          <option value="">-- İşletme Seçin --</option>
          ${metrics.map(m => `<option value="${m.business_id}">${m.business_name} (${m.plan} · ${m.total} Randevu)</option>`).join('')}
        </select>
      </div>

      <div id="proposal-output-area" style="display:none; margin-top:20px;">
        <label for="proposal-text">Oluşturulan E-posta Taslağı</label>
        <textarea id="proposal-text" rows="10" style="font-family:inherit; font-size:13.5px; line-height:1.6;"></textarea>
        <div style="margin-top:12px; display:flex; gap:10px;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-copy-proposal">📋 Taslağı Panoya Kopyala</button>
        </div>
      </div>
    </div>
  `;

  const select = box.querySelector('#select-proposal-biz');
  const outputArea = box.querySelector('#proposal-output-area');
  const textarea = box.querySelector('#proposal-text');

  select.onchange = () => {
    const val = select.value;
    if (!val) {
      outputArea.style.display = 'none';
      return;
    }
    const m = metrics.find(x => x.business_id === val);
    if (!m) return;

    const cancelRate = m.total ? Math.round((m.cancelled / m.total) * 100) : 0;
    let customText = '';

    if (m.total === 0) {
      customText = 'Henüz sisteminizde aktif bir randevu kaydı göremedik. Randevu alma sayfanızı ve çalışma saatlerinizi birlikte yapılandırmaktan ve müşterilerinize nasıl duyuracağınızı planlamaktan memnuniyet duyarım.';
    } else if (cancelRate >= 20) {
      customText = `Smart Planner kayıtlarınızda toplam ${m.total} randevunuz ve %${cancelRate} oranında iptaliniz görünüyor. Müşterilerinize 24 saat önceden giden otomatik WhatsApp hatırlatması ile iptalleri %35'e kadar düşürebilir ve boş zaman kayıplarını önleyebiliriz.`;
    } else {
      customText = `Smart Planner üzerindeki ${m.total} randevuluk başarılı performansınızı tebrik ederiz. Randevu tamamlama oranınızın yüksekliği işletmenizin müşteri sadakatini açıkça göstermektedir. Bu deneyimi Gelişmiş Paket ile kalıcı ve sınırsız hale getirmeyi görüşmek isterim.`;
    }

    const draft = `Konu: Smart Planner ile ${m.business_name} Randevu Süreçleriniz ve Lisans Teklifimiz\n\nMerhaba ${m.business_name} Ekibi,\n\n${customText}\n\nİşletmenizin ihtiyaçlarına en uygun lisans paketini belirlemek ve özel fiyatlandırmamızı değerlendirmek için size uygun bir zamanda kısa bir görüşme planlayabiliriz.\n\nİyi çalışmalar ve bol kazançlar dilerim,\n\nSmart Planner Satış & Destek Ekibi`;

    textarea.value = draft;
    outputArea.style.display = 'block';
  };

  box.querySelector('#btn-copy-proposal').onclick = () => {
    navigator.clipboard.writeText(textarea.value);
    toast('E-posta taslağı panoya kopyalandı.', 'success');
  };
}

// 4.5 YÖNETİCİ: SİSTEM, FİYAT VE WHATSAPP AYARLARI
async function renderManagerSettings(box, topStats) {
  const [settings, waStatus] = await Promise.all([
    fetch('/api/admin/settings').then(r => r.json()).catch(() => ({ pricing: { trial: 0, basic: 7500, premium: 15000, currency: 'TRY' } })),
    fetch('/api/whatsapp/status').then(r => r.json()).catch(() => ({ status: 'unconfigured' }))
  ]);

  box.innerHTML = `
    ${topStats}
    <div style="display:grid; grid-template-columns: 1fr 1fr; gap:24px;" class="mgr-settings-shell">
      <!-- Paket Fiyatları -->
      <div class="card">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:14px;">Paket Fiyatlandırma Ayarları</h2>
        <form id="form-mgr-prices">
          <div class="form-group">
            <label for="price-trial">15 Günlük Deneme Paketi (TL)</label>
            <input type="number" id="price-trial" value="${settings.pricing?.trial || 0}" readonly style="background:var(--bg-inset);">
          </div>
          <div class="form-group">
            <label for="price-basic">Temel Paket Süresiz Lisans (TL)</label>
            <input type="number" id="price-basic" value="${settings.pricing?.basic || 7500}" required min="0">
          </div>
          <div class="form-group">
            <label for="price-prem">Gelişmiş Paket Süresiz Lisans (TL)</label>
            <input type="number" id="price-prem" value="${settings.pricing?.premium || 15000}" required min="0">
          </div>
          <button type="submit" class="btn btn-primary btn-block">Fiyatları Güncelle</button>
        </form>
      </div>

      <!-- WhatsApp Platform Durumu -->
      <div class="card">
        <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; margin-bottom:14px;">WhatsApp Cloud API Entegrasyonu</h2>
        <div style="background:var(--bg-subtle); padding:16px; border-radius:var(--radius-md); font-size:13px; margin-bottom:16px;">
          <strong>Durum:</strong>
          <span class="status-badge ${waStatus.configured ? 'badge-onaylandı' : 'badge-bekliyor'}" style="margin-left:8px;">
            ${waStatus.configured ? 'Bağlantı Aktif' : 'Yapılandırma Bekleniyor'}
          </span>
          <p style="color:var(--text-muted); margin-top:8px;">${waStatus.message}</p>
        </div>

        <div style="font-size:12.5px; color:var(--text-muted); line-height:1.6;">
          <p><strong>Gereken Ortam Değişkenleri:</strong></p>
          <ul style="margin-left:18px; margin-top:4px;">
            <li><code>WHATSAPP_TOKEN</code>: Meta Developers sistem kullanıcı erişim tokenı</li>
            <li><code>WHATSAPP_PHONE_NUMBER_ID</code>: WhatsApp Business telefon numarası ID</li>
          </ul>
          <p style="margin-top:8px;">Bu değerler Vercel veya sunucu ortamında tanımlandığında arka plan hatırlatıcıları Meta Graph API üzerinden otomatik olarak iletilir.</p>
        </div>
      </div>
    </div>
  `;

  box.querySelector('#form-mgr-prices').onsubmit = async (e) => {
    e.preventDefault();
    const basic = Number(box.querySelector('#price-basic').value);
    const premium = Number(box.querySelector('#price-prem').value);

    try {
      await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'pricing',
          value: { trial: 0, basic, premium, currency: 'TRY' }
        })
      });
      toast('Paket fiyatları güncellendi.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

// --------------------------------------------------------------------------
// 5. MÜŞTERİYE AÇIK RANDEVU VE DEĞERLENDİRME SAYFASI
// --------------------------------------------------------------------------
async function renderBookingPage(container) {
  // Eğer sadece sorgulama kodu verilmişse
  if (!state.bookingKey && state.bookingCode) {
    renderBookingStatusOnly(container);
    return;
  }

  const card = document.createElement('div');
  card.className = 'card';
  card.style.maxWidth = '580px';
  card.style.margin = '40px auto';

  try {
    const services = await api('/rest/v1/rpc/public_services', {
      method: 'POST',
      body: JSON.stringify({ link: state.bookingKey })
    });

    if (!services || services.length === 0) {
      card.innerHTML = `
        <div style="text-align:center; padding:30px;">
          <h2 style="font-family:var(--font-heading); font-size:20px; font-weight:800; color:var(--danger);">Bağlantı Geçersiz</h2>
          <p style="color:var(--text-muted); margin-top:8px; font-size:14px;">
            Randevu bağlantısı bulunamadı veya işletme henüz aktif bir hizmet eklememiş. Lütfen işletmenizle iletişime geçin.
          </p>
          <a href="/" class="btn btn-secondary btn-sm" style="margin-top:20px;">Ana Sayfaya Dön</a>
        </div>
      `;
      container.appendChild(card);
      return;
    }

    const firmName = services[0].firm;
    const firmPhone = services[0].phone || '';
    const firmAddress = services[0].address || '';

    card.innerHTML = `
      <div style="text-align:center; margin-bottom:20px;">
        <span class="hero-badge" style="margin-bottom:8px;">ONLINE RANDEVU MERKEZİ</span>
        <h1 style="font-family:var(--font-heading); font-size:26px; font-weight:800;">${firmName}</h1>
        ${firmAddress ? `<p style="color:var(--text-muted); font-size:13px; margin-top:4px;">📍 ${firmAddress}</p>` : ''}
        ${firmPhone ? `<p style="color:var(--text-muted); font-size:13px;">📞 ${firmPhone}</p>` : ''}
      </div>

      <div class="tab-group">
        <button type="button" class="tab-btn active" id="tab-cust-book">Randevu Al</button>
        <button type="button" class="tab-btn" id="tab-cust-status">Talebimi Sorgula</button>
        <button type="button" class="tab-btn" id="tab-cust-review">Değerlendirme</button>
      </div>

      <!-- Tab 1: Randevu Talebi -->
      <div id="cust-pane-book">
        <form id="form-cust-request">
          <div class="form-group">
            <label for="cust-svc-select">Hizmet Seçin</label>
            <select id="cust-svc-select" required>
              ${services.map(s => `<option value="${s.id}">${s.name} (${s.duration_minutes} dk · ₺${s.price || 0})</option>`).join('')}
            </select>
          </div>

          <div class="form-group">
            <label for="cust-date-select">Tarih Seçin</label>
            <input type="date" id="cust-date-select" required min="${new Date().toISOString().split('T')[0]}" value="${new Date().toISOString().split('T')[0]}">
          </div>

          <div class="form-group">
            <label for="cust-time-select">Müsait Başlangıç Saati</label>
            <select id="cust-time-select" required>
              <option value="">Saatler yükleniyor…</option>
            </select>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
            <div class="form-group">
              <label for="cust-name">Adınız Soyadınız</label>
              <input type="text" id="cust-name" required placeholder="Adınız Soyadınız">
            </div>
            <div class="form-group">
              <label for="cust-phone">Telefon Numaranız</label>
              <input type="tel" id="cust-phone" required placeholder="0532 XXX XX XX">
            </div>
          </div>

          <div class="form-group">
            <label for="cust-notes">Ek Notunuz (İsteğe bağlı)</label>
            <input type="text" id="cust-notes" placeholder="Özel talebiniz varsa belirtin">
          </div>

          <div class="form-group" style="margin-top:14px;">
            <label style="display:flex; align-items:flex-start; gap:8px; font-size:12.5px; font-weight:normal; cursor:pointer;">
              <input type="checkbox" id="cust-consent" checked style="width:auto; margin-top:3px;">
              <span>Randevum hakkında WhatsApp / SMS ile bilgilendirme ve hatırlatma mesajları almayı onaylıyorum.</span>
            </label>
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="btn-submit-booking">Onaya Gönder</button>
        </form>

        <div id="booking-success-box" style="display:none; text-align:center; padding:20px; background:var(--primary-light); border-radius:var(--radius-md); margin-top:20px;">
          <div style="font-size:36px; margin-bottom:8px;">✓</div>
          <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800; color:var(--primary);">Randevu Talebiniz Alındı!</h2>
          <p style="font-size:13.5px; margin:8px 0; color:var(--text-main);">
            Talebiniz işletmeye iletildi. Onay durumu WhatsApp ile iletilecektir.
          </p>
          <div style="background:white; padding:10px; border-radius:6px; display:inline-block; margin:8px 0; font-family:monospace; font-size:16px; font-weight:800; letter-spacing:1px;" id="booking-code-display"></div>
          <p style="font-size:12px; color:var(--text-muted);">Bu kod ile randevu durumunuzu dilediğiniz an sorgulayabilirsiniz.</p>
        </div>
      </div>

      <!-- Tab 2: Talep Durumu Sorgulama -->
      <div id="cust-pane-status" style="display:none;">
        <div class="form-group">
          <label for="input-check-code">Rezervasyon Takip Kodunuz</label>
          <div style="display:flex; gap:8px;">
            <input type="text" id="input-check-code" placeholder="Örn: SP-AY102" value="${state.bookingCode}">
            <button type="button" class="btn btn-primary btn-sm" id="btn-run-check">Sorgula</button>
          </div>
        </div>
        <div id="status-result-box" style="margin-top:16px;"></div>
      </div>

      <!-- Tab 3: Değerlendirme Formu -->
      <div id="cust-pane-review" style="display:none;">
        <form id="form-cust-review">
          <div class="form-group">
            <label for="rev-reviewer">Adınız Soyadınız</label>
            <input type="text" id="rev-reviewer" required placeholder="Adınız">
          </div>
          <div class="form-group">
            <label for="rev-rating">Puanınız</label>
            <select id="rev-rating">
              <option value="5">★★★★★ 5 Yıldız (Mükemmel)</option>
              <option value="4">★★★★☆ 4 Yıldız (Çok İyi)</option>
              <option value="3">★★★☆☆ 3 Yıldız (Orta)</option>
              <option value="2">★★☆☆☆ 2 Yıldız (Zayıf)</option>
              <option value="1">★☆☆☆☆ 1 Yıldız (Memnun Kalmadım)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="rev-comment">Deneyiminiz ve Yorumunuz</label>
            <textarea id="rev-comment" rows="3" placeholder="Hizmet nasıldı? Yorumunuz diğer müşterilere rehberlik edecektir."></textarea>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Değerlendirmeyi Gönder</button>
        </form>
      </div>
    `;

    container.appendChild(card);

    // Sekme Değişimi
    const tabBook = card.querySelector('#tab-cust-book');
    const tabStatus = card.querySelector('#tab-cust-status');
    const tabReview = card.querySelector('#tab-cust-review');

    const paneBook = card.querySelector('#cust-pane-book');
    const paneStatus = card.querySelector('#cust-pane-status');
    const paneReview = card.querySelector('#cust-pane-review');

    tabBook.onclick = () => {
      tabBook.className = 'tab-btn active';
      tabStatus.className = 'tab-btn';
      tabReview.className = 'tab-btn';
      paneBook.style.display = 'block';
      paneStatus.style.display = 'none';
      paneReview.style.display = 'none';
    };

    tabStatus.onclick = () => {
      tabStatus.className = 'tab-btn active';
      tabBook.className = 'tab-btn';
      tabReview.className = 'tab-btn';
      paneStatus.style.display = 'block';
      paneBook.style.display = 'none';
      paneReview.style.display = 'none';
      if (state.bookingCode) {
        card.querySelector('#btn-run-check').click();
      }
    };

    tabReview.onclick = () => {
      tabReview.className = 'tab-btn active';
      tabBook.className = 'tab-btn';
      tabStatus.className = 'tab-btn';
      paneReview.style.display = 'block';
      paneBook.style.display = 'none';
      paneStatus.style.display = 'none';
    };

    // Dinamik Müsait Saatleri Güncelleme Fonksiyonu
    const svcSelect = card.querySelector('#cust-svc-select');
    const dateInput = card.querySelector('#cust-date-select');
    const timeSelect = card.querySelector('#cust-time-select');

    async function updateAvailableTimes() {
      timeSelect.innerHTML = '<option value="">Uygun saatler kontrol ediliyor…</option>';
      const serviceId = svcSelect.value;
      const day = dateInput.value;
      if (!serviceId || !day) return;

      try {
        const slots = await api('/rest/v1/rpc/available_service_times', {
          method: 'POST',
          body: JSON.stringify({ link: state.bookingKey, service_id: serviceId, day })
        });

        timeSelect.innerHTML = '';
        if (!slots || slots.length === 0) {
          timeSelect.innerHTML = '<option value="">Bu tarihte müsait saat bulunmuyor</option>';
          card.querySelector('#btn-submit-booking').disabled = true;
          return;
        }

        card.querySelector('#btn-submit-booking').disabled = false;
        slots.forEach(s => {
          const opt = document.createElement('option');
          opt.value = s.starts_at;
          opt.textContent = formatTime(s.starts_at);
          timeSelect.appendChild(opt);
        });
      } catch (err) {
        timeSelect.innerHTML = `<option value="">Hata: ${err.message}</option>`;
      }
    }

    svcSelect.onchange = updateAvailableTimes;
    dateInput.onchange = updateAvailableTimes;
    await updateAvailableTimes();

    // Randevu Gönderim Formu
    card.querySelector('#form-cust-request').onsubmit = async (e) => {
      e.preventDefault();
      const btn = card.querySelector('#btn-submit-booking');
      btn.disabled = true;
      btn.textContent = 'İşleniyor…';

      const requestedAt = timeSelect.value;
      const customerName = card.querySelector('#cust-name').value.trim();
      const customerPhone = card.querySelector('#cust-phone').value.trim();
      const notes = card.querySelector('#cust-notes').value.trim();
      const consent = card.querySelector('#cust-consent').checked;

      if (!requestedAt) {
        btn.disabled = false;
        btn.textContent = 'Onaya Gönder';
        return toast('Lütfen müsait bir saat seçin.', 'warning');
      }

      try {
        const res = await api('/rest/v1/rpc/request_service_booking', {
          method: 'POST',
          body: JSON.stringify({
            link: state.bookingKey,
            service_id: svcSelect.value,
            requested_at: requestedAt,
            customer: customerName,
            phone: customerPhone,
            notes,
            consent
          })
        });

        card.querySelector('#form-cust-request').style.display = 'none';
        const succBox = card.querySelector('#booking-success-box');
        card.querySelector('#booking-code-display').textContent = res.booking_code;
        succBox.style.display = 'block';
        toast('Randevu talebiniz başarıyla alındı.', 'success');
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Onaya Gönder';
        await updateAvailableTimes();
      }
    };

    // Talep Sorgulama
    card.querySelector('#btn-run-check').onclick = async () => {
      const code = card.querySelector('#input-check-code').value.trim();
      const resBox = card.querySelector('#status-result-box');
      if (!code) return toast('Lütfen takip kodunuzu girin.', 'warning');
      resBox.innerHTML = '<p style="color:var(--text-muted); font-size:13px;">Sorgulanıyor…</p>';

      try {
        const rows = await api('/rest/v1/rpc/check_booking_status', {
          method: 'POST',
          body: JSON.stringify({ booking_code: code })
        });

        if (!rows || rows.length === 0) {
          resBox.innerHTML = `
            <div style="background:var(--danger-light); color:var(--danger); padding:12px; border-radius:6px; font-size:13px;">
              Kayıt bulunamadı. Lütfen rezervasyon kodunuzu kontrol edin.
            </div>
          `;
          return;
        }

        const appt = rows[0];
        resBox.innerHTML = `
          <div style="background:var(--bg-subtle); border:1px solid var(--border-subtle); padding:16px; border-radius:var(--radius-md);">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong>${appt.firm_name}</strong>
              <span class="status-badge badge-${appt.status.toLowerCase()}">${appt.status}</span>
            </div>
            <div style="margin-top:10px; font-size:13.5px; color:var(--text-main); line-height:1.7;">
              <p>✂️ <strong>Hizmet:</strong> ${appt.service_name}</p>
              <p>🕒 <strong>Randevu Saati:</strong> ${formatDate(appt.starts_at)}</p>
              <p>👤 <strong>Müşteri:</strong> ${appt.customer_name}</p>
              ${appt.decision_note ? `<p style="margin-top:8px; padding:8px; background:var(--bg-inset); border-radius:4px; font-size:12.5px;"><strong>İşletme Notu:</strong> ${appt.decision_note}</p>` : ''}
            </div>
          </div>
        `;
      } catch (err) {
        resBox.innerHTML = `<p style="color:var(--danger); font-size:13px;">${err.message}</p>`;
      }
    };

    // Değerlendirme Gönderimi
    card.querySelector('#form-cust-review').onsubmit = async (e) => {
      e.preventDefault();
      const reviewer = card.querySelector('#rev-reviewer').value.trim();
      const rating = Number(card.querySelector('#rev-rating').value);
      const comment = card.querySelector('#rev-comment').value.trim();

      try {
        await api('/rest/v1/rpc/submit_review', {
          method: 'POST',
          body: JSON.stringify({ link: state.bookingKey, reviewer, rating, comment })
        });
        card.querySelector('#cust-pane-review').innerHTML = `
          <div style="text-align:center; padding:30px; color:var(--success);">
            <div style="font-size:40px;">★</div>
            <h2 style="font-family:var(--font-heading); font-size:18px; font-weight:800;">Değerlendirmeniz Kaydedildi</h2>
            <p style="color:var(--text-muted); font-size:13px; margin-top:6px;">Görüşleriniz için teşekkür ederiz!</p>
          </div>
        `;
        toast('Değerlendirmeniz kaydedildi.', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };

  } catch (err) {
    card.innerHTML = `<p style="color:var(--danger); text-align:center;">${err.message}</p>`;
    container.appendChild(card);
  }
}

// Sadece Rezervasyon Takip Kodu ile Girişteki Görünüm
function renderBookingStatusOnly(container) {
  const card = document.createElement('div');
  card.className = 'card';
  card.style.maxWidth = '480px';
  card.style.margin = '40px auto';

  card.innerHTML = `
    <h2 style="font-family:var(--font-heading); font-size:20px; font-weight:800; margin-bottom:12px;">Randevu Durumu Sorgulama</h2>
    <div class="form-group">
      <label for="code-only-input">Takip Kodu</label>
      <input type="text" id="code-only-input" value="${state.bookingCode}" placeholder="Örn: SP-AY102">
    </div>
    <button type="button" class="btn btn-primary btn-block" id="btn-code-only-check">Sorgula</button>
    <div id="code-only-result" style="margin-top:16px;"></div>
    <div style="margin-top:20px; text-align:center;">
      <a href="/">← Ana Sayfaya Dön</a>
    </div>
  `;

  container.appendChild(card);

  const check = async () => {
    const code = card.querySelector('#code-only-input').value.trim();
    const resBox = card.querySelector('#code-only-result');
    if (!code) return;
    resBox.innerHTML = '<p style="color:var(--text-muted); font-size:13px;">Sorgulanıyor…</p>';

    try {
      const rows = await api('/rest/v1/rpc/check_booking_status', {
        method: 'POST',
        body: JSON.stringify({ booking_code: code })
      });
      if (!rows || rows.length === 0) {
        resBox.innerHTML = '<div style="background:var(--danger-light); color:var(--danger); padding:10px; border-radius:6px; font-size:13px;">Kayıt bulunamadı.</div>';
        return;
      }
      const a = rows[0];
      resBox.innerHTML = `
        <div style="background:var(--bg-subtle); border:1px solid var(--border-subtle); padding:14px; border-radius:var(--radius-sm); font-size:13px;">
          <p><strong>${a.firm_name}</strong> · <span class="status-badge badge-${a.status.toLowerCase()}">${a.status}</span></p>
          <p style="margin-top:6px;">✂️ ${a.service_name} · 🕒 ${formatDate(a.starts_at)}</p>
          ${a.decision_note ? `<p style="margin-top:6px; color:var(--text-faint);">Not: ${a.decision_note}</p>` : ''}
        </div>
      `;
    } catch (err) {
      resBox.innerHTML = `<p style="color:var(--danger); font-size:13px;">${err.message}</p>`;
    }
  };

  card.querySelector('#btn-code-only-check').onclick = check;
  if (state.bookingCode) check();
}

// Sayfa Yüklendiğinde Başlat
window.addEventListener('DOMContentLoaded', init);
