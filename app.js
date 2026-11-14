// ==========================================================================
// SMART PLANNER - CLIENT APPLICATION MODULE (APPLE HIG EDITION)
// Çok İşletmeli Randevu, Pazar Yeri Keşfi ve Müşteri Otomasyon Sistemi
// ==========================================================================

const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
const SUPABASE_BASE = 'https://lbcjdzqbkyspxhdxghwc.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Wu_0XU4lJmFDfTaVP9Xc9A_siW_ZBO9';

const apiBase = isLocal ? location.origin : SUPABASE_BASE;
const apiKey = isLocal ? 'local-key' : SUPABASE_ANON_KEY;

// Global Uygulama Durumu
const state = {
  token: localStorage.getItem('sp_token') || '',
  user: null,
  role: 'business', // 'business' | 'manager'
  currentOrg: null,
  activeView: 'landing', // 'landing' | 'auth' | 'business' | 'manager' | 'booking' | 'explore'
  authMode: 'signin',
  businessTab: 'overview', // 'overview' | 'calendar' | 'services' | 'profile' | 'customers' | 'reviews' | 'performance' | 'notifications' | 'license'
  managerTab: 'notifications', // 'notifications' | 'businesses' | 'licenses' | 'reports' | 'proposal' | 'settings'
  calendarView: 'month',
  calendarDate: new Date(),
  bookingKey: new URLSearchParams(location.search).get('r') || '',
  bookingCode: new URLSearchParams(location.search).get('code') || '',
  theme: localStorage.getItem('sp_theme') || 'light',
  exploreCategory: 'Tümü',
  exploreQuery: '',
  adminUnreadCount: 0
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

// Apple HIG Vektör İkon Üreteci (SVG)
function svgIcon(name, size = 18, extraClass = '') {
  const s = size;
  const c = extraClass ? ` ${extraClass}` : '';
  const icons = {
    bell: `<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path>`,
    building: `<rect x="4" y="2" width="16" height="20" rx="2"></rect><line x1="9" y1="22" x2="9" y2="18"></line><line x1="15" y1="22" x2="15" y2="18"></line><line x1="9" y1="6" x2="9" y2="6.01"></line><line x1="15" y1="6" x2="15" y2="6.01"></line><line x1="9" y1="10" x2="9" y2="10.01"></line><line x1="15" y1="10" x2="15" y2="10.01"></line><line x1="9" y1="14" x2="9" y2="14.01"></line><line x1="15" y1="14" x2="15" y2="14.01"></line>`,
    key: `<circle cx="7.5" cy="15.5" r="5.5"></circle><path d="m11.4 11.6 8.1-8.1a2.1 2.1 0 0 1 3 3l-8.1 8.1"></path><path d="m15.5 8.5 5 5"></path><path d="m18 11 2.5 2.5"></path>`,
    chart: `<line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line>`,
    mail: `<rect width="20" height="16" x="2" y="4" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>`,
    sliders: `<line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line>`,
    calendar: `<rect width="18" height="18" x="3" y="4" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>`,
    scissors: `<circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><line x1="20" y1="4" x2="8.12" y2="15.88"></line><line x1="14.47" y1="14.48" x2="20" y2="20"></line><line x1="8.12" y1="8.12" x2="12" y2="12"></line>`,
    palette: `<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"></circle><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"></circle><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"></circle><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"></circle><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.563-2.512 5.563-5.563C22 6.5 17.5 2 12 2Z"></path>`,
    users: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>`,
    star: `<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>`,
    search: `<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>`,
    trend: `<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline><polyline points="16 7 22 7 22 13"></polyline>`,
    check: `<polyline points="20 6 9 17 4 12"></polyline>`,
    close: `<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>`,
    copy: `<rect width="14" height="14" x="8" y="8" rx="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>`,
    clock: `<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>`,
    phone: `<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>`,
    mapPin: `<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle>`,
    plus: `<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>`,
    arrowRight: `<line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline>`,
    arrowLeft: `<line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline>`,
    refresh: `<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path><path d="M16 21h5v-5"></path>`,
    eye: `<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle>`,
    qr: `<rect width="5" height="5" x="3" y="3" rx="1"></rect><rect width="5" height="5" x="16" y="3" rx="1"></rect><rect width="5" height="5" x="3" y="16" rx="1"></rect><path d="M21 16h-3a2 2 0 0 0-2 2v3"></path><path d="M21 21v.01"></path><path d="M12 7v3a2 2 0 0 1-2 2H7"></path><path d="M3 12h.01"></path><path d="M12 3h.01"></path><path d="M12 16v.01"></path><path d="M16 12h1"></path><path d="M21 12v.01"></path><path d="M12 21v-1"></path>`,
    lock: `<rect width="18" height="11" x="3" y="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>`,
    user: `<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle>`
  };
  const body = icons[name] || icons.check;
  return `<svg class="icon${c}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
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
// TEMA VE PWA YÖNETİMİ (APPLE AESTHETICS)
// ==========================================================================

function applyTheme(theme) {
  // Eski 'nature' temasını 'light' veya 'titanium'a yönlendir
  if (theme === 'nature') theme = 'titanium';
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('sp_theme', theme);
  const selector = document.getElementById('theme-selector');
  if (selector) selector.value = theme;
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(err => {
      console.warn('Service Worker kaydı kısmi:', err);
    });
  });
}

// ==========================================================================
// BAŞLATMA VE YÖNLENDİRME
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

  // Müşteri Randevu Bağlantısı (?r=...)
  if (state.bookingKey) {
    state.activeView = 'booking';
    render();
    return;
  }

  // E-posta Doğrulama Hash'i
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
        await checkAdminNotificationsCount();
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

async function checkAdminNotificationsCount() {
  try {
    const notifs = await api('/rest/v1/rpc/manager_notifications', { method: 'POST', body: '{}' });
    if (Array.isArray(notifs)) {
      state.adminUnreadCount = notifs.filter(n => !n.is_read).length;
    }
  } catch (e) {}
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
    case 'explore':
      renderExploreDirectory(app);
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
// 1. LANDING VIEW (CALENDLY CLEAN STYLE)
// --------------------------------------------------------------------------
function renderLanding(container) {
  const shell = document.createElement('div');
  shell.className = 'landing-shell';

  shell.innerHTML = `
    <div class="landing-hero">
      <h1>Randevularınızı kolayca planlayın,<br><span>işinizi büyütün.</span></h1>
      <p>Kuaför, güzellik merkezi, klinik, danışmanlık ve servis işletmeleri için sade ve profesyonel randevu takvimi.</p>
    </div>

    <div class="landing-cards">
      <div class="landing-card" id="btn-choice-explore">
        <div class="landing-card-icon" style="background:#eef5ff; color:#0060e6;">${svgIcon('search', 20)}</div>
        <h3>Randevu Al</h3>
        <p>Kayıtlı işletmeleri inceleyin, müsait saatleri görüp anında randevunuzu oluşturun.</p>
        <span class="action-label">İşletmeleri Keşfet ›</span>
      </div>

      <div class="landing-card" id="btn-choice-business">
        <div class="landing-card-icon" style="background:#ecfdf5; color:#10b981;">${svgIcon('building', 20)}</div>
        <h3>İşletme Portalı</h3>
        <p>Randevu takviminizi yönetin, gelen talepleri onaylayın ve müşteri listenizi takip edin.</p>
        <span class="action-label" style="color:#10b981;">İşletme Girişi / Kayıt ›</span>
      </div>

      <div class="landing-card" id="btn-choice-manager">
        <div class="landing-card-icon" style="background:#f1f5f9; color:#475569;">${svgIcon('lock', 20)}</div>
        <h3>Yönetici Girişi</h3>
        <p>Sistem genelini denetleyin, işletme metriklerini ve lisans anahtarlarını kontrol edin.</p>
        <span class="action-label" style="color:#475569;">Yönetici Girişi ›</span>
      </div>
    </div>
  `;

  container.appendChild(shell);

  shell.querySelector('#btn-choice-explore').onclick = () => {
    state.activeView = 'explore';
    render();
  };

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
}

// --------------------------------------------------------------------------
// 2. PAZAR YERİ VE İŞLETMELERİ KEŞFET (EXPLORE DIRECTORY)
// --------------------------------------------------------------------------
async function renderExploreDirectory(container) {
  container.innerHTML = `
    <div class="explore-header">
      <button type="button" class="btn btn-secondary btn-sm" id="btn-back-landing" style="margin-bottom:16px;">${svgIcon('arrowLeft', 14)} Ana Sayfaya Dön</button>
      <h1>İşletmeleri Keşfedin & <span>Randevu Alın</span></h1>
      <p style="color:var(--text-muted); max-width:540px; margin:0 auto 20px;">
        Sistemimizde kayıtlı kuaför, klinik, danışmanlık ve güzellik merkezlerinin vitrin fotoğraflarını, puanlarını ve hizmetlerini inceleyin.
      </p>

      <!-- Arama Çubuğu -->
      <div class="explore-search-bar">
        <span style="color:var(--text-faint); margin-left:10px; display:flex; align-items:center;">${svgIcon('search', 18)}</span>
        <input type="text" id="explore-input" placeholder="İşletme adı, hizmet (örn: Saç Kesimi) veya semt ara…" value="${state.exploreQuery}">
        <button type="button" class="btn btn-primary btn-sm" id="btn-search-explore">Ara</button>
      </div>

      <!-- Kategori Hapları -->
      <div class="explore-categories" id="explore-cats">
        ${['Tümü', 'Güzellik & Saç Tasarım', 'Danışmanlık & Sağlık', 'Klinik & Estetik', 'Oto Servis & Bakım', 'Spor & Diyet'].map(cat => `
          <button type="button" class="category-pill ${state.exploreCategory === cat ? 'active' : ''}" data-cat="${cat}">${cat}</button>
        `).join('')}
      </div>

      <!-- Rezervasyon Kodu ile Hızlı Sorgulama Çubuğu -->
      <div style="max-width:540px; margin:0 auto 30px; background:var(--bg-inset); padding:10px 16px; border-radius:var(--radius-full); display:flex; align-items:center; justify-content:space-between; font-size:13px;">
        <span>Zaten bir randevunuz var mı?</span>
        <div style="display:flex; gap:6px;">
          <input type="text" id="quick-code-input" placeholder="SP-XXXXXX" style="width:120px; padding:4px 10px; font-size:12px; border-radius:var(--radius-full);">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-quick-check">${svgIcon('check', 13)} Sorgula</button>
        </div>
      </div>
    </div>

    <!-- İşletme Kartları Grid -->
    <div class="directory-grid" id="directory-cards-container">
      <div style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-muted);">İşletmeler yükleniyor…</div>
    </div>
  `;

  container.querySelector('#btn-back-landing').onclick = () => {
    state.activeView = 'landing';
    render();
  };

  container.querySelector('#btn-quick-check').onclick = () => {
    const code = container.querySelector('#quick-code-input').value.trim();
    if (!code) return toast('Lütfen rezervasyon takip kodunuzu girin.', 'warning');
    state.bookingCode = code.toUpperCase();
    state.activeView = 'booking';
    render();
  };

  // Kategori Filtreleme
  container.querySelectorAll('.category-pill').forEach(pill => {
    pill.onclick = () => {
      state.exploreCategory = pill.getAttribute('data-cat');
      renderExploreDirectory(container);
    };
  });

  // Arama Tetikleme
  const searchInput = container.querySelector('#explore-input');
  const triggerSearch = () => {
    state.exploreQuery = searchInput.value.trim();
    loadDirectoryBusinesses(container);
  };
  container.querySelector('#btn-search-explore').onclick = triggerSearch;
  searchInput.onkeydown = (e) => { if (e.key === 'Enter') triggerSearch(); };

  await loadDirectoryBusinesses(container);
}

async function loadDirectoryBusinesses(container) {
  const cardsContainer = container.querySelector('#directory-cards-container');
  try {
    const list = await api('/rest/v1/rpc/public_directory', {
      method: 'POST',
      body: JSON.stringify({
        query: state.exploreQuery,
        category: state.exploreCategory
      })
    });

    if (!list || list.length === 0) {
      cardsContainer.innerHTML = `
        <div style="grid-column: 1/-1; text-align:center; padding:60px 20px; background:var(--bg-card); border-radius:var(--radius-lg); border:1px solid var(--border-subtle);">
          <div style="color:var(--text-faint); margin-bottom:12px; display:flex; justify-content:center;">${svgIcon('search', 40)}</div>
          <h2 style="font-family:var(--font-system); font-size:20px; font-weight:800;">Aramanıza Uygun İşletme Bulunamadı</h2>
          <p style="color:var(--text-muted); font-size:13.5px; margin-top:6px;">Farklı bir arama terimi veya kategori seçerek tekrar deneyebilirsiniz.</p>
        </div>
      `;
      return;
    }

    cardsContainer.innerHTML = list.map(org => {
      const cover = org.cover_url || 'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=800&q=80';
      const logo = org.logo_url || 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=240&q=80';

      return `
        <div class="directory-card">
          <div class="directory-cover" style="background-image: url('${cover}');">
            <div class="directory-logo-badge" style="background-image: url('${logo}');"></div>
          </div>
          <div class="directory-body">
            <h3>${org.name}</h3>
            <div class="directory-meta">
              <span>${svgIcon('mapPin', 12)} ${org.district ? `${org.district}, ` : ''}${org.city || 'İstanbul'}</span> · 
              <span class="directory-rating">${svgIcon('star', 12)} ${org.avg_rating} (${org.review_count} Yorum)</span>
            </div>

            <p style="font-size:13px; color:var(--text-muted); line-height:1.5; margin-bottom:12px; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
              ${org.description || 'Profesyonel randevulu hizmet merkezi.'}
            </p>

            <div class="directory-tags">
              ${(org.features || []).slice(0, 3).map(f => `<span class="tag-badge">✓ ${f}</span>`).join('')}
              <span class="tag-badge" style="background:var(--primary-light); color:var(--primary); font-weight:700;">${org.category}</span>
            </div>

            <div class="directory-footer">
              <div>
                <span style="font-size:11px; color:var(--text-faint); display:block;">Başlangıç Fiyatı</span>
                <strong style="font-size:16px; color:var(--text-main); font-family:var(--font-system);">₺${org.min_price || 0}</strong>
              </div>
              <button type="button" class="btn btn-primary btn-sm btn-open-booking" data-link="${org.booking_link}">
                Randevu Al ›
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    cardsContainer.querySelectorAll('.btn-open-booking').forEach(btn => {
      btn.onclick = () => {
        const link = btn.getAttribute('data-link');
        state.bookingKey = link;
        state.activeView = 'booking';
        render();
      };
    });

  } catch (err) {
    cardsContainer.innerHTML = `<p style="color:var(--danger); grid-column:1/-1; text-align:center;">${err.message}</p>`;
  }
}

