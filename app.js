// ==========================================================================
// SMART PLANNER - CLIENT APPLICATION MODULE (APPLE HIG EDITION)
// Çok İşletmeli Randevu, Pazar Yeri Keşfi ve Müşteri Otomasyon Sistemi
// ==========================================================================

const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
const SUPABASE_BASE = 'https://lbcjdzqbkyspxhdxghwc.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Wu_0XU4lJmFDfTaVP9Xc9A_siW_ZBO9';

// API tabanı: yerelde kendi mock sunucusu, üretimde Supabase (REST/Auth)
// /api/* rotaları (whatsapp, admin ayarları, cron, push) her zaman kendi sunucusuna (origin) gider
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
  adminUnreadCount: 0,
  managerBusinessId: null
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

const SUPPORT_STATUS = {
  open: { label: 'Açık', cls: 'ticket-open' },
  in_progress: { label: 'İşlemde', cls: 'ticket-progress' },
  resolved: { label: 'Çözüldü', cls: 'ticket-resolved' },
  closed: { label: 'Kapatıldı', cls: 'ticket-closed' }
};
const SUPPORT_CATEGORY = {
  setup: 'Kurulum',
  billing: 'Faturalama',
  whatsapp: 'WhatsApp',
  technical: 'Teknik',
  other: 'Diğer'
};
const SUPPORT_PRIORITY = {
  low: 'Düşük',
  normal: 'Normal',
  high: 'Yüksek',
  urgent: 'Acil'
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function daysLeft(isoStr) {
  if (!isoStr) return null;
  return Math.max(0, Math.ceil((new Date(isoStr).getTime() - Date.now()) / 86400000));
}

async function adminFetch(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch (e) { body = { message: text }; }
  if (!res.ok) throw new Error(body.message || body.error || 'İşlem tamamlanamadı.');
  return body;
}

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

// Panoya kopyalama: güvenli bağlam yoksa (http) eski yöntemle çalışır.
async function copyText(text) {
  const value = String(text ?? '').trim();
  if (!value) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch (e) {
    // Aşağıdaki yedek yönteme düş.
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch (e) {
    return false;
  }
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

// Randevu durumlarını güvenli CSS sınıfına çevirir (Türkçe karakterler dahil)
function statusClass(status) {
  const map = {
    'Bekliyor': 'st-bekliyor',
    'Onaylandı': 'st-onaylandi',
    'Geldi': 'st-geldi',
    'Tamamlandı': 'st-tamamlandi',
    'Gelmedi': 'st-gelmedi',
    'İptal': 'st-iptal'
  };
  return map[status] || 'st-iptal';
}

function localDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function initials(name) {
  return (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p.charAt(0).toLocaleUpperCase('tr-TR'))
    .join('');
}

function logoSrc(kind) {
  return kind === 'admin' ? '/assets/logo-admin.svg' : '/assets/logo-business.svg';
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
    lifeBuoy: `<circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="4"></circle><line x1="4.93" y1="4.93" x2="9.17" y2="9.17"></line><line x1="14.83" y1="14.83" x2="19.07" y2="19.07"></line><line x1="14.83" y1="9.17" x2="19.07" y2="4.93"></line><line x1="9.17" y1="14.83" x2="4.93" y2="19.07"></line>`,
    message: `<path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"></path>`,
    shield: `<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="m9 12 2 2 4-4"></path>`,
    settings: `<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c0 .66.39 1.26 1 1.51H21a2 2 0 0 1 0 4h-.09c-.66 0-1.26.39-1.51 1z"></path>`,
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

  const isOwnApi = path.startsWith('/api/');
  const base = isOwnApi ? location.origin : apiBase;
  const res = await fetch(base + path, { ...options, headers });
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
    state.currentOrg = orgs && orgs.length > 0 ? orgs[0] : null;
    return true;
  } catch (e) {
    console.error('İşletme yüklenemedi:', e);
    // Geçersiz/süresi dolmuş oturumda boş işletme kurulumu gösterme.
    if (/oturum|401|jwt|token/i.test(e.message || '')) {
      localStorage.removeItem('sp_token');
      localStorage.removeItem('sp_user');
      state.token = '';
      state.user = null;
      state.currentOrg = null;
      state.activeView = 'landing';
      render();
      return false;
    }
    return true;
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

  const isAdminView = state.activeView === 'manager' || (state.activeView === 'auth' && state.role === 'manager');
  const brandMark = document.getElementById('brand-mark');
  const brandRole = document.getElementById('brand-role');
  if (brandMark) brandMark.src = logoSrc(isAdminView ? 'admin' : 'business');
  if (brandRole) {
    brandRole.textContent = isAdminView
      ? 'Yönetim Paneli'
      : (state.activeView === 'landing' || state.activeView === 'explore' || state.activeView === 'booking'
        ? 'Randevu Platformu'
        : 'İşletme Portalı');
  }
  document.body.setAttribute('data-portal', isAdminView ? 'admin' : 'business');

  if (state.user && state.token) {
    userNav.style.display = 'flex';
    const roleLabel = state.role === 'manager' ? 'Yönetici' : 'İşletme';
    userBadge.innerHTML = `<span class="user-avatar">${initials(state.user.email)}</span><span class="user-email">${state.user.email}</span><span class="user-role">${roleLabel}</span>`;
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
      renderBusinessPortal(app).catch(err => showViewError(app, err));
      break;
    case 'manager':
      renderManagerPortal(app).catch(err => showViewError(app, err));
      break;
    case 'booking':
      renderBookingPage(app);
      break;
    default:
      renderLanding(app);
  }
}

function showViewError(container, error) {
  console.error('Sayfa yüklenemedi:', error);
  container.innerHTML = `<div class="card" style="max-width:600px;margin:40px auto;padding:24px">
    <h2>Sayfa yüklenemedi</h2><p>Veriler alınamadı. Lütfen tekrar deneyin veya ana sayfaya dönün.</p>
    <p class="muted">${escapeHtml(error.message || 'Bağlantı hatası')}</p>
    <button class="btn btn-primary" id="retry-view">Tekrar dene</button>
    <button class="btn btn-secondary" id="go-home">Ana sayfa</button></div>`;
  container.querySelector('#retry-view').onclick = render;
  container.querySelector('#go-home').onclick = () => { state.activeView = 'landing'; render(); };
}

// --------------------------------------------------------------------------
// 1. LANDING VIEW (CALENDLY CLEAN STYLE)
// --------------------------------------------------------------------------
function renderLanding(container) {
  const shell = document.createElement('div');

  shell.innerHTML = `
    <div class="landing">
      <section class="landing-hero">
        <span class="eyebrow"><span class="dot"></span>Randevu yönetimi</span>
        <h1>Randevu defteriniz,<br><em>artık daha sade.</em></h1>
        <p class="lead">Talepleri onaylayın, takvimi yönetin ve müşterilerinizi hatırlayın. Kuaförden kliniğe, işletmenizin günü tek panelde.</p>
        <div class="landing-cta">
          <button type="button" class="btn btn-primary btn-lg" id="btn-choice-explore">Randevu al ${svgIcon('arrowRight', 15)}</button>
          <button type="button" class="btn btn-secondary btn-lg" id="btn-choice-business">İşletme girişi</button>
        </div>
        <ul class="landing-points">
          <li>${svgIcon('check', 14)} 15 gün ücretsiz</li>
          <li>${svgIcon('check', 14)} Çift randevu koruması</li>
          <li>${svgIcon('check', 14)} WhatsApp hatırlatmaları</li>
        </ul>
      </section>

      <aside class="portal-stack" aria-label="Giriş seçenekleri">
        <button type="button" class="portal-tile" id="btn-choice-business-2">
          <img src="/assets/logo-business.svg" alt="">
          <span class="portal-tile-body">
            <span class="portal-tile-title">İşletme Portalı <span>B2B</span></span>
            <p>Takvim, hizmetler, müşteriler ve performans.</p>
          </span>
          ${svgIcon('arrowRight', 17, 'tile-arrow')}
        </button>

        <button type="button" class="portal-tile admin" id="btn-choice-manager">
          <img src="/assets/logo-admin.svg" alt="">
          <span class="portal-tile-body">
            <span class="portal-tile-title">Yönetim Paneli <span>Sistem</span></span>
            <p>İşletme metrikleri, lisanslar ve canlı hareketler.</p>
          </span>
          ${svgIcon('arrowRight', 17, 'tile-arrow')}
        </button>

        <div class="portal-note">
          <span>Randevunuzu mu sorgulayacaksınız?</span>
          <button type="button" id="btn-choice-explore-2">Takip kodu ile sorgula</button>
        </div>
      </aside>
    </div>

    <div class="landing-strip">
      <div class="strip-copy">
        ${svgIcon('clock', 15)}
        <span><strong>Randevu takibi</strong> — işletmenin verdiği takip koduyla durumunuzu görün.</span>
      </div>
      <form id="landing-code-form">
        <input type="text" id="landing-code-input" placeholder="SP-XXXXXX" maxlength="12" aria-label="Randevu takip kodu">
        <button type="submit" class="btn btn-secondary">Sorgula</button>
      </form>
    </div>
  `;

  container.appendChild(shell);

  shell.querySelector('#btn-choice-explore').onclick = () => {
    state.activeView = 'explore';
    render();
  };

  shell.querySelector('#btn-choice-explore-2').onclick = () => {
    state.activeView = 'explore';
    render();
  };

  const openBusiness = () => {
    state.role = 'business';
    state.activeView = 'auth';
    state.authMode = 'signin';
    render();
  };

  shell.querySelector('#btn-choice-business').onclick = openBusiness;
  shell.querySelector('#btn-choice-business-2').onclick = openBusiness;

  shell.querySelector('#btn-choice-manager').onclick = () => {
    state.role = 'manager';
    state.activeView = 'auth';
    state.authMode = 'signin';
    render();
  };

  shell.querySelector('#landing-code-form').onsubmit = (e) => {
    e.preventDefault();
    const code = shell.querySelector('#landing-code-input').value.trim().toUpperCase();
    if (!code) return toast('Lütfen takip kodunuzu girin.', 'warning');
    state.bookingKey = '';
    state.bookingCode = code;
    state.activeView = 'booking';
    render();
  };
}

// --------------------------------------------------------------------------
// 2. PAZAR YERİ VE İŞLETMELERİ KEŞFET (EXPLORE DIRECTORY)
// --------------------------------------------------------------------------
async function renderExploreDirectory(container) {
  container.innerHTML = `
    <div class="explore-shell">
      <div class="row-between" style="margin-bottom:18px;">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-back-landing">${svgIcon('arrowLeft', 14)} Ana sayfa</button>
        <span class="faint" style="font-size:11px;">Smart Planner · randevu platformu</span>
      </div>

      <div class="explore-header">
        <h1>İşletmeler & <span>randevu</span></h1>
        <p>Kayıtlı işletmeleri inceleyin, müsait saatleri görüp talebinizi bırakın.</p>
      </div>

      <!-- Arama Çubuğu -->
      <div class="explore-search-bar">
        <span style="color:var(--text-faint); margin-left:10px; display:flex; align-items:center;">${svgIcon('search', 18)}</span>
        <input type="text" id="explore-input" placeholder="İşletme, hizmet veya semt ara" value="${state.exploreQuery}">
        <button type="button" class="btn btn-primary btn-sm" id="btn-search-explore">Ara</button>
      </div>

      <!-- Kategori Hapları -->
      <div class="explore-categories" id="explore-cats">
        ${['Tümü', 'Güzellik & Saç Tasarım', 'Danışmanlık & Sağlık', 'Klinik & Estetik', 'Oto Servis & Bakım', 'Spor & Diyet'].map(cat => `
          <button type="button" class="category-pill ${state.exploreCategory === cat ? 'active' : ''}" data-cat="${cat}">${cat}</button>
        `).join('')}
      </div>

      <div class="quick-check">
        <span>Zaten bir randevunuz var mı?</span>
        <form id="quick-code-form">
          <input type="text" id="quick-code-input" placeholder="SP-XXXXXX" maxlength="12" aria-label="Takip kodu">
          <button type="submit" class="btn btn-secondary btn-sm">${svgIcon('check', 13)} Sorgula</button>
        </form>
      </div>

      <div class="directory-grid" id="directory-cards-container">
        <div style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-muted);">İşletmeler yükleniyor…</div>
      </div>
    </div>
  `;

  container.querySelector('#btn-back-landing').onclick = () => {
    state.activeView = 'landing';
    render();
  };

  container.querySelector('#quick-code-form').onsubmit = (e) => {
    e.preventDefault();
    const code = container.querySelector('#quick-code-input').value.trim();
    if (!code) return toast('Lütfen rezervasyon takip kodunuzu girin.', 'warning');
    state.bookingKey = '';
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
        p_query: state.exploreQuery,
        p_category: state.exploreCategory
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
      return `
        <div class="directory-card">
          <div class="directory-cover">
            ${org.cover_url ? `<img src="${org.cover_url}" alt="" loading="lazy" onerror="this.remove()">` : ''}
            <div class="directory-logo-badge">
              <span>${initials(org.name)}</span>
              ${org.logo_url ? `<img src="${org.logo_url}" alt="" loading="lazy" onerror="this.remove()">` : ''}
            </div>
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
  const shell = document.createElement('div');
  shell.className = 'auth-shell';

  const isManager = state.role === 'manager';
  const isSignup = state.authMode === 'signup';
  const isForgot = state.authMode === 'forgot';

  shell.innerHTML = `
    <div class="auth-art">
      <img src="${logoSrc(isManager ? 'admin' : 'business')}" alt="">
      <div class="auth-art-kicker">${isManager ? 'Sistem Yönetimi' : 'İşletme Portalı'}</div>
      <h2>${isManager ? 'Platformun tamamı, tek panelde.' : 'İşletmenizin günü, tek ekranda.'}</h2>
      <p>${isManager ? 'İşletme sağlığı, lisans anahtarları ve canlı hareketler tek ekranda.' : 'Talepleri onaylayın, takvimi yönetin ve müşterilerinizi hatırlayın.'}</p>
      <ul>
        <li>${svgIcon('check', 14)} ${isManager ? 'İşletme ve lisans metrikleri' : 'Ay, hafta ve gün takvimi'}</li>
        <li>${svgIcon('check', 14)} ${isManager ? 'Canlı kayıt ve giriş akışı' : 'Müşteri geçmişi ve notlar'}</li>
        <li>${svgIcon('check', 14)} ${isManager ? 'Teklif ve fiyat yönetimi' : 'WhatsApp hatırlatma kuyruğu'}</li>
      </ul>
    </div>

    <div class="auth-panel">
      <button type="button" class="btn btn-ghost btn-sm auth-back" id="btn-auth-back">${svgIcon('arrowLeft', 14)} Geri dön</button>

      <span class="hero-pill">${isManager ? 'Sistem yöneticisi' : 'İşletme hesabı'}</span>
      <h2 id="auth-title">
        ${isSignup ? 'Ücretsiz denemenizi başlatın' : (isForgot ? 'Şifrenizi sıfırlayın' : 'Tekrar hoş geldiniz')}
      </h2>
      <p class="auth-sub">
        ${isManager ? 'Bu alan yalnızca yetkili sistem yöneticisine açıktır.' : (isSignup ? '15 gün boyunca tüm özellikler ücretsiz. Kart bilgisi gerekmez.' : 'Devam etmek için işletme hesabınızla giriş yapın.')}
      </p>

      ${!isManager && !isForgot ? `
        <div class="tab-group" style="width:100%; gap:14px;">
          <button type="button" class="tab-btn ${!isSignup ? 'active' : ''}" id="tab-auth-signin">Giriş yap</button>
          <button type="button" class="tab-btn ${isSignup ? 'active' : ''}" id="tab-auth-signup">Hesap oluştur</button>
        </div>
      ` : ''}

      <form id="auth-form">
        <div class="form-group">
          <label for="auth-email">E-posta adresi</label>
          <input type="email" id="auth-email" required autocomplete="email" placeholder="${isManager ? 'yonetici@smartplanner.com' : 'ornek@isletme.com'}">
        </div>

        ${!isForgot ? `
          <div class="form-group">
            <label for="auth-pass">Şifre</label>
            <input type="password" id="auth-pass" required autocomplete="${isSignup ? 'new-password' : 'current-password'}" minlength="6" placeholder="Şifrenizi girin">
          </div>
        ` : ''}

        ${isSignup ? `
          <div class="form-group">
            <label for="auth-org-name">İşletme adı</label>
            <input type="text" id="auth-org-name" required placeholder="Örn: Elit Güzellik Salonu">
          </div>
          <div class="form-group">
            <label for="auth-category">Sektör</label>
            <select id="auth-category">
              <option value="Güzellik & Saç Tasarım">Güzellik & Saç Tasarım (Kuaför/Berber)</option>
              <option value="Danışmanlık & Sağlık">Danışmanlık & Terapi Merkezi</option>
              <option value="Klinik & Estetik">Klinik & Medikal Estetik</option>
              <option value="Oto Servis & Bakım">Oto Servis & Ekspertiz</option>
              <option value="Spor & Diyet">Spor Salonu & Diyetisyen</option>
            </select>
          </div>
          <div class="form-group">
            <label for="auth-phone">İletişim telefonu</label>
            <input type="tel" id="auth-phone" required placeholder="0532 XXX XX XX">
          </div>
        ` : ''}

        <button type="submit" class="btn btn-primary btn-block" id="btn-auth-submit" style="margin-top: 18px;">
          ${isSignup ? 'Hesabı oluştur' : (isForgot ? 'Sıfırlama bağlantısı gönder' : 'Giriş yap')}
        </button>
      </form>

      <div class="auth-links">
        ${!isForgot && !isSignup ? `<a href="#" id="link-forgot-pass">Şifremi unuttum</a>` : ''}
        ${isSignup || isForgot ? `<a href="#" id="link-back-signin">Giriş ekranına dön</a>` : ''}
      </div>
    </div>
  `;

  container.appendChild(shell);
  const card = shell;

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
      btn.textContent = state.authMode === 'signup'
        ? 'Hesabı oluştur'
        : (state.authMode === 'forgot' ? 'Sıfırlama bağlantısı gönder' : 'Giriş yap');
    }
  };
}

// --------------------------------------------------------------------------
// 4. İŞLETME PORTALI (BUSINESS PORTAL)
// --------------------------------------------------------------------------
async function renderBusinessPortal(container) {
  container.innerHTML = '';

  if (!state.currentOrg) {
    const loaded = await loadCurrentOrg();
    if (!loaded) return;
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
    <aside class="sidebar">
      <div class="sidebar-org">
        <div class="sidebar-org-avatar"><img src="${logoSrc('business')}" alt=""></div>
        <div class="sidebar-org-inner" style="flex-direction:column; align-items:flex-start; gap:1px;">
          <span class="org-label">İşletme</span>
          <h2 title="${org.name}">${org.name}</h2>
        </div>
        <span class="license-pill ${org.plan}">
          ${org.plan === 'trial' ? `${remainingDays} gün` : 'Aktif'}
        </span>
      </div>

      <div class="sidebar-section">
        <div class="sidebar-label">Operasyon</div>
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
        </nav>
      </div>

      <div class="sidebar-section">
        <div class="sidebar-label">İlişkiler</div>
        <nav class="sidebar-nav">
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
          <button type="button" class="nav-item ${state.businessTab === 'support' ? 'active' : ''}" data-tab="support">
            ${svgIcon('lifeBuoy')} Destek
          </button>
          <button type="button" class="nav-item ${state.businessTab === 'license' ? 'active' : ''}" data-tab="license">
            ${svgIcon('key')} Lisans &amp; paket
          </button>
        </nav>
      </div>

      <div class="sidebar-footer">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-sidebar-public">
          ${svgIcon('eye', 14)} Randevu sayfam
        </button>
        <button type="button" class="btn btn-pill btn-sm" id="btn-sidebar-license">
          ${svgIcon('key', 12)} Lisans & paket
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

  const publicBtn = layout.querySelector('#btn-sidebar-public');
  if (publicBtn) {
    publicBtn.onclick = () => window.open(`/?r=${org.booking_link}`, '_blank', 'noopener');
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
      case 'support':
        await renderBusinessSupport(mainBox, org);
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
    <div class="page-head">
      <div>
        <div class="page-kicker">İşletme paneli</div>
        <h1>Randevular</h1>
        <p class="page-sub">${new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })} · bugün ${todayAppts.length} randevu</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="btn-open-public">${svgIcon('eye', 14)} Randevu sayfası</button>
        <button type="button" class="btn btn-primary" id="btn-add-quick-appt">${svgIcon('plus', 14)} Yeni randevu</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Bugün</span><span class="kpi-icon">${svgIcon('calendar', 14)}</span></div>
        <div class="kpi-value">${todayAppts.length}</div>
        <div class="kpi-hint">randevu</div>
      </div>
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Onay bekleyen</span><span class="kpi-icon warn">${svgIcon('clock', 14)}</span></div>
        <div class="kpi-value">${pendingAppts.length}</div>
        <div class="kpi-hint">talep</div>
      </div>
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Müşteri</span><span class="kpi-icon">${svgIcon('users', 14)}</span></div>
        <div class="kpi-value">${customers.length}</div>
        <div class="kpi-hint">kayıtlı kişi</div>
      </div>
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Hizmet</span><span class="kpi-icon gold">${svgIcon('scissors', 14)}</span></div>
        <div class="kpi-value">${services.length}</div>
        <div class="kpi-hint">tanımlı</div>
      </div>
    </div>

    <div class="overview-grid">
      <section class="panel">
        <div class="panel-body">
          <div class="tab-group">
            <button type="button" class="tab-btn active" id="tab-sub-pending">Onay bekleyen (${pendingAppts.length})</button>
            <button type="button" class="tab-btn" id="tab-sub-confirmed">Tüm randevular (${confirmedAppts.length})</button>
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
                  ${formatDate(a.starts_at)} · ${svgIcon('phone', 11)} ${a.customer_phone}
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
                  ${formatDate(a.starts_at)} · <span class="status-badge ${statusClass(a.status)}">${a.status}</span> · ${svgIcon('phone', 11)} ${a.customer_phone}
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
        </div>
      </section>

      <aside class="panel side-panel">
        <div class="panel-head">
          <div>
            <div class="panel-title">Randevu sayfanız</div>
            <div class="panel-sub">Müşteriler buradan talep bırakır</div>
          </div>
        </div>
        <div class="panel-body">
          <div class="side-block">
            <div class="side-label">Genel bağlantı</div>
            <div class="side-url">${bookingUrl}</div>
            <div class="side-actions">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-booking-link">${svgIcon('copy', 13)} Kopyala</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-show-qr">${svgIcon('qr', 13)} QR</button>
            </div>
          </div>

          <div class="side-block">
            <div class="side-label">Bugünün ajandası</div>
            <div class="agenda-mini">
              ${todayAppts.length === 0 ? '<p class="faint" style="font-size:11.5px;">Bugün için kayıtlı randevu yok.</p>' : todayAppts.slice().sort((x, y) => x.starts_at.localeCompare(y.starts_at)).slice(0, 5).map(a => `
                <div class="agenda-row">
                  <time>${formatTime(a.starts_at)}</time>
                  <div class="agenda-info">
                    <strong>${a.customer_name}</strong>
                    <span>${a.service_name}</span>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="side-block">
            <div class="side-label">Hızlı işlem</div>
            <div class="stack-sm">
              <button type="button" class="btn btn-secondary btn-sm btn-block" id="btn-open-public-2">${svgIcon('eye', 13)} Randevu sayfasını aç</button>
              <button type="button" class="btn btn-secondary btn-sm btn-block" id="btn-goto-calendar">${svgIcon('calendar', 13)} Takvime git</button>
            </div>
          </div>
        </div>
      </aside>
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

  const openPublic = () => window.open(`/?r=${org.booking_link}`, '_blank', 'noopener');
  box.querySelector('#btn-open-public').onclick = openPublic;
  box.querySelector('#btn-open-public-2').onclick = openPublic;
  box.querySelector('#btn-goto-calendar').onclick = () => {
    state.businessTab = 'calendar';
    renderBusinessPortal(document.getElementById('app'));
  };

  box.querySelectorAll('.btn-quick-view-appt').forEach(btn => {
    btn.onclick = () => {
      const appt = appts.find(a => a.id === btn.getAttribute('data-id'));
      if (appt) state.calendarDate = new Date(appt.starts_at);
      state.businessTab = 'calendar';
      state.calendarView = 'day';
      renderBusinessPortal(document.getElementById('app'));
    };
  });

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
    <div class="page-head">
      <div>
        <div class="page-kicker">İlişkiler</div>
        <h1>Vitrin & profil</h1>
        <p class="page-sub">Müşterilerinizin randevu sayfasında göreceği bilgileri ve fotoğrafları düzenleyin.</p>
      </div>
      <div class="page-actions">
        <a href="/?r=${org.booking_link}" target="_blank" rel="noopener" class="btn btn-secondary">${svgIcon('eye', 14)} Sayfamı önizle</a>
      </div>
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
      render();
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
    <div class="page-head">
      <div>
        <div class="page-kicker">Operasyon</div>
        <h1>Takvim</h1>
        <p class="page-sub">Günlük akışı görün, boş saatlere tıklayarak randevu oluşturun.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="btn-cal-today">Bugün</button>
        <button type="button" class="btn btn-primary" id="btn-new-appt">${svgIcon('plus', 14)} Randevu ekle</button>
      </div>
    </div>

    <div class="calendar-shell">
      <div class="calendar-header" style="padding:11px 14px; margin-bottom:0; border-bottom:1px solid var(--border-subtle);">
        <div class="calendar-nav">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-cal-prev" aria-label="Önceki dönem">${svgIcon('arrowLeft', 13)}</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-cal-next" aria-label="Sonraki dönem">${svgIcon('arrowRight', 13)}</button>
          <h2 id="cal-month-title"></h2>
        </div>

        <div style="display:flex; align-items:center; gap: 10px;">
          <div class="calendar-view-modes">
            <button type="button" class="calendar-view-btn ${viewMode === 'month' ? 'active' : ''}" data-mode="month">Ay</button>
            <button type="button" class="calendar-view-btn ${viewMode === 'week' ? 'active' : ''}" data-mode="week">Hafta</button>
            <button type="button" class="calendar-view-btn ${viewMode === 'day' ? 'active' : ''}" data-mode="day">Gün</button>
          </div>
          <span class="faint" style="font-size:10.5px;">${appts.length} kayıt</span>
        </div>
      </div>
      <div id="calendar-view-container"></div>
    </div>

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
  const daysHeader = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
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
      chip.className = `calendar-event ${statusClass(a.status)}`;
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
    const dStr = localDateStr(date);
    filtered = appts.filter(a => a.starts_at.startsWith(dStr));
    filtered.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  } else {
    const startOfWeek = new Date(date);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setDate(startOfWeek.getDate() - day + 1);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 7);
    filtered = appts.filter(a => {
      const aDate = new Date(a.starts_at);
      return aDate >= startOfWeek && aDate < endOfWeek;
    });
    filtered.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">${svgIcon('calendar', 19)}</div>
        <strong>Bu dönem boş</strong>
        Seçili tarihte kayıtlı randevu bulunmuyor.
      </div>
    `;
    container.className = 'calendar-shell';
    container.style.padding = '8px';
  } else {
    container.style.padding = '10px';
    filtered.forEach(a => {
      const card = document.createElement('div');
      card.className = 'event-card';
      card.style.cursor = 'pointer';
      card.innerHTML = `
        <div class="event-card-accent accent-emerald"></div>
        <div class="event-card-body">
          <div class="event-card-info">
            <div class="event-card-title">${a.customer_name} — ${a.service_name}</div>
            <div class="event-card-meta">
              <strong style="color:var(--primary);">${formatTime(a.starts_at)}</strong> · ${formatDate(a.starts_at, false)} · ${svgIcon('phone', 11)} ${a.customer_phone}
              <span class="status-badge ${statusClass(a.status)}">${a.status}</span>
            </div>
          </div>
          <div class="event-card-actions">
            <span class="btn btn-secondary btn-sm">Düzenle</span>
          </div>
        </div>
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
    <div class="page-head">
      <div>
        <div class="page-kicker">Operasyon</div>
        <h1>Hizmetler & çalışma saatleri</h1>
        <p class="page-sub">Süre ve fiyatlar randevu sayfasına, çalışma saatleri müsaitlik hesabına yansır.</p>
      </div>
    </div>

    <div class="services-shell">
      <section class="panel">
        <div class="panel-head">
          <div><div class="panel-title">Hizmetler</div><div class="panel-sub">${services.length} hizmet tanımlı</div></div>
        </div>
        <div class="panel-body">
          <form id="form-add-service" class="subtle-box" style="margin-bottom:12px;">
            <div class="form-group">
              <label for="new-svc-name">Hizmet adı</label>
              <input type="text" id="new-svc-name" required placeholder="Örn: Saç kesimi">
            </div>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 8px;">
              <div class="form-group">
                <label for="new-svc-duration">Süre (dk)</label>
                <input type="number" id="new-svc-duration" required min="5" max="480" value="30">
              </div>
              <div class="form-group">
                <label for="new-svc-price">Fiyat (₺)</label>
                <input type="number" id="new-svc-price" min="0" value="0">
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-sm btn-block">${svgIcon('plus', 13)} Hizmet ekle</button>
          </form>

          <div class="list-stack">
            ${services.length === 0 ? '<div class="empty-state">Henüz hizmet eklenmedi.</div>' : services.map(s => `
              <div class="list-row">
                <div>
                  <div class="row-title">${s.name}</div>
                  <div class="row-sub">${s.duration_minutes} dakika · ₺${s.price || 0}</div>
                </div>
                <button type="button" class="btn btn-danger btn-sm btn-del-svc" data-id="${s.id}">Sil</button>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div><div class="panel-title">Çalışma saatleri</div><div class="panel-sub">Kapalı günler randevuya açılmaz</div></div>
        </div>
        <div class="panel-body">
          <div style="display:flex; flex-direction:column; gap: 6px;" id="bh-list-container"></div>
          <p class="faint" style="font-size:10.5px; margin-top:10px;">Saatler Europe/Istanbul diliminde uygulanır.</p>
        </div>
      </section>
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
    row.className = 'hours-row';
    const isClosed = existing ? existing.is_closed : (i === 0);
    const openVal = existing?.opens_at?.slice(0, 5) || '09:00';
    const closeVal = existing?.closes_at?.slice(0, 5) || '18:00';

    row.innerHTML = `
      <strong>${days[i]}</strong>
      <label style="display:flex; align-items:center; gap:4px; font-size:10.5px; margin:0; cursor:pointer; text-transform:none; letter-spacing:0; color:var(--text-muted);">
        <input type="checkbox" id="bh-closed-${i}" ${isClosed ? 'checked' : ''} style="width:auto;"> Kapalı
      </label>
      <input type="time" id="bh-open-${i}" value="${openVal}" ${isClosed ? 'disabled' : ''}>
      <span class="faint">–</span>
      <input type="time" id="bh-close-${i}" value="${closeVal}" ${isClosed ? 'disabled' : ''}>
      <button type="button" class="btn btn-secondary btn-sm" id="bh-save-${i}">Kaydet</button>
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
    <div class="page-head">
      <div>
        <div class="page-kicker">İlişkiler</div>
        <h1>Müşteriler</h1>
        <p class="page-sub">${customers.length} kayıtlı müşteri · randevu geçmişinden otomatik oluşur.</p>
      </div>
      <div class="page-actions">
        <div class="search-box" style="display:flex; align-items:center; gap:6px; background:var(--bg-surface); border:1px solid var(--border-medium); border-radius:var(--radius-full); padding:4px 10px;">
          ${svgIcon('search', 14)}
          <input type="search" id="cust-search" placeholder="İsim veya telefon ara" style="border:none; box-shadow:none; min-height:26px; padding:2px; width:190px; font-size:12px; background:transparent;">
        </div>
      </div>
    </div>

    <section class="panel">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Müşteri</th>
              <th>Telefon</th>
              <th>Ziyaret</th>
              <th>Son randevu</th>
              <th>İletişim izni</th>
            </tr>
          </thead>
          <tbody id="cust-body">
            ${customers.length === 0 ? '<tr><td colspan="5"><div class="empty-state">Henüz müşteri kaydı yok.</div></td></tr>' : customers.map(c => {
              const mine = appts.filter(a => a.customer_phone === c.phone);
              const last = mine[0]?.starts_at;
              return `
                <tr data-search="${(c.name + ' ' + c.phone).toLocaleLowerCase('tr-TR')}">
                  <td>
                    <div class="cell-person">
                      <span class="cell-avatar">${initials(c.name)}</span>
                      <span><span class="cell-strong">${c.name}</span>${c.notes ? `<small>${c.notes}</small>` : ''}</span>
                    </div>
                  </td>
                  <td>${c.phone}</td>
                  <td class="cell-num">${mine.length}</td>
                  <td>${last ? formatDate(last, false) : '—'}</td>
                  <td><span class="status-badge ${c.consent_given ? 'st-onaylandi' : 'st-iptal'}">${c.consent_given ? 'İzinli' : 'İzinsiz'}</span></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  const search = box.querySelector('#cust-search');
  if (search) {
    search.oninput = () => {
      const q = search.value.trim().toLocaleLowerCase('tr-TR');
      box.querySelectorAll('#cust-body tr[data-search]').forEach(tr => {
        tr.style.display = tr.getAttribute('data-search').includes(q) ? '' : 'none';
      });
    };
  }
}

async function renderBusinessReviews(box, org) {
  const reviews = await api(`/rest/v1/reviews?organization_id=eq.${org.id}&order=created_at.desc`);
  const total = reviews.length;
  const avg = total ? reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / total : 0;
  const dist = [5, 4, 3, 2, 1].map(n => ({ n, count: reviews.filter(r => Number(r.rating) === n).length }));

  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">İlişkiler</div>
        <h1>Değerlendirmeler</h1>
        <p class="page-sub">Müşteri puanları randevu sayfasından gerçek olarak toplanır.</p>
      </div>
    </div>

    <div class="overview-grid">
      <section class="panel">
        <div class="panel-head">
          <div><div class="panel-title">Tüm yorumlar</div><div class="panel-sub">${total} değerlendirme</div></div>
        </div>
        <div class="panel-body">
          ${total === 0 ? '<div class="empty-state"><div class="empty-icon">' + svgIcon('star', 19) + '</div><strong>Henüz değerlendirme yok</strong>Randevu sayfanızdan gelen yorumlar burada listelenir.</div>' : `
            <div class="stack-sm">
              ${reviews.map(r => `
                <article class="review-card">
                  <div class="review-head">
                    <div class="review-who">
                      <span class="cell-avatar">${initials(r.reviewer)}</span>
                      <div>
                        <div class="cell-strong" style="font-size:12.5px;">${r.reviewer}</div>
                        <div class="review-stars">${'★'.repeat(Number(r.rating) || 0)}<span class="faint">${'★'.repeat(5 - (Number(r.rating) || 0))}</span></div>
                      </div>
                    </div>
                    <span class="faint" style="font-size:10px;">${r.created_at ? formatDate(r.created_at, false) : ''}</span>
                  </div>
                  <p class="review-comment">${r.comment || 'Yorum yazılmadı.'}</p>
                  ${r.reply ? `<div class="review-reply"><strong>İşletme yanıtı:</strong> ${r.reply}</div>` : `
                    <form class="review-reply-form" data-id="${r.id}">
                      <input type="text" placeholder="Bu yoruma yanıt yazın…" required maxlength="400">
                      <button type="submit" class="btn btn-secondary btn-sm">Yanıtla</button>
                    </form>
                  `}
                </article>
              `).join('')}
            </div>
          `}
        </div>
      </section>

      <aside class="panel">
        <div class="panel-head"><div class="panel-title">Puan dağılımı</div></div>
        <div class="panel-body">
          <div class="rating-summary" style="grid-template-columns:1fr;">
            <div style="text-align:center;">
              <div class="rating-score">${avg ? avg.toFixed(1) : '—'}</div>
              <div class="rating-stars" style="justify-content:center;">${'★'.repeat(Math.round(avg))}<span class="faint">${'★'.repeat(5 - Math.round(avg))}</span></div>
              <div class="rating-count">${total} değerlendirme</div>
            </div>
            <div class="rating-bars">
              ${dist.map(d => `
                <div class="rating-bar-row">
                  <span>${d.n} ${svgIcon('star', 9)}</span>
                  <div class="rating-track"><div class="rating-fill" style="width:${total ? Math.round(d.count / total * 100) : 0}%"></div></div>
                  <span style="width:14px; text-align:right;">${d.count}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </aside>
    </div>
  `;

  box.querySelectorAll('.review-reply-form').forEach(form => {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const btn = form.querySelector('button');
      btn.disabled = true;
      try {
        await api('/rest/v1/rpc/reply_to_review', {
          method: 'POST',
          body: JSON.stringify({ review_id: form.getAttribute('data-id'), reply_text: input.value.trim() })
        });
        toast('Yanıtınız kaydedildi.', 'success');
        await renderBusinessReviews(box, org);
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    };
  });
}

async function renderBusinessPerformance(box, org) {
  const appts = await api(`/rest/v1/appointments?organization_id=eq.${org.id}`);
  const total = appts.length;
  const comp = appts.filter(a => ['Tamamlandı', 'Geldi'].includes(a.status)).length;
  const cancelled = appts.filter(a => a.status === 'İptal').length;
  const noShow = appts.filter(a => a.status === 'Gelmedi').length;
  const pct = n => total ? Math.round(n / total * 100) : 0;

  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('tr-TR', { month: 'short' }), count: 0 });
  }
  appts.forEach(a => {
    const bucket = months.find(m => a.starts_at.startsWith(m.key));
    if (bucket) bucket.count++;
  });
  const maxCount = Math.max(1, ...months.map(m => m.count));

  const serviceCounts = {};
  appts.forEach(a => {
    const key = a.service_name || 'Diğer';
    serviceCounts[key] = (serviceCounts[key] || 0) + 1;
  });
  const topServices = Object.entries(serviceCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);

  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">Analitik</div>
        <h1>Performans</h1>
        <p class="page-sub">Kayıtlı randevulardan hesaplanır; tahmini değer içermez.</p>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Toplam randevu</span><span class="kpi-icon">${svgIcon('calendar', 14)}</span></div>
        <div class="kpi-value">${total}</div><div class="kpi-hint">tüm kayıtlar</div>
      </div>
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Tamamlanma</span><span class="kpi-icon">${svgIcon('check', 14)}</span></div>
        <div class="kpi-value">${pct(comp)}%</div><div class="kpi-hint">${comp} randevu</div>
      </div>
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">İptal</span><span class="kpi-icon warn">${svgIcon('close', 14)}</span></div>
        <div class="kpi-value">${pct(cancelled)}%</div><div class="kpi-hint">${cancelled} randevu</div>
      </div>
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Gelmeme</span><span class="kpi-icon danger">${svgIcon('user', 14)}</span></div>
        <div class="kpi-value">${pct(noShow)}%</div><div class="kpi-hint">${noShow} randevu</div>
      </div>
    </div>

    <div class="overview-grid">
      <section class="panel">
        <div class="panel-head">
          <div><div class="panel-title">Son 6 ay</div><div class="panel-sub">Aylık randevu hacmi</div></div>
        </div>
        <div class="panel-body">
          <div class="bar-chart">
            ${months.map(m => `
              <div class="bar-col" title="${m.count} randevu">
                <span class="bar-value">${m.count}</span>
                <div class="bar" style="height:${Math.max(4, Math.round(m.count / maxCount * 100))}%"></div>
              </div>
            `).join('')}
          </div>
          <div class="bar-labels">${months.map(m => `<div>${m.label}</div>`).join('')}</div>
        </div>
      </section>

      <aside class="panel">
        <div class="panel-head"><div class="panel-title">En çok tercih edilen hizmetler</div></div>
        <div class="panel-body">
          ${topServices.length === 0 ? '<div class="empty-state" style="padding:18px;">Veri yok.</div>' : `
            <div class="list-stack">
              ${topServices.map(([name, count]) => `
                <div class="list-row">
                  <div class="row-title">${name}</div>
                  <span class="license-pill">${count}</span>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </aside>
    </div>
  `;
}

async function renderBusinessNotifications(box, org) {
  const logs = await api(`/rest/v1/whatsapp_logs?organization_id=eq.${org.id}`);

  let wa = { status: 'unknown', configured: false, message: 'Sağlayıcı durumu okunamadı.' };
  try {
    const res = await fetch('/api/whatsapp/status');
    if (res.ok) wa = await res.json();
  } catch (e) {}

  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">İletişim</div>
        <h1>Bildirimler</h1>
        <p class="page-sub">Randevu hatırlatmaları kuyruğa alınır; sağlayıcı bağlıysa gönderilir.</p>
      </div>
    </div>

    <div class="overview-grid">
      <section class="panel">
        <div class="panel-head">
          <div><div class="panel-title">WhatsApp kuyruğu</div><div class="panel-sub">${logs.length} kayıt</div></div>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Alıcı</th><th>Mesaj</th><th>Durum</th></tr></thead>
            <tbody>
              ${logs.length === 0 ? '<tr><td colspan="3"><div class="empty-state">Kuyruk boş. Randevular oluştukça hatırlatmalar burada görünür.</div></td></tr>' : logs.map(l => `
                <tr>
                  <td class="cell-strong">${l.recipient_name || '—'}</td>
                  <td>${l.message_type || 'Hatırlatma'}</td>
                  <td><span class="status-badge ${l.status === 'sent' ? 'st-onaylandi' : 'st-bekliyor'}">${l.status === 'sent' ? 'Gönderildi' : 'Kuyrukta'}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <aside class="panel">
        <div class="panel-head"><div class="panel-title">Sağlayıcı durumu</div></div>
        <div class="panel-body">
          <div class="wa-status">
            <span class="wa-dot ${wa.configured ? 'on' : 'off'}"></span>
            <div>
              <strong style="display:block; color:var(--text-main); font-size:12px; margin-bottom:2px;">${wa.configured ? 'Bağlantı doğrulanmayı bekliyor' : 'Yönetici kurulumu bekleniyor'}</strong>
              ${wa.configured ? 'Kimlik bilgileri tanımlı; otomatik gönderim doğrulanmadı.' : 'WhatsApp servisi henüz etkinleştirilmedi.'}
            </div>
          </div>
          <p class="faint" style="font-size:10.5px; margin-top:10px; line-height:1.55;">Bağlantı bilgileri ve gönderim ayarları yalnızca platform yöneticisi tarafından yönetilir. İşletme panelinden değiştirilemez.</p>
        </div>
      </aside>
    </div>
  `;
}

async function renderBusinessSupport(box, org) {
  let tickets = [];
  let loadError = '';
  try {
    tickets = await api(`/rest/v1/support_tickets?organization_id=eq.${org.id}&order=created_at.desc`);
  } catch (e) {
    loadError = 'Destek merkezi henüz hazır değil. Lütfen yönetici ile iletişime geçin.';
  }

  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">İşletme desteği</div>
        <h1>Destek masası</h1>
        <p class="page-sub">Kurulum, WhatsApp veya günlük kullanımda takıldığınız yerde bize yazın. Talepler doğrudan yönetici ekibine düşer.</p>
      </div>
    </div>

    <div class="support-layout">
      <section class="panel">
        <div class="panel-head"><div><div class="panel-title">Yeni destek talebi</div><div class="panel-sub">Genellikle aynı gün yanıtlanır</div></div></div>
        <div class="panel-body">
          <form id="form-support-ticket">
            <div class="form-group">
              <label for="ticket-subject">Konu</label>
              <input type="text" id="ticket-subject" maxlength="160" required placeholder="Örn: WhatsApp hatırlatmaları çalışmıyor">
            </div>
            <div class="form-grid-2">
              <div class="form-group">
                <label for="ticket-category">Kategori</label>
                <select id="ticket-category">
                  ${Object.entries(SUPPORT_CATEGORY).map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label for="ticket-priority">Öncelik</label>
                <select id="ticket-priority">
                  ${Object.entries(SUPPORT_PRIORITY).map(([value, label]) => `<option value="${value}" ${value === 'normal' ? 'selected' : ''}>${label}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="form-group">
              <label for="ticket-message">Talebiniz</label>
              <textarea id="ticket-message" rows="6" maxlength="4000" required placeholder="Ne oldu, ne zaman başladı ve ne yapmaya çalışıyordunuz?"></textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-block">${svgIcon('message', 14)} Talebi gönder</button>
          </form>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><div class="panel-title">Taleplerim</div><div class="panel-sub">${tickets.length} kayıt</div></div></div>
        <div class="panel-body">
          ${loadError ? `<div class="empty-state"><strong>Destek merkezi hazır değil</strong>${escapeHtml(loadError)}</div>` : ''}
          ${!loadError && tickets.length === 0 ? '<div class="empty-state"><div class="empty-icon">' + svgIcon('lifeBuoy', 20) + '</div><strong>Henüz destek talebiniz yok</strong>İlk talebinizi soldaki formdan oluşturabilirsiniz.</div>' : ''}
          <div class="ticket-list">
            ${tickets.map(t => `
              <article class="ticket-card">
                <div class="ticket-head">
                  <div style="min-width:0;">
                    <div class="ticket-subject">${escapeHtml(t.subject)}</div>
                    <div class="ticket-meta">${escapeHtml(SUPPORT_CATEGORY[t.category] || t.category)} · ${formatDate(t.created_at)}</div>
                  </div>
                  <span class="ticket-badge ${(SUPPORT_STATUS[t.status] || SUPPORT_STATUS.open).cls}">${(SUPPORT_STATUS[t.status] || SUPPORT_STATUS.open).label}</span>
                </div>
                <p class="ticket-message">${escapeHtml(t.message)}</p>
                ${t.admin_reply ? `<div class="ticket-reply"><strong>Yönetici yanıtı</strong><p>${escapeHtml(t.admin_reply)}</p></div>` : '<div class="ticket-waiting">Yönetici yanıtı bekleniyor</div>'}
              </article>
            `).join('')}
          </div>
        </div>
      </section>
    </div>
  `;

  const form = box.querySelector('#form-support-ticket');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const subject = box.querySelector('#ticket-subject').value.trim();
    const message = box.querySelector('#ticket-message').value.trim();
    const category = box.querySelector('#ticket-category').value;
    const priority = box.querySelector('#ticket-priority').value;
    if (subject.length < 3 || message.length < 5) return toast('Konu ve mesaj alanlarını doldurun.', 'error');
    try {
      await api('/rest/v1/support_tickets', {
        method: 'POST',
        body: JSON.stringify({
          organization_id: org.id,
          subject,
          message,
          category,
          priority,
          created_by: state.user?.email || org.email || ''
        })
      });
      toast('Destek talebiniz yönetici ekibine iletildi.', 'success');
      await renderBusinessSupport(box, org);
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

async function renderBusinessLicense(box, org) {
  const planName = { trial: 'Deneme', basic: 'Temel', premium: 'Gelişmiş' }[org.plan] || org.plan;
  const remaining = org.trial_expires_at
    ? Math.max(0, Math.ceil((new Date(org.trial_expires_at).getTime() - Date.now()) / 86400000))
    : null;

  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">Hesap</div>
        <h1>Lisans & paket</h1>
        <p class="page-sub">Paketinizi yükseltmek için yöneticiden aldığınız anahtarı girin.</p>
      </div>
    </div>

    <div class="license-grid">
      <div class="plan-hero">
        <div class="plan-label">Mevcut paket</div>
        <h2>${planName}</h2>
        <p>${org.plan === 'trial' ? 'Deneme süreci' : (org.plan === 'premium' ? 'Gelişmiş özellikler' : 'Süresiz temel paket')}</p>
        ${org.plan === 'trial' ? `
          <div class="plan-count"><strong>${remaining ?? 0}</strong><span>gün kaldı</span></div>
          <p>Bitiş: ${org.trial_expires_at ? formatDate(org.trial_expires_at, false) : '—'}</p>
        ` : `<div class="plan-count"><strong>∞</strong><span>süresiz</span></div>`}
        <ul class="plan-features">
          <li>${svgIcon('check', 13)} Randevu takvimi ve müşteri kayıtları</li>
          <li>${svgIcon('check', 13)} Çevrimiçi randevu sayfası ve QR kod</li>
          <li>${svgIcon('check', 13)} WhatsApp hatırlatma kuyruğu</li>
        </ul>
      </div>

      <section class="panel">
        <div class="panel-head">
          <div><div class="panel-title">Lisans anahtarı etkinleştir</div><div class="panel-sub">Anahtar tek işletmeye bağlanır</div></div>
        </div>
        <div class="panel-body">
          <form id="form-act-key">
            <div class="form-group">
              <label for="act-key">Lisans anahtarı</label>
              <input type="text" id="act-key" class="key-input" required placeholder="SP-XX-XXXX-YYYY" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text">
            </div>
            <button type="submit" id="btn-act-key" class="btn btn-primary btn-block">${svgIcon('key', 13)} Etkinleştir</button>
            <p class="form-hint" id="act-key-hint" role="status" aria-live="polite"></p>
          </form>
          <p class="faint" style="font-size:10.5px; margin-top:10px; line-height:1.55;">Anahtar tek bir işletmeye bağlanır. Daha önce başka bir işletmede kullanıldıysa etkinleştirme reddedilir.</p>
        </div>
      </section>
    </div>
  `;
  box.querySelector('#form-act-key').onsubmit = async (e) => {
    e.preventDefault();
    const input = box.querySelector('#act-key');
    const submit = box.querySelector('#btn-act-key');
    const hint = box.querySelector('#act-key-hint');
    const rawKey = (input.value || '').trim().toUpperCase();
    const planLabels = { trial: 'Deneme', basic: 'Temel', premium: 'Gelişmiş' };

    const setHint = (text, tone = '') => {
      hint.textContent = text || '';
      hint.className = `form-hint${tone ? ` is-${tone}` : ''}`;
    };

    if (rawKey.length < 6) {
      setHint('Lisans anahtarı çok kısa. Örnek biçim: SP-BS-1234-5678', 'error');
      input.focus();
      return;
    }

    submit.disabled = true;
    submit.innerHTML = `${svgIcon('refresh', 13)} Etkinleştiriliyor…`;
    setHint('');

    try {
      const result = await api('/rest/v1/rpc/activate_license_key', {
        method: 'POST',
        body: JSON.stringify({ key_input: rawKey })
      });
      const activatedPlan = planLabels[result?.plan] || result?.plan || 'yeni paket';
      const expires = result?.expires_at ? ` · Bitiş: ${formatDate(result.expires_at, false)}` : '';
      await loadCurrentOrg();
      toast(`Lisans etkinleştirildi: ${activatedPlan}${expires}`, 'success');
      render();
    } catch (err) {
      setHint(err.message || 'Lisans etkinleştirilemedi.', 'error');
      toast(err.message || 'Lisans etkinleştirilemedi.', 'error');
      input.value = rawKey;
      submit.disabled = false;
      submit.innerHTML = `${svgIcon('key', 13)} Etkinleştir`;
    }
  };
}

// --------------------------------------------------------------------------
// 5. YÖNETİCİ PORTALI (MANAGEMENT PORTAL)
// --------------------------------------------------------------------------
async function renderManagerPortal(container) {
  container.innerHTML = '';

  const [metrics, keys, notifs, supportTickets] = await Promise.all([
    api('/rest/v1/rpc/manager_business_metrics', { method: 'POST', body: '{}' }),
    api('/rest/v1/rpc/manager_keys', { method: 'POST', body: '{}' }),
    api('/rest/v1/rpc/manager_notifications', { method: 'POST', body: '{}' }).catch(() => null),
    api('/rest/v1/rpc/manager_support_tickets', { method: 'POST', body: '{}' }).catch(() => [])
  ]);

  const unreadCount = notifs ? notifs.filter(n => !n.is_read).length : 0;
  const openSupportCount = supportTickets.filter(t => ['open', 'in_progress'].includes(t.status)).length;
  const activeCount = metrics.filter(m => m.license_status === 'active').length;
  const trialCount = metrics.filter(m => m.plan === 'trial').length;
  const totalAppts = metrics.reduce((sum, m) => sum + Number(m.total || 0), 0);
  const totalCustomers = metrics.reduce((sum, m) => sum + Number(m.customer_count || 0), 0);

  const layout = document.createElement('div');
  layout.className = 'portal-layout';

  layout.innerHTML = `
    <aside class="sidebar">
      <div class="sidebar-org admin-org">
        <div class="sidebar-org-avatar"><img src="${logoSrc('admin')}" alt=""></div>
        <div class="sidebar-org-inner" style="flex-direction:column; align-items:flex-start; gap:1px;">
          <span class="org-label">Platform</span>
          <h2>Yönetim Merkezi</h2>
        </div>
      </div>

      <div class="sidebar-section">
        <div class="sidebar-label">Platform</div>
        <nav class="sidebar-nav">
          <button type="button" class="nav-item ${state.managerTab === 'notifications' ? 'active' : ''}" data-tab="notifications">
            ${svgIcon('bell')} Canlı akış ${unreadCount > 0 ? `<span class="badge">${unreadCount}</span>` : ''}
          </button>
          <button type="button" class="nav-item ${state.managerTab === 'businesses' ? 'active' : ''}" data-tab="businesses">
            ${svgIcon('building')} İşletmeler
          </button>
          <button type="button" class="nav-item ${state.managerTab === 'licenses' ? 'active' : ''}" data-tab="licenses">
            ${svgIcon('key')} Lisanslar
          </button>
          <button type="button" class="nav-item ${state.managerTab === 'support' ? 'active' : ''}" data-tab="support">
            ${svgIcon('lifeBuoy')} Destek masası ${openSupportCount > 0 ? `<span class="badge">${openSupportCount}</span>` : ''}
          </button>
        </nav>
      </div>

      <div class="sidebar-section">
        <div class="sidebar-label">Ticari</div>
        <nav class="sidebar-nav">
          <button type="button" class="nav-item ${state.managerTab === 'reports' ? 'active' : ''}" data-tab="reports">
            ${svgIcon('chart')} Raporlar
          </button>
          <button type="button" class="nav-item ${state.managerTab === 'proposal' ? 'active' : ''}" data-tab="proposal">
            ${svgIcon('mail')} Teklif taslağı
          </button>
          <button type="button" class="nav-item ${state.managerTab === 'settings' ? 'active' : ''}" data-tab="settings">
            ${svgIcon('sliders')} Fiyat & WhatsApp
          </button>
        </nav>
      </div>
    </aside>

    <section class="portal-main">
      <div class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi">
          <div class="kpi-top"><span class="kpi-label">İşletme</span><span class="kpi-icon">${svgIcon('building', 14)}</span></div>
          <div class="kpi-value">${metrics.length}</div><div class="kpi-hint">${activeCount} aktif lisans</div>
        </div>
        <div class="kpi">
          <div class="kpi-top"><span class="kpi-label">Denemede</span><span class="kpi-icon gold">${svgIcon('clock', 14)}</span></div>
          <div class="kpi-value">${trialCount}</div><div class="kpi-hint">işletme</div>
        </div>
        <div class="kpi">
          <div class="kpi-top"><span class="kpi-label">Randevu</span><span class="kpi-icon">${svgIcon('calendar', 14)}</span></div>
          <div class="kpi-value">${totalAppts}</div><div class="kpi-hint">platform geneli</div>
        </div>
        <div class="kpi">
          <div class="kpi-top"><span class="kpi-label">Müşteri</span><span class="kpi-icon">${svgIcon('users', 14)}</span></div>
          <div class="kpi-value">${totalCustomers}</div><div class="kpi-hint">kayıtlı kişi</div>
        </div>
      </div>

      <div id="manager-content">
        <div style="padding: 40px; text-align: center; color: var(--text-muted);">Yükleniyor…</div>
      </div>
    </section>
  `;

  container.appendChild(layout);
  const mainBox = layout.querySelector('#manager-content');

  async function loadManagerTab(tabKey, businessId = null) {
    state.managerTab = tabKey;
    if (businessId) state.managerBusinessId = businessId;
    layout.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
      const target = tabKey === 'businessDetail' ? 'businesses' : tabKey;
      btn.classList.toggle('active', btn.getAttribute('data-tab') === target);
    });
    const mainSection = layout.querySelector('.portal-main');
    const kpiGrid = mainSection.querySelector(':scope > .kpi-grid') || mainBox.querySelector('.kpi-grid');
    if (kpiGrid && kpiGrid.parentElement !== mainSection) {
      mainSection.insertBefore(kpiGrid, mainBox);
    }
    const hideKpi = ['businessDetail', 'support', 'settings'].includes(tabKey);
    if (kpiGrid) kpiGrid.style.display = hideKpi ? 'none' : '';
    mainBox.innerHTML = '<div style="padding: 40px; text-align: center; color: var(--text-muted);">Yükleniyor…</div>';

    try {
    if (tabKey === 'notifications') {
      const freshNotifs = await api('/rest/v1/rpc/manager_notifications', { method: 'POST', body: '{}' });
      renderManagerLiveNotifications(mainBox, freshNotifs, layout);
    } else if (tabKey === 'businesses') {
      const freshMetrics = await api('/rest/v1/rpc/manager_business_metrics', { method: 'POST', body: '{}' });
      renderManagerBusinesses(mainBox, freshMetrics, (id) => loadManagerTab('businessDetail', id));
    } else if (tabKey === 'businessDetail') {
      await renderManagerBusinessDetail(mainBox, state.managerBusinessId, {
        onBack: () => loadManagerTab('businesses'),
        onSupport: () => loadManagerTab('support')
      });
    } else if (tabKey === 'licenses') {
      const freshKeys = await api('/rest/v1/rpc/manager_keys', { method: 'POST', body: '{}' });
      renderManagerLicenses(mainBox, freshKeys);
    } else if (tabKey === 'reports') {
      const freshMetrics = await api('/rest/v1/rpc/manager_business_metrics', { method: 'POST', body: '{}' });
      renderManagerReports(mainBox, freshMetrics);
    } else if (tabKey === 'proposal') {
      const freshMetrics = await api('/rest/v1/rpc/manager_business_metrics', { method: 'POST', body: '{}' });
      renderManagerProposal(mainBox, freshMetrics);
    } else if (tabKey === 'support') {
      await renderManagerSupport(mainBox);
    } else if (tabKey === 'settings') {
      await renderManagerSettings(mainBox);
    }
    } catch (err) {
      mainBox.innerHTML = `<div class="panel"><div class="panel-body"><h2>Bu bölüm yüklenemedi</h2><p>Sunucu ayarları veya bağlantı kontrol edilmeli.</p><p class="muted">${escapeHtml(err.message || 'Bağlantı hatası')}</p><button class="btn btn-secondary" id="retry-tab">Tekrar dene</button></div></div>`;
      mainBox.querySelector('#retry-tab').onclick = () => loadManagerTab(tabKey);
    }

    const pageHead = mainBox.querySelector('.page-head');
    if (pageHead && kpiGrid) pageHead.after(kpiGrid);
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
    <div class="page-head">
      <div>
        <div class="page-kicker">Canlı akış</div>
        <h1>Hareketler</h1>
        <p class="page-sub">İşletme kayıtları, oturum açmalar ve randevu hareketleri.</p>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="btn-mark-all-read">${svgIcon('check', 13)} Tümünü okundu işaretle</button>
    </div>

    <div class="notif-feed-container">
      ${notifs.length === 0 ? '<div class="panel"><div class="empty-state">Henüz hareket kaydı yok.</div></div>' : ''}
      ${notifs.map(n => {
        let iconClass = 'notif-icon-signup';
        let iconSvg = svgIcon('plus', 15);
        if (n.type === 'login') { iconClass = 'notif-icon-login'; iconSvg = svgIcon('user', 15); }
        if (n.type === 'booking') { iconClass = 'notif-icon-booking'; iconSvg = svgIcon('calendar', 15); }
        if (n.type === 'review') { iconClass = 'notif-icon-review'; iconSvg = svgIcon('star', 15); }

        return `
          <div class="notif-item ${!n.is_read ? 'unread' : ''}">
            <div class="notif-icon-box ${iconClass}">${iconSvg}</div>
            <div style="flex:1; min-width:0;">
              <div class="row-between">
                <span class="notif-title">${n.title}</span>
                <span class="notif-time">${formatDate(n.created_at)}</span>
              </div>
              <p class="notif-text">${n.message}</p>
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

function renderManagerBusinesses(box, metrics, onManage = null) {
  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">Platform</div>
        <h1>İşletmeler</h1>
        <p class="page-sub">${metrics.length} kayıtlı işletme · paket ve kullanım özeti.</p>
      </div>
      <div class="page-actions">
        <div style="display:flex; align-items:center; gap:6px; background:var(--bg-surface); border:1px solid var(--border-medium); border-radius:var(--radius-full); padding:4px 10px;">
          ${svgIcon('search', 14)}
          <input type="search" id="biz-search" placeholder="İşletme ara" style="border:none; box-shadow:none; min-height:26px; padding:2px; width:190px; font-size:12px; background:transparent;">
        </div>
      </div>
    </div>

    <section class="panel">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>İşletme</th>
              <th>Kategori</th>
              <th>Paket</th>
              <th>Randevu</th>
              <th>Müşteri</th>
              <th>Puan</th>
              <th></th>
            </tr>
          </thead>
          <tbody id="biz-body">
            ${metrics.length === 0 ? '<tr><td colspan="7"><div class="empty-state">Henüz işletme kaydı yok.</div></td></tr>' : metrics.map(m => `
              <tr data-search="${(m.business_name + ' ' + (m.owner_email || '')).toLocaleLowerCase('tr-TR')}">
                <td>
                  <div class="cell-person">
                    <span class="cell-avatar">${initials(m.business_name)}</span>
                    <span><span class="cell-strong">${m.business_name}</span><small>${m.owner_email || '—'}</small></span>
                  </div>
                </td>
                <td>${m.category || '—'}</td>
                <td><span class="license-pill ${m.plan}">${m.plan === 'trial' ? 'Deneme' : (m.plan === 'premium' ? 'Gelişmiş' : 'Temel')}</span></td>
                <td class="cell-num">${m.total}</td>
                <td class="cell-num">${m.customer_count}</td>
                <td>${m.avg_rating ? `<span style="color:var(--gold); font-weight:700;">★ ${m.avg_rating}</span> <span class="faint">(${m.review_count})</span>` : '<span class="faint">—</span>'}</td>
                <td style="text-align:right;"><button type="button" class="btn btn-secondary btn-sm" data-manage="${m.business_id}">${svgIcon('settings', 12)} Yönet</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  box.querySelectorAll('[data-manage]').forEach(btn => {
    btn.onclick = () => onManage?.(btn.getAttribute('data-manage'));
  });

  const search = box.querySelector('#biz-search');
  if (search) {
    search.oninput = () => {
      const q = search.value.trim().toLocaleLowerCase('tr-TR');
      box.querySelectorAll('#biz-body tr[data-search]').forEach(tr => {
        tr.style.display = tr.getAttribute('data-search').includes(q) ? '' : 'none';
      });
    };
  }
}

function renderManagerLicenses(box, keys) {
  keys = Array.isArray(keys) ? keys : [];
  const statusLabel = { unused: 'Kullanılmamış', active: 'Aktif', expired: 'Süresi dolmuş', cancelled: 'İptal' };
  const planLabel = plan => (plan === 'trial' ? 'Deneme' : (plan === 'premium' ? 'Gelişmiş' : 'Temel'));
  const keyRowHtml = k => `
              <tr>
                <td class="cell-strong">${escapeHtml(k.customer || 'İsimsiz Müşteri')}</td>
                <td><span class="license-pill ${escapeHtml(k.plan || 'trial')}">${planLabel(k.plan)}</span></td>
                <td><div class="key-cell"><code class="mono">${escapeHtml(k.key_code || `${k.key_prefix || ''}…`)}</code><button type="button" class="key-copy" data-copy-key="${escapeHtml(k.key_code || '')}" title="Anahtarı kopyala" aria-label="Anahtarı kopyala">${svgIcon('copy', 13)}</button></div></td>
                <td><span class="license-pill ${escapeHtml(k.status || 'unused')}">${statusLabel[k.status] || escapeHtml(k.status || '—')}</span></td>
                <td>${k.created_at ? formatDate(k.created_at, false) : '—'}</td>
              </tr>
            `;
  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">Platform</div>
        <h1>Lisans anahtarları</h1>
        <p class="page-sub"><span id="key-count">${keys.length}</span> anahtar · üretim, durum ve müşteri takibi.</p>
      </div>
    </div>

    <section class="panel" style="margin-bottom:14px;">
      <div class="panel-head">
        <div><div class="panel-title">Yeni anahtar üret</div><div class="panel-sub">Anahtar yalnızca bir işletmeye bağlanabilir</div></div>
      </div>
      <div class="panel-body">
        <form id="form-gen-key" style="display:flex; gap:8px; flex-wrap:wrap;">
          <input type="text" id="gen-cust" placeholder="Firma adı" required style="flex:1; min-width:180px;">
          <select id="gen-plan" style="width:180px;">
            <option value="trial">15 günlük deneme</option>
            <option value="basic">Temel · süresiz</option>
            <option value="premium">Gelişmiş · süresiz</option>
          </select>
          <button type="submit" id="btn-gen-key" class="btn btn-primary">${svgIcon('key', 13)} Anahtar üret</button>
        </form>
        <div id="gen-output" class="generate-output"></div>
      </div>
    </section>

    <section class="panel">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Firma</th><th>Paket</th><th>Anahtar</th><th>Durum</th><th>Tarih</th></tr></thead>
          <tbody id="license-key-rows">
            ${keys.length === 0 ? '<tr data-empty-row><td colspan="5"><div class="empty-state">Henüz anahtar üretilmedi.</div></td></tr>' : keys.map(keyRowHtml).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  const rowsBox = box.querySelector('#license-key-rows');
  if (rowsBox) {
    rowsBox.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-copy-key]');
      if (!btn) return;
      const ok = await copyText(btn.getAttribute('data-copy-key'));
      toast(ok ? 'Lisans anahtarı kopyalandı.' : 'Kopyalama desteklenmiyor; anahtarı elle seçebilirsiniz.', ok ? 'success' : 'warning');
    });
  }

  box.querySelector('#form-gen-key').onsubmit = async (e) => {
    e.preventDefault();
    const custInput = box.querySelector('#gen-cust');
    const planSelect = box.querySelector('#gen-plan');
    const submit = box.querySelector('#btn-gen-key');
    const out = box.querySelector('#gen-output');
    const cust = (custInput.value || '').trim();
    const plan = planSelect.value;

    if (cust.length < 2) {
      toast('Müşteri adı en az 2 karakter olmalı.', 'warning');
      custInput.focus();
      return;
    }

    submit.disabled = true;
    submit.innerHTML = `${svgIcon('refresh', 13)} Üretiliyor…`;

    try {
      const result = await api('/rest/v1/rpc/manager_create_key', { method: 'POST', body: JSON.stringify({ customer: cust, plan }) });
      const newKey = typeof result === 'string' ? result : (result?.key_code || result?.key || '');

      if (!newKey) throw new Error('Anahtar üretilemedi, lütfen tekrar deneyin.');

      out.style.display = 'flex';
      out.innerHTML = `<span><strong>Üretilen anahtar:</strong> <code>${escapeHtml(newKey)}</code></span><button type="button" class="btn btn-secondary btn-sm" id="btn-copy-k">${svgIcon('copy', 12)} Kopyala</button>`;
      out.querySelector('#btn-copy-k').onclick = async () => {
        const ok = await copyText(newKey);
        toast(ok ? 'Lisans anahtarı kopyalandı.' : 'Kopyalama desteklenmiyor; anahtarı elle seçebilirsiniz.', ok ? 'success' : 'warning');
      };

      if (rowsBox) {
        rowsBox.querySelector('[data-empty-row]')?.remove();
        // Satırları geçerli tablo bağlamında ayrıştır (tr içinde tr oluşturmadan).
        const template = document.createElement('tbody');
        template.innerHTML = keyRowHtml({ customer: cust, plan, key_code: newKey, status: 'unused', created_at: new Date().toISOString() });
        const newRow = template.querySelector('tr');
        if (newRow) rowsBox.prepend(newRow);
      }

      const counter = box.querySelector('#key-count');
      if (counter) counter.textContent = String((Number(counter.textContent) || 0) + 1);

      custInput.value = '';
      toast('Lisans anahtarı üretildi.', 'success');
    } catch (err) {
      toast(err.message || 'Lisans anahtarı üretilemedi.', 'error');
    } finally {
      submit.disabled = false;
      submit.innerHTML = `${svgIcon('key', 13)} Anahtar üret`;
    }
  };
}

function renderManagerReports(box, metrics) {
  const total = metrics.reduce((acc, m) => acc + Number(m.total || 0), 0);
  const completed = metrics.reduce((acc, m) => acc + Number(m.completed || 0), 0);
  const cancelled = metrics.reduce((acc, m) => acc + Number(m.cancelled || 0), 0);
  const pending = metrics.reduce((acc, m) => acc + Number(m.pending || 0), 0);
  const pct = n => total ? Math.round(n / total * 100) : 0;
  const top = metrics.slice().sort((a, b) => b.total - a.total);

  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">Ticari</div>
        <h1>Toplu raporlar</h1>
        <p class="page-sub">Platform geneli gerçek randevu ve işletme verileri.</p>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Randevu</span><span class="kpi-icon">${svgIcon('calendar', 14)}</span></div>
        <div class="kpi-value">${total}</div><div class="kpi-hint">toplam</div>
      </div>
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Tamamlanan</span><span class="kpi-icon">${svgIcon('check', 14)}</span></div>
        <div class="kpi-value">${pct(completed)}%</div><div class="kpi-hint">${completed} randevu</div>
      </div>
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">İptal</span><span class="kpi-icon warn">${svgIcon('close', 14)}</span></div>
        <div class="kpi-value">${pct(cancelled)}%</div><div class="kpi-hint">${cancelled} randevu</div>
      </div>
      <div class="kpi">
        <div class="kpi-top"><span class="kpi-label">Onay bekleyen</span><span class="kpi-icon gold">${svgIcon('clock', 14)}</span></div>
        <div class="kpi-value">${pending}</div><div class="kpi-hint">talep</div>
      </div>
    </div>

    <section class="panel">
      <div class="panel-head"><div class="panel-title">İşletme bazında kullanım</div></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>İşletme</th><th>Paket</th><th>Toplam</th><th>Tamamlanan</th><th>İptal</th><th>Müşteri</th></tr></thead>
          <tbody>
            ${top.length === 0 ? '<tr><td colspan="6"><div class="empty-state">Veri yok.</div></td></tr>' : top.map(m => `
              <tr>
                <td class="cell-strong">${m.business_name}</td>
                <td><span class="license-pill ${m.plan}">${m.plan === 'trial' ? 'Deneme' : (m.plan === 'premium' ? 'Gelişmiş' : 'Temel')}</span></td>
                <td class="cell-num">${m.total}</td>
                <td class="cell-num">${m.completed}</td>
                <td class="cell-num">${m.cancelled}</td>
                <td class="cell-num">${m.customer_count}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderManagerProposal(box, metrics) {
  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">Ticari</div>
        <h1>Teklif taslağı</h1>
        <p class="page-sub">İşletmenin gerçek randevu verisinden oluşturulan taslak; gönderim sizin onayınıza bağlı.</p>
      </div>
    </div>

    <section class="panel" style="max-width:720px;">
      <div class="panel-body">
        <div class="form-group">
          <label for="sel-biz">İşletme</label>
          <select id="sel-biz" class="proposal-select">
            <option value="">İşletme seçin</option>
            ${metrics.map(m => `<option value="${m.business_id}">${m.business_name}</option>`).join('')}
          </select>
        </div>
        <div id="proposal-meta" class="subtle-box" style="display:none; margin-bottom:10px; font-size:11.5px; color:var(--text-muted);"></div>
        <textarea id="prop-text" class="proposal-text" rows="10" style="display:none;"></textarea>
        <div id="prop-actions" style="display:none; gap:8px; margin-top:10px;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-proposal">${svgIcon('copy', 13)} Taslağı kopyala</button>
        </div>
      </div>
    </section>
  `;
  const sel = box.querySelector('#sel-biz');
  const txt = box.querySelector('#prop-text');
  const meta = box.querySelector('#proposal-meta');
  const actions = box.querySelector('#prop-actions');

  sel.onchange = () => {
    const m = metrics.find(x => x.business_id === sel.value);
    if (!m) {
      txt.style.display = 'none';
      meta.style.display = 'none';
      actions.style.display = 'none';
      return;
    }
    txt.style.display = 'block';
    meta.style.display = 'block';
    actions.style.display = 'flex';
    meta.innerHTML = `<strong style="color:var(--text-main);">${m.business_name}</strong> · ${m.total} randevu · ${m.customer_count} müşteri · paket: ${m.plan}`;
    txt.value = `Merhaba ${m.business_name} ekibi,\n\nSmart Planner kullanımınızı inceledik: ${m.total} randevu, ${m.customer_count} kayıtlı müşteri ve ${m.review_count} değerlendirme bulunuyor.\n\nMevcut paketiniz: ${m.plan}. İşletmenizin ihtiyaç duyduğu gelişmiş raporlama ve öncelikli destek için paketinizi yükseltmeyi öneriyoruz.\n\nUygun olduğunuz bir saatte 10 dakikalık bir görüşme planlayabiliriz.\n\nİyi çalışmalar,\nSmart Planner`;
  };

  box.querySelector('#btn-copy-proposal').onclick = () => {
    navigator.clipboard.writeText(txt.value)
      .then(() => toast('Teklif taslağı kopyalandı.', 'success'))
      .catch(() => toast('Kopyalanamadı.', 'error'));
  };
}

function renderManagerSupport(box) {
  const load = async (statusFilter = 'all') => {
    const tickets = await api('/rest/v1/rpc/manager_support_tickets', { method: 'POST', body: '{}' });
    const counts = tickets.reduce((acc, t) => { acc[t.status] = (acc[t.status] || 0) + 1; return acc; }, {});
    const visible = statusFilter === 'all' ? tickets : tickets.filter(t => t.status === statusFilter);
    const openCount = (counts.open || 0) + (counts.in_progress || 0);
    const supportNav = document.querySelector('.sidebar-nav [data-tab="support"]');
    if (supportNav) {
      let badge = supportNav.querySelector('.badge');
      if (openCount > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'badge';
          supportNav.appendChild(badge);
        }
        badge.textContent = String(openCount);
      } else if (badge) {
        badge.remove();
      }
    }

    box.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-kicker">İşletme ilişkileri</div>
          <h1>Destek masası</h1>
          <p class="page-sub">${tickets.length} talep · ${openCount} açık. İşletmelerin kurulum ve kullanım sorularını buradan yanıtlayın.</p>
        </div>
        <div class="page-actions">
          <select id="support-filter" style="width:auto; min-width:150px;">
            <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>Tüm talepler (${tickets.length})</option>
            <option value="open" ${statusFilter === 'open' ? 'selected' : ''}>Açık (${counts.open || 0})</option>
            <option value="in_progress" ${statusFilter === 'in_progress' ? 'selected' : ''}>İşlemde (${counts.in_progress || 0})</option>
            <option value="resolved" ${statusFilter === 'resolved' ? 'selected' : ''}>Çözüldü (${counts.resolved || 0})</option>
            <option value="closed" ${statusFilter === 'closed' ? 'selected' : ''}>Kapatıldı (${counts.closed || 0})</option>
          </select>
        </div>
      </div>

      ${visible.length === 0 ? `<section class="panel"><div class="empty-state"><div class="empty-icon">${svgIcon('lifeBuoy', 20)}</div><strong>Bu filtrede talep yok</strong>İşletmeler destek talebi oluşturduğunda burada görünür.</div></section>` : ''}

      <div class="ticket-list">
        ${visible.map(t => `
          <article class="panel ticket-admin-card" data-ticket-status="${escapeHtml(t.status)}">
            <div class="panel-head" style="align-items:flex-start;">
              <div style="min-width:0;">
                <div class="ticket-meta" style="margin-bottom:4px;">${escapeHtml(t.business_name || 'İşletme')} · ${escapeHtml(t.owner_email || '')}</div>
                <div class="panel-title">${escapeHtml(t.subject)}</div>
                <div class="ticket-meta">${escapeHtml(SUPPORT_CATEGORY[t.category] || t.category)} · ${formatDate(t.created_at)} · ${escapeHtml(SUPPORT_PRIORITY[t.priority] || t.priority)} öncelik</div>
              </div>
              <span class="ticket-badge ${(SUPPORT_STATUS[t.status] || SUPPORT_STATUS.open).cls}">${(SUPPORT_STATUS[t.status] || SUPPORT_STATUS.open).label}</span>
            </div>
            <div class="panel-body">
              <p class="ticket-message" style="white-space:pre-wrap;">${escapeHtml(t.message)}</p>
              ${t.admin_reply ? `<div class="ticket-reply"><strong>Son yanıt</strong><p style="white-space:pre-wrap;">${escapeHtml(t.admin_reply)}</p></div>` : ''}
              <form data-ticket-form="${t.id}" class="ticket-reply-form" style="margin-top:14px;">
                <textarea name="reply" rows="3" placeholder="Yanıtınızı yazın…">${escapeHtml(t.admin_reply || '')}</textarea>
                <div class="ticket-reply-actions">
                  <select name="status">
                    ${Object.entries(SUPPORT_STATUS).map(([value, meta]) => `<option value="${value}" ${t.status === value ? 'selected' : ''}>${meta.label}</option>`).join('')}
                  </select>
                  <button type="submit" class="btn btn-primary btn-sm">${svgIcon('message', 13)} Yanıtla ve güncelle</button>
                </div>
              </form>
            </div>
          </article>
        `).join('')}
      </div>
    `;

    box.querySelector('#support-filter').onchange = (e) => load(e.target.value);
    box.querySelectorAll('[data-ticket-form]').forEach(form => {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const ticketId = form.getAttribute('data-ticket-form');
        const reply = form.querySelector('[name="reply"]').value.trim();
        const status = form.querySelector('[name="status"]').value;
        try {
          await api('/rest/v1/rpc/manager_reply_support', {
            method: 'POST',
            body: JSON.stringify({ p_ticket_id: ticketId, p_reply: reply, p_status: status })
          });
          toast('Destek talebi güncellendi.', 'success');
          await load(statusFilter);
        } catch (err) {
          toast(err.message, 'error');
        }
      };
    });
  };

  return load('all');
}

async function renderManagerBusinessDetail(box, businessId, ctx = {}) {
  if (!businessId) {
    box.innerHTML = `<div class="empty-state"><strong>İşletme seçilmedi</strong>İşletmeler listesine dönüp bir kayıt seçin.</div>`;
    return;
  }

  let detail;
  try {
    detail = await api('/rest/v1/rpc/manager_business_detail', { method: 'POST', body: JSON.stringify({ p_org_id: businessId }) });
  } catch (err) {
    box.innerHTML = `<div class="page-head"><div><button type="button" class="btn btn-ghost btn-sm" id="biz-detail-back">${svgIcon('arrowLeft', 13)} İşletmeler</button><h1 style="margin-top:8px;">İşletme yüklenemedi</h1><p class="page-sub">${escapeHtml(err.message)}</p></div></div>`;
    box.querySelector('#biz-detail-back').onclick = () => ctx.onBack?.();
    return;
  }

  const o = detail.organization || {};
  const stats = detail.stats || {};
  const services = detail.services || [];
  const hours = detail.hours || [];
  const tickets = detail.tickets || [];
  const openTickets = tickets.filter(t => ['open', 'in_progress'].includes(t.status));
  const openHours = hours.filter(h => !h.is_closed).length;
  const remaining = daysLeft(o.trial_expires_at);

  const checklist = [
    { label: 'Profil adı ve açıklaması', done: Boolean(o.name && o.description) },
    { label: 'Telefon ve açık adres', done: Boolean(o.phone && o.address) },
    { label: 'Logo ve kapak görseli', done: Boolean(o.logo_url && o.cover_url) },
    { label: 'En az bir aktif hizmet', done: services.length > 0 },
    { label: 'Haftalık çalışma saatleri', done: hours.length >= 7 && openHours > 0 },
    { label: 'Aktif lisans', done: o.license_status === 'active' },
    { label: 'Randevu sayfası hazır', done: Boolean(o.booking_link) },
    { label: 'Hatırlatma tercihi açık', done: Boolean(o.auto_whatsapp_reminder) }
  ];
  const doneCount = checklist.filter(i => i.done).length;
  const score = Math.round(doneCount / checklist.length * 100);

  const insights = [];
  if (score < 100) insights.push({ tone: 'warn', text: `Kurulumun %${score} tamamlandı. Eksik adımlar ilk randevuyu geciktirebilir.` });
  if (stats.pending > 0) insights.push({ tone: 'warn', text: `${stats.pending} randevu onay bekliyor; işletme gecikirse müşteri kaybı riski var.` });
  if (remaining !== null && remaining <= 3 && o.plan === 'trial') insights.push({ tone: 'danger', text: `Deneme süresi ${remaining} gün içinde bitiyor. Lisans görüşmesi için doğru zaman.` });
  if (!stats.total) insights.push({ tone: 'info', text: 'Henüz randevu yok. Kurulumdan sonra işletmeye ilk randevu davetini hatırlatın.' });
  if (services.length === 0) insights.push({ tone: 'danger', text: 'Hizmet tanımlı değil; randevu sayfası müşteriye boş görünür.' });
  if (stats.unanswered_reviews > 0) insights.push({ tone: 'info', text: `${stats.unanswered_reviews} değerlendirme yanıtsız. Yanıtlamak vitrin güvenini artırır.` });
  if (openTickets.length > 0) insights.push({ tone: 'warn', text: `${openTickets.length} açık destek talebi var; yanıt süresi müşteri memnuniyetini etkiler.` });
  if (!insights.length) insights.push({ tone: 'success', text: 'İşletme sağlıklı görünüyor. Büyüme görüşmesi için uygun bir aday.' });

  const statusOptions = ['active', 'expired', 'cancelled'];
  const statusLabels = { active: 'Aktif', expired: 'Süresi doldu', cancelled: 'İptal' };
  const planLabels = { trial: 'Deneme', basic: 'Temel', premium: 'Gelişmiş' };

  box.innerHTML = `
    <div class="page-head">
      <div>
        <button type="button" class="btn btn-ghost btn-sm" id="biz-detail-back" style="padding-left:0; margin-bottom:8px;">${svgIcon('arrowLeft', 13)} İşletmeler</button>
        <div class="page-kicker">İşletme 360 · analiz ve kurulum</div>
        <h1>${escapeHtml(o.name || 'İşletme')}</h1>
        <p class="page-sub">${escapeHtml(o.category || 'Kategori yok')} · ${escapeHtml(o.owner_email || 'Sahip e-postası yok')} · ${escapeHtml(o.city || '')}${o.district ? ' / ' + escapeHtml(o.district) : ''}</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-secondary btn-sm" href="/?r=${encodeURIComponent(o.booking_link || '')}" target="_blank" rel="noopener">${svgIcon('eye', 13)} Randevu sayfası</a>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-booking-link">${svgIcon('copy', 12)} Bağlantıyı kopyala</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-detail-support">${svgIcon('lifeBuoy', 13)} Destek masası</button>
      </div>
    </div>

    <div class="biz-summary-strip">
      <span class="license-pill ${o.plan || 'trial'}">${planLabels[o.plan] || o.plan || 'Paket yok'}</span>
      <span class="license-pill ${o.license_status || 'expired'}">${statusLabels[o.license_status] || o.license_status}</span>
      <span>${stats.total || 0} randevu</span>
      <span>${stats.customers || 0} müşteri</span>
      <span>${stats.upcoming || 0} yaklaşan</span>
      <span>${stats.avg_rating ? '★ ' + stats.avg_rating : 'Puan yok'}</span>
      ${remaining !== null ? `<span>Deneme: ${remaining} gün</span>` : ''}
    </div>

    <div class="biz-detail-grid">
      <div class="stack-sm">
        <section class="panel">
          <div class="panel-head"><div><div class="panel-title">İşletme profilini düzenle</div><div class="panel-sub">Değişiklikler işletmenin randevu sayfasına anında yansır</div></div></div>
          <div class="panel-body">
            <form id="form-manager-business">
              <div class="form-grid-2">
                <div class="form-group"><label for="mb-name">İşletme adı</label><input id="mb-name" value="${escapeHtml(o.name || '')}" required></div>
                <div class="form-group"><label for="mb-category">Kategori</label><select id="mb-category">${['Güzellik & Saç Tasarım', 'Danışmanlık & Sağlık', 'Klinik & Estetik', 'Oto Servis & Bakım', 'Spor & Diyet', 'Diğer'].map(c => `<option ${o.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
              </div>
              <div class="form-grid-2">
                <div class="form-group"><label for="mb-phone">Telefon</label><input id="mb-phone" value="${escapeHtml(o.phone || '')}"></div>
                <div class="form-group"><label for="mb-email">İletişim e-postası</label><input id="mb-email" type="email" value="${escapeHtml(o.email || '')}"></div>
              </div>
              <div class="form-group"><label for="mb-address">Açık adres</label><input id="mb-address" value="${escapeHtml(o.address || '')}"></div>
              <div class="form-grid-2">
                <div class="form-group"><label for="mb-city">Şehir</label><input id="mb-city" value="${escapeHtml(o.city || '')}"></div>
                <div class="form-group"><label for="mb-district">İlçe</label><input id="mb-district" value="${escapeHtml(o.district || '')}"></div>
              </div>
              <div class="form-group"><label for="mb-description">Açıklama</label><textarea id="mb-description" rows="3">${escapeHtml(o.description || '')}</textarea></div>
              <div class="form-grid-2">
                <div class="form-group"><label for="mb-logo">Logo URL</label><input id="mb-logo" value="${escapeHtml(o.logo_url || '')}"></div>
                <div class="form-group"><label for="mb-cover">Kapak URL</label><input id="mb-cover" value="${escapeHtml(o.cover_url || '')}"></div>
              </div>
              <div class="form-group"><label for="mb-features">Özellikler (virgülle ayırın)</label><input id="mb-features" value="${escapeHtml((o.features || []).join(', '))}"></div>
              <div class="form-grid-3">
                <div class="form-group"><label for="mb-plan">Paket</label><select id="mb-plan">${Object.entries(planLabels).map(([value, label]) => `<option value="${value}" ${o.plan === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
                <div class="form-group"><label for="mb-license-status">Lisans durumu</label><select id="mb-license-status">${statusOptions.map(value => `<option value="${value}" ${o.license_status === value ? 'selected' : ''}>${statusLabels[value]}</option>`).join('')}</select></div>
                <div class="form-group"><label for="mb-trial">Deneme bitişi</label><input id="mb-trial" type="date" value="${o.trial_expires_at ? String(o.trial_expires_at).slice(0, 10) : ''}"></div>
              </div>
              <label class="check-row" style="margin-bottom:14px;"><input type="checkbox" id="mb-auto-reminder" ${o.auto_whatsapp_reminder ? 'checked' : ''}> WhatsApp hatırlatma tercihi açık</label>
              <button type="submit" class="btn btn-primary">${svgIcon('check', 13)} Değişiklikleri kaydet</button>
            </form>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><div><div class="panel-title">Hizmetler</div><div class="panel-sub">${services.length} tanımlı hizmet</div></div></div>
          <div class="panel-body">
            <form id="form-manager-service" class="inline-form-3">
              <input id="ms-name" required placeholder="Hizmet adı" maxlength="120">
              <input id="ms-duration" type="number" min="5" max="480" value="30" required title="Dakika">
              <input id="ms-price" type="number" min="0" step="0.01" value="0" required title="Fiyat (₺)">
              <button type="submit" class="btn btn-secondary btn-sm">${svgIcon('plus', 13)} Ekle</button>
            </form>
            <div class="list-stack" style="margin-top:12px;">
              ${services.length === 0 ? '<div class="empty-state" style="padding:18px;">Henüz hizmet yok. Kurulumu tamamlayın veya yukarıdan ekleyin.</div>' : services.map(s => `
                <div class="list-row">
                  <div><div class="row-title">${escapeHtml(s.name)}</div><div class="row-sub">${s.duration_minutes} dk · ₺${Number(s.price || 0).toLocaleString('tr-TR')}</div></div>
                  <button type="button" class="btn btn-ghost btn-sm" data-delete-service="${s.id}" title="Hizmeti sil">${svgIcon('close', 14)}</button>
                </div>
              `).join('')}
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><div><div class="panel-title">Destek talepleri</div><div class="panel-sub">${openTickets.length} açık · ${tickets.length} toplam</div></div><button type="button" class="btn btn-ghost btn-sm" id="btn-detail-support-2">Tümünü aç ${svgIcon('arrowRight', 13)}</button></div>
          <div class="panel-body">
            ${tickets.length === 0 ? '<div class="empty-state" style="padding:16px;">Bu işletmeden henüz destek talebi yok.</div>' : `<div class="ticket-list">${tickets.slice(0, 4).map(t => `<div class="list-row"><div><div class="row-title">${escapeHtml(t.subject)}</div><div class="row-sub">${formatDate(t.created_at)} · ${escapeHtml(SUPPORT_CATEGORY[t.category] || t.category)}</div></div><span class="ticket-badge ${(SUPPORT_STATUS[t.status] || SUPPORT_STATUS.open).cls}">${(SUPPORT_STATUS[t.status] || SUPPORT_STATUS.open).label}</span></div>`).join('')}</div>`}
          </div>
        </section>
      </div>

      <aside class="stack-sm">
        <section class="panel setup-panel">
          <div class="panel-body">
            <div class="setup-score-row">
              <div><div class="panel-title">Kurulum sağlığı</div><div class="panel-sub">${doneCount}/${checklist.length} adım tamam</div></div>
              <strong class="setup-score">${score}%</strong>
            </div>
            <div class="score-track"><div class="score-fill" style="width:${score}%"></div></div>
            <ul class="check-list">
              ${checklist.map(item => `<li class="${item.done ? 'done' : ''}"><span class="check-mark">${item.done ? svgIcon('check', 11) : ''}</span>${item.label}</li>`).join('')}
            </ul>
            <button type="button" class="btn ${score === 100 ? 'btn-secondary' : 'btn-primary'} btn-block" id="btn-complete-setup" ${score === 100 ? 'disabled' : ''}>${score === 100 ? 'Kurulum tamam' : 'Eksikleri tek tıkla tamamla'}</button>
            <p class="faint" style="font-size:10.5px; line-height:1.5; margin-top:8px;">Çalışma saatleri ve standart hizmet yoksa oluşturulur; mevcut ayarlar ve lisans durumu korunur.</p>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><div><div class="panel-title">Analiz ve öncelikler</div><div class="panel-sub">Gerçek kullanım verisinden</div></div></div>
          <div class="panel-body">
            <div class="insight-list">
              ${insights.map(i => `<div class="insight-item tone-${i.tone}"><span class="insight-dot"></span><p>${escapeHtml(i.text)}</p></div>`).join('')}
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head"><div class="panel-title">Hesap özeti</div></div>
          <div class="panel-body">
            <div class="fact-list">
              <div><span>Son hareket</span><strong>${stats.last_activity ? formatDate(stats.last_activity) : '—'}</strong></div>
              <div><span>Tamamlanan</span><strong>${stats.completed || 0}</strong></div>
              <div><span>İptal</span><strong>${stats.cancelled || 0}</strong></div>
              <div><span>Onay bekleyen</span><strong>${stats.pending || 0}</strong></div>
              <div><span>Değerlendirme</span><strong>${stats.reviews || 0}</strong></div>
              <div><span>Yanıtsız yorum</span><strong>${stats.unanswered_reviews || 0}</strong></div>
            </div>
          </div>
        </section>
      </aside>
    </div>
  `;

  const refresh = () => renderManagerBusinessDetail(box, businessId, ctx);
  box.querySelector('#biz-detail-back').onclick = () => ctx.onBack?.();
  box.querySelector('#btn-detail-support')?.addEventListener('click', () => ctx.onSupport?.());
  box.querySelector('#btn-detail-support-2')?.addEventListener('click', () => ctx.onSupport?.());
  box.querySelector('#btn-copy-booking-link').onclick = () => {
    const url = `${location.origin}/?r=${encodeURIComponent(o.booking_link || '')}`;
    navigator.clipboard.writeText(url).then(() => toast('Randevu bağlantısı kopyalandı.', 'success')).catch(() => toast('Kopyalanamadı.', 'error'));
  };

  box.querySelector('#form-manager-business').onsubmit = async (e) => {
    e.preventDefault();
    const trialDate = box.querySelector('#mb-trial').value;
    const features = box.querySelector('#mb-features').value.split(',').map(f => f.trim()).filter(Boolean);
    const patch = {
      name: box.querySelector('#mb-name').value.trim(),
      category: box.querySelector('#mb-category').value,
      phone: box.querySelector('#mb-phone').value.trim(),
      email: box.querySelector('#mb-email').value.trim(),
      address: box.querySelector('#mb-address').value.trim(),
      city: box.querySelector('#mb-city').value.trim(),
      district: box.querySelector('#mb-district').value.trim(),
      description: box.querySelector('#mb-description').value.trim(),
      logo_url: box.querySelector('#mb-logo').value.trim(),
      cover_url: box.querySelector('#mb-cover').value.trim(),
      features,
      plan: box.querySelector('#mb-plan').value,
      license_status: box.querySelector('#mb-license-status').value,
      trial_expires_at: trialDate ? `${trialDate}T12:00:00+03:00` : null,
      auto_whatsapp_reminder: box.querySelector('#mb-auto-reminder').checked
    };
    if (!patch.name) return toast('İşletme adı zorunludur.', 'error');
    try {
      await api('/rest/v1/rpc/manager_update_business', { method: 'POST', body: JSON.stringify({ p_org_id: businessId, p_patch: patch }) });
      toast('İşletme güncellendi.', 'success');
      await refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  box.querySelector('#btn-complete-setup').onclick = async () => {
    try {
      await api('/rest/v1/rpc/manager_complete_business_setup', { method: 'POST', body: JSON.stringify({ p_org_id: businessId }) });
      toast('Eksik kurulum adımları tamamlandı.', 'success');
      await refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  box.querySelector('#form-manager-service').onsubmit = async (e) => {
    e.preventDefault();
    const name = box.querySelector('#ms-name').value.trim();
    const duration = Number(box.querySelector('#ms-duration').value);
    const price = Number(box.querySelector('#ms-price').value);
    try {
      await api('/rest/v1/rpc/manager_add_service', {
        method: 'POST',
        body: JSON.stringify({ p_org_id: businessId, p_name: name, p_duration: duration, p_price: price })
      });
      toast('Hizmet eklendi.', 'success');
      await refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  box.querySelectorAll('[data-delete-service]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Bu hizmet silinsin mi?')) return;
      try {
        await api('/rest/v1/rpc/manager_delete_service', { method: 'POST', body: JSON.stringify({ p_service_id: btn.getAttribute('data-delete-service') }) });
        toast('Hizmet silindi.', 'success');
        await refresh();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

async function renderManagerSettings(box) {
  let settings = {};
  let wa = { configured: false, enabled: false, message: 'Sağlayıcı durumu okunamadı.' };
  try { settings = await adminFetch('/api/admin/settings'); } catch (e) {}
  try { wa = await adminFetch('/api/admin/whatsapp'); } catch (e) { wa.message = e.message; }

  const pricing = settings.pricing || {};

  box.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">Platform yönetimi</div>
        <h1>Fiyat ve WhatsApp merkezi</h1>
        <p class="page-sub">Paket fiyatları ve WhatsApp Cloud API bağlantısı. Bu ekran yalnızca sistem yöneticisine açıktır.</p>
      </div>
      <span class="license-pill active">${svgIcon('shield', 11)} Yöneticiye özel</span>
    </div>

    <div class="settings-grid">
      <section class="panel">
        <div class="panel-head"><div><div class="panel-title">Paket fiyatları</div><div class="panel-sub">₺ cinsinden yıllık liste fiyatı</div></div></div>
        <div class="panel-body">
          <form id="form-pricing">
            <div class="form-group">
              <label for="price-basic">Temel paket</label>
              <div class="price-input-row"><span>₺</span><input type="number" id="price-basic" min="0" value="${pricing.basic ?? 7500}"></div>
            </div>
            <div class="form-group">
              <label for="price-premium">Gelişmiş paket</label>
              <div class="price-input-row"><span>₺</span><input type="number" id="price-premium" min="0" value="${pricing.premium ?? 15000}"></div>
            </div>
            <button type="submit" class="btn btn-primary">${svgIcon('check', 13)} Fiyatları kaydet</button>
          </form>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div><div class="panel-title">WhatsApp Cloud API</div><div class="panel-sub">Meta Business sağlayıcısı · yalnızca yönetici</div></div>
          <span class="wa-dot ${wa.configured ? 'on' : 'off'}" title="${wa.configured ? 'Bağlı' : 'Yapılandırma bekleniyor'}"></span>
        </div>
        <div class="panel-body">
          <div class="wa-status" style="margin-bottom:14px;">
            <span class="wa-dot ${wa.configured ? 'on' : 'off'}"></span>
            <div>
              <strong style="display:block; color:var(--text-main); font-size:12px; margin-bottom:2px;">${wa.configured ? 'Doğrulama bekleniyor' : 'Yapılandırma bekleniyor'}</strong>
              ${wa.configured ? 'Kimlik bilgileri kayıtlı; bağlantı ve otomatik gönderim henüz doğrulanmadı.' : 'Bilgileri kaydedip etkinleştirin. Anahtarlar işletme paneline hiçbir zaman gönderilmez.'}
            </div>
          </div>
          <form id="form-whatsapp">
            <label class="check-row" style="margin-bottom:14px;"><input type="checkbox" id="wa-enabled" ${wa.enabled ? 'checked' : ''}> WhatsApp hatırlatmalarını etkinleştir</label>
            <div class="form-grid-2">
              <div class="form-group"><label for="wa-phone-id">Phone Number ID</label><input id="wa-phone-id" value="${escapeHtml(wa.phone_number_id || '')}" placeholder="Örn: 109876543210987" autocomplete="off"></div>
              <div class="form-group"><label for="wa-business-id">Business Account ID</label><input id="wa-business-id" value="${escapeHtml(wa.business_account_id || '')}" placeholder="Örn: 1029384756" autocomplete="off"></div>
            </div>
            <div class="form-group">
              <label for="wa-token">Kalıcı erişim anahtarı</label>
              <input id="wa-token" type="password" autocomplete="new-password" placeholder="${wa.token_set ? 'Kayıtlı anahtar — değiştirmek için yeni değer girin' : 'EAAG…'} ">
              <p class="faint" style="font-size:10.5px; margin-top:5px;">Kayıtlı anahtar ekranda gösterilmez. Boş bırakırsanız mevcut anahtar korunur.</p>
            </div>
            <div class="form-group">
              <label for="wa-template">Şablon adı</label>
              <input id="wa-template" value="${escapeHtml(wa.template_name || 'appointment_reminder')}" placeholder="appointment_reminder">
            </div>
            <button type="submit" class="btn btn-primary btn-block">${svgIcon('shield', 13)} Bağlantıyı kaydet</button>
            <p class="faint" style="font-size:10.5px; margin-top:9px; line-height:1.5;">Anahtarlar yalnızca sunucu tarafında saklanır; işletme portalinde görünmez veya değiştirilemez.</p>
          </form>
        </div>
      </section>
    </div>
  `;

  box.querySelector('#form-pricing').onsubmit = async (e) => {
    e.preventDefault();
    const pricing = {
      trial: 0,
      basic: Number(box.querySelector('#price-basic').value) || 0,
      premium: Number(box.querySelector('#price-premium').value) || 0,
      currency: 'TRY'
    };
    try {
      await adminFetch('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify({ key: 'pricing', value: pricing, pricing })
      });
      toast('Fiyatlar kaydedildi.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  box.querySelector('#form-whatsapp').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const saved = await adminFetch('/api/admin/whatsapp', {
        method: 'POST',
        body: JSON.stringify({
          enabled: box.querySelector('#wa-enabled').checked,
          phone_number_id: box.querySelector('#wa-phone-id').value.trim(),
          business_account_id: box.querySelector('#wa-business-id').value.trim(),
          access_token: box.querySelector('#wa-token').value.trim(),
          template_name: box.querySelector('#wa-template').value.trim() || 'appointment_reminder'
        })
      });
      toast(saved.configured ? 'WhatsApp bağlantısı kaydedildi ve etkin.' : 'WhatsApp ayarları kaydedildi.', 'success');
      await renderManagerSettings(box);
    } catch (err) {
      toast(err.message, 'error');
    }
  };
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
        <div class="empty-state" style="padding:46px 24px;">
          <div class="empty-icon" style="width:52px; height:52px;">${svgIcon('calendar', 22)}</div>
          <strong>Randevu sayfası bulunamadı</strong>
          İşletme kaydı kaldırılmış veya henüz hizmet eklenmemiş olabilir.
          <div style="margin-top:14px;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-empty-back">Ana sayfaya dön</button>
          </div>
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
        <span>Randevu talebi</span>
        <button type="button" class="btn btn-ghost btn-sm" id="btn-back-to-explore">
          ${svgIcon('arrowLeft', 12)} İşletmeler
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
        ${firmDesc ? `<p class="booking-note" style="margin-top:10px;">${firmDesc}</p>` : ''}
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

          <button type="submit" class="btn btn-primary btn-block" id="btn-submit-booking" style="padding:10px; font-size:14px; margin-top:8px;">
            Randevuyu Onayla
          </button>
        </form>

        <div id="booking-success-box" class="booking-success" style="display:none; margin-top:14px;">
          <div style="color:var(--success); display:flex; justify-content:center; margin-bottom:6px;">${svgIcon('check', 22)}</div>
          <h2 style="font-size:16px; font-weight:800; color:var(--text-main);">Talebiniz alındı</h2>
          <p style="font-size:11.5px; color:var(--text-muted); margin:3px 0 2px;">İşletme onayladığında bu kodla durumu sorgulayabilirsiniz.</p>
          <div id="booking-code-display" class="booking-code"></div>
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
            <span class="status-badge ${statusClass(a.status)}">${a.status}</span>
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
  card.className = 'booking-preview-container';
  card.innerHTML = `
    <div class="preview-top-banner">
      <span>Randevu takibi</span>
      <button type="button" class="btn btn-ghost btn-sm" id="btn-status-home">${svgIcon('arrowLeft', 12)} Ana sayfa</button>
    </div>
    <div class="booking-preview-header">
      <div class="booking-preview-logo">${svgIcon('calendar', 22)}</div>
      <div class="booking-preview-host">Smart Planner</div>
      <div class="booking-preview-title">Randevu durumu</div>
      <p class="booking-preview-details">İşletmenin verdiği takip kodunu girin.</p>
    </div>
    <div class="booking-preview-body">
      <form id="form-check-code" style="display:flex; gap:6px;">
        <input type="text" id="code-only" class="key-input" value="${state.bookingCode}" placeholder="SP-XXXXXX" maxlength="12" required aria-label="Takip kodu">
        <button type="submit" class="btn btn-primary">Sorgula</button>
      </form>
      <div id="c-res" style="margin-top:14px;"></div>
    </div>
  `;
  container.appendChild(card);

  card.querySelector('#btn-status-home').onclick = () => {
    state.bookingCode = '';
    state.activeView = 'landing';
    history.replaceState(null, '', '/');
    render();
  };

  const runCheck = async () => {
    const code = card.querySelector('#code-only').value.trim();
    const res = card.querySelector('#c-res');
    if (!code) return toast('Takip kodunu girin.', 'warning');
    try {
      const rows = await api('/rest/v1/rpc/check_booking_status', { method: 'POST', body: JSON.stringify({ booking_code: code }) });
      if (!rows.length) {
        res.innerHTML = `<div class="wa-status"><span class="wa-dot off"></span><div>Bu kodla eşleşen randevu bulunamadı.</div></div>`;
        return;
      }
      const a = rows[0];
      res.innerHTML = `
        <div class="panel">
          <div class="panel-body">
            <div class="row-between" style="margin-bottom:6px;">
              <strong style="font-size:13px;">${a.firm_name}</strong>
              <span class="status-badge ${statusClass(a.status)}">${a.status}</span>
            </div>
            <p class="muted" style="font-size:12px;">${a.service_name} · ${formatDate(a.starts_at)}</p>
            ${a.decision_note ? `<p style="font-size:11.5px; color:var(--primary); margin-top:6px;">İşletme notu: ${a.decision_note}</p>` : ''}
          </div>
        </div>
      `;
    } catch (err) {
      res.innerHTML = `<div class="wa-status"><span class="wa-dot off"></span><div>${err.message}</div></div>`;
    }
  };

  card.querySelector('#form-check-code').onsubmit = (e) => { e.preventDefault(); runCheck(); };
  if (state.bookingCode) runCheck();
}

// Beklenmeyen hatalar sessizce kaybolmasın: kullanıcıya anlaşılır bildirim göster.
window.addEventListener('unhandledrejection', (event) => {
  const message = event.reason?.message || '';
  if (!message) return;
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    toast('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.', 'error');
    return;
  }
  toast(message, 'error');
});

window.addEventListener('DOMContentLoaded', init);
