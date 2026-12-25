/**
 * ============================================================================
 * app-core.js — Core Engine, Dual-Mode API, Onboarding 7 Elemen, RBAC Session,
 * Theme Auto-Kontras, Dynamic Favicon, Compressor, QR PNG Card & Bootstrap.
 * Template White-Label: Asix Lingkungan Warga (ASX-LRT)
 * ============================================================================
 */

(function() {
  'use strict';

  const LS = {
    API_URL: 'asx_lrt_api_url',
    TOKEN: 'asx_lrt_session_token',
    ROLE: 'asx_lrt_session_role',
    ACTOR: 'asx_lrt_session_actor',
    THEME: 'asx_lrt_theme_mode',
    FONT: 'asx_lrt_font_size',
    SIDEBAR: 'asx_lrt_sidebar_collapsed',
    CACHE_PREFIX: 'asx_lrt_cache_dash_'
  };

  const BULAN_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const DEFAULT_SETTINGS = {
    kode_aplikasi: 'ASX-LRT',
    nama_aplikasi: 'Asix Lingkungan Warga',
    judul_wilayah: 'Portal Digital Lingkungan Warga',
    tagline: 'Bersih - Aman - Hijau - Guyub - Transparan',
    alamat_sekretariat: '-',
    nominal_iuran_bulanan: '100000',
    daftar_blok: 'A,B,C,D',
    prefix_id_hunian: 'WG-',
    label_blok: 'Blok',
    label_hunian: 'Hunian',
    wa_support: '0851-1314-8357',
    no_darurat: '6285113148357',
    no_ketua_rt: '6285113148357',
    no_bendahara: '6285113148357',
    warna_tema: '#0047C1',
    theme_mode_default: 'light',
    hero_animation: 'fade-slide',
    running_text: '',
    running_text_active: 'true',
    logo_url: '',
    banner_hero_url: '',
    banner_darurat_url: '',
    qris_url: '',
    info_rekening: '-',
    jam_operasional: '-',
    link_medsos_ig: '',
    link_medsos_fb: '',
    link_medsos_yt: '',
    link_grup_wa: '',
    lokasi_maps_url: '',
    lokasi_maps_embed: ''
  };

  function getCurrentYm() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  const STATE = {
    apiUrl: '',
    deploymentId: '',
    token: '',
    role: 'publik', // publik | warga | pengurus | owner
    actorName: '',
    pinVersion: '1',
    currentView: 'beranda',
    currentKontakTab: 'darurat',
    pendingAfterPin: null,
    currentPeriode: getCurrentYm(),
    settings: Object.assign({}, DEFAULT_SETTINGS),
    kasSummary: { totalMasuk: 0, totalKeluar: 0, saldo: 0 },
    latestBerita: [],
    latestKas: [],
    layananCount: { suratDiproses: 0, aduanAktif: 0 },
    beritaFilter: { kategori: 'Semua', search: '', limit: 6, offset: 0, total: 0 },
    beritaItems: [],
    keuanganFilter: { periode: getCurrentYm(), blok: 'SEMUA', status: 'SEMUA', search: '', limit: 20, offset: 0, totalWarga: 0, bulan: '', tahun: '' },
    keuCounts: { total: 0, lunas: 0, belum: 0 },
    keuMutasiSummary: { totalMasuk: 0, totalKeluar: 0, saldo: 0 },
    wargaIuranItems: [],
    mutasiKasItems: [],
    direktoriFilter: { tipe: 'Semua', search: '' },
    direktoriItems: [],
    suratList: [],
    aduanList: [],
    adminPeriode: getCurrentYm(),
    adminWargaFilterStatus: 'SEMUA',
    adminData: { warga: [], kas: [], berita: [], direktori: [], surat: [], aduan: [], logs: [] },
    uploads: {
      aduanFotoBase64: '', qrisBuktiBase64: '', kasBuktiBase64: '', beritaFotoBase64: '',
      logoBase64: '', bannerHeroBase64: '', bannerDaruratBase64: '', qrisBase64: ''
    },
    mediaResetFlags: { logo: false, hero: false, darurat: false, qris: false }
  };

  const debounceMap = {};
  const hooks = {
    onReady: [],
    onSettingsApplied: [],
    onViewChange: [],
    onRoleChange: [],
    onRefreshAll: []
  };

  /* ==========================================================================
   * DUAL-MODE API PARSER (?api= / Full URL /exec / ID Deployment AKfycb...)
   * ========================================================================== */
  function parseApiInput(rawInput) {
    const raw = String(rawInput || '').trim();
    if (!raw) return null;
    let url = '';
    let id = '';

    const fullMatch = raw.match(/https?:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec/i);
    if (fullMatch) {
      id = fullMatch[1];
      url = 'https://script.google.com/macros/s/' + id + '/exec';
      return { url: url, id: id };
    }

    const idOnlyMatch = raw.match(/^([A-Za-z0-9_-]{20,})$/);
    if (idOnlyMatch) {
      id = idOnlyMatch[1];
      url = 'https://script.google.com/macros/s/' + id + '/exec';
      return { url: url, id: id };
    }

    return null;
  }

  async function pingBackend(apiUrl) {
    const u = new URL(apiUrl);
    u.searchParams.set('action', 'ping');
    const res = await fetch(u.toString(), { method: 'GET', redirect: 'follow' });
    const json = await res.json();
    if (!json || json.status !== 'success') {
      throw new Error((json && json.message) || 'Backend tidak merespons valid.');
    }
    return json.data;
  }

  /* ==========================================================================
   * HTTP CLIENT ANTI-CORS + AUTO-HANDLE SESSION EXPIRED / PIN VERSION CHANGED
   * ========================================================================== */
  async function apiGet(action, paramsObj) {
    if (!STATE.apiUrl) throw new Error('Koneksi backend belum diatur.');
    const u = new URL(STATE.apiUrl);
    u.searchParams.set('action', action);
    if (STATE.token) u.searchParams.set('token', STATE.token);
    if (paramsObj) {
      Object.keys(paramsObj).forEach(function(k) {
        if (paramsObj[k] !== undefined && paramsObj[k] !== null && paramsObj[k] !== '') {
          u.searchParams.set(k, String(paramsObj[k]));
        }
      });
    }
    const res = await fetch(u.toString(), { method: 'GET', redirect: 'follow' });
    const json = await res.json();
    if (!json || json.status !== 'success') {
      handleApiAuthFailure_(json);
      throw new Error((json && json.message) || 'Gagal memuat data dari server.');
    }
    return json.data;
  }

  async function apiPost(payload) {
    if (!STATE.apiUrl) throw new Error('Koneksi backend belum diatur.');
    const body = Object.assign({}, payload || {});
    if (!body.token && STATE.token) body.token = STATE.token;

    const res = await fetch(STATE.apiUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    if (!json || json.status !== 'success') {
      handleApiAuthFailure_(json);
      throw new Error((json && json.message) || 'Gagal mengirim data ke server.');
    }
    return json.data;
  }

  function handleApiAuthFailure_(json) {
    if (!json || !json.code) return;
    if (json.code === 'PIN_VERSION_CHANGED' || json.code === 'SESSION_EXPIRED' || json.code === 'UNAUTHORIZED') {
      const wasAdmin = isAdmin();
      clearSession();
      if (json.code === 'PIN_VERSION_CHANGED') {
        showToast('PIN Warga telah diperbarui pengurus. Silakan masukkan PIN terbaru.', 'info');
        openModal('modal-pin-warga');
      } else if (wasAdmin && STATE.currentView === 'admin') {
        navigateTo('beranda');
        openModal('modal-login-admin');
      }
    }
  }

  /* ==========================================================================
   * SESSION & RBAC MANAGEMENT
   * ========================================================================== */
  function hasWargaAccess() {
    return STATE.role === 'warga' || STATE.role === 'pengurus' || STATE.role === 'owner';
  }
  function isAdmin() { return STATE.role === 'pengurus' || STATE.role === 'owner'; }
  function isOwner() { return STATE.role === 'owner'; }

  function saveSession(token, role, actorName, pinVersion) {
    STATE.token = token || '';
    STATE.role = role || 'publik';
    STATE.actorName = actorName || '';
    if (pinVersion) STATE.pinVersion = String(pinVersion);
    try {
      localStorage.setItem(LS.TOKEN, STATE.token);
      localStorage.setItem(LS.ROLE, STATE.role);
      localStorage.setItem(LS.ACTOR, STATE.actorName);
    } catch (e) {}
    updateRoleUiState();
    runHooks('onRoleChange', STATE.role);
  }

  function clearSession() {
    STATE.token = '';
    STATE.role = 'publik';
    STATE.actorName = '';
    try {
      localStorage.removeItem(LS.TOKEN);
      localStorage.removeItem(LS.ROLE);
      localStorage.removeItem(LS.ACTOR);
    } catch (e) {}
    updateRoleUiState();
    runHooks('onRoleChange', 'publik');
  }

  async function verifyStoredSession_() {
    try {
      const savedToken = localStorage.getItem(LS.TOKEN) || '';
      if (!savedToken) return;
      STATE.token = savedToken;
      const res = await apiGet('checkSession', { token: savedToken });
      if (res && res.valid) {
        saveSession(savedToken, res.role, res.actorName, res.pinVersion);
      } else {
        clearSession();
        if (res && res.reason === 'PIN_VERSION_CHANGED') {
          showToast('PIN Warga telah diganti pengurus. Masukkan PIN baru untuk akses warga.', 'info');
        }
      }
    } catch (e) {
      clearSession();
    }
  }

  function updateRoleUiState() {
    const wargaOk = hasWargaAccess();
    const adminOk = isAdmin();
    const ownerOk = isOwner();

    // Badge peran di header
    const pill = el('role-badge-pill');
    if (pill) {
      if (STATE.role === 'publik') {
        pill.classList.add('hidden');
      } else {
        pill.classList.remove('hidden');
        if (ownerOk) {
          pill.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 bg-amber-100 text-amber-900';
          pill.textContent = 'Owner';
        } else if (adminOk) {
          pill.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 bg-sky-100 text-sky-900';
          pill.textContent = 'Pengurus';
        } else {
          pill.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 bg-emerald-100 text-emerald-900';
          pill.textContent = 'Warga';
        }
      }
    }

    // Ikon gembok sidebar menu warga
    document.querySelectorAll('.warga-lock-dot').forEach(function(dot) {
      dot.classList.toggle('hidden', wargaOk);
    });

    // Tombol PIN Warga di sidebar
    setText('sidebar-warga-icon', wargaOk ? 'verified_user' : 'vpn_key');
    setText('sidebar-warga-label', wargaOk ? 'Akses Warga Aktif' : 'Masuk PIN Warga');

    // Menu & Tombol Admin
    const sbAdmin = el('sidebar-admin-nav');
    if (sbAdmin) {
      sbAdmin.classList.toggle('hidden', !adminOk);
      sbAdmin.classList.toggle('flex', adminOk);
    }

    const inAdmin = STATE.currentView === 'admin';
    setText('desktop-admin-icon', adminOk ? (inAdmin ? 'home' : 'lock_open') : 'lock');
    setText('desktop-admin-label', adminOk ? (inAdmin ? 'Ke Beranda' : 'Panel Admin') : 'Login Pengurus');
    setText('header-admin-icon', adminOk ? (inAdmin ? 'home' : 'admin_panel_settings') : 'lock');
    setText('header-admin-label', adminOk ? (inAdmin ? 'Beranda' : 'Panel') : 'Pengurus');

    // Badge di dalam view-admin
    setText('admin-role-badge', ownerOk ? 'OWNER / KETUA' : 'PENGURUS / OPERATOR');
    setText('admin-actor-name', STATE.actorName || '-');

    // RBAC strict: sembunyikan elemen data-owner-only="true" untuk non-owner
    document.querySelectorAll('[data-owner-only="true"]').forEach(function(node) {
      node.classList.toggle('hidden', !ownerOk);
    });

    // Ikon Kunci Owner (khusus Owner)
    const ownerKeyBtn = el('btn-owner-key-backend');
    if (ownerKeyBtn) {
      ownerKeyBtn.classList.toggle('hidden', !ownerOk);
      ownerKeyBtn.classList.toggle('flex', ownerOk);
    }

    // Toggle Lock Box vs Content pada 4 fitur ber-PIN Warga
    toggleGatePair_('keuangan-lock-box', 'keuangan-content', wargaOk);
    toggleGatePair_('surat-lock-box', 'surat-content', wargaOk);
    toggleGatePair_('direktori-lock-box', 'direktori-content', wargaOk);
    toggleGatePair_('aduan-lock-box', 'aduan-content', wargaOk);
  }

  function toggleGatePair_(lockId, contentId, unlocked) {
    const lockEl = el(lockId);
    const contentEl = el(contentId);
    if (lockEl) lockEl.classList.toggle('hidden', unlocked);
    if (contentEl) contentEl.classList.toggle('hidden', !unlocked);
  }

  /* ==========================================================================
   * THEME AUTO-KONTRAS LUMINANCE, LIGHT/DARK MODE, FONT A/A+ & FAVICON DINAMIS
   * ========================================================================== */
  function normalizeHex(hex) {
    const c = String(hex || '').trim();
    return /^#[0-9A-Fa-f]{6}$/.test(c) ? c.toUpperCase() : '#0047C1';
  }

  function hexToRgb(hex) {
    const clean = normalizeHex(hex).slice(1);
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
  }

  function getAutoContrastColor(hex) {
    const rgb = hexToRgb(hex);
    const lin = [rgb.r, rgb.g, rgb.b].map(function(v) {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return lum > 0.42 ? '#111318' : '#FFFFFF';
  }

  function shiftHex(hex, delta) {
    const rgb = hexToRgb(hex);
    const clamp = function(v) { return Math.max(0, Math.min(255, v + delta)); };
    return '#' + [clamp(rgb.r), clamp(rgb.g), clamp(rgb.b)].map(function(v) {
      return v.toString(16).padStart(2, '0');
    }).join('').toUpperCase();
  }

  function applyThemeColor(hexColor) {
    const primary = normalizeHex(hexColor);
    const rgb = hexToRgb(primary);
    const onPrimary = getAutoContrastColor(primary);
    const container = shiftHex(primary, 20);
    const soft = 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.13)';

    const root = document.documentElement;
    root.style.setProperty('--asx-primary', primary);
    root.style.setProperty('--asx-primary-container', container);
    root.style.setProperty('--asx-on-primary', onPrimary);
    root.style.setProperty('--asx-primary-soft', soft);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', primary);

    document.querySelectorAll('.asx-swatch').forEach(function(btn) {
      const val = normalizeHex(btn.getAttribute('data-theme-color'));
      btn.classList.toggle('selected', val === primary);
    });
  }

  function applyThemeMode(mode, persist) {
    const clean = mode === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', clean);
    setText('theme-toggle-icon', clean === 'dark' ? 'light_mode' : 'dark_mode');
    setText('btn-info-theme-toggle', clean === 'dark' ? 'Mode: Gelap (Ganti Terang)' : 'Mode: Terang (Ganti Gelap)');
    if (persist) {
      try { localStorage.setItem(LS.THEME, clean); } catch (e) {}
    }
  }

  function applyFontSize(size, persist) {
    const isLarge = size === 'large';
    document.documentElement.setAttribute('data-font-size', isLarge ? 'large' : 'normal');
    setText('btn-font-toggle', isLarge ? 'A' : 'A+');
    setText('btn-info-font-toggle', isLarge ? 'Ukuran Teks: A+ (18px)' : 'Ukuran Teks: A (16px)');
    if (persist) {
      try { localStorage.setItem(LS.FONT, isLarge ? 'large' : 'normal'); } catch (e) {}
    }
  }

  function updateDynamicFavicon(logoUrl) {
    const href = (logoUrl && String(logoUrl).trim()) ? String(logoUrl).trim() : '/icon-192.png';
    const fav = el('appFavicon');
    const apple = el('appAppleIcon');
    if (fav) fav.setAttribute('href', href);
    if (apple) apple.setAttribute('href', href);
  }

  function applyHeroAnimation(animType, titleText) {
    const box = el('hero-box');
    const titleEl = el('hero-title');
    if (!box || !titleEl) return;

    const anim = ['fade-slide', 'wave-reveal', 'badge-pulse', 'none'].indexOf(animType) !== -1 ? animType : 'fade-slide';
    box.setAttribute('data-hero-anim', anim);
    const cleanTitle = String(titleText || STATE.settings.nama_aplikasi || 'Asix Lingkungan Warga').trim();

    if (anim === 'wave-reveal') {
      let charIdx = 0;
      const words = cleanTitle.split(' ');
      titleEl.innerHTML = words.map(function(word) {
        const chars = word.split('').map(function(ch) {
          const span = '<span class="asx-wave-char" style="--char-i:' + (charIdx++) + '">' + escapeHtml(ch) + '</span>';
          return span;
        }).join('');
        charIdx++;
        return '<span class="inline-block whitespace-nowrap">' + chars + '</span>';
      }).join(' ');
    } else {
      titleEl.textContent = cleanTitle;
    }
  }

  function applyWhiteLabelSettings() {
    const s = STATE.settings;
    const appName = s.nama_aplikasi || DEFAULT_SETTINGS.nama_aplikasi;
    const wilayah = s.judul_wilayah || DEFAULT_SETTINGS.judul_wilayah;
    const tagline = s.tagline || DEFAULT_SETTINGS.tagline;
    const alamat = s.alamat_sekretariat || '-';
    const logoUrl = (s.logo_url && String(s.logo_url).trim()) ? String(s.logo_url).trim() : '/icon-192.png';
    const waSupportDisplay = String(s.wa_support || '0851-1314-8357').trim();
    const waSupportDigits = cleanDigits(waSupportDisplay) || '6285113148357';
    const waAdminDigits = cleanDigits(s.no_ketua_rt || s.no_darurat || waSupportDigits);

    document.title = appName + ' — ' + wilayah;
    applyThemeColor(s.warna_tema || '#0047C1');
    updateDynamicFavicon(logoUrl);

    // Mode default klien hanya dipakai jika user belum memilih sendiri
    let userTheme = '';
    try { userTheme = localStorage.getItem(LS.THEME) || ''; } catch (e) {}
    if (!userTheme) applyThemeMode(s.theme_mode_default || 'light', false);

    // Logo & Teks Header/Sidebar/Hero
    ['sidebar-logo', 'mobile-header-logo', 'info-logo'].forEach(function(id) {
      const img = el(id);
      if (img) img.src = logoUrl;
    });

    setText('sidebar-app-name', appName);
    setText('sidebar-address', wilayah);
    setText('header-app-name', appName);
    setText('header-tagline', tagline);
    setText('hero-wilayah', wilayah);
    setText('hero-tagline', tagline);
    setText('hero-alamat', alamat);
    applyHeroAnimation(s.hero_animation || 'fade-slide', appName);

    // Banner Hero & Darurat
    const heroImg = el('hero-banner-img');
    const heroUrl = String(s.banner_hero_url || s.banner_musholla_url || '').trim();
    if (heroImg) {
      if (heroUrl) { heroImg.src = heroUrl; heroImg.classList.remove('hidden'); }
      else { heroImg.classList.add('hidden'); }
    }
    const daruratImg = el('darurat-banner-img');
    const daruratUrl = String(s.banner_darurat_url || s.banner_pos_url || '').trim();
    if (daruratImg) {
      if (daruratUrl) { daruratImg.src = daruratUrl; daruratImg.classList.remove('hidden'); }
      else { daruratImg.classList.add('hidden'); }
    }

    // Running Text Sticky
    const rtBar = el('running-text-bar');
    const rtDisp = el('running-text-display');
    const rtText = String(s.running_text || '').trim();
    const rtOn = String(s.running_text_active !== undefined ? s.running_text_active : 'true').toLowerCase() !== 'false';
    if (rtBar && rtDisp) {
      if (rtOn && rtText) {
        rtDisp.textContent = rtText;
        rtBar.classList.remove('hidden');
      } else {
        rtBar.classList.add('hidden');
      }
    }

    // Floating WA & Watermark Support WA
    setHref('floating-wa-btn', 'https://wa.me/' + waAdminDigits + '?text=' + encodeURIComponent('Halo Pengurus ' + appName + ', saya ingin bertanya terkait layanan warga.'));
    const wmLink = el('watermark-wa-link');
    if (wmLink) {
      wmLink.href = 'https://wa.me/' + waSupportDigits;
      wmLink.textContent = 'Hub Asix Studio ' + waSupportDisplay;
    }
    const obLink = el('ob-support-wa');
    if (obLink) {
      obLink.href = 'https://wa.me/' + waSupportDigits;
      obLink.textContent = 'Hub Asix Studio ' + waSupportDisplay;
    }

    runHooks('onSettingsApplied', s);
  }

  /* ==========================================================================
   * NAVIGASI VIEW & SIDEBAR COLLAPSIBLE
   * ========================================================================== */
  function navigateTo(viewId, options) {
    const opts = options || {};
    if (viewId === 'admin' && !isAdmin()) {
      openModal('modal-login-admin');
      return;
    }

    STATE.currentView = viewId;
    document.querySelectorAll('.app-view').forEach(function(sec) { sec.classList.add('hidden'); });
    const target = el('view-' + viewId);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.asx-nav-btn[data-nav]').forEach(function(b) {
      b.classList.toggle('active', b.getAttribute('data-nav') === viewId);
    });
    document.querySelectorAll('.asx-mnav-btn[data-mnav]').forEach(function(b) {
      b.classList.toggle('active', b.getAttribute('data-mnav') === viewId);
    });

    updateRoleUiState();

    // Auto-buka modal PIN Warga saat klik menu privat dan belum terverifikasi
    if ((viewId === 'keuangan' || viewId === 'surat') && !hasWargaAccess() && !opts.skipPinPrompt) {
      STATE.pendingAfterPin = { view: viewId };
      openModal('modal-pin-warga');
    }

    if (viewId === 'profil') {
      renderQrCardCanvas('info-qr-canvas');
    }

    runHooks('onViewChange', viewId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setSidebarCollapsed(collapsed, persist) {
    const sb = el('desktop-sidebar');
    if (!sb) return;
    sb.classList.toggle('collapsed', collapsed);
    setText('sidebar-toggle-icon', collapsed ? 'menu' : 'menu_open');
    if (persist) {
      try { localStorage.setItem(LS.SIDEBAR, collapsed ? 'true' : 'false'); } catch (e) {}
    }
  }

  /* ==========================================================================
   * CUSTOM MODAL, CONFIRM DIALOG, TOAST, IMAGE COMPRESSOR & QR PNG GENERATOR
   * ========================================================================== */
  function openModal(id) {
    const dlg = el(id);
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
  }

  function closeModal(id) {
    const dlg = el(id);
    if (dlg && typeof dlg.close === 'function' && dlg.open) dlg.close();
  }

  function openImageViewer(url, caption) {
    if (!url) return;
    const img = el('image-viewer-src');
    if (img) img.src = url;
    setText('image-viewer-caption', caption || 'Pratinjau Gambar');
    openModal('modal-image-viewer');
  }

  function showToast(message, type) {
    const box = el('toast-container');
    if (!box) return;
    const styles = {
      success: 'bg-emerald-900 text-white border-emerald-400/40',
      error: 'bg-red-900 text-white border-red-400/40',
      info: 'bg-[#111318] text-white border-white/20'
    };
    const item = document.createElement('div');
    item.className = 'pointer-events-auto px-4 py-3 rounded-2xl border shadow-xl text-sm font-semibold flex items-center justify-between gap-3 ' + (styles[type] || styles.info);
    item.innerHTML = '<span>' + escapeHtml(message) + '</span><button type="button" class="opacity-75 hover:opacity-100 font-bold text-base">&times;</button>';
    item.querySelector('button').addEventListener('click', function() { item.remove(); });
    box.appendChild(item);
    setTimeout(function() { if (item.parentElement) item.remove(); }, 4200);
  }

  function confirmDialog(title, message) {
    return new Promise(function(resolve) {
      const dlg = el('modal-confirm');
      const okBtn = el('btn-confirm-ok');
      const cancelBtn = el('btn-confirm-cancel');
      if (!dlg || !okBtn || !cancelBtn) { resolve(false); return; }

      setText('confirm-title', title || 'Konfirmasi');
      setText('confirm-message', message || 'Lanjutkan tindakan ini?');

      function cleanup(ans) {
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        dlg.removeEventListener('cancel', onCancel);
        closeModal('modal-confirm');
        resolve(ans);
      }
      function onOk() { cleanup(true); }
      function onCancel() { cleanup(false); }

      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      dlg.addEventListener('cancel', onCancel);
      openModal('modal-confirm');
    });
  }

  function compressImage(file, maxWidth, quality) {
    return new Promise(function(resolve, reject) {
      if (!file) { resolve(''); return; }
      const reader = new FileReader();
      reader.onload = function(evt) {
        const img = new Image();
        img.onload = function() {
          let w = img.width, h = img.height;
          const limit = maxWidth || 800;
          if (w > limit) { h = Math.round((h * limit) / w); w = limit; }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(mime, quality || 0.80));
        };
        img.onerror = function() { reject(new Error('Gagal memproses file gambar.')); };
        img.src = evt.target.result;
      };
      reader.onerror = function() { reject(new Error('Gagal membaca file gambar.')); };
      reader.readAsDataURL(file);
    });
  }

  function getShareableAppUrl() {
    const base = window.location.origin + window.location.pathname;
    if (STATE.deploymentId) return base + '?api=' + encodeURIComponent(STATE.deploymentId);
    if (STATE.apiUrl) return base + '?api=' + encodeURIComponent(STATE.apiUrl);
    return base;
  }

  function renderQrCardCanvas(canvasId) {
    const canvas = el(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const s = STATE.settings;
    const primary = normalizeHex(s.warna_tema || '#0047C1');
    const onPrimary = getAutoContrastColor(primary);
    const shareUrl = getShareableAppUrl();

    // Latar putih bersih
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Header warna tema klien
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, W, 148);

    ctx.fillStyle = onPrimary;
    ctx.textAlign = 'center';
    ctx.font = '700 28px "Afacad Flux", sans-serif';
    ctx.fillText(truncateText(s.nama_aplikasi || 'Asix Lingkungan Warga', 28), W / 2, 62);
    ctx.font = '600 17px "Instrument Sans", sans-serif';
    ctx.fillText(truncateText(s.judul_wilayah || 'Portal Digital Warga', 38), W / 2, 98);
    ctx.font = '600 14px "Source Code Pro", monospace';
    ctx.fillText('SCAN QR UNTUK MASUK PORTAL WARGA', W / 2, 130);

    // Frame QR Code
    const qrSize = 310;
    const qrX = (W - qrSize) / 2;
    const qrY = 185;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 3;
    ctx.strokeRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);

    if (typeof window.qrcode === 'function') {
      const qr = window.qrcode(0, 'M');
      qr.addData(shareUrl);
      qr.make();
      const count = qr.getModuleCount();
      const cell = qrSize / count;
      ctx.fillStyle = '#111318';
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(qrX + c * cell, qrY + r * cell, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
    } else {
      ctx.fillStyle = '#334155';
      ctx.font = '600 15px sans-serif';
      ctx.fillText('Memuat generator QR...', W / 2, qrY + qrSize / 2);
    }

    // Instruksi bawah
    ctx.fillStyle = '#111318';
    ctx.font = '700 18px "Instrument Sans", sans-serif';
    ctx.fillText('Akses Kas, Iuran, Pengumuman & Layanan', W / 2, 548);
    ctx.fillStyle = '#475569';
    ctx.font = '500 14px "Instrument Sans", sans-serif';
    ctx.fillText(truncateText(s.alamat_sekretariat || 'Langsung terbuka tanpa perlu setup ulang', 46), W / 2, 578);

    // Footer Watermark Asix Studio (Palet Tetap #111111 & #FF6B00)
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, H - 64, W, 64);
    ctx.fillStyle = '#FF6B00';
    ctx.fillRect(0, H - 64, W, 4);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 15px "Instrument Sans", sans-serif';
    ctx.fillText('Powered by Asix Studio  •  WA ' + (s.wa_support || '0851-1314-8357'), W / 2, H - 26);
  }

  function downloadCanvasPng(canvasId, fileName) {
    const canvas = el(canvasId);
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = fileName || 'kartu-qr-portal-warga.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  /* ==========================================================================
   * CACHE LOCALSTORAGE (STALE-WHILE-REVALIDATE)
   * ========================================================================== */
  function saveDashboardCache(data) {
    if (!STATE.deploymentId || !data) return;
    try {
      localStorage.setItem(LS.CACHE_PREFIX + STATE.deploymentId, JSON.stringify({ ts: Date.now(), data: data }));
    } catch (e) {}
  }

  function loadDashboardCache() {
    if (!STATE.deploymentId) return null;
    try {
      const raw = localStorage.getItem(LS.CACHE_PREFIX + STATE.deploymentId);
      if (!raw) return null;
      return JSON.parse(raw).data || null;
    } catch (e) { return null; }
  }

  /* ==========================================================================
   * ONBOARDING & OWNER KEY BACKEND HANDLERS
   * ========================================================================== */
  function showOnboardingScreen() {
    el('onboarding-screen').classList.remove('hidden');
    el('app-shell').classList.add('hidden');
    el('mobile-bottom-nav').classList.add('hidden');
    el('floating-wa-btn').classList.add('hidden');
  }

  function showAppShell() {
    el('onboarding-screen').classList.add('hidden');
    el('app-shell').classList.remove('hidden');
    el('mobile-bottom-nav').classList.remove('hidden');
    el('floating-wa-btn').classList.remove('hidden');
  }

  async function handleOnboardingSubmit_(evt) {
    evt.preventDefault();
    const input = el('ob-api-input');
    const btn = el('btn-ob-connect');
    const msg = el('ob-status-msg');
    const parsed = parseApiInput(input.value);

    if (!parsed) {
      msg.textContent = 'Format kode/link tidak valid. Tempel link /exec atau ID Deployment AKfycb...';
      msg.className = 'text-xs font-semibold text-center px-2 text-red-600';
      return;
    }

    setBtnLoading(btn, true, 'Menghubungkan...');
    msg.textContent = 'Menguji koneksi ke Google Sheets...';
    msg.className = 'text-xs font-semibold text-center px-2 text-amber-600';

    try {
      const pingRes = await pingBackend(parsed.url);
      STATE.apiUrl = parsed.url;
      STATE.deploymentId = parsed.id;
      try { localStorage.setItem(LS.API_URL, parsed.url); } catch (e) {}
      clearSession();
      showToast('Terhubung ke ' + (pingRes.appName || 'Portal Warga') + '!', 'success');
      await startConnectedApp_();
    } catch (err) {
      msg.textContent = 'Gagal terhubung: ' + err.message;
      msg.className = 'text-xs font-semibold text-center px-2 text-red-600';
    } finally {
      setBtnLoading(btn, false, 'Masuk ke Portal Warga →');
    }
  }

  async function handleOwnerBackendSubmit_(evt) {
    evt.preventDefault();
    if (!isOwner()) return;
    const input = el('owner-backend-input');
    const btn = el('btn-save-owner-backend');
    const parsed = parseApiInput(input.value);
    if (!parsed) {
      showToast('Format URL /exec atau ID AKfycb... tidak valid.', 'error');
      return;
    }
    setBtnLoading(btn, true, 'Menguji...');
    try {
      await pingBackend(parsed.url);
      STATE.apiUrl = parsed.url;
      STATE.deploymentId = parsed.id;
      try { localStorage.setItem(LS.API_URL, parsed.url); } catch (e) {}
      if (window.history && window.history.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
      clearSession();
      closeModal('modal-owner-backend');
      showToast('Backend berhasil diganti! Silakan login kembali pada backend baru.', 'success');
      navigateTo('beranda', { skipPinPrompt: true });
      await startConnectedApp_();
    } catch (err) {
      showToast('Koneksi backend baru gagal: ' + err.message, 'error');
    } finally {
      setBtnLoading(btn, false, 'Uji & Ganti Backend');
    }
  }

  async function handleResetToOnboarding_() {
    if (!isOwner()) return;
    const ok = await confirmDialog('Putus Koneksi Backend?', 'Aplikasi akan kembali ke layar Onboarding Asix Studio di perangkat ini. Data di Google Sheets tetap aman.');
    if (!ok) return;
    try { localStorage.removeItem(LS.API_URL); } catch (e) {}
    STATE.apiUrl = '';
    STATE.deploymentId = '';
    clearSession();
    closeModal('modal-owner-backend');
    if (window.history && window.history.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    showOnboardingScreen();
    showToast('Koneksi diputus. Silakan masukkan link/ID backend baru.', 'info');
  }

  /* ==========================================================================
   * BIND GLOBAL EVENTS & BOOTSTRAP (WAIT FOR DOMContentLoaded)
   * ========================================================================== */
  function bindCoreEvents_() {
    // Onboarding & Owner Key Backend
    el('form-onboarding').addEventListener('submit', handleOnboardingSubmit_);
    el('form-owner-backend').addEventListener('submit', handleOwnerBackendSubmit_);
    el('btn-reset-onboarding').addEventListener('click', handleResetToOnboarding_);
    el('btn-owner-key-backend').addEventListener('click', function() {
      if (!isOwner()) return;
      el('owner-backend-input').value = STATE.deploymentId || STATE.apiUrl || '';
      openModal('modal-owner-backend');
    });

    // Navigasi & Sidebar
    el('btn-toggle-sidebar').addEventListener('click', function() {
      const sb = el('desktop-sidebar');
      setSidebarCollapsed(!sb.classList.contains('collapsed'), true);
    });
    document.querySelectorAll('[data-nav]').forEach(function(btn) {
      btn.addEventListener('click', function() { navigateTo(btn.getAttribute('data-nav')); });
    });
    document.querySelectorAll('[data-mnav]').forEach(function(btn) {
      btn.addEventListener('click', function() { navigateTo(btn.getAttribute('data-mnav')); });
    });
    el('btn-beranda-aduan').addEventListener('click', function() {
      navigateTo('kontak');
      if (window.ASX_PUBLIC && window.ASX_PUBLIC.switchKontakTab) window.ASX_PUBLIC.switchKontakTab('aduan');
    });

    // Toggle Theme Light/Dark & Font Size A/A+
    function toggleTheme() {
      const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      applyThemeMode(cur === 'dark' ? 'light' : 'dark', true);
    }
    function toggleFont() {
      const cur = document.documentElement.getAttribute('data-font-size') === 'large' ? 'large' : 'normal';
      applyFontSize(cur === 'large' ? 'normal' : 'large', true);
    }
    el('btn-theme-toggle').addEventListener('click', toggleTheme);
    el('btn-info-theme-toggle').addEventListener('click', toggleTheme);
    el('btn-font-toggle').addEventListener('click', toggleFont);
    el('btn-info-font-toggle').addEventListener('click', toggleFont);

    // Refresh All
    el('btn-refresh-all').addEventListener('click', function() { refreshAllData(); });

    // Modal PIN Warga & Admin Login triggers
    document.querySelectorAll('.btn-open-pin-gate').forEach(function(btn) {
      btn.addEventListener('click', function() { openModal('modal-pin-warga'); });
    });
    el('sidebar-warga-btn').addEventListener('click', function() {
      if (hasWargaAccess()) showToast('Akses warga sudah aktif pada sesi ini.', 'info');
      else openModal('modal-pin-warga');
    });

    function onAdminBtnClick() {
      if (isAdmin()) {
        navigateTo(STATE.currentView === 'admin' ? 'beranda' : 'admin');
      } else {
        el('input-admin-password').value = '';
        openModal('modal-login-admin');
      }
    }
    el('desktop-admin-btn').addEventListener('click', onAdminBtnClick);
    el('header-admin-btn').addEventListener('click', onAdminBtnClick);

    // Submit PIN Warga
    el('form-pin-warga').addEventListener('submit', async function(e) {
      e.preventDefault();
      const pin = el('input-pin-warga').value.trim();
      const btn = el('btn-submit-pin-warga');
      setBtnLoading(btn, true, 'Memeriksa...');
      try {
        const res = await apiPost({ action: 'verifyWargaPin', pin: pin });
        el('input-pin-warga').value = '';
        saveSession(res.token, res.role, res.actorName, res.pinVersion);
        closeModal('modal-pin-warga');
        showToast('PIN benar! Seluruh layanan warga telah terbuka.', 'success');
        const pending = STATE.pendingAfterPin;
        STATE.pendingAfterPin = null;
        if (pending && pending.view) navigateTo(pending.view, { skipPinPrompt: true });
        else refreshAllData();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBtnLoading(btn, false, 'Buka Akses');
      }
    });

    // Submit Login Admin
    el('form-login-admin').addEventListener('submit', async function(e) {
      e.preventDefault();
      const role = el('login-role-select').value;
      const pass = el('input-admin-password').value.trim();
      const btn = el('btn-login-submit');
      setBtnLoading(btn, true, 'Masuk...');
      try {
        const res = await apiPost({ action: 'loginAdmin', role: role, password: pass });
        el('input-admin-password').value = '';
        saveSession(res.token, res.role, res.actorName, res.pinVersion);
        closeModal('modal-login-admin');
        showToast('Selamat datang, ' + res.actorName + '!', 'success');
        navigateTo('admin');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBtnLoading(btn, false, 'Masuk Panel');
      }
    });

    // Logout Admin
    el('btn-admin-logout').addEventListener('click', async function() {
      const ok = await confirmDialog('Keluar dari Panel Admin?', 'Sesi pengurus/owner akan diakhiri di perangkat ini.');
      if (!ok) return;
      try { await apiPost({ action: 'logoutAdmin' }); } catch (e) {}
      clearSession();
      showToast('Anda telah keluar dari Panel Admin.', 'info');
      navigateTo('beranda', { skipPinPrompt: true });
    });

    // Close modal buttons & password eye toggles
    document.querySelectorAll('[data-close-modal]').forEach(function(btn) {
      btn.addEventListener('click', function() { closeModal(btn.getAttribute('data-close-modal')); });
    });
    document.querySelectorAll('[data-toggle-pass]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        const inp = el(btn.getAttribute('data-toggle-pass'));
        const ic = btn.querySelector('.material-symbols-outlined');
        if (!inp) return;
        const hidden = inp.type === 'password';
        inp.type = hidden ? 'text' : 'password';
        if (ic) ic.textContent = hidden ? 'visibility_off' : 'visibility';
      });
    });

    // Download QR & Copy Link di Halaman Info & Admin
    el('btn-download-info-qr').addEventListener('click', function() {
      downloadCanvasPng('info-qr-canvas', 'QR-' + (STATE.settings.kode_aplikasi || 'ASX-LRT') + '.png');
    });
    el('btn-download-admin-qr').addEventListener('click', function() {
      downloadCanvasPng('admin-qr-canvas', 'QR-' + (STATE.settings.kode_aplikasi || 'ASX-LRT') + '.png');
    });
    el('btn-copy-app-link').addEventListener('click', function() {
      const url = getShareableAppUrl();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function() {
          showToast('Link akses cepat berhasil disalin!', 'success');
        }).catch(function() { showToast('Salin manual: ' + url, 'info'); });
      } else {
        showToast('Link: ' + url, 'info');
      }
    });
  }

  async function refreshAllData() {
    const ic = el('refresh-icon');
    if (ic) ic.classList.add('animate-spin-once');
    try {
      await Promise.all(hooks.onRefreshAll.map(function(fn) {
        return Promise.resolve().then(fn).catch(function() {});
      }));
    } finally {
      if (ic) setTimeout(function() { ic.classList.remove('animate-spin-once'); }, 450);
    }
  }

  async function startConnectedApp_() {
    showAppShell();
    // Stale-while-revalidate: langsung tampilkan cache lokal jika ada
    const cached = loadDashboardCache();
    if (cached && cached.settings) {
      STATE.settings = Object.assign({}, DEFAULT_SETTINGS, cached.settings);
      if (cached.kasSummary) STATE.kasSummary = cached.kasSummary;
      applyWhiteLabelSettings();
    }
    await verifyStoredSession_();
    updateRoleUiState();
    runHooks('onReady');
    await refreshAllData();
  }

  async function bootAppCore_() {
    // Pulihkan preferensi tampilan lokal
    try {
      const savedTheme = localStorage.getItem(LS.THEME);
      if (savedTheme) applyThemeMode(savedTheme, false);
      const savedFont = localStorage.getItem(LS.FONT);
      if (savedFont) applyFontSize(savedFont, false);
      if (localStorage.getItem(LS.SIDEBAR) === 'true') setSidebarCollapsed(true, false);
    } catch (e) {}

    bindCoreEvents_();

    // Resolusi koneksi backend: prioritas ?api= lalu localStorage
    const qs = new URLSearchParams(window.location.search);
    const paramApi = qs.get('api');
    let savedApi = '';
    try { savedApi = localStorage.getItem(LS.API_URL) || ''; } catch (e) {}

    const parsedParam = paramApi ? parseApiInput(paramApi) : null;
    const parsedSaved = savedApi ? parseApiInput(savedApi) : null;

    if (parsedParam) {
      if (parsedSaved && parsedSaved.url !== parsedParam.url) clearSession();
      STATE.apiUrl = parsedParam.url;
      STATE.deploymentId = parsedParam.id;
      try { localStorage.setItem(LS.API_URL, parsedParam.url); } catch (e) {}
      await startConnectedApp_();
    } else if (parsedSaved) {
      STATE.apiUrl = parsedSaved.url;
      STATE.deploymentId = parsedSaved.id;
      await startConnectedApp_();
    } else {
      showOnboardingScreen();
    }
  }

  /* ==========================================================================
   * HELPERS UMUM & EXPORT NAMESPACE window.ASX
   * ========================================================================== */
  function el(id) { return document.getElementById(id); }
  function setText(id, val) { const n = el(id); if (n) n.textContent = val; }
  function setHref(id, url) { const n = el(id); if (n) n.href = url; }
  function formatRupiah(num) { return 'Rp ' + (Number(num) || 0).toLocaleString('id-ID'); }
  function formatPeriodeLabel(ym) {
    const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return String(ym || '-');
    const idx = parseInt(m[2], 10) - 1;
    return (BULAN_ID[idx] || m[2]) + ' ' + m[1];
  }
  function cleanDigits(str) {
    let d = String(str || '').replace(/\D/g, '');
    if (d.indexOf('08') === 0) d = '62' + d.slice(1);
    return d;
  }
  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escapeAttr(str) { return escapeHtml(str); }
  function truncateText(str, max) {
    const s = String(str || '');
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }
  function setBtnLoading(btn, loading, text) {
    if (!btn) return;
    if (loading) {
      if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = text || 'Memproses...';
    } else {
      btn.disabled = false;
      if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml;
      else if (text) btn.textContent = text;
    }
  }
  function debounce(key, fn, delay) {
    clearTimeout(debounceMap[key]);
    debounceMap[key] = setTimeout(fn, delay || 280);
  }
  function on(hookName, fn) {
    if (hooks[hookName] && typeof fn === 'function') hooks[hookName].push(fn);
  }
  function runHooks(hookName, arg) {
    (hooks[hookName] || []).forEach(function(fn) {
      try { fn(arg); } catch (e) { console.error('[ASX hook ' + hookName + ']', e); }
    });
  }
  function renderPagination(containerId, total, limit, offset, onPageChange) {
    const box = el(containerId);
    if (!box) return;
    if (total <= limit) {
      box.innerHTML = total > 0 ? '<span class="text-xs asx-text-muted font-semibold">Menampilkan ' + total + ' data</span>' : '';
      return;
    }
    const page = Math.floor(offset / limit) + 1;
    const pages = Math.ceil(total / limit);
    const hasPrev = offset > 0;
    const hasNext = offset + limit < total;
    box.innerHTML =
      '<span class="text-xs asx-text-muted font-mono font-bold">Hal ' + page + '/' + pages + ' (' + total + ')</span>' +
      '<div class="flex items-center gap-2">' +
        '<button type="button" ' + (!hasPrev ? 'disabled' : '') + ' data-pg="prev" class="px-3.5 py-1.5 rounded-full asx-card text-xs font-bold disabled:opacity-40">&larr; Prev</button>' +
        '<button type="button" ' + (!hasNext ? 'disabled' : '') + ' data-pg="next" class="px-3.5 py-1.5 rounded-full asx-card text-xs font-bold disabled:opacity-40">Next &rarr;</button>' +
      '</div>';
    const pBtn = box.querySelector('[data-pg="prev"]');
    const nBtn = box.querySelector('[data-pg="next"]');
    if (pBtn && hasPrev) pBtn.addEventListener('click', function() { onPageChange(Math.max(0, offset - limit)); });
    if (nBtn && hasNext) nBtn.addEventListener('click', function() { onPageChange(offset + limit); });
  }

  window.ASX = {
    STATE: STATE,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    BULAN_ID: BULAN_ID,
    el: el, setText: setText, setHref: setHref,
    getCurrentYm: getCurrentYm, formatRupiah: formatRupiah, formatPeriodeLabel: formatPeriodeLabel,
    cleanDigits: cleanDigits, escapeHtml: escapeHtml, escapeAttr: escapeAttr, truncateText: truncateText,
    normalizeHex: normalizeHex, getAutoContrastColor: getAutoContrastColor,
    applyThemeColor: applyThemeColor, applyThemeMode: applyThemeMode, applyFontSize: applyFontSize,
    applyHeroAnimation: applyHeroAnimation, applyWhiteLabelSettings: applyWhiteLabelSettings,
    hasWargaAccess: hasWargaAccess, isAdmin: isAdmin, isOwner: isOwner,
    saveSession: saveSession, clearSession: clearSession, updateRoleUiState: updateRoleUiState,
    apiGet: apiGet, apiPost: apiPost, pingBackend: pingBackend, parseApiInput: parseApiInput,
    saveDashboardCache: saveDashboardCache, loadDashboardCache: loadDashboardCache,
    navigateTo: navigateTo, refreshAllData: refreshAllData,
    openModal: openModal, closeModal: closeModal, openImageViewer: openImageViewer,
    showToast: showToast, confirmDialog: confirmDialog, setBtnLoading: setBtnLoading,
    compressImage: compressImage, debounce: debounce, renderPagination: renderPagination,
    getShareableAppUrl: getShareableAppUrl, renderQrCardCanvas: renderQrCardCanvas, downloadCanvasPng: downloadCanvasPng,
    on: on
  };

  // Bootstrap wajib menunggu DOMContentLoaded jika document.readyState !== 'complete'
  // agar seluruh script defer (app-public.js, app-iuran.js, app-admin.js) selesai dimuat.
  if (document.readyState === 'complete') {
    bootAppCore_();
  } else {
    document.addEventListener('DOMContentLoaded', bootAppCore_, { once: true });
  }
})();