// --------------------------------------------------------------------------
// 3. AUTH VIEW (GİRİŞ & KAYIT)
// --------------------------------------------------------------------------
function renderAuth(container) {
  const card = document.createElement('div');
  card.className = 'card';
  card.style.maxWidth = '460px';
  card.style.margin = '40px auto';

  const isManager = state.role === 'manager';

  card.innerHTML = `
    <button type="button" class="btn btn-ghost btn-sm" id="btn-auth-back" style="margin-bottom: 20px;">${svgIcon('arrowLeft', 14)} Geri dön</button>
    
    <div style="margin-bottom: 20px;">
      <span class="hero-pill" style="margin-bottom: 8px; ${isManager ? 'background:var(--success-light); color:var(--success); border-color:transparent;' : ''}">
        ${isManager ? 'SİSTEM YÖNETİCİSİ GİRİŞİ' : 'İŞLETME PORTALI'}
      </span>
      <h2 style="font-family: var(--font-heading); font-size: 24px; font-weight: 800; letter-spacing:-0.5px;" id="auth-title">
        ${state.authMode === 'signup' ? '15 Günlük Denemenizi Başlatın' : (state.authMode === 'forgot' ? 'Şifre Sıfırlama' : 'Giriş Yapın')}
      </h2>
      <p style="color: var(--text-muted); font-size: 13.5px; margin-top: 4px;">
        ${isManager ? 'Yönetici alanı yalnızca yetkilendirilmiş sistem yöneticisine açıktır.' : 'Smart Planner ile randevularınızı, müşterilerinizi ve ekibinizi yönetin.'}
      </p>
    </div>

    ${!isManager ? `
      <div class="tab-group" style="width:100%;">
        <button type="button" class="tab-btn ${state.authMode === 'signin' ? 'active' : ''}" id="tab-auth-signin" style="flex:1;">Giriş Yap</button>
        <button type="button" class="tab-btn ${state.authMode === 'signup' ? 'active' : ''}" id="tab-auth-signup" style="flex:1;">Hesap Oluştur</button>
      </div>
    ` : ''}

    <form id="auth-form">
      <div class="form-group">
        <label for="auth-email">E-posta Adresi</label>
        <input type="email" id="auth-email" required autocomplete="email" placeholder="${isManager ? 'yonetici@smartplanner.com' : 'ornek@isletme.com'}">
      </div>

      ${state.authMode !== 'forgot' ? `
        <div class="form-group">
          <label for="auth-pass">Şifre</label>
          <input type="password" id="auth-pass" required autocomplete="${state.authMode === 'signup' ? 'new-password' : 'current-password'}" minlength="6" placeholder="Şifrenizi girin">
        </div>
      ` : ''}

      ${state.authMode === 'signup' ? `
        <div class="form-group">
          <label for="auth-org-name">İşletme Adınız</label>
          <input type="text" id="auth-org-name" required placeholder="Örn: Elit Güzellik Salonu">
        </div>
        <div class="form-group">
          <label for="auth-category">İşletme Sektörü</label>
          <select id="auth-category">
            <option value="Güzellik & Saç Tasarım">Güzellik & Saç Tasarım (Kuaför/Berber)</option>
            <option value="Danışmanlık & Sağlık">Danışmanlık & Terapi Merkezi</option>
            <option value="Klinik & Estetik">Klinik & Medikal Estetik</option>
            <option value="Oto Servis & Bakım">Oto Servis & Ekspertiz</option>
            <option value="Spor & Diyet">Spor Salonu & Diyetisyen</option>
          </select>
        </div>
        <div class="form-group">
          <label for="auth-phone">İletişim Telefonu</label>
          <input type="tel" id="auth-phone" required placeholder="0532 XXX XX XX">
        </div>
      ` : ''}

      <button type="submit" class="btn btn-primary btn-block" id="btn-auth-submit" style="margin-top: 24px;">
        ${state.authMode === 'signup' ? 'Hesabı Oluştur & Başla' : 'Giriş Yap'}
      </button>
    </form>

    <div style="margin-top: 20px; text-align: center; font-size: 13px; color: var(--text-muted);">
      ${state.authMode === 'signin' ? `
        <a href="#" id="link-forgot-pass">Şifremi unuttum</a>
      ` : `
        <a href="#" id="link-back-signin">Zaten hesabınız var mı? Giriş yapın</a>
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
        const category = card.querySelector('#auth-category').value;
        const phone = card.querySelector('#auth-phone').value.trim();

        const signupRes = await api('/auth/v1/signup', {
          method: 'POST',
          body: JSON.stringify({ email, password, orgName })
        });

        if (!signupRes.access_token) {
          toast('E-postanıza doğrulama bağlantısı gönderildi.', 'info');
          state.authMode = 'signin';
          render();
          return;
        }

        state.token = signupRes.access_token;
        state.user = signupRes.user;
        localStorage.setItem('sp_token', state.token);
        localStorage.setItem('sp_user', JSON.stringify(state.user));

        await api('/rest/v1/organizations', {
          method: 'POST',
          body: JSON.stringify({ name: orgName, category, phone, owner_id: state.user.id })
        });

        toast('İşletme hesabınız başarıyla oluşturuldu!', 'success');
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
          await checkAdminNotificationsCount();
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
      btn.textContent = state.authMode === 'signup' ? 'Hesabı Oluştur & Başla' : 'Giriş Yap';
    }
  };
}

