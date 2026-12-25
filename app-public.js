/**
 * ============================================================================
 * app-public.js — Modul Beranda, Pengumuman, Surat Pengantar, Kontak & Aduan
 * (Tombol Darurat 6 Kartu Dinamis, Direktori, Kotak Aduan), & Info Lingkungan.
 * Template White-Label: Asix Lingkungan Warga (ASX-LRT)
 * ============================================================================
 */

(function() {
  'use strict';

  function getCore() { return window.ASX; }

  /* ==========================================================================
   * 1. BERANDA & DASHBOARD SUMMARY (PUBLIK)
   * ========================================================================== */
  async function loadDashboardData() {
    const ASX = getCore();
    if (!ASX || !ASX.STATE.apiUrl) return;
    try {
      const data = await ASX.apiGet('getDashboard');
      if (data.currentPeriode) {
        ASX.STATE.currentPeriode = data.currentPeriode;
      }
      if (data.settings) {
        ASX.STATE.settings = Object.assign({}, ASX.DEFAULT_SETTINGS, data.settings);
        ASX.applyWhiteLabelSettings();
      }
      if (data.kasSummary) {
        ASX.STATE.kasSummary = data.kasSummary;
      }
      ASX.STATE.latestBerita = data.latestBerita || [];
      ASX.STATE.latestKas = data.latestKas || [];
      ASX.STATE.layananCount = data.layananCount || { suratDiproses: 0, aduanAktif: 0 };

      ASX.saveDashboardCache(data);
      renderBerandaSummary_();
    } catch (err) {
      ASX.showToast(err.message, 'error');
    }
  }

  function renderBerandaSummary_() {
    const ASX = getCore();
    const sum = ASX.STATE.kasSummary || { totalMasuk: 0, totalKeluar: 0, saldo: 0 };
    ASX.setText('hero-saldo-kas', ASX.formatRupiah(sum.saldo));
    ASX.setText('hero-kas-masuk', ASX.formatRupiah(sum.totalMasuk));
    ASX.setText('hero-kas-keluar', ASX.formatRupiah(sum.totalKeluar));
    ASX.setText('stat-surat-diproses', (ASX.STATE.layananCount && ASX.STATE.layananCount.suratDiproses) || 0);
    ASX.setText('stat-aduan-aktif', (ASX.STATE.layananCount && ASX.STATE.layananCount.aduanAktif) || 0);

    renderBerandaBerita_(ASX.STATE.latestBerita || []);
    renderBerandaKas_(ASX.STATE.latestKas || []);
  }

  function renderBerandaBerita_(items) {
    const ASX = getCore();
    const box = ASX.el('beranda-berita-list');
    if (!box) return;
    if (!items.length) {
      box.innerHTML = '<div class="asx-card p-6 rounded-2xl text-center text-sm asx-text-muted">Belum ada pengumuman terbaru.</div>';
      return;
    }
    box.innerHTML = items.slice(0, 3).map(function(b) {
      return (
        '<article data-open-berita="' + ASX.escapeAttr(b.ID_Berita) + '" class="cursor-pointer asx-card p-4 rounded-2xl hover:border-blue-500 transition-all flex gap-3.5 items-start">' +
          (b.Foto_URL
            ? '<img src="' + ASX.escapeAttr(b.Foto_URL) + '" alt="" loading="lazy" class="w-20 h-20 rounded-xl object-cover shrink-0 asx-surface-low">'
            : '<div class="w-20 h-20 rounded-xl asx-bg-primary-soft asx-text-primary flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[28px]">campaign</span></div>') +
          '<div class="min-w-0 flex-1">' +
            '<div class="flex items-center gap-2 mb-1 flex-wrap">' +
              '<span class="px-2.5 py-0.5 rounded-full asx-bg-primary-soft asx-text-primary text-xs font-bold">' + ASX.escapeHtml(b.Kategori) + '</span>' +
              '<span class="font-mono text-xs asx-text-muted font-semibold">' + ASX.escapeHtml(b.Tanggal) + '</span>' +
            '</div>' +
            '<h4 class="font-headline font-bold text-lg asx-text-main line-clamp-2 leading-snug">' + ASX.escapeHtml(b.Judul) + '</h4>' +
            '<p class="text-xs sm:text-sm asx-text-muted line-clamp-2 mt-1">' + ASX.escapeHtml(b.Ringkasan) + '</p>' +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function renderBerandaKas_(items) {
    const ASX = getCore();
    const box = ASX.el('beranda-kas-list');
    if (!box) return;
    if (!items.length) {
      box.innerHTML = '<p class="py-4 text-center text-sm asx-text-muted">Belum ada transaksi kas.</p>';
      return;
    }
    box.innerHTML = items.slice(0, 4).map(function(k) {
      const isMasuk = String(k.Jenis || '').toLowerCase() === 'masuk';
      return (
        '<div class="py-3 flex items-center justify-between gap-3">' +
          '<div class="min-w-0">' +
            '<p class="text-sm font-bold asx-text-main truncate">' + ASX.escapeHtml(k.Keterangan) + '</p>' +
            '<p class="font-mono text-xs asx-text-muted mt-0.5">' + ASX.escapeHtml(k.Tanggal) + ' &bull; ' + ASX.escapeHtml(k.Kategori) + '</p>' +
          '</div>' +
          '<span class="font-mono font-bold text-sm tabular-nums shrink-0 ' + (isMasuk ? 'text-emerald-600' : 'text-red-600') + '">' +
            (isMasuk ? '+' : '-') + ASX.formatRupiah(k.Nominal) +
          '</span>' +
        '</div>'
      );
    }).join('');
  }

  /* ==========================================================================
   * 2. PENGUMUMAN & BERITA (PUBLIK)
   * ========================================================================== */
  async function loadBeritaData() {
    const ASX = getCore();
    if (!ASX || !ASX.STATE.apiUrl) return;
    const f = ASX.STATE.beritaFilter;
    try {
      const data = await ASX.apiGet('getBerita', {
        kategori: f.kategori,
        search: f.search,
        limit: f.limit,
        offset: f.offset
      });
      ASX.STATE.beritaItems = data.items || [];
      f.total = data.total || 0;
      renderBeritaGrid_();
      ASX.renderPagination('berita-pagination', f.total, f.limit, f.offset, function(nextOffset) {
        f.offset = nextOffset;
        loadBeritaData();
      });
    } catch (err) {
      ASX.showToast(err.message, 'error');
    }
  }

  function renderBeritaGrid_() {
    const ASX = getCore();
    const grid = ASX.el('berita-grid');
    if (!grid) return;
    const items = ASX.STATE.beritaItems || [];
    if (!items.length) {
      grid.innerHTML = '<div class="col-span-full asx-card p-8 rounded-2xl text-center text-sm asx-text-muted">Tidak ada pengumuman yang sesuai pencarian.</div>';
      return;
    }
    grid.innerHTML = items.map(function(b) {
      return (
        '<article class="asx-card rounded-2xl overflow-hidden flex flex-col justify-between">' +
          '<div>' +
            (b.Foto_URL
              ? '<img src="' + ASX.escapeAttr(b.Foto_URL) + '" alt="' + ASX.escapeAttr(b.Judul) + '" loading="lazy" class="w-full h-44 object-cover asx-surface-low">'
              : '<div class="w-full h-32 asx-bg-primary flex items-center justify-center"><span class="material-symbols-outlined text-5xl opacity-90">campaign</span></div>') +
            '<div class="p-4 space-y-2">' +
              '<div class="flex items-center justify-between gap-2">' +
                '<span class="px-2.5 py-0.5 rounded-full asx-bg-primary-soft asx-text-primary text-xs font-bold">' + ASX.escapeHtml(b.Kategori) + '</span>' +
                '<span class="font-mono text-xs asx-text-muted font-semibold">' + ASX.escapeHtml(b.Tanggal) + '</span>' +
              '</div>' +
              '<h3 class="font-headline font-bold text-xl asx-text-main leading-snug">' + ASX.escapeHtml(b.Judul) + '</h3>' +
              '<p class="text-sm asx-text-muted line-clamp-3">' + ASX.escapeHtml(b.Ringkasan) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="px-4 pb-4 pt-1">' +
            '<button type="button" data-open-berita="' + ASX.escapeAttr(b.ID_Berita) + '" class="w-full py-2.5 px-4 rounded-full asx-surface-low hover:opacity-85 asx-text-primary text-sm font-bold transition-all">Baca Selengkapnya</button>' +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function openBeritaDetail(idBerita) {
    const ASX = getCore();
    const pool = [].concat(
      ASX.STATE.beritaItems || [],
      ASX.STATE.latestBerita || [],
      (ASX.STATE.adminData && ASX.STATE.adminData.berita) || []
    );
    const item = pool.find(function(b) { return b.ID_Berita === idBerita; });
    if (!item) return;

    const box = ASX.el('detail-berita-content');
    if (!box) return;
    box.innerHTML =
      (item.Foto_URL ? '<img src="' + ASX.escapeAttr(item.Foto_URL) + '" alt="" class="w-full h-56 object-cover asx-surface-low">' : '') +
      '<div class="p-5 sm:p-6 space-y-3.5">' +
        '<div class="flex items-center justify-between gap-2 flex-wrap">' +
          '<span class="px-3 py-1 rounded-full asx-bg-primary-soft asx-text-primary text-xs font-bold">' + ASX.escapeHtml(item.Kategori) + '</span>' +
          '<span class="font-mono text-xs asx-text-muted font-semibold">' + ASX.escapeHtml(item.Tanggal) + (item.Penulis_Role ? ' &bull; ' + ASX.escapeHtml(item.Penulis_Role) : '') + '</span>' +
        '</div>' +
        '<h3 class="font-headline font-bold text-2xl asx-text-main leading-tight">' + ASX.escapeHtml(item.Judul) + '</h3>' +
        '<div class="text-sm sm:text-base asx-text-main leading-relaxed whitespace-pre-line border-t asx-border-std pt-3">' +
          ASX.escapeHtml(item.Isi_Lengkap || item.Ringkasan) +
        '</div>' +
        '<div class="pt-2 flex justify-end">' +
          '<button type="button" data-close-berita="true" class="px-6 py-2.5 rounded-full bg-[#111318] text-white text-sm font-bold">Tutup</button>' +
        '</div>' +
      '</div>';

    const closeBtn = box.querySelector('[data-close-berita]');
    if (closeBtn) closeBtn.addEventListener('click', function() { ASX.closeModal('modal-detail-berita'); });
    ASX.openModal('modal-detail-berita');
  }

  /* ==========================================================================
   * 3. KONTAK & ADUAN (DARURAT PUBLIK 6 KARTU DINAMIS; DIREKTORI & ADUAN PIN)
   * ========================================================================== */
  function renderDaruratCards() {
    const ASX = getCore();
    const grid = ASX.el('darurat-cards-grid');
    if (!grid) return;
    const s = ASX.STATE.settings;
    const appName = s.nama_aplikasi || 'Lingkungan Warga';

    const defaults = [
      { l: 'Pos Security / Linmas', sub: 'Keamanan 24 Jam', no: s.no_satpam || s.no_darurat || '', tipe: 'wa_tel', accent: 'text-amber-300', icon: 'shield', btnCls: 'bg-emerald-600 hover:bg-emerald-500' },
      { l: 'Ketua Lingkungan / RT', sub: 'Pimpinan & Koordinasi', no: s.no_ketua_rt || s.no_darurat || '', tipe: 'wa_tel', accent: 'text-sky-300', icon: 'person', btnCls: 'asx-bg-primary' },
      { l: 'Bendahara Lingkungan', sub: 'Konfirmasi Iuran & Kas', no: s.no_bendahara || s.no_darurat || '', tipe: 'wa_tel', accent: 'text-amber-300', icon: 'payments', btnCls: 'bg-amber-600 hover:bg-amber-500' },
      { l: 'Pemadam Kebakaran', sub: 'Kedaruratan Kebakaran', no: s.no_damkar || '113', tipe: 'tel', accent: 'text-rose-300', icon: 'local_fire_department', btnCls: 'bg-red-600 hover:bg-red-700' },
      { l: 'Kepolisian / Polsek', sub: 'Keamanan & Ketertiban', no: s.no_polsek || '110', tipe: 'tel', accent: 'text-amber-300', icon: 'local_police', btnCls: 'bg-white/15 hover:bg-white/25' },
      { l: 'Puskesmas / Ambulans', sub: 'Layanan Kesehatan', no: s.no_puskesmas || '119', tipe: 'tel', accent: 'text-emerald-300', icon: 'medical_services', btnCls: 'bg-white/15 hover:bg-white/25' }
    ];

    const cards = [];
    for (let i = 1; i <= 6; i++) {
      const def = defaults[i - 1];
      const label = String(s['darurat_' + i + '_label'] || def.l).trim();
      const sub = String(s['darurat_' + i + '_sub'] || def.sub).trim();
      const rawNo = String(s['darurat_' + i + '_no'] || def.no).trim();
      const tipe = String(s['darurat_' + i + '_tipe'] || def.tipe).trim().toLowerCase();
      const digits = tipe === 'wa_tel' ? ASX.cleanDigits(rawNo) : rawNo.replace(/\D/g, '');
      if (!label && !digits) continue;

      const waMsg = encodeURIComponent('Halo ' + label + ' (' + appName + '), mohon bantuan koordinasi segera.');
      const actionHtml = tipe === 'wa_tel' && digits
        ? '<div class="flex gap-2">' +
            '<a href="https://wa.me/' + digits + '?text=' + waMsg + '" target="_blank" rel="noopener" class="flex-1 py-2.5 px-3 rounded-xl ' + def.btnCls + ' text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">' +
              '<span class="material-symbols-outlined text-[19px]">chat</span><span>WhatsApp</span>' +
            '</a>' +
            '<a href="tel:' + digits + '" class="py-2.5 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center" title="Telepon">' +
              '<span class="material-symbols-outlined text-[19px]">call</span>' +
            '</a>' +
          '</div>'
        : '<a href="tel:' + (digits || '112') + '" class="w-full py-2.5 px-3 rounded-xl ' + def.btnCls + ' text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">' +
            '<span class="material-symbols-outlined text-[19px]">' + def.icon + '</span><span>Hubungi ' + ASX.escapeHtml(rawNo || '-') + '</span>' +
          '</a>';

      cards.push(
        '<div class="asx-glass-dark rounded-2xl p-4 flex flex-col justify-between gap-3">' +
          '<div>' +
            '<span class="text-[11px] font-mono uppercase font-bold ' + def.accent + '">' + ASX.escapeHtml(sub) + '</span>' +
            '<h4 class="font-headline font-bold text-lg text-white mt-0.5">' + ASX.escapeHtml(label) + '</h4>' +
            '<p class="font-mono text-xs text-white/80 mt-0.5">' + ASX.escapeHtml(rawNo || '-') + '</p>' +
          '</div>' +
          actionHtml +
        '</div>'
      );
    }
    grid.innerHTML = cards.join('');
  }

  function switchKontakTab(tabName) {
    const ASX = getCore();
    const targetTab = tabName || 'darurat';
    ASX.STATE.currentKontakTab = targetTab;

    document.querySelectorAll('.kontak-subtab').forEach(function(btn) {
      btn.classList.toggle('active', btn.getAttribute('data-ktab') === targetTab);
    });
    document.querySelectorAll('.kontak-panel').forEach(function(panel) {
      panel.classList.add('hidden');
    });
    const panel = ASX.el('kontak-panel-' + targetTab);
    if (panel) panel.classList.remove('hidden');

    if ((targetTab === 'direktori' || targetTab === 'aduan') && !ASX.hasWargaAccess()) {
      ASX.STATE.pendingAfterPin = { view: 'kontak', kontakTab: targetTab };
      ASX.openModal('modal-pin-warga');
      return;
    }
    if (targetTab === 'direktori') loadDirektoriData();
    if (targetTab === 'aduan') loadLayananStatusData();
  }

  async function loadDirektoriData() {
    const ASX = getCore();
    if (!ASX || !ASX.STATE.apiUrl || !ASX.hasWargaAccess()) return;
    const f = ASX.STATE.direktoriFilter;
    try {
      const data = await ASX.apiGet('getDirektori', { tipe: f.tipe, search: f.search });
      ASX.STATE.direktoriItems = data.items || [];
      renderDirektoriGrid_();
    } catch (err) {
      ASX.showToast(err.message, 'error');
    }
  }

  function renderDirektoriGrid_() {
    const ASX = getCore();
    const grid = ASX.el('direktori-grid');
    if (!grid) return;
    const items = ASX.STATE.direktoriItems || [];
    if (!items.length) {
      grid.innerHTML = '<div class="col-span-full asx-card p-8 rounded-2xl text-center text-sm asx-text-muted">Data direktori belum tersedia.</div>';
      return;
    }
    grid.innerHTML = items.map(function(d) {
      const isUmkm = String(d.Tipe || '').toLowerCase() === 'umkm';
      const digits = ASX.cleanDigits(d.No_WA);
      const waMsg = isUmkm
        ? 'Halo ' + d.Nama + ', saya warga ingin bertanya mengenai ' + d.Peran_Usaha + '.'
        : 'Halo ' + d.Nama + ' (' + d.Peran_Usaha + '), mohon izin koordinasi.';
      return (
        '<div class="asx-card p-4 rounded-2xl flex flex-col justify-between gap-3">' +
          '<div class="space-y-1.5">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold ' + (isUmkm ? 'bg-amber-100 text-amber-900' : 'asx-bg-primary-soft asx-text-primary') + '">' + ASX.escapeHtml(d.Tipe) + '</span>' +
              '<span class="font-mono text-xs font-bold asx-text-muted">' + ASX.escapeHtml(ASX.STATE.settings.label_blok || 'Blok') + ' ' + ASX.escapeHtml(d.Blok || '-') + '</span>' +
            '</div>' +
            '<h4 class="font-headline font-bold text-xl asx-text-main leading-snug">' + ASX.escapeHtml(d.Nama) + '</h4>' +
            '<p class="text-sm font-bold text-emerald-600">' + ASX.escapeHtml(d.Peran_Usaha) + '</p>' +
            '<p class="text-xs sm:text-sm asx-text-muted">' + ASX.escapeHtml(d.Keterangan || '') + '</p>' +
          '</div>' +
          (digits
            ? '<a href="https://wa.me/' + digits + '?text=' + encodeURIComponent(waMsg) + '" target="_blank" rel="noopener" class="w-full py-2.5 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-1.5">' +
                '<span class="material-symbols-outlined text-[19px]">chat</span><span>Chat WhatsApp</span>' +
              '</a>'
            : '') +
        '</div>'
      );
    }).join('');
  }

  /* ==========================================================================
   * 4. SURAT PENGANTAR & KOTAK ADUAN (GERBANG PIN WARGA)
   * ========================================================================== */
  async function loadLayananStatusData() {
    const ASX = getCore();
    if (!ASX || !ASX.STATE.apiUrl || !ASX.hasWargaAccess()) return;
    try {
      const data = await ASX.apiGet('getLayananStatus');
      ASX.STATE.suratList = data.suratList || [];
      ASX.STATE.aduanList = data.aduanList || [];
      renderSuratStatusList_();
      renderAduanStatusList_();
    } catch (err) {
      ASX.showToast(err.message, 'error');
    }
  }

  function renderSuratStatusList_() {
    const ASX = getCore();
    const box = ASX.el('surat-status-list');
    if (!box) return;
    const list = ASX.STATE.suratList || [];
    if (!list.length) {
      box.innerHTML = '<div class="asx-card p-6 rounded-2xl text-center text-sm asx-text-muted">Belum ada pengajuan surat pengantar.</div>';
      return;
    }
    box.innerHTML = list.map(function(s) {
      const done = String(s.Status || '').toLowerCase() === 'selesai';
      return (
        '<div class="asx-card p-4 rounded-2xl space-y-1.5">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="font-mono font-bold text-xs sm:text-sm asx-text-primary">' + ASX.escapeHtml(s.ID_Surat) + '</span>' +
            '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold ' + (done ? 'badge-selesai' : 'badge-diproses') + '">' + ASX.escapeHtml(s.Status) + '</span>' +
          '</div>' +
          '<p class="font-bold text-sm sm:text-base asx-text-main">Surat ' + ASX.escapeHtml(s.Jenis_Surat) + ' &mdash; ' + ASX.escapeHtml(s.Nama_Pemohon) + ' (' + ASX.escapeHtml(s.Blok_Hunian) + ')</p>' +
          '<p class="text-xs sm:text-sm asx-text-muted">' + ASX.escapeHtml(s.Keperluan) + '</p>' +
          (s.Catatan_Pengurus ? '<p class="text-xs font-semibold text-emerald-700 bg-emerald-500/10 px-2.5 py-1.5 rounded-lg">Catatan Pengurus: ' + ASX.escapeHtml(s.Catatan_Pengurus) + '</p>' : '') +
          '<p class="font-mono text-[11px] asx-text-muted pt-0.5">Tgl: ' + ASX.escapeHtml(s.Tanggal) + ' &bull; WA: ' + ASX.escapeHtml(s.No_WA) + '</p>' +
        '</div>'
      );
    }).join('');
  }

  function renderAduanStatusList_() {
    const ASX = getCore();
    const box = ASX.el('aduan-status-list');
    if (!box) return;
    const list = ASX.STATE.aduanList || [];
    if (!list.length) {
      box.innerHTML = '<div class="asx-card p-6 rounded-2xl text-center text-sm asx-text-muted">Belum ada laporan aduan warga.</div>';
      return;
    }
    box.innerHTML = list.map(function(a) {
      const st = String(a.Status || 'Baru').toLowerCase();
      const cls = st === 'selesai' ? 'badge-selesai' : (st === 'ditindaklanjuti' ? 'badge-diproses' : 'badge-baru');
      return (
        '<div class="asx-card p-4 rounded-2xl flex gap-3 justify-between items-start">' +
          '<div class="space-y-1.5 min-w-0 flex-1">' +
            '<div class="flex items-center gap-2 flex-wrap">' +
              '<span class="font-mono font-bold text-xs asx-text-primary">' + ASX.escapeHtml(a.ID_Aduan) + '</span>' +
              '<span class="px-2 py-0.5 rounded-md asx-surface-low text-xs font-bold">' + ASX.escapeHtml(a.Kategori) + '</span>' +
              '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold ' + cls + '">' + ASX.escapeHtml(a.Status) + '</span>' +
            '</div>' +
            '<p class="text-sm sm:text-base font-bold asx-text-main">' + ASX.escapeHtml(a.Deskripsi) + '</p>' +
            (a.Tanggapan_Pengurus ? '<p class="text-xs font-semibold text-emerald-700 bg-emerald-500/10 px-2.5 py-1.5 rounded-lg">Tanggapan: ' + ASX.escapeHtml(a.Tanggapan_Pengurus) + '</p>' : '') +
            '<p class="font-mono text-[11px] asx-text-muted">Pelapor: ' + ASX.escapeHtml(a.Nama_Pelapor) + ' (' + ASX.escapeHtml(a.Blok_Hunian) + ') &bull; ' + ASX.escapeHtml(a.Tanggal) + '</p>' +
          '</div>' +
          (a.Foto_URL
            ? '<img src="' + ASX.escapeAttr(a.Foto_URL) + '" data-view-img="' + ASX.escapeAttr(a.Foto_URL) + '" data-view-cap="Bukti Aduan: ' + ASX.escapeAttr(a.ID_Aduan) + '" alt="Bukti" loading="lazy" class="cursor-pointer w-20 h-20 rounded-xl object-cover shrink-0 border asx-border-std">'
            : '') +
        '</div>'
      );
    }).join('');
  }

  async function handleSuratSubmit_(e) {
    e.preventDefault();
    const ASX = getCore();
    const btn = ASX.el('btn-submit-surat');
    ASX.setBtnLoading(btn, true, 'Mengirim...');
    try {
      const res = await ASX.apiPost({
        action: 'createSurat',
        Nama_Pemohon: ASX.el('surat-nama').value.trim(),
        Blok_Hunian: ASX.el('surat-blok').value.trim().toUpperCase(),
        No_WA: ASX.el('surat-wa').value.trim(),
        Jenis_Surat: ASX.el('surat-jenis').value,
        Keperluan: ASX.el('surat-keperluan').value.trim()
      });
      ASX.el('form-surat').reset();
      await Promise.all([loadLayananStatusData(), loadDashboardData()]);

      const summary =
        '*PENGAJUAN SURAT PENGANTAR*\n' +
        'No. Tiket: ' + res.ID_Surat + '\n' +
        'Nama: ' + res.Nama_Pemohon + ' (' + res.Blok_Hunian + ')\n' +
        'Jenis: ' + res.Jenis_Surat + '\n' +
        'Keperluan: ' + res.Keperluan;
      openTiketWhatsappModal('Pengajuan Surat Terkirim!', res.ID_Surat, summary, res.no_darurat);
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false);
    }
  }

  async function handleAduanSubmit_(e) {
    e.preventDefault();
    const ASX = getCore();
    const btn = ASX.el('btn-submit-aduan');
    ASX.setBtnLoading(btn, true, 'Mengirim...');
    try {
      const res = await ASX.apiPost({
        action: 'createAduan',
        Nama_Pelapor: ASX.el('aduan-nama').value.trim(),
        Blok_Hunian: ASX.el('aduan-blok').value.trim().toUpperCase(),
        Kategori: ASX.el('aduan-kategori').value,
        Deskripsi: ASX.el('aduan-deskripsi').value.trim(),
        fotoBase64: ASX.STATE.uploads.aduanFotoBase64 || ''
      });
      ASX.el('form-aduan').reset();
      ASX.STATE.uploads.aduanFotoBase64 = '';
      const prev = ASX.el('aduan-foto-preview');
      if (prev) prev.classList.add('hidden');
      await Promise.all([loadLayananStatusData(), loadDashboardData()]);

      const summary =
        '*LAPORAN ADUAN WARGA*\n' +
        'No. Tiket: ' + res.ID_Aduan + '\n' +
        'Pelapor: ' + res.Nama_Pelapor + ' (' + res.Blok_Hunian + ')\n' +
        'Kategori: ' + res.Kategori + '\n' +
        'Laporan: ' + res.Deskripsi;
      openTiketWhatsappModal('Laporan Aduan Terkirim!', res.ID_Aduan, summary, res.no_darurat);
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false);
    }
  }

  function openTiketWhatsappModal(title, ticketId, summaryText, targetPhone) {
    const ASX = getCore();
    const digits = ASX.cleanDigits(targetPhone || ASX.STATE.settings.no_ketua_rt || ASX.STATE.settings.no_darurat || ASX.STATE.settings.wa_support);
    ASX.setText('tiket-modal-title', title);
    ASX.setText('tiket-modal-id', ticketId);
    ASX.setText('tiket-modal-summary', summaryText);
    ASX.setHref('btn-forward-wa', 'https://wa.me/' + digits + '?text=' + encodeURIComponent(summaryText));
    ASX.openModal('modal-tiket-wa');
  }

  /* ==========================================================================
   * 5. HALAMAN INFO LINGKUNGAN (PALING KANAN — PROFIL, MEDSOS, MAPS, QR PNG)
   * ========================================================================== */
  function renderInfoLingkungan() {
    const ASX = getCore();
    const s = ASX.STATE.settings;
    ASX.setText('info-nama', s.nama_aplikasi || 'Asix Lingkungan Warga');
    ASX.setText('info-wilayah', s.judul_wilayah || '-');
    ASX.setText('info-tagline', s.tagline || '-');
    ASX.setText('info-alamat', s.alamat_sekretariat || '-');
    ASX.setText('info-jam', s.jam_operasional || '-');
    ASX.setText('info-rekening', s.info_rekening || '-');

    const waAdmin = ASX.cleanDigits(s.no_ketua_rt || s.no_darurat || s.wa_support);
    ASX.setHref('btn-info-wa', 'https://wa.me/' + waAdmin + '?text=' + encodeURIComponent('Halo Pengurus ' + (s.nama_aplikasi || 'Lingkungan Warga') + ', saya ingin bertanya informasi lingkungan.'));

    // Link Medsos & Grup WA
    const medsosBox = ASX.el('info-medsos-links');
    if (medsosBox) {
      const links = [
        { key: 'link_grup_wa', label: 'Grup WA Warga', icon: 'groups', cls: 'bg-emerald-500/15 text-emerald-700' },
        { key: 'link_medsos_ig', label: 'Instagram', icon: 'photo_camera', cls: 'bg-pink-500/15 text-pink-700' },
        { key: 'link_medsos_fb', label: 'Facebook', icon: 'public', cls: 'bg-blue-500/15 text-blue-700' },
        { key: 'link_medsos_yt', label: 'YouTube', icon: 'smart_display', cls: 'bg-red-500/15 text-red-700' }
      ].filter(function(item) { return /^https?:\/\//i.test(String(s[item.key] || '').trim()); });

      medsosBox.innerHTML = links.map(function(item) {
        return '<a href="' + ASX.escapeAttr(String(s[item.key]).trim()) + '" target="_blank" rel="noopener" class="px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ' + item.cls + '">' +
          '<span class="material-symbols-outlined text-[17px]">' + item.icon + '</span><span>' + item.label + '</span></a>';
      }).join('');
    }

    // Peta Google Maps Interaktif
    const mapsUrl = String(s.lokasi_maps_url || '').trim();
    const mapsEmbed = String(s.lokasi_maps_embed || '').trim();
    const mapsBtn = ASX.el('info-maps-btn');
    const mapsWrap = ASX.el('info-maps-wrap');

    if (mapsBtn) {
      if (/^https?:\/\//i.test(mapsUrl)) {
        mapsBtn.href = mapsUrl;
        mapsBtn.classList.remove('hidden');
      } else {
        mapsBtn.classList.add('hidden');
      }
    }

    if (mapsWrap) {
      if (/^https:\/\/(www\.)?google\.com\/maps\/embed/i.test(mapsEmbed)) {
        mapsWrap.innerHTML = '<iframe src="' + ASX.escapeAttr(mapsEmbed) + '" width="100%" height="100%" style="border:0" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Peta Lokasi Sekretariat"></iframe>';
      } else if (/^https?:\/\//i.test(mapsUrl)) {
        mapsWrap.innerHTML = '<a href="' + ASX.escapeAttr(mapsUrl) + '" target="_blank" rel="noopener" class="px-5 py-2.5 rounded-full asx-bg-primary text-sm font-bold inline-flex items-center gap-2"><span class="material-symbols-outlined">location_on</span><span>Lihat Lokasi di Google Maps</span></a>';
      } else {
        mapsWrap.textContent = 'Lokasi peta Google Maps belum diatur oleh Owner di Pengaturan.';
      }
    }

    if (ASX.STATE.currentView === 'profil') {
      ASX.renderQrCardCanvas('info-qr-canvas');
    }
  }

  /* ==========================================================================
   * EVENT BINDING & LIFECYCLE HOOKS
   * ========================================================================== */
  function bindPublicEvents_() {
    const ASX = getCore();
    if (!ASX) return;

    // Delegasi klik baca berita & buka image viewer
    document.addEventListener('click', function(e) {
      const beritaEl = e.target.closest('[data-open-berita]');
      if (beritaEl) {
        openBeritaDetail(beritaEl.getAttribute('data-open-berita'));
        return;
      }
      const imgEl = e.target.closest('[data-view-img]');
      if (imgEl) {
        ASX.openImageViewer(imgEl.getAttribute('data-view-img'), imgEl.getAttribute('data-view-cap'));
      }
    });

    // Filter Berita
    document.querySelectorAll('.kat-chip').forEach(function(btn) {
      btn.addEventListener('click', function() {
        ASX.STATE.beritaFilter.kategori = btn.getAttribute('data-kat');
        ASX.STATE.beritaFilter.offset = 0;
        document.querySelectorAll('.kat-chip').forEach(function(b) { b.classList.toggle('active', b === btn); });
        loadBeritaData();
      });
    });
    const bSearch = ASX.el('berita-search-input');
    if (bSearch) {
      bSearch.addEventListener('input', function() {
        ASX.debounce('berita', function() {
          ASX.STATE.beritaFilter.search = bSearch.value.trim();
          ASX.STATE.beritaFilter.offset = 0;
          loadBeritaData();
        }, 300);
      });
    }

    // Sub-Tab Kontak & Aduan
    document.querySelectorAll('.kontak-subtab').forEach(function(btn) {
      btn.addEventListener('click', function() { switchKontakTab(btn.getAttribute('data-ktab')); });
    });

    // Filter Direktori
    document.querySelectorAll('.dir-chip').forEach(function(btn) {
      btn.addEventListener('click', function() {
        ASX.STATE.direktoriFilter.tipe = btn.getAttribute('data-dirtipe');
        document.querySelectorAll('.dir-chip').forEach(function(b) { b.classList.toggle('active', b === btn); });
        loadDirektoriData();
      });
    });
    const dSearch = ASX.el('dir-search-input');
    if (dSearch) {
      dSearch.addEventListener('input', function() {
        ASX.debounce('direktori', function() {
          ASX.STATE.direktoriFilter.search = dSearch.value.trim();
          loadDirektoriData();
        }, 300);
      });
    }

    // Form Surat & Aduan + Kompres Foto Aduan (max 800px)
    const fSurat = ASX.el('form-surat');
    if (fSurat) fSurat.addEventListener('submit', handleSuratSubmit_);

    const fAduan = ASX.el('form-aduan');
    if (fAduan) fAduan.addEventListener('submit', handleAduanSubmit_);

    const aduanFoto = ASX.el('aduan-foto-input');
    if (aduanFoto) {
      aduanFoto.addEventListener('change', async function() {
        const file = aduanFoto.files && aduanFoto.files[0];
        const prev = ASX.el('aduan-foto-preview');
        if (!file) {
          ASX.STATE.uploads.aduanFotoBase64 = '';
          if (prev) prev.classList.add('hidden');
          return;
        }
        try {
          const b64 = await ASX.compressImage(file, 800, 0.80);
          ASX.STATE.uploads.aduanFotoBase64 = b64;
          if (prev) { prev.src = b64; prev.classList.remove('hidden'); }
        } catch (err) {
          ASX.showToast(err.message, 'error');
        }
      });
    }

    // Hooks dari app-core.js
    ASX.on('onSettingsApplied', function() {
      renderDaruratCards();
      renderInfoLingkungan();
    });

    ASX.on('onRefreshAll', async function() {
      const jobs = [loadDashboardData(), loadBeritaData()];
      if (ASX.hasWargaAccess()) {
        jobs.push(loadDirektoriData(), loadLayananStatusData());
      }
      await Promise.all(jobs);
    });

    ASX.on('onRoleChange', function() {
      if (ASX.hasWargaAccess()) {
        loadDirektoriData();
        loadLayananStatusData();
        if (ASX.STATE.currentView === 'kontak' && ASX.STATE.pendingAfterPin && ASX.STATE.pendingAfterPin.kontakTab) {
          const tab = ASX.STATE.pendingAfterPin.kontakTab;
          ASX.STATE.pendingAfterPin = null;
          switchKontakTab(tab);
        }
      }
    });

    ASX.on('onViewChange', function(viewId) {
      if (viewId === 'surat' && ASX.hasWargaAccess()) loadLayananStatusData();
      if (viewId === 'kontak') {
        renderDaruratCards();
        if (ASX.STATE.currentKontakTab === 'direktori' && ASX.hasWargaAccess()) loadDirektoriData();
        if (ASX.STATE.currentKontakTab === 'aduan' && ASX.hasWargaAccess()) loadLayananStatusData();
      }
      if (viewId === 'profil') renderInfoLingkungan();
    });
  }

  window.ASX_PUBLIC = {
    loadDashboardData: loadDashboardData,
    loadBeritaData: loadBeritaData,
    loadDirektoriData: loadDirektoriData,
    loadLayananStatusData: loadLayananStatusData,
    switchKontakTab: switchKontakTab,
    openBeritaDetail: openBeritaDetail,
    openTiketWhatsappModal: openTiketWhatsappModal,
    renderDaruratCards: renderDaruratCards,
    renderInfoLingkungan: renderInfoLingkungan
  };

  if (document.readyState === 'complete') {
    bindPublicEvents_();
  } else {
    document.addEventListener('DOMContentLoaded', bindPublicEvents_, { once: true });
  }
})();