// --------------------------------------------------------------------------
// 4. İŞLETME PORTALI (BUSINESS PORTAL)
// --------------------------------------------------------------------------
async function renderBusinessPortal(container) {
  container.innerHTML = '';

  if (!state.currentOrg) {
    await loadCurrentOrg();
  }

  const org = state.currentOrg;
  if (!org) {
    container.innerHTML = `
      <div class="card" style="max-width: 520px; margin: 40px auto; text-align: center;">
        <h2 style="font-family: var(--font-system); font-size: 22px; font-weight: 800;">İşletmenizi Tanımlayın</h2>
        <p style="color: var(--text-muted); margin: 8px 0 20px;">Randevularınızı almaya başlamak için işletme adınızı girin.</p>
        <form id="form-create-first-org">
          <div class="form-group" style="text-align: left;">
            <label for="first-org-name">İşletme Adı</label>
            <input type="text" id="first-org-name" required placeholder="Örn: Stilist Ahmet Kuaför">
          </div>
          <button type="submit" class="btn btn-primary btn-block">İşletmeyi Oluştur ve Başla</button>
        </form>
      </div>
    `;
    container.querySelector('#form-create-first-org').onsubmit = async (e) => {
      e.preventDefault();
      const name = container.querySelector('#first-org-name').value.trim();
      await api('/rest/v1/organizations', {
        method: 'POST',
        body: JSON.stringify({ name, owner_id: state.user.id })
      });
      toast('İşletmeniz oluşturuldu!', 'success');
      await loadCurrentOrg();
      render();
    };
    return;
  }

  const isTrial = org.plan === 'trial';
  let remainingDays = 0;
  if (isTrial && org.trial_expires_at) {
    const diff = new Date(org.trial_expires_at).getTime() - Date.now();
    remainingDays = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  const layout = document.createElement('div');
  layout.className = 'portal-layout';

  layout.innerHTML = `
    <!-- Calendly Style Sidebar -->
    <aside class="sidebar">
      <div class="sidebar-org">
        <div class="sidebar-org-inner">
          <div class="sidebar-org-avatar">${(org.name || 'S').slice(0, 1).toUpperCase()}</div>
          <h2>${org.name}</h2>
        </div>
        <span class="license-pill ${org.plan}">
          ${org.plan === 'trial' ? `${remainingDays} gün` : org.plan}
        </span>
      </div>

      <nav class="sidebar-nav">
        <button type="button" class="nav-item ${state.businessTab === 'overview' ? 'active' : ''}" data-tab="overview">
          ${svgIcon('calendar')} Randevular
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'calendar' ? 'active' : ''}" data-tab="calendar">
          ${svgIcon('clock')} Takvim
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'services' ? 'active' : ''}" data-tab="services">
          ${svgIcon('scissors')} Hizmetler
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'customers' ? 'active' : ''}" data-tab="customers">
          ${svgIcon('users')} Müşteriler
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'profile' ? 'active' : ''}" data-tab="profile">
          ${svgIcon('palette')} Vitrin & Profil
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'reviews' ? 'active' : ''}" data-tab="reviews">
          ${svgIcon('star')} Değerlendirmeler
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'performance' ? 'active' : ''}" data-tab="performance">
          ${svgIcon('trend')} Raporlar
        </button>
        <button type="button" class="nav-item ${state.businessTab === 'notifications' ? 'active' : ''}" data-tab="notifications">
          ${svgIcon('bell')} Bildirimler
        </button>
      </nav>

      <div class="sidebar-footer">
        <button type="button" class="btn btn-pill btn-block btn-sm" id="btn-sidebar-license">
          ${svgIcon('key', 12)} Lisans & Paket
        </button>
      </div>
    </aside>

    <section class="portal-main" id="business-main-content">
      <div style="padding: 40px; text-align: center; color: var(--text-muted);">Yükleniyor…</div>
    </section>
  `;

  container.appendChild(layout);
  const mainBox = layout.querySelector('#business-main-content');

  const licBtn = layout.querySelector('#btn-sidebar-license');
  if (licBtn) {
    licBtn.onclick = () => loadBusinessTab('license');
  }

  async function loadBusinessTab(tabKey) {
    state.businessTab = tabKey;
    layout.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabKey);
    });
    mainBox.innerHTML = '<div style="padding: 40px; text-align: center; color: var(--text-muted);">Yükleniyor…</div>';

    switch (tabKey) {
      case 'overview':
        await renderBusinessOverview(mainBox, org);
        break;
      case 'calendar':
        await renderBusinessCalendar(mainBox, org);
        break;
      case 'services':
        await renderBusinessServices(mainBox, org);
        break;
      case 'profile':
        await renderBusinessProfileEditor(mainBox, org);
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

  layout.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
    btn.onclick = () => {
      const tab = btn.getAttribute('data-tab');
      loadBusinessTab(tab);
    };
  });

  await loadBusinessTab(state.businessTab);
}

// --------------------------------------------------------------------------
// 4.1 İŞLETME: CALENDLY TARZI RANDEVU YÖNETİMİ
// --------------------------------------------------------------------------
async function renderBusinessOverview(box, org) {
  const [appts, customers, reviews, services] = await Promise.all([
    api(`/rest/v1/appointments?organization_id=eq.${org.id}&order=starts_at.desc`),
    api(`/rest/v1/customers?organization_id=eq.${org.id}`),
    api(`/rest/v1/reviews?organization_id=eq.${org.id}`),
    api(`/rest/v1/services?organization_id=eq.${org.id}&order=name`)
  ]);

  const todayStr = new Date().toISOString().split('T')[0];
  const todayAppts = appts.filter(a => a.starts_at.startsWith(todayStr));
  const pendingAppts = appts.filter(a => a.status === 'Bekliyor');
  const confirmedAppts = appts.filter(a => a.status !== 'Bekliyor');

  const bookingUrl = `${location.origin}/?r=${org.booking_link}`;
  const accents = ['accent-pink', 'accent-amber', 'accent-purple', 'accent-emerald', 'accent-blue'];

  box.innerHTML = `
    <!-- Calendly Section Header -->
    <div class="section-header">
      <div class="section-header-title">
        <h1>Randevular</h1>
      </div>
      <div class="section-header-actions">
        <button type="button" class="btn btn-pill" id="btn-copy-booking-link">${svgIcon('copy', 13)} Sayfa Bağlantısı</button>
        <button type="button" class="btn btn-pill" id="btn-show-qr">${svgIcon('qr', 13)} QR Kod</button>
        <button type="button" class="btn btn-dark" id="btn-add-quick-appt">+ Yeni Randevu</button>
      </div>
    </div>

    <!-- Metrikler -->
    <div class="stats-grid">
      <div class="stat-card">
        <strong>${todayAppts.length}</strong>
        <span>Bugünkü Randevular</span>
      </div>
      <div class="stat-card">
        <strong style="color:var(--warning);">${pendingAppts.length}</strong>
        <span>Bekleyen Talep</span>
      </div>
      <div class="stat-card">
        <strong>${customers.length}</strong>
        <span>Kayıtlı Müşteri</span>
      </div>
      <div class="stat-card">
        <strong>${services.length}</strong>
        <span>Tanımlı Hizmet</span>
      </div>
    </div>

    <!-- Sekmeler: Gelen Talepler / Tüm Randevular -->
    <div class="tab-group" style="margin-top:20px;">
      <button type="button" class="tab-btn active" id="tab-sub-pending">Onay Bekleyenler (${pendingAppts.length})</button>
      <button type="button" class="tab-btn" id="tab-sub-confirmed">Tüm Randevular (${confirmedAppts.length})</button>
    </div>

    <div id="sub-pending-list" class="event-cards-list">
      ${pendingAppts.length === 0 ? `
        <div class="card" style="text-align:center; padding:32px; color:var(--text-faint);">
          Onay bekleyen randevu bulunmuyor.
        </div>
      ` : pendingAppts.map((a, i) => {
        const acc = accents[i % accents.length];
        return `
          <div class="event-card">
            <div class="event-card-accent ${acc}"></div>
            <div class="event-card-body">
              <div class="event-card-info">
                <div class="event-card-title">${a.customer_name} — ${a.service_name}</div>
                <div class="event-card-meta">
                  ${formatDate(a.starts_at)} · 📞 ${a.customer_phone}
                  ${a.notes ? ` · <span style="color:var(--text-muted); font-style:italic;">"${a.notes}"</span>` : ''}
                </div>
              </div>
              <div class="event-card-actions">
                <input type="text" placeholder="Karar notu" id="note-${a.id}" style="width:130px; padding:4px 8px; font-size:12px;">
                <button type="button" class="btn btn-primary btn-sm btn-action-approve" data-id="${a.id}">Onayla</button>
                <button type="button" class="btn btn-secondary btn-sm btn-action-reject" data-id="${a.id}">Reddet</button>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <div id="sub-confirmed-list" class="event-cards-list" style="display:none;">
      ${confirmedAppts.length === 0 ? `
        <div class="card" style="text-align:center; padding:32px; color:var(--text-faint);">
          Kayıtlı randevu bulunmuyor.
        </div>
      ` : confirmedAppts.map((a, i) => {
        const acc = accents[(i + 1) % accents.length];
        return `
          <div class="event-card">
            <div class="event-card-accent ${acc}"></div>
            <div class="event-card-body">
              <div class="event-card-info">
                <div class="event-card-title">${a.customer_name} — ${a.service_name}</div>
                <div class="event-card-meta">
                  ${formatDate(a.starts_at)} · <span class="status-badge badge-${a.status.toLowerCase()}">${a.status}</span> · 📞 ${a.customer_phone}
                </div>
              </div>
              <div class="event-card-actions">
                <button type="button" class="btn btn-ghost btn-sm btn-quick-view-appt" data-id="${a.id}">Detay</button>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <!-- QR Kod Modalı -->
    <div id="qr-modal" class="modal-backdrop" style="display:none;">
      <div class="modal-card" style="text-align:center;">
        <div class="modal-header">
          <h2 style="font-size:16px; font-weight:700;">Randevu Sayfası QR Kodu</h2>
          <button type="button" class="modal-close" id="btn-close-qr">${svgIcon('close', 16)}</button>
        </div>
        <div id="qr-render-box" style="margin:16px auto; padding:12px; background:white; border-radius:12px; display:inline-block; border:1px solid var(--border-subtle);"></div>
        <div style="margin-top:12px;">
          <input type="text" readonly value="${bookingUrl}" id="modal-booking-url" style="text-align:center; margin-bottom:10px; font-size:12px;">
          <button type="button" class="btn btn-primary btn-sm btn-block" id="btn-copy-modal-url">${svgIcon('copy', 13)} Bağlantıyı Kopyala</button>
        </div>
      </div>
    </div>
  `;

  // Tab Geçişleri
  const tabPending = box.querySelector('#tab-sub-pending');
  const tabConfirmed = box.querySelector('#tab-sub-confirmed');
  const listPending = box.querySelector('#sub-pending-list');
  const listConfirmed = box.querySelector('#sub-confirmed-list');

  tabPending.onclick = () => {
    tabPending.className = 'tab-btn active';
    tabConfirmed.className = 'tab-btn';
    listPending.style.display = 'flex';
    listConfirmed.style.display = 'none';
  };

  tabConfirmed.onclick = () => {
    tabConfirmed.className = 'tab-btn active';
    tabPending.className = 'tab-btn';
    listPending.style.display = 'none';
    listConfirmed.style.display = 'flex';
  };

  box.querySelector('#btn-add-quick-appt').onclick = () => {
    state.businessTab = 'calendar';
    renderBusinessPortal(box.closest('.container') || document.getElementById('app'));
  };

  box.querySelector('#btn-copy-booking-link').onclick = () => {
    navigator.clipboard.writeText(bookingUrl).then(() => {
      toast('Randevu sayfası bağlantısı kopyalandı.', 'success');
    }).catch(() => toast('Kopyalanamadı.', 'warning'));
  };

  const qrModal = box.querySelector('#qr-modal');
  box.querySelector('#btn-show-qr').onclick = () => {
    qrModal.style.display = 'flex';
    renderQRCode(box.querySelector('#qr-render-box'), bookingUrl);
  };
  box.querySelector('#btn-close-qr').onclick = () => qrModal.style.display = 'none';

  box.querySelector('#btn-copy-modal-url').onclick = () => {
    navigator.clipboard.writeText(bookingUrl);
    toast('Kopyalandı.', 'success');
  };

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
        toast('Randevu reddedildi.', 'info');
        await renderBusinessOverview(box, org);
      } catch (e) {
        toast(e.message, 'error');
        btn.disabled = false;
      }
    };
  });
}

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
        toast('Randevu reddedildi.', 'info');
        await renderBusinessOverview(box, org);
      } catch (e) {
        toast(e.message, 'error');
        btn.disabled = false;
      }
    };
  });
}

function renderQRCode(targetEl, text) {
  const encoded = encodeURIComponent(text);
  targetEl.innerHTML = `
    <img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encoded}&color=0071e3" alt="Randevu QR Kodu" width="180" height="180" style="display:block; border-radius:10px;">
  `;
}

// --------------------------------------------------------------------------
// 4.2 İŞLETME: PROFİL & SAYFA DÜZENLEME (YENİ ÖZELLİK)
// --------------------------------------------------------------------------
async function renderBusinessProfileEditor(box, org) {
  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; flex-wrap:wrap; gap:12px;">
      <div>
        <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800;">Profil & Sayfa Tasarımı</h1>
        <p style="color:var(--text-muted); font-size:14px;">Müşterilerinizin göreceği işletme vitrininizi ve fotoğraflarınızı özelleştirin:</p>
      </div>
      <a href="/?r=${org.booking_link}" target="_blank" class="btn btn-secondary btn-sm">${svgIcon('eye', 14)} Sayfamı Önizle</a>
    </div>

    <form id="form-profile-editor">
      <div class="profile-editor-shell">
        <!-- Sol Kolon: Temel Bilgiler -->
        <div class="card">
          <h2 style="font-family:var(--font-system); font-size:17px; font-weight:800; margin-bottom:14px;">Kurumsal Bilgiler</h2>
          
          <div class="form-group">
            <label for="prof-name">İşletme Adı</label>
            <input type="text" id="prof-name" value="${org.name || ''}" required>
          </div>

          <div class="form-group">
            <label for="prof-category">Sektör / Kategori</label>
            <select id="prof-category">
              ${['Güzellik & Saç Tasarım', 'Danışmanlık & Sağlık', 'Klinik & Estetik', 'Oto Servis & Bakım', 'Spor & Diyet'].map(c => `
                <option value="${c}" ${org.category === c ? 'selected' : ''}>${c}</option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label for="prof-desc">İşletme Hakkında Açıklama</label>
            <textarea id="prof-desc" rows="4" placeholder="Müşterilerinize sunduğunuz tecrübe, hijyen ve kalite standartlarınızı anlatın…">${org.description || ''}</textarea>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
            <div class="form-group">
              <label for="prof-city">Şehir</label>
              <input type="text" id="prof-city" value="${org.city || 'İstanbul'}">
            </div>
            <div class="form-group">
              <label for="prof-district">İlçe / Semt</label>
              <input type="text" id="prof-district" value="${org.district || ''}">
            </div>
          </div>

          <div class="form-group">
            <label for="prof-address">Açık Adres</label>
            <input type="text" id="prof-address" value="${org.address || ''}" placeholder="Cadde, sokak, no, tarif">
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
            <div class="form-group">
              <label for="prof-phone">İletişim Telefonu</label>
              <input type="tel" id="prof-phone" value="${org.phone || ''}">
            </div>
            <div class="form-group">
              <label for="prof-instagram">Instagram Kullanıcı Adı</label>
              <input type="text" id="prof-instagram" value="${org.instagram || ''}" placeholder="@isletmeniz">
            </div>
          </div>
        </div>

        <!-- Sağ Kolon: Görseller ve Etiketler -->
        <div class="card">
          <h2 style="font-family:var(--font-system); font-size:17px; font-weight:800; margin-bottom:14px;">Görseller ve Özellikler</h2>

          <div class="form-group">
            <label for="prof-logo-url">Profil / Logo Fotoğrafı URL</label>
            <input type="url" id="prof-logo-url" value="${org.logo_url || ''}" placeholder="https://…/logo.jpg">
            <div class="image-preview-box" id="logo-preview" style="height:80px; width:80px; border-radius:14px; margin-top:8px; background-image:url('${org.logo_url || ''}');"></div>
          </div>

          <div class="form-group">
            <label for="prof-cover-url">Kapak / Vitrin Fotoğrafı URL</label>
            <input type="url" id="prof-cover-url" value="${org.cover_url || ''}" placeholder="https://…/cover.jpg">
            <div class="image-preview-box" id="cover-preview" style="background-image:url('${org.cover_url || ''}');"></div>
          </div>

          <div class="form-group">
            <label>Öne Çıkan Etiketler & İkramlar</label>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:6px;" id="features-checkboxes">
              ${['Randevulu Çalışma', 'Kredi Kartı Geçerli', 'Klimalı Salon', 'Ücretsiz WiFi', 'İkram & Kahve', 'Otopark Var', 'Engelli Erişimi'].map(feat => {
                const checked = (org.features || []).includes(feat);
                return `
                  <label style="display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:normal; margin:0; cursor:pointer;">
                    <input type="checkbox" value="${feat}" ${checked ? 'checked' : ''} style="width:auto;"> ${feat}
                  </label>
                `;
              }).join('')}
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-block" style="margin-top:20px;">${svgIcon('check', 14)} Değişiklikleri Kaydet</button>
        </div>
      </div>
    </form>
  `;

  // Önizleme Dinleyicileri
  const logoInput = box.querySelector('#prof-logo-url');
  const coverInput = box.querySelector('#prof-cover-url');
  const logoPrev = box.querySelector('#logo-preview');
  const coverPrev = box.querySelector('#cover-preview');

  logoInput.oninput = () => { logoPrev.style.backgroundImage = `url('${logoInput.value.trim()}')`; };
  coverInput.oninput = () => { coverPrev.style.backgroundImage = `url('${coverInput.value.trim()}')`; };

  box.querySelector('#form-profile-editor').onsubmit = async (e) => {
    e.preventDefault();
    const name = box.querySelector('#prof-name').value.trim();
    const category = box.querySelector('#prof-category').value;
    const desc = box.querySelector('#prof-desc').value.trim();
    const city = box.querySelector('#prof-city').value.trim();
    const district = box.querySelector('#prof-district').value.trim();
    const address = box.querySelector('#prof-address').value.trim();
    const phone = box.querySelector('#prof-phone').value.trim();
    const instagram = box.querySelector('#prof-instagram').value.trim();
    const logoUrl = logoInput.value.trim();
    const coverUrl = coverInput.value.trim();

    const selectedFeatures = [];
    box.querySelectorAll('#features-checkboxes input:checked').forEach(c => selectedFeatures.push(c.value));

    try {
      await api(`/rest/v1/organizations?id=eq.${org.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          category,
          description: desc,
          city,
          district,
          address,
          phone,
          instagram,
          logo_url: logoUrl,
          cover_url: coverUrl,
          features: selectedFeatures
        })
      });
      toast('İşletme profiliniz başarıyla güncellendi.', 'success');
      await loadCurrentOrg();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

// --------------------------------------------------------------------------
// 4.3 İŞLETME: TAKVİM, HİZMETLER, MÜŞTERİLER, DEĞERLENDİRMELER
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
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-appt">${svgIcon('plus', 14)} Randevu Ekle</button>
      </div>
    </div>

    <div id="calendar-view-container"></div>

    <div id="appt-modal" class="modal-backdrop" style="display:none;">
      <div class="modal-card">
        <div class="modal-header">
          <h2 style="font-family:var(--font-system); font-size:18px; font-weight:800;" id="modal-appt-title">Randevu Detayı</h2>
          <button type="button" class="modal-close" id="btn-close-appt-modal">${svgIcon('close', 16)}</button>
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

  const monthNames = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  box.querySelector('#cal-month-title').textContent = `${monthNames[curDate.getMonth()]} ${curDate.getFullYear()}`;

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
          body: JSON.stringify({ customer_name: name, customer_phone: phone, service_id: serviceId, service_name: svc.name, starts_at: startsAt, ends_at: endsAt, status, notes })
        });
        toast('Randevu güncellendi.', 'success');
      } else {
        await api(`/rest/v1/appointments`, {
          method: 'POST',
          body: JSON.stringify({ organization_id: org.id, service_id: serviceId, service_name: svc.name, customer_name: name, customer_phone: phone, starts_at: startsAt, ends_at: endsAt, status, notes })
        });
        toast('Randevu oluşturuldu.', 'success');
      }
      modal.style.display = 'none';
      renderBusinessCalendar(box, org);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const container = box.querySelector('#calendar-view-container');
  if (viewMode === 'month') {
    renderMonthGrid(container, curDate, appts, openModal);
  } else {
    renderAgendaTimeline(container, curDate, viewMode, appts, openModal);
  }
}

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
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  let startOffset = firstDay.getDay() - 1;
  if (startOffset === -1) startOffset = 6;
  const totalDays = lastDay.getDate();
  const prevMonthLastDay = new Date(year, month, 0).getDate();
  const todayStr = new Date().toISOString().split('T')[0];

  for (let i = startOffset - 1; i >= 0; i--) {
    const dayCell = document.createElement('div');
    dayCell.className = 'calendar-day-cell other-month';
    dayCell.innerHTML = `<span class="day-number">${prevMonthLastDay - i}</span>`;
    body.appendChild(dayCell);
  }

  for (let day = 1; day <= totalDays; day++) {
    const dayStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayCell = document.createElement('div');
    dayCell.className = `calendar-day-cell ${dayStr === todayStr ? 'today' : ''}`;
    dayCell.innerHTML = `<span class="day-number">${day}</span>`;

    const dayAppts = appts.filter(a => a.starts_at.startsWith(dayStr));
    dayAppts.forEach(a => {
      const chip = document.createElement('div');
      chip.className = `calendar-event status-${a.status.toLowerCase()}`;
      chip.textContent = `${formatTime(a.starts_at)} ${a.customer_name} (${a.service_name})`;
      chip.onclick = (e) => { e.stopPropagation(); onSelectAppt(a); };
      dayCell.appendChild(chip);
    });

    dayCell.onclick = () => onSelectAppt(null, dayStr);
    body.appendChild(dayCell);
  }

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

function renderAgendaTimeline(targetEl, date, mode, appts, onSelectAppt) {
  const container = document.createElement('div');
  container.style.display = 'flex';
  container.style.flexDirection = 'column';
  container.style.gap = '10px';

  let filtered = [];
  if (mode === 'day') {
    const dStr = date.toISOString().split('T')[0];
    filtered = appts.filter(a => a.starts_at.startsWith(dStr));
  } else {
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
      card.className = 'card';
      card.style.cssText = 'padding:14px 18px; display:flex; align-items:center; gap:16px; cursor:pointer;';
      card.innerHTML = `
        <div style="font-family:var(--font-system); font-size:16px; font-weight:800; color:var(--primary); min-width:60px;">${formatTime(a.starts_at)}</div>
        <div style="flex:1;">
          <strong style="font-size:15px;">${a.customer_name}</strong>
          <span class="status-badge badge-${a.status.toLowerCase()}" style="margin-left:8px;">${a.status}</span>
          <p style="font-size:13px; color:var(--text-muted); margin-top:2px;">
            ${formatDate(a.starts_at, false)} · ${a.service_name} · 📞 ${a.customer_phone}
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm">Düzenle</button>
      `;
      card.onclick = () => onSelectAppt(a);
      container.appendChild(card);
    });
  }

  targetEl.replaceChildren(container);
}

async function renderBusinessServices(box, org) {
  const [services, businessHours, breakTimes] = await Promise.all([
    api(`/rest/v1/services?organization_id=eq.${org.id}&order=name`),
    api(`/rest/v1/business_hours?organization_id=eq.${org.id}`),
    api(`/rest/v1/break_times?organization_id=eq.${org.id}`)
  ]);

  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Hizmetler ve Çalışma Saatleri</h1>

    <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 24px;" class="services-shell">
      <div class="card">
        <h2 style="font-family: var(--font-system); font-size: 18px; font-weight: 800; margin-bottom: 16px;">Hizmet Listesi</h2>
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

        <div style="display:flex; flex-direction:column; gap: 10px;">
          ${services.map(s => `
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-subtle); padding:10px 14px; border-radius:var(--radius-sm); border:1px solid var(--border-subtle);">
              <div>
                <strong>${s.name}</strong>
                <p style="font-size:12px; color:var(--text-muted);">${s.duration_minutes} dakika · ₺${s.price || 0}</p>
              </div>
              <button type="button" class="btn btn-danger btn-sm btn-del-svc" data-id="${s.id}">Sil</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <h2 style="font-family: var(--font-system); font-size: 18px; font-weight: 800; margin-bottom: 16px;">Haftalık Çalışma Saatleri</h2>
        <div style="display:flex; flex-direction:column; gap: 8px;" id="bh-list-container"></div>
      </div>
    </div>
  `;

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
      toast('Hizmet eklendi.', 'success');
      await renderBusinessServices(box, org);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  box.querySelectorAll('.btn-del-svc').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-id');
      if (!confirm('Bu hizmeti kaldırmak istiyor musunuz?')) return;
      await api(`/rest/v1/services?id=eq.${id}`, { method: 'DELETE' });
      toast('Hizmet silindi.', 'info');
      await renderBusinessServices(box, org);
    };
  });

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
      if (!closed && opens >= closes) return toast('Kapanış açılıştan sonra olmalı.', 'warning');
      await api(`/rest/v1/business_hours?organization_id=eq.${org.id}&weekday=eq.${i}`, {
        method: existing ? 'PATCH' : 'POST',
        body: JSON.stringify({ opens_at: opens, closes_at: closes, is_closed: closed, organization_id: org.id, weekday: i })
      });
      toast(`${days[i]} kaydedildi.`, 'success');
    };
    bhContainer.appendChild(row);
  }
}

async function renderBusinessCustomers(box, org) {
  const [customers, appts] = await Promise.all([
    api(`/rest/v1/customers?organization_id=eq.${org.id}&order=created_at.desc`),
    api(`/rest/v1/appointments?organization_id=eq.${org.id}&order=starts_at.desc`)
  ]);

  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Müşteriler (${customers.length})</h1>
    <div class="card">
      <table style="width:100%; border-collapse:collapse; font-size:13.5px;">
        <thead>
          <tr style="border-bottom:2px solid var(--border-subtle); color:var(--text-muted); text-align:left;">
            <th style="padding:10px;">Ad Soyad</th>
            <th style="padding:10px;">Telefon</th>
            <th style="padding:10px;">Toplam Ziyaret</th>
            <th style="padding:10px;">İletişim İzni</th>
          </tr>
        </thead>
        <tbody>
          ${customers.map(c => `
            <tr style="border-bottom:1px solid var(--border-subtle);">
              <td style="padding:10px; font-weight:700;">${c.name}</td>
              <td style="padding:10px;">${c.phone}</td>
              <td style="padding:10px;">${appts.filter(a => a.customer_phone === c.phone).length} kez</td>
              <td style="padding:10px;">
                <span class="status-badge ${c.consent_given ? 'badge-onaylandı' : 'badge-iptal'}">
                  ${c.consent_given ? 'İzinli' : 'İzinsiz'}
                </span>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function renderBusinessReviews(box, org) {
  const reviews = await api(`/rest/v1/reviews?organization_id=eq.${org.id}&order=created_at.desc`);
  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Değerlendirmeler (${reviews.length})</h1>
    <div style="display:flex; flex-direction:column; gap:12px;">
      ${reviews.map(r => `
        <div class="card" style="padding:18px;">
          <div style="display:flex; justify-content:space-between;">
            <strong>${r.reviewer}</strong>
            <span style="color:#ff9500;">★ ${r.rating}/5</span>
          </div>
          <p style="margin-top:6px; font-size:13.5px;">${r.comment || 'Yorum yok.'}</p>
          ${r.reply ? `<p style="margin-top:8px; font-size:12.5px; color:var(--primary);"><strong>Cevabınız:</strong> ${r.reply}</p>` : ''}
        </div>
      `).join('')}
    </div>
  `;
}

async function renderBusinessPerformance(box, org) {
  const appts = await api(`/rest/v1/appointments?organization_id=eq.${org.id}`);
  const total = appts.length;
  const comp = appts.filter(a => ['Tamamlandı', 'Geldi'].includes(a.status)).length;
  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Performans Raporu</h1>
    <div class="stats-grid">
      <div class="stat-card"><strong>${total}</strong><span>Toplam Randevu</span></div>
      <div class="stat-card"><strong style="color:var(--success);">${total ? Math.round(comp/total*100) : 0}%</strong><span>Tamamlanma Oranı</span></div>
    </div>
  `;
}

async function renderBusinessNotifications(box, org) {
  const logs = await api(`/rest/v1/whatsapp_logs?organization_id=eq.${org.id}`);
  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Bildirim Kuyruğu</h1>
    <div class="card">
      <p style="font-size:13.5px; color:var(--text-muted); margin-bottom:12px;">Kuyruktaki WhatsApp hatırlatmaları:</p>
      ${logs.map(l => `<p style="font-size:13px; padding:6px 0; border-bottom:1px solid var(--border-subtle);">${l.recipient_name} - ${l.message_type} (${l.status})</p>`).join('')}
    </div>
  `;
}

async function renderBusinessLicense(box, org) {
  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Lisans ve Paket</h1>
    <div class="card" style="max-width:480px;">
      <p>Mevcut Paket: <strong>${org.plan}</strong></p>
      <form id="form-act-key" style="margin-top:16px;">
        <label for="act-key">Lisans Anahtarı</label>
        <input type="text" id="act-key" required placeholder="SP-XX-XXXX-YYYY">
        <button type="submit" class="btn btn-primary btn-block" style="margin-top:10px;">Etkinleştir</button>
      </form>
    </div>
  `;
  box.querySelector('#form-act-key').onsubmit = async (e) => {
    e.preventDefault();
    const key = box.querySelector('#act-key').value.trim();
    await api('/rest/v1/rpc/activate_license_key', { method: 'POST', body: JSON.stringify({ key_input: key }) });
    toast('Lisans güncellendi.', 'success');
    await loadCurrentOrg();
    render();
  };
}

// --------------------------------------------------------------------------
// 5. YÖNETİCİ PORTALI (MANAGEMENT PORTAL)
// --------------------------------------------------------------------------
async function renderManagerPortal(container) {
  container.innerHTML = '';

  const [metrics, keys, notifs] = await Promise.all([
    api('/rest/v1/rpc/manager_business_metrics', { method: 'POST', body: '{}' }),
    api('/rest/v1/rpc/manager_keys', { method: 'POST', body: '{}' }),
    api('/rest/v1/rpc/manager_notifications', { method: 'POST', body: '{}' })
  ]);

  const unreadCount = notifs.filter(n => !n.is_read).length;

  const layout = document.createElement('div');
  layout.className = 'portal-layout';

  layout.innerHTML = `
    <aside class="sidebar">
      <div class="sidebar-org">
        <h2>Yönetim Merkezi</h2>
        <span class="license-pill premium">Sistem Yöneticisi</span>
      </div>

      <nav class="sidebar-nav">
        <button type="button" class="nav-item ${state.managerTab === 'notifications' ? 'active' : ''}" data-tab="notifications">
          ${svgIcon('bell')} Canlı Bildirimler ${unreadCount > 0 ? `<span class="badge">${unreadCount}</span>` : ''}
        </button>
        <button type="button" class="nav-item ${state.managerTab === 'businesses' ? 'active' : ''}" data-tab="businesses">
          ${svgIcon('building')} İşletmeler (${metrics.length})
        </button>
        <button type="button" class="nav-item ${state.managerTab === 'licenses' ? 'active' : ''}" data-tab="licenses">
          ${svgIcon('key')} Lisans Anahtarları
        </button>
        <button type="button" class="nav-item ${state.managerTab === 'reports' ? 'active' : ''}" data-tab="reports">
          ${svgIcon('chart')} Toplu Raporlar
        </button>
        <button type="button" class="nav-item ${state.managerTab === 'proposal' ? 'active' : ''}" data-tab="proposal">
          ${svgIcon('mail')} Teklif E-postası
        </button>
        <button type="button" class="nav-item ${state.managerTab === 'settings' ? 'active' : ''}" data-tab="settings">
          ${svgIcon('sliders')} Fiyat & WhatsApp
        </button>
      </nav>
    </aside>

    <section class="portal-main" id="manager-main-content">
      <div style="padding: 40px; text-align: center; color: var(--text-muted);">Yükleniyor…</div>
    </section>
  `;

  container.appendChild(layout);
  const mainBox = layout.querySelector('#manager-main-content');

  async function loadManagerTab(tabKey) {
    state.managerTab = tabKey;
    layout.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabKey);
    });
    mainBox.innerHTML = '<div style="padding: 40px; text-align: center; color: var(--text-muted);">Yükleniyor…</div>';

    if (tabKey === 'notifications') {
      const freshNotifs = await api('/rest/v1/rpc/manager_notifications', { method: 'POST', body: '{}' });
      renderManagerLiveNotifications(mainBox, freshNotifs, layout);
    } else if (tabKey === 'businesses') {
      const freshMetrics = await api('/rest/v1/rpc/manager_business_metrics', { method: 'POST', body: '{}' });
      renderManagerBusinesses(mainBox, freshMetrics);
    } else if (tabKey === 'licenses') {
      const freshKeys = await api('/rest/v1/rpc/manager_keys', { method: 'POST', body: '{}' });
      renderManagerLicenses(mainBox, freshKeys);
    } else if (tabKey === 'reports') {
      const freshMetrics = await api('/rest/v1/rpc/manager_business_metrics', { method: 'POST', body: '{}' });
      renderManagerReports(mainBox, freshMetrics);
    } else if (tabKey === 'proposal') {
      const freshMetrics = await api('/rest/v1/rpc/manager_business_metrics', { method: 'POST', body: '{}' });
      renderManagerProposal(mainBox, freshMetrics);
    } else if (tabKey === 'settings') {
      await renderManagerSettings(mainBox);
    }
  }

  layout.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
    btn.onclick = () => {
      const tab = btn.getAttribute('data-tab');
      loadManagerTab(tab);
    };
  });

  await loadManagerTab(state.managerTab);
}

// 5.1 CANLI YÖNETİCİ BİLDİRİMLERİ (YENİ ÖZELLİK)
function renderManagerLiveNotifications(box, notifs, layout = null) {
  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; flex-wrap:wrap; gap:12px;">
      <div>
        <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800;">Canlı Bildirimler & Hareketler</h1>
        <p style="color:var(--text-muted); font-size:14px;">İşletme kayıtları, giriş hareketleri ve randevu akışları:</p>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="btn-mark-all-read">${svgIcon('check', 14)} Tümünü Okundu İşaretle</button>
    </div>

    <div class="notif-feed-container">
      ${notifs.length === 0 ? '<div class="card" style="text-align:center; padding:40px; color:var(--text-faint);">Henüz bildirim kaydı yok.</div>' : ''}
      ${notifs.map(n => {
        let iconClass = 'notif-icon-signup';
        let iconSvg = svgIcon('plus', 16);
        if (n.type === 'login') { iconClass = 'notif-icon-login'; iconSvg = svgIcon('user', 16); }
        if (n.type === 'booking') { iconClass = 'notif-icon-booking'; iconSvg = svgIcon('calendar', 16); }
        if (n.type === 'review') { iconClass = 'notif-icon-review'; iconSvg = svgIcon('star', 16); }

        return `
          <div class="notif-item ${!n.is_read ? 'unread' : ''}">
            <div class="notif-icon-box ${iconClass}">${iconSvg}</div>
            <div style="flex:1;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong style="font-size:15px;">${n.title}</strong>
                <span style="font-size:11.5px; color:var(--text-faint);">${formatDate(n.created_at)}</span>
              </div>
              <p style="font-size:13.5px; color:var(--text-main); margin-top:4px;">${n.message}</p>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  box.querySelector('#btn-mark-all-read').onclick = async () => {
    await api('/rest/v1/rpc/manager_mark_notifications_read', { method: 'POST', body: '{}' });
    toast('Tüm bildirimler okundu olarak işaretlendi.', 'success');
    state.adminUnreadCount = 0;
    const badgeEl = layout?.querySelector('.badge');
    if (badgeEl) badgeEl.remove();
    const freshNotifs = await api('/rest/v1/rpc/manager_notifications', { method: 'POST', body: '{}' });
    renderManagerLiveNotifications(box, freshNotifs, layout);
  };
}

function renderManagerBusinesses(box, metrics) {
  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Kayıtlı İşletmeler</h1>
    <div class="card">
      <table style="width:100%; border-collapse:collapse; font-size:13px; text-align:left;">
        <thead>
          <tr style="border-bottom:2px solid var(--border-subtle); color:var(--text-muted);">
            <th style="padding:10px;">İşletme</th>
            <th style="padding:10px;">Kategori</th>
            <th style="padding:10px;">Paket</th>
            <th style="padding:10px;">Toplam Randevu</th>
          </tr>
        </thead>
        <tbody>
          ${metrics.map(m => `
            <tr style="border-bottom:1px solid var(--border-subtle);">
              <td style="padding:10px; font-weight:700;">${m.business_name}</td>
              <td style="padding:10px;">${m.category || 'Güzellik'}</td>
              <td style="padding:10px;"><span class="license-pill ${m.plan}">${m.plan}</span></td>
              <td style="padding:10px;">${m.total}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderManagerLicenses(box, keys) {
  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Lisans Anahtarları</h1>
    <div class="card">
      <form id="form-gen-key" style="display:flex; gap:10px; margin-bottom:20px;">
        <input type="text" id="gen-cust" placeholder="Firma Adı" required style="flex:1;">
        <select id="gen-plan" style="width:160px;">
          <option value="trial">15 Günlük Deneme</option>
          <option value="basic">Temel Süresiz</option>
          <option value="premium">Gelişmiş Süresiz</option>
        </select>
        <button type="submit" class="btn btn-primary btn-sm">Anahtar Üret</button>
      </form>
      <div id="gen-output" style="display:none; padding:12px; background:var(--primary-light); border-radius:10px; margin-bottom:16px;"></div>
      <table style="width:100%; border-collapse:collapse; font-size:12.5px; text-align:left;">
        <thead>
          <tr style="border-bottom:2px solid var(--border-subtle); color:var(--text-muted);">
            <th style="padding:8px;">Firma</th>
            <th style="padding:8px;">Paket</th>
            <th style="padding:8px;">Ön Ek</th>
            <th style="padding:8px;">Durum</th>
          </tr>
        </thead>
        <tbody>
          ${keys.map(k => `
            <tr style="border-bottom:1px solid var(--border-subtle);">
              <td style="padding:8px; font-weight:600;">${k.customer}</td>
              <td style="padding:8px;"><span class="license-pill ${k.plan}">${k.plan}</span></td>
              <td style="padding:8px; font-family:monospace;">${k.key_prefix}…</td>
              <td style="padding:8px;">${k.status}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  box.querySelector('#form-gen-key').onsubmit = async (e) => {
    e.preventDefault();
    const cust = box.querySelector('#gen-cust').value.trim();
    const plan = box.querySelector('#gen-plan').value;
    const key = await api('/rest/v1/rpc/manager_create_key', { method: 'POST', body: JSON.stringify({ customer: cust, plan }) });
    const out = box.querySelector('#gen-output');
    out.style.display = 'block';
    out.innerHTML = `<strong>Üretilen Anahtar:</strong> <code>${key}</code> <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-k">Kopyala</button>`;
    out.querySelector('#btn-copy-k').onclick = () => { navigator.clipboard.writeText(key); toast('Kopyalandı', 'success'); };
  };
}

function renderManagerReports(box, metrics) {
  const total = metrics.reduce((acc, m) => acc + Number(m.total || 0), 0);
  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Toplu Raporlar</h1>
    <div class="stats-grid">
      <div class="stat-card"><strong>${total}</strong><span>Sistem Geneli Randevu</span></div>
      <div class="stat-card"><strong>${metrics.length}</strong><span>Toplam İşletme</span></div>
    </div>
  `;
}

function renderManagerProposal(box, metrics) {
  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Teklif E-postası Taslağı</h1>
    <div class="card">
      <select id="sel-biz">
        <option value="">İşletme Seçin</option>
        ${metrics.map(m => `<option value="${m.business_id}">${m.business_name}</option>`).join('')}
      </select>
      <textarea id="prop-text" rows="8" style="margin-top:14px; display:none;"></textarea>
    </div>
  `;
  const sel = box.querySelector('#sel-biz');
  const txt = box.querySelector('#prop-text');
  sel.onchange = () => {
    const m = metrics.find(x => x.business_id === sel.value);
    if (!m) { txt.style.display = 'none'; return; }
    txt.style.display = 'block';
    txt.value = `Merhaba ${m.business_name} ekibi,\n\nSmart Planner sisteminizde ${m.total} randevu kaydı bulunmaktadır. Lisans paketinizi süresiz hale getirmek için görüşmek isteriz.\n\nİyi çalışmalar,\nSmart Planner Satış`;
  };
}

async function renderManagerSettings(box) {
  const settings = await fetch('/api/admin/settings').then(r => r.json()).catch(() => ({ pricing: { basic: 7500, premium: 15000 } }));
  box.innerHTML = `
    <h1 style="font-family: var(--font-system); font-size: 26px; font-weight: 800; margin-bottom: 20px;">Fiyat & WhatsApp Ayarları</h1>
    <div class="card" style="max-width:480px;">
      <p>Temel Paket: ₺${settings.pricing?.basic || 7500}</p>
      <p>Gelişmiş Paket: ₺${settings.pricing?.premium || 15000}</p>
      <p style="margin-top:12px; color:var(--text-muted); font-size:13px;">WhatsApp Cloud API ortam değişkenleri üzerinden yönetilmektedir.</p>
    </div>
  `;
}

// --------------------------------------------------------------------------
// 6. MÜŞTERİYE AÇIK RANDEVU SAYFASI (CALENDLY PREVIEW STYLE)
// --------------------------------------------------------------------------
async function renderBookingPage(container) {
  if (!state.bookingKey && state.bookingCode) {
    renderBookingStatusOnly(container);
    return;
  }

  const card = document.createElement('div');
  card.className = 'booking-preview-container';

  try {
    const services = await api('/rest/v1/rpc/public_services', {
      method: 'POST',
      body: JSON.stringify({ link: state.bookingKey })
    });

    if (!services || services.length === 0) {
      card.innerHTML = `
        <div style="padding:40px; text-align:center;">
          <p>İşletme bulunamadı veya henüz aktif hizmet eklenmemiş.</p>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-empty-back" style="margin-top:16px;">Ana Sayfaya Dön</button>
        </div>
      `;
      container.appendChild(card);
      card.querySelector('#btn-empty-back').onclick = () => { state.activeView = 'landing'; render(); };
      return;
    }

    const firmName = services[0].firm;
    const firmPhone = services[0].phone || '';
    const firmAddress = services[0].address || '';
    const firmDesc = services[0].description_firm || '';
    const firmInitial = (firmName || 'S').slice(0, 2).toUpperCase();

    card.innerHTML = `
      <div class="preview-top-banner">
        <span>Randevu Planlama Sayfası</span>
        <button type="button" class="btn btn-ghost btn-sm" id="btn-back-to-explore" style="color:#ffffff; padding:2px 8px;">
          ${svgIcon('arrowLeft', 12)} Keşfete Dön
        </button>
      </div>

      <div class="booking-preview-header">
        <div class="booking-preview-logo">${firmInitial}</div>
        <div class="booking-preview-host">${firmName}</div>
        <div class="booking-preview-title" id="preview-active-service-title">${services[0].name}</div>
        <div class="booking-preview-details">
          <span>${svgIcon('clock', 13)} <strong id="preview-active-duration">${services[0].duration_minutes} dk</strong></span>
          ${firmAddress ? `<span>${svgIcon('mapPin', 13)} ${firmAddress}</span>` : ''}
          <span><strong id="preview-active-price">₺${services[0].price || 0}</strong></span>
        </div>
      </div>

      <div style="padding:0 24px;">
        <div class="tab-group" style="margin-bottom:16px;">
          <button type="button" class="tab-btn active" id="tab-cust-book">Randevu Al</button>
          <button type="button" class="tab-btn" id="tab-cust-status">Talebimi Sorgula</button>
          <button type="button" class="tab-btn" id="tab-cust-review">Değerlendirme</button>
        </div>
      </div>

      <div class="booking-preview-body" id="cust-pane-book">
        <form id="form-cust-request">
          <div class="form-group">
            <label for="cust-svc-select">Hizmet</label>
            <select id="cust-svc-select" required>
              ${services.map(s => `<option value="${s.id}" data-duration="${s.duration_minutes}" data-price="${s.price || 0}">${s.name} (${s.duration_minutes} dk · ₺${s.price || 0})</option>`).join('')}
            </select>
          </div>

          <div class="form-group">
            <label for="cust-date-select">Tarih</label>
            <input type="date" id="cust-date-select" required min="${new Date().toISOString().split('T')[0]}" value="${new Date().toISOString().split('T')[0]}">
          </div>

          <div class="form-group">
            <label for="cust-time-select">Müsait Saat</label>
            <select id="cust-time-select" required>
              <option value="">Saatler kontrol ediliyor…</option>
            </select>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
            <div class="form-group">
              <label for="cust-name">Ad Soyad</label>
              <input type="text" id="cust-name" required placeholder="Adınız Soyadınız">
            </div>
            <div class="form-group">
              <label for="cust-phone">Telefon Numarası</label>
              <input type="tel" id="cust-phone" required placeholder="0532 XXX XX XX">
            </div>
          </div>

          <div class="form-group">
            <label style="display:flex; align-items:center; gap:8px; font-size:12px; cursor:pointer; text-transform:none; font-weight:normal;">
              <input type="checkbox" id="cust-consent" checked style="width:auto;">
              <span>Randevu onay ve hatırlatma mesajı almayı onaylıyorum.</span>
            </label>
          </div>

          <button type="submit" class="btn btn-dark btn-block" id="btn-submit-booking" style="padding:10px; font-size:14px; margin-top:8px;">
            Randevuyu Onayla
          </button>
        </form>

        <div id="booking-success-box" style="display:none; text-align:center; padding:24px; background:var(--bg-subtle); border-radius:var(--radius-md); margin-top:16px;">
          <div style="color:var(--success); font-size:24px; margin-bottom:6px;">✓</div>
          <h2 style="font-size:17px; font-weight:700; color:var(--text-main);">Randevu Talebiniz Alındı</h2>
          <p style="font-size:12.5px; color:var(--text-muted); margin:4px 0 10px;">Takip kodunuz ile dilediğiniz an onay durumunu sorgulayabilirsiniz:</p>
          <div id="booking-code-display" style="font-size:18px; font-weight:800; font-family:monospace; background:white; padding:8px 16px; border-radius:var(--radius-sm); border:1px solid var(--border-medium); display:inline-block; margin-bottom:12px;"></div>
        </div>
      </div>

      <div class="booking-preview-body" id="cust-pane-status" style="display:none;">
        <div class="form-group">
          <label for="input-check-code">Takip Kodu</label>
          <div style="display:flex; gap:8px;">
            <input type="text" id="input-check-code" placeholder="SP-XXXXXX" value="${state.bookingCode}">
            <button type="button" class="btn btn-dark btn-sm" id="btn-run-check">Sorgula</button>
          </div>
        </div>
        <div id="status-result-box" style="margin-top:16px;"></div>
      </div>

      <div class="booking-preview-body" id="cust-pane-review" style="display:none;">
        <form id="form-cust-review">
          <div class="form-group">
            <label for="rev-reviewer">Adınız</label>
            <input type="text" id="rev-reviewer" required>
          </div>
          <div class="form-group">
            <label for="rev-rating">Puan</label>
            <select id="rev-rating">
              <option value="5">★★★★★ (5 - Mükemmel)</option>
              <option value="4">★★★★☆ (4 - İyi)</option>
              <option value="3">★★★☆☆ (3 - Orta)</option>
              <option value="2">★★☆☆☆ (2 - Zayıf)</option>
              <option value="1">★☆☆☆☆ (1 - Kötü)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="rev-comment">Yorumunuz</label>
            <textarea id="rev-comment" rows="3" placeholder="Hizmet hakkındaki düşünceleriniz…"></textarea>
          </div>
          <button type="submit" class="btn btn-dark btn-block">Değerlendirmeyi Gönder</button>
        </form>
      </div>
    `;

    container.appendChild(card);

    const backBtn = card.querySelector('#btn-back-to-explore');
    if (backBtn) {
      backBtn.onclick = () => {
        state.activeView = 'explore';
        render();
      };
    }

    const tabBook = card.querySelector('#tab-cust-book');
    const tabStatus = card.querySelector('#tab-cust-status');
    const tabReview = card.querySelector('#tab-cust-review');
    const paneBook = card.querySelector('#cust-pane-book');
    const paneStatus = card.querySelector('#cust-pane-status');
    const paneReview = card.querySelector('#cust-pane-review');

    tabBook.onclick = () => {
      tabBook.className = 'tab-btn active'; tabStatus.className = 'tab-btn'; tabReview.className = 'tab-btn';
      paneBook.style.display = 'block'; paneStatus.style.display = 'none'; paneReview.style.display = 'none';
    };
    tabStatus.onclick = () => {
      tabStatus.className = 'tab-btn active'; tabBook.className = 'tab-btn'; tabReview.className = 'tab-btn';
      paneStatus.style.display = 'block'; paneBook.style.display = 'none'; paneReview.style.display = 'none';
    };
    tabReview.onclick = () => {
      tabReview.className = 'tab-btn active'; tabBook.className = 'tab-btn'; tabStatus.className = 'tab-btn';
      paneReview.style.display = 'block'; paneBook.style.display = 'none'; paneStatus.style.display = 'none';
    };

    const svcSelect = card.querySelector('#cust-svc-select');
    const dateInput = card.querySelector('#cust-date-select');
    const timeSelect = card.querySelector('#cust-time-select');

    svcSelect.onchange = () => {
      const opt = svcSelect.selectedOptions[0];
      if (opt) {
        card.querySelector('#preview-active-service-title').textContent = opt.textContent.split(' (')[0];
        card.querySelector('#preview-active-duration').textContent = `${opt.getAttribute('data-duration')} dk`;
        card.querySelector('#preview-active-price').textContent = `₺${opt.getAttribute('data-price')}`;
      }
      updateAvailableTimes();
    };

    async function updateAvailableTimes() {
      timeSelect.innerHTML = '<option value="">Uygun saatler kontrol ediliyor…</option>';
      try {
        const slots = await api('/rest/v1/rpc/available_service_times', {
          method: 'POST',
          body: JSON.stringify({ link: state.bookingKey, service_id: svcSelect.value, day: dateInput.value })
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

    dateInput.onchange = updateAvailableTimes;
    await updateAvailableTimes();

    card.querySelector('#form-cust-request').onsubmit = async (e) => {
      e.preventDefault();
      const res = await api('/rest/v1/rpc/request_service_booking', {
        method: 'POST',
        body: JSON.stringify({
          link: state.bookingKey,
          service_id: svcSelect.value,
          requested_at: timeSelect.value,
          customer: card.querySelector('#cust-name').value.trim(),
          phone: card.querySelector('#cust-phone').value.trim(),
          consent: card.querySelector('#cust-consent').checked
        })
      });
      card.querySelector('#form-cust-request').style.display = 'none';
      const succ = card.querySelector('#booking-success-box');
      card.querySelector('#booking-code-display').textContent = res.booking_code;
      succ.style.display = 'block';
      toast('Randevu talebiniz başarıyla iletildi.', 'success');
    };

    card.querySelector('#btn-run-check').onclick = async () => {
      const code = card.querySelector('#input-check-code').value.trim();
      const resBox = card.querySelector('#status-result-box');
      const rows = await api('/rest/v1/rpc/check_booking_status', { method: 'POST', body: JSON.stringify({ booking_code: code }) });
      if (!rows.length) { resBox.innerHTML = '<p style="color:var(--danger); font-size:13px;">Kayıt bulunamadı.</p>'; return; }
      const a = rows[0];
      resBox.innerHTML = `
        <div style="background:var(--bg-subtle); padding:14px; border-radius:var(--radius-sm); font-size:13px; border:1px solid var(--border-subtle);">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>${a.firm_name}</strong>
            <span class="status-badge badge-${a.status.toLowerCase()}">${a.status}</span>
          </div>
          <p style="margin-top:6px; color:var(--text-muted);">${a.service_name} · ${formatDate(a.starts_at)}</p>
          ${a.decision_note ? `<p style="margin-top:6px; font-size:12px; color:var(--primary);"><strong>İşletme Notu:</strong> ${a.decision_note}</p>` : ''}
        </div>
      `;
    };

    card.querySelector('#form-cust-review').onsubmit = async (e) => {
      e.preventDefault();
      await api('/rest/v1/rpc/submit_review', {
        method: 'POST',
        body: JSON.stringify({
          link: state.bookingKey,
          reviewer: card.querySelector('#rev-reviewer').value.trim(),
          rating: Number(card.querySelector('#rev-rating').value),
          comment: card.querySelector('#rev-comment').value.trim()
        })
      });
      toast('Değerlendirmeniz kaydedildi.', 'success');
      card.querySelector('#cust-pane-review').innerHTML = '<p style="text-align:center; color:var(--success); padding:20px;">Değerlendirmeniz için teşekkür ederiz.</p>';
    };

  } catch (err) {
    card.innerHTML = `<p style="color:var(--danger); padding:20px;">${err.message}</p>`;
    container.appendChild(card);
  }
}

function renderBookingStatusOnly(container) {
  const card = document.createElement('div');
  card.className = 'card';
  card.style.maxWidth = '480px';
  card.style.margin = '40px auto';
  card.innerHTML = `
    <h2>Randevu Durumu Sorgulama</h2>
    <input type="text" id="code-only" value="${state.bookingCode}" placeholder="SP-XXXXXX" style="margin:10px 0;">
    <button type="button" class="btn btn-primary btn-block" id="btn-c-check">Sorgula</button>
    <div id="c-res" style="margin-top:14px;"></div>
    <div style="margin-top:16px; text-align:center;"><a href="/">← Ana Sayfa</a></div>
  `;
  container.appendChild(card);
  card.querySelector('#btn-c-check').onclick = async () => {
    const code = card.querySelector('#code-only').value.trim();
    const rows = await api('/rest/v1/rpc/check_booking_status', { method: 'POST', body: JSON.stringify({ booking_code: code }) });
    const res = card.querySelector('#c-res');
    if (!rows.length) { res.innerHTML = '<p style="color:var(--danger);">Kayıt bulunamadı.</p>'; return; }
    res.innerHTML = `<p><strong>${rows[0].firm_name}</strong>: ${rows[0].status} (${formatDate(rows[0].starts_at)})</p>`;
  };
}

window.addEventListener('DOMContentLoaded', init);
