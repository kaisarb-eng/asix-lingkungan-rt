/**
 * ============================================================================
 * app-iuran.js — Modul Kas Transparan, Riwayat Iuran Multi-Bulan, Bayar QRIS,
 * Rapel Multi-Bulan, Kwitansi Digital Canvas PNG & Cetak Mutasi Kas PDF.
 * Template White-Label: Asix Lingkungan Warga (ASX-LRT)
 * ============================================================================
 */

(function() {
  'use strict';

  function getCore() { return window.ASX; }

  const IURAN_UI = {
    activeUnitId: '',
    activeUnitObj: null,
    activeYear: String(new Date().getFullYear()),
    activeRiwayat: [],
    qrisUnitPool: [],
    lastKwitansiId: 'kwitansi-iuran'
  };

  /* ==========================================================================
   * 1. INISIALISASI FILTER BLOK, PERIODE & TAHUN
   * ========================================================================== */
  function renderBlokChips() {
    const ASX = getCore();
    const box = ASX.el('blok-filter-chips');
    if (!box) return;
    const raw = String(ASX.STATE.settings.daftar_blok || 'A,B,C,D');
    const labelBlok = String(ASX.STATE.settings.label_blok || 'Blok').trim();
    const bloks = raw.split(',').map(function(x) { return x.trim().toUpperCase(); }).filter(Boolean);
    const activeBlok = ASX.STATE.keuanganFilter.blok || 'SEMUA';

    const chips = ['<button type="button" data-blok="SEMUA" class="asx-chip blok-chip ' + (activeBlok === 'SEMUA' ? 'active' : '') + ' px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold shrink-0">Semua ' + ASX.escapeHtml(labelBlok) + '</button>'];
    bloks.forEach(function(b) {
      chips.push(
        '<button type="button" data-blok="' + ASX.escapeAttr(b) + '" class="asx-chip blok-chip ' + (activeBlok === b ? 'active' : '') + ' px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold shrink-0">' +
          ASX.escapeHtml(labelBlok + ' ' + b) +
        '</button>'
      );
    });
    box.innerHTML = chips.join('');

    box.querySelectorAll('.blok-chip').forEach(function(btn) {
      btn.addEventListener('click', function() {
        ASX.STATE.keuanganFilter.blok = btn.getAttribute('data-blok');
        ASX.STATE.keuanganFilter.offset = 0;
        box.querySelectorAll('.blok-chip').forEach(function(b) { b.classList.toggle('active', b === btn); });
        loadKeuanganData();
      });
    });
  }

  function populateYearSelects_() {
    const ASX = getCore();
    const curY = new Date().getFullYear();
    const years = [curY - 2, curY - 1, curY, curY + 1];

    const kasYear = ASX.el('kas-filter-tahun');
    if (kasYear && kasYear.options.length === 0) {
      kasYear.innerHTML = '<option value="">Semua Tahun</option>' + years.map(function(y) {
        return '<option value="' + y + '"' + (y === curY ? ' selected' : '') + '>' + y + '</option>';
      }).join('');
      ASX.STATE.keuanganFilter.tahun = String(curY);
    }

    const riwYear = ASX.el('riwayat-tahun-select');
    if (riwYear && riwYear.options.length === 0) {
      riwYear.innerHTML = years.map(function(y) {
        return '<option value="' + y + '"' + (y === curY ? ' selected' : '') + '>' + y + '</option>';
      }).join('');
    }
  }

  /* ==========================================================================
   * 2. MUAT DATA KEUANGAN (KAS + IURAN MULTI-BULAN)
   * ========================================================================== */
  async function loadKeuanganData() {
    const ASX = getCore();
    if (!ASX || !ASX.STATE.apiUrl || !ASX.hasWargaAccess()) return;
    const f = ASX.STATE.keuanganFilter;

    const perInp = ASX.el('keu-periode-input');
    if (perInp && !perInp.value) perInp.value = f.periode || ASX.getCurrentYm();
    if (perInp && perInp.value) f.periode = perInp.value;

    try {
      const data = await ASX.apiGet('getKeuangan', {
        periode: f.periode,
        blok: f.blok,
        status: f.status === 'SEMUA' ? '' : f.status,
        search: f.search,
        limit: f.limit,
        offset: f.offset,
        bulan: f.bulan,
        tahun: f.tahun
      });

      if (data.summary) ASX.STATE.kasSummary = data.summary;
      ASX.STATE.keuMutasiSummary = data.mutasiSummary || data.summary || { totalMasuk: 0, totalKeluar: 0, saldo: 0 };
      ASX.STATE.keuCounts = data.counts || { total: 0, lunas: 0, belum: 0 };
      ASX.STATE.wargaIuranItems = data.wargaIuran || [];
      ASX.STATE.mutasiKasItems = data.mutasi || [];
      f.totalWarga = data.totalWarga || 0;

      renderKasSummary_();
      renderKeuCounts_();
      renderWargaIuranTable();
      renderMutasiKasList_();

      ASX.renderPagination('warga-pagination', f.totalWarga, f.limit, f.offset, function(nextOffset) {
        f.offset = nextOffset;
        loadKeuanganData();
      });
    } catch (err) {
      ASX.showToast(err.message, 'error');
    }
  }

  function renderKasSummary_() {
    const ASX = getCore();
    const s = ASX.STATE.kasSummary || { totalMasuk: 0, totalKeluar: 0, saldo: 0 };
    ASX.setText('keu-total-masuk', ASX.formatRupiah(s.totalMasuk));
    ASX.setText('keu-total-keluar', ASX.formatRupiah(s.totalKeluar));
    ASX.setText('keu-saldo-akhir', ASX.formatRupiah(s.saldo));
  }

  function renderKeuCounts_() {
    const ASX = getCore();
    const c = ASX.STATE.keuCounts || { total: 0, lunas: 0, belum: 0 };
    ASX.setText('keu-count-lunas', c.lunas);
    ASX.setText('keu-count-belum', c.belum);
    document.querySelectorAll('.keu-count-total').forEach(function(el) { el.textContent = c.total; });

    const st = ASX.STATE.keuanganFilter.status || 'SEMUA';
    const pLunas = ASX.el('keu-pill-lunas');
    const pBelum = ASX.el('keu-pill-belum');
    const pReset = ASX.el('keu-pill-reset');
    if (pLunas) { pLunas.classList.toggle('ring-2', st === 'Lunas'); pLunas.classList.toggle('opacity-55', st === 'Belum Lunas'); }
    if (pBelum) { pBelum.classList.toggle('ring-2', st === 'Belum Lunas'); pBelum.classList.toggle('opacity-55', st === 'Lunas'); }
    if (pReset) pReset.classList.toggle('hidden', st === 'SEMUA');
  }

  function getStatusBadgeClass_(statusText) {
    const st = String(statusText || '').trim().toLowerCase();
    if (st === 'lunas') return 'badge-lunas';
    if (st.indexOf('menunggu') !== -1) return 'badge-menunggu';
    return 'badge-belum';
  }

  function renderWargaIuranTable() {
    const ASX = getCore();
    const tbody = ASX.el('warga-iuran-tbody');
    if (!tbody) return;
    const list = ASX.STATE.wargaIuranItems || [];

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="py-8 text-center text-sm asx-text-muted">Data hunian tidak ditemukan pada filter ini.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function(w) {
      const status = w.Status_Iuran || w.Status_Iuran_Bulan_Ini || 'Belum Lunas';
      const isLunas = String(status).toLowerCase() === 'lunas';
      const badgeCls = getStatusBadgeClass_(status);
      const ket = String(w.Keterangan || '').trim();
      const nom = Number(w.Nominal_Efektif) || Number(ASX.STATE.settings.nominal_iuran_bulanan) || 100000;
      const isKhusus = Number(w.Nominal_Iuran_Khusus) > 0;

      return (
        '<tr class="hover:opacity-95 transition-colors">' +
          '<td class="py-3 px-3 font-mono font-bold asx-text-primary whitespace-nowrap asx-freeze-col">' + ASX.escapeHtml(w.ID_Hunian) + '</td>' +
          '<td class="py-3 px-3 font-semibold asx-text-main">' + ASX.escapeHtml(w.NAMA) + '</td>' +
          '<td class="py-3 px-3 hidden sm:table-cell text-xs asx-text-muted whitespace-nowrap">' + ASX.escapeHtml(w.Status_Hunian || '-') + '</td>' +
          '<td class="py-3 px-3 font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap">' +
            ASX.formatRupiah(nom) + (isKhusus ? ' <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 font-bold">Khusus</span>' : '') +
          '</td>' +
          '<td class="py-3 px-3 whitespace-nowrap">' +
            '<span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold ' + badgeCls + '">' + ASX.escapeHtml(status) + '</span>' +
          '</td>' +
          '<td class="py-3 px-3 text-xs asx-text-muted min-w-[130px] max-w-[240px] leading-snug">' + (ket ? ASX.escapeHtml(ket) : '-') + '</td>' +
          '<td class="py-3 px-3 text-right whitespace-nowrap space-x-1">' +
            '<button type="button" data-open-riwayat="' + ASX.escapeAttr(w.ID_Hunian) + '" class="px-2.5 py-1.5 rounded-lg asx-surface-low border asx-border-std text-xs font-bold hover:opacity-85">Riwayat</button>' +
            (isLunas
              ? '<button type="button" data-quick-kwitansi="' + ASX.escapeAttr(w.ID_Hunian) + '" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">Kwitansi</button>'
              : '<button type="button" data-open-qris-unit="' + ASX.escapeAttr(w.ID_Hunian) + '" class="px-2.5 py-1.5 rounded-lg asx-bg-primary text-xs font-bold">Bayar</button>') +
          '</td>' +
        '</tr>'
      );
    }).join('');
  }

  /* ==========================================================================
   * 3. BUKU MUTASI KAS & CETAK LAPORAN PDF (@media print)
   * ========================================================================== */
  function renderMutasiKasList_() {
    const ASX = getCore();
    const box = ASX.el('mutasi-kas-list');
    if (!box) return;
    const list = ASX.STATE.mutasiKasItems || [];
    const ms = ASX.STATE.keuMutasiSummary || { totalMasuk: 0, totalKeluar: 0, saldo: 0 };

    ASX.setText(
      'mutasi-filter-summary',
      'Periode Filter -> Masuk: ' + ASX.formatRupiah(ms.totalMasuk) + ' | Keluar: ' + ASX.formatRupiah(ms.totalKeluar) + ' | Selisih: ' + ASX.formatRupiah(ms.saldo)
    );

    if (!list.length) {
      box.innerHTML = '<div class="asx-card p-6 rounded-2xl text-center text-sm asx-text-muted">Belum ada mutasi kas pada periode filter ini.</div>';
      return;
    }

    box.innerHTML = list.map(function(k) {
      const isMasuk = String(k.Jenis || '').toLowerCase() === 'masuk';
      return (
        '<div class="asx-card p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
          '<div class="space-y-1 min-w-0">' +
            '<div class="flex items-center gap-2 flex-wrap">' +
              '<span class="font-mono text-xs px-2 py-0.5 rounded asx-surface-low asx-text-muted font-bold">' + ASX.escapeHtml(k.ID_Kas) + '</span>' +
              '<span class="text-xs sm:text-sm font-bold asx-text-primary">' + ASX.escapeHtml(k.Kategori) + '</span>' +
              '<span class="font-mono text-xs asx-text-muted">' + ASX.escapeHtml(k.Tanggal) + '</span>' +
            '</div>' +
            '<p class="text-sm sm:text-base font-bold asx-text-main">' + ASX.escapeHtml(k.Keterangan) + '</p>' +
          '</div>' +
          '<div class="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">' +
            (k.Bukti_URL
              ? '<button type="button" data-view-img="' + ASX.escapeAttr(k.Bukti_URL) + '" data-view-cap="Bukti Nota: ' + ASX.escapeAttr(k.ID_Kas) + '" class="asx-no-print px-3 py-1.5 rounded-full asx-bg-primary-soft asx-text-primary text-xs font-bold inline-flex items-center gap-1">' +
                  '<span class="material-symbols-outlined text-[16px]">receipt_long</span><span>Nota</span>' +
                '</button>'
              : '') +
            '<span class="font-mono font-bold text-base tabular-nums ' + (isMasuk ? 'text-emerald-600' : 'text-red-600') + '">' +
              (isMasuk ? '+' : '-') + ASX.formatRupiah(k.Nominal) +
            '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function printLaporanKasPdf_() {
    const ASX = getCore();
    const s = ASX.STATE.settings;
    const f = ASX.STATE.keuanganFilter;
    const ms = ASX.STATE.keuMutasiSummary || { totalMasuk: 0, totalKeluar: 0, saldo: 0 };
    const blnName = f.bulan ? (ASX.BULAN_ID[parseInt(f.bulan, 10) - 1] || f.bulan) : 'Semua Bulan';
    const thnName = f.tahun || 'Semua Tahun';

    ASX.setText('print-kas-title', 'Laporan Mutasi Kas — ' + (s.nama_aplikasi || 'Asix Lingkungan Warga'));
    ASX.setText('print-kas-sub', (s.judul_wilayah || '') + ' | Filter: ' + blnName + ' ' + thnName + ' | Dicetak: ' + new Date().toLocaleDateString('id-ID'));
    ASX.setText('print-kas-summary', 'Masuk: ' + ASX.formatRupiah(ms.totalMasuk) + '   |   Keluar: ' + ASX.formatRupiah(ms.totalKeluar) + '   |   Saldo Akhir Total: ' + ASX.formatRupiah(ASX.STATE.kasSummary.saldo));
    window.print();
  }

  /* ==========================================================================
   * 4. MODAL RIWAYAT IURAN 12 BULAN PER UNIT
   * ========================================================================== */
  async function openRiwayatUnit(idHunian, tahun) {
    const ASX = getCore();
    if (!idHunian) return;
    populateYearSelects_();

    const targetYear = tahun || (ASX.el('riwayat-tahun-select') && ASX.el('riwayat-tahun-select').value) || String(new Date().getFullYear());
    IURAN_UI.activeUnitId = idHunian;
    IURAN_UI.activeYear = targetYear;
    if (ASX.el('riwayat-tahun-select')) ASX.el('riwayat-tahun-select').value = targetYear;

    const grid = ASX.el('riwayat-bulan-grid');
    if (grid) grid.innerHTML = '<div class="col-span-full py-8 text-center text-sm asx-text-muted">Memuat riwayat 12 bulan...</div>';

    const rapelBtn = ASX.el('btn-riwayat-rapel-admin');
    if (rapelBtn) rapelBtn.classList.toggle('hidden', !ASX.isAdmin());

    ASX.openModal('modal-riwayat-iuran');

    try {
      const data = await ASX.apiGet('getRiwayatIuran', { idHunian: idHunian, tahun: targetYear });
      IURAN_UI.activeUnitObj = data.unit;
      IURAN_UI.activeRiwayat = data.riwayat || [];
      ASX.setText('riwayat-unit-title', data.unit.ID_Hunian + ' — ' + data.unit.NAMA);
      ASX.setText('riwayat-unit-sub', 'Blok ' + data.unit.REG_BLOK + ' • Tarif: ' + ASX.formatRupiah(data.unit.Nominal_Efektif) + '/bln • Tahun ' + data.tahun);
      renderRiwayatGrid_();
    } catch (err) {
      if (grid) grid.innerHTML = '<div class="col-span-full py-6 text-center text-sm text-red-600">' + ASX.escapeHtml(err.message) + '</div>';
    }
  }

  function renderRiwayatGrid_() {
    const ASX = getCore();
    const grid = ASX.el('riwayat-bulan-grid');
    if (!grid) return;

    grid.innerHTML = (IURAN_UI.activeRiwayat || []).map(function(item) {
      const st = String(item.Status || 'Belum Lunas');
      const isLunas = st.toLowerCase() === 'lunas';
      const badgeCls = getStatusBadgeClass_(st);
      const monthIdx = parseInt(String(item.Periode).split('-')[1], 10) - 1;
      const bulanLabel = ASX.BULAN_ID[monthIdx] || item.Periode;

      return (
        '<div class="p-3 rounded-xl asx-surface-low border asx-border-std flex flex-col justify-between gap-2">' +
          '<div>' +
            '<div class="flex items-center justify-between gap-1">' +
              '<span class="font-bold text-sm asx-text-main">' + ASX.escapeHtml(bulanLabel) + '</span>' +
              '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ' + badgeCls + '">' + ASX.escapeHtml(st) + '</span>' +
            '</div>' +
            '<p class="font-mono text-xs asx-text-muted mt-1">' + ASX.formatRupiah(item.Nominal) + '</p>' +
            (item.Tgl_Bayar ? '<p class="font-mono text-[10px] asx-text-muted">' + ASX.escapeHtml(item.Tgl_Bayar) + (item.Metode ? ' • ' + ASX.escapeHtml(item.Metode) : '') + '</p>' : '') +
          '</div>' +
          '<div class="flex items-center gap-1.5 pt-1">' +
            (isLunas
              ? '<button type="button" data-print-kwitansi-ym="' + ASX.escapeAttr(item.Periode) + '" class="flex-1 py-1.5 px-2 rounded-lg asx-bg-primary text-[11px] font-bold">Kwitansi PNG</button>'
              : '<span class="text-[11px] asx-text-muted">' + (st.toLowerCase().indexOf('menunggu') !== -1 ? 'Cek Bendahara' : 'Belum bayar') + '</span>') +
            (item.Bukti_URL
              ? '<button type="button" data-view-img="' + ASX.escapeAttr(item.Bukti_URL) + '" data-view-cap="Bukti Iuran ' + ASX.escapeAttr(item.Periode) + '" class="px-2 py-1.5 rounded-lg asx-card border asx-border-std text-[11px] font-bold">Bukti</button>'
              : '') +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  /* ==========================================================================
   * 5. MODAL BAYAR IURAN QRIS / TRANSFER + UPLOAD BUKTI -> WA BENDAHARA
   * ========================================================================== */
  async function openBayarQrisModal(preselectUnitId) {
    const ASX = getCore();
    const sel = ASX.el('qris-unit-select');
    if (!sel) return;

    // Kumpulkan daftar unit dari cache saat ini atau muat cepat jika belum ada
    let pool = (ASX.STATE.adminData && ASX.STATE.adminData.warga && ASX.STATE.adminData.warga.length)
      ? ASX.STATE.adminData.warga
      : (ASX.STATE.wargaIuranItems || []);

    if (!pool.length) {
      try {
        const res = await ASX.apiGet('getKeuangan', { periode: ASX.STATE.keuanganFilter.periode, limit: 500, offset: 0 });
        pool = res.wargaIuran || [];
      } catch (e) {}
    }

    if (!pool.length) {
      ASX.showToast('Daftar unit hunian belum tersedia. Muat ulang halaman Kas & Iuran terlebih dahulu.', 'error');
      return;
    }

    IURAN_UI.qrisUnitPool = pool;
    sel.innerHTML = pool.map(function(w) {
      return '<option value="' + ASX.escapeAttr(w.ID_Hunian) + '">' + ASX.escapeHtml(w.ID_Hunian + ' — ' + w.NAMA) + '</option>';
    }).join('');

    if (preselectUnitId && pool.some(function(w) { return w.ID_Hunian === preselectUnitId; })) {
      sel.value = preselectUnitId;
    }

    // Tampilkan QRIS & Rekening dari Pengaturan Owner
    const s = ASX.STATE.settings;
    ASX.setText('qris-info-rekening', s.info_rekening ? ('Rekening: ' + s.info_rekening) : '');
    const qrisImg = ASX.el('qris-modal-img');
    if (qrisImg) {
      if (s.qris_url && String(s.qris_url).trim()) {
        qrisImg.src = String(s.qris_url).trim();
        qrisImg.classList.remove('hidden');
        qrisImg.setAttribute('data-view-img', String(s.qris_url).trim());
        qrisImg.setAttribute('data-view-cap', 'QRIS Resmi ' + (s.nama_aplikasi || 'Lingkungan Warga'));
      } else {
        qrisImg.classList.add('hidden');
      }
    }

    // Reset bukti & catatan
    ASX.STATE.uploads.qrisBuktiBase64 = '';
    if (ASX.el('qris-bukti-input')) ASX.el('qris-bukti-input').value = '';
    if (ASX.el('qris-bukti-preview')) ASX.el('qris-bukti-preview').classList.add('hidden');
    if (ASX.el('qris-catatan-input')) ASX.el('qris-catatan-input').value = '';

    renderQrisMonthChecklist_();
    updateQrisTotal_();
    ASX.openModal('modal-bayar-qris');
  }

  function renderQrisMonthChecklist_() {
    const ASX = getCore();
    const box = ASX.el('qris-bulan-checklist');
    if (!box) return;
    const curYm = ASX.STATE.keuanganFilter.periode || ASX.getCurrentYm();
    const year = curYm.split('-')[0] || String(new Date().getFullYear());

    box.innerHTML = ASX.BULAN_ID.map(function(namaBln, idx) {
      const ym = year + '-' + String(idx + 1).padStart(2, '0');
      const checked = ym === curYm ? ' checked' : '';
      return (
        '<label class="flex items-center gap-1.5 px-2 py-1.5 rounded-lg asx-card border asx-border-std text-xs font-semibold cursor-pointer">' +
          '<input type="checkbox" name="qris-month" value="' + ym + '"' + checked + ' class="rounded w-3.5 h-3.5">' +
          '<span>' + namaBln.slice(0, 3) + ' ' + year.slice(2) + '</span>' +
        '</label>'
      );
    }).join('');

    box.querySelectorAll('input[name="qris-month"]').forEach(function(cb) {
      cb.addEventListener('change', updateQrisTotal_);
    });
  }

  function getSelectedUnitNominal_(idHunian) {
    const ASX = getCore();
    const unit = IURAN_UI.qrisUnitPool.find(function(w) { return w.ID_Hunian === idHunian; });
    if (unit && Number(unit.Nominal_Efektif) > 0) return Number(unit.Nominal_Efektif);
    if (unit && Number(unit.Nominal_Iuran_Khusus) > 0) return Number(unit.Nominal_Iuran_Khusus);
    return Number(ASX.STATE.settings.nominal_iuran_bulanan) || 100000;
  }

  function updateQrisTotal_() {
    const ASX = getCore();
    const unitId = ASX.el('qris-unit-select') ? ASX.el('qris-unit-select').value : '';
    const checked = document.querySelectorAll('#qris-bulan-checklist input[name="qris-month"]:checked');
    const nom = getSelectedUnitNominal_(unitId);
    ASX.setText('qris-total-nominal', ASX.formatRupiah(nom * checked.length));
  }

  async function handleBayarQrisSubmit_(e) {
    e.preventDefault();
    const ASX = getCore();
    const unitId = ASX.el('qris-unit-select').value;
    const periodes = Array.from(document.querySelectorAll('#qris-bulan-checklist input[name="qris-month"]:checked')).map(function(el) { return el.value; });
    if (!unitId || !periodes.length) {
      ASX.showToast('Pilih unit hunian dan minimal 1 bulan iuran.', 'error');
      return;
    }

    const btn = ASX.el('btn-submit-qris');
    ASX.setBtnLoading(btn, true, 'Mengirim konfirmasi...');
    try {
      const res = await ASX.apiPost({
        action: 'konfirmasiBayarIuran',
        idHunian: unitId,
        periodes: periodes,
        metode: ASX.el('qris-metode-select').value,
        catatan: ASX.el('qris-catatan-input').value.trim(),
        buktiBase64: ASX.STATE.uploads.qrisBuktiBase64 || ''
      });

      ASX.closeModal('modal-bayar-qris');
      await loadKeuanganData();

      const bulanStr = periodes.map(ASX.formatPeriodeLabel).join(', ');
      const waSummary =
        '*KONFIRMASI PEMBAYARAN IURAN*\n' +
        'Unit: ' + res.idHunian + ' (' + res.namaWarga + ')\n' +
        'Periode: ' + bulanStr + '\n' +
        'Total: ' + ASX.formatRupiah(res.totalNominal) + ' (' + res.metode + ')\n' +
        (res.buktiUrl ? 'Bukti: ' + res.buktiUrl + '\n' : '') +
        'Mohon verifikasi Bendahara. Terima kasih.';

      if (window.ASX_PUBLIC && window.ASX_PUBLIC.openTiketWhatsappModal) {
        window.ASX_PUBLIC.openTiketWhatsappModal(
          'Konfirmasi Tercatat! (Menunggu Verifikasi)',
          res.idHunian + ' • ' + periodes.length + ' Bulan',
          waSummary,
          res.noBendahara
        );
      }
      ASX.showToast('Konfirmasi bayar tercatat. Silakan kirim ke WA Bendahara.', 'success');
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false);
    }
  }

  /* ==========================================================================
   * 6. MODAL RAPEL MULTI-BULAN (KHUSUS PENGURUS & OWNER)
   * ========================================================================== */
  function openRapelModal(idHunian, unitLabel) {
    const ASX = getCore();
    if (!ASX.isAdmin()) return;
    ASX.el('rapel-id-hunian').value = idHunian;
    ASX.setText('rapel-unit-label', unitLabel || idHunian);

    const year = IURAN_UI.activeYear || String(new Date().getFullYear());
    const box = ASX.el('rapel-bulan-checklist');
    if (box) {
      box.innerHTML = ASX.BULAN_ID.map(function(namaBln, idx) {
        const ym = year + '-' + String(idx + 1).padStart(2, '0');
        return (
          '<label class="flex items-center gap-1.5 px-2 py-1.5 rounded-lg asx-card border asx-border-std text-xs font-semibold cursor-pointer">' +
            '<input type="checkbox" name="rapel-month" value="' + ym + '" class="rounded w-3.5 h-3.5">' +
            '<span>' + namaBln.slice(0, 3) + ' ' + year.slice(2) + '</span>' +
          '</label>'
        );
      }).join('');
    }
    if (ASX.el('rapel-keterangan')) ASX.el('rapel-keterangan').value = '';
    ASX.openModal('modal-rapel-iuran');
  }

  async function handleRapelSubmit_(e) {
    e.preventDefault();
    const ASX = getCore();
    const idHunian = ASX.el('rapel-id-hunian').value;
    const periodes = Array.from(document.querySelectorAll('#rapel-bulan-checklist input[name="rapel-month"]:checked')).map(function(cb) { return cb.value; });
    if (!idHunian || !periodes.length) {
      ASX.showToast('Pilih minimal 1 bulan untuk dicatat rapel.', 'error');
      return;
    }

    const btn = ASX.el('btn-submit-rapel');
    ASX.setBtnLoading(btn, true, 'Menyimpan...');
    try {
      await ASX.apiPost({
        action: 'saveRapelIuran',
        idHunian: idHunian,
        periodes: periodes,
        metode: ASX.el('rapel-metode').value,
        status: ASX.el('rapel-status').value,
        keterangan: ASX.el('rapel-keterangan').value.trim()
      });
      ASX.closeModal('modal-rapel-iuran');
      ASX.showToast('Rapel ' + periodes.length + ' bulan untuk ' + idHunian + ' berhasil disimpan.', 'success');
      await loadKeuanganData();
      if (ASX.el('modal-riwayat-iuran') && ASX.el('modal-riwayat-iuran').open) {
        await openRiwayatUnit(idHunian, IURAN_UI.activeYear);
      }
      if (window.ASX_ADMIN && window.ASX_ADMIN.loadAdminPanelData) {
        window.ASX_ADMIN.loadAdminPanelData();
      }
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false);
    }
  }

  /* ==========================================================================
   * 7. CETAK / UNDUH KWITANSI IURAN DIGITAL (CANVAS PNG — FITUR #9)
   * ========================================================================== */
  function openKwitansiModal(unitObj, iuranRecord) {
    const ASX = getCore();
    const canvas = ASX.el('kwitansi-canvas');
    if (!canvas || !unitObj || !iuranRecord) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const s = ASX.STATE.settings;
    const primary = ASX.normalizeHex(s.warna_tema || '#0047C1');
    const onPrimary = ASX.getAutoContrastColor(primary);

    IURAN_UI.lastKwitansiId = iuranRecord.ID_Iuran || ('KW-' + unitObj.ID_Hunian + '-' + iuranRecord.Periode);

    // Latar putih
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Header warna tema klien
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, W, 110);

    ctx.fillStyle = onPrimary;
    ctx.textAlign = 'left';
    ctx.font = '700 28px "Afacad Flux", sans-serif';
    ctx.fillText(ASX.truncateText(s.nama_aplikasi || 'Asix Lingkungan Warga', 36), 34, 48);
    ctx.font = '500 15px "Instrument Sans", sans-serif';
    ctx.fillText(ASX.truncateText(s.judul_wilayah || 'Portal Digital Warga', 52), 34, 76);
    ctx.font = '600 13px "Source Code Pro", monospace';
    ctx.fillText('KWITANSI PEMBAYARAN IURAN DIGITAL', 34, 98);

    // Badge LUNAS kanan atas
    ctx.fillStyle = '#16A34A';
    ctx.fillRect(W - 160, 32, 126, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '700 20px "Source Code Pro", monospace';
    ctx.fillText('LUNAS', W - 97, 61);

    // Baris Detail Kwitansi
    const rows = [
      ['No. Kwitansi', iuranRecord.ID_Iuran || '-'],
      ['Unit / Nama Warga', unitObj.ID_Hunian + ' — ' + unitObj.NAMA],
      ['Periode Iuran', ASX.formatPeriodeLabel(iuranRecord.Periode)],
      ['Nominal Bayar', ASX.formatRupiah(iuranRecord.Nominal)],
      ['Tanggal & Metode', (iuranRecord.Tgl_Bayar || '-') + '  (' + (iuranRecord.Metode || 'Tunai') + ')'],
      ['Keterangan', iuranRecord.Keterangan || 'Iuran bulanan lingkungan'],
      ['Diverifikasi Oleh', iuranRecord.Diubah_Oleh || 'Pengurus / Bendahara']
    ];

    let y = 152;
    rows.forEach(function(pair, idx) {
      if (idx % 2 === 0) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(28, y - 24, W - 56, 36);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = '600 15px "Instrument Sans", sans-serif';
      ctx.fillText(pair[0], 42, y);

      ctx.fillStyle = idx === 3 ? '#006D30' : '#111318';
      ctx.font = idx === 3 ? '700 18px "Source Code Pro", monospace' : '700 15px "Instrument Sans", sans-serif';
      ctx.fillText(ASX.truncateText(pair[1], 44), 245, y);
      y += 40;
    });

    // Footer Watermark
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, H - 56, W, 56);
    ctx.fillStyle = '#FF6B00';
    ctx.fillRect(0, H - 56, W, 4);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '600 14px "Instrument Sans", sans-serif';
    ctx.fillText('Bukti sah diterbitkan digital oleh ' + (s.nama_aplikasi || 'Asix Lingkungan Warga') + ' • Powered by Asix Studio', W / 2, H - 22);

    ASX.openModal('modal-kwitansi');
  }

  /* ==========================================================================
   * 8. EVENT BINDING & HOOKS
   * ========================================================================== */
  function bindIuranEvents_() {
    const ASX = getCore();
    if (!ASX) return;

    populateYearSelects_();
    renderBlokChips();

    // Switch Sub-Tab Iuran vs Mutasi
    document.querySelectorAll('.keu-subtab').forEach(function(btn) {
      btn.addEventListener('click', function() {
        const tab = btn.getAttribute('data-keutab');
        document.querySelectorAll('.keu-subtab').forEach(function(b) { b.classList.toggle('active', b === btn); });
        ASX.el('panel-keu-iuran').classList.toggle('hidden', tab !== 'iuran');
        ASX.el('panel-keu-mutasi').classList.toggle('hidden', tab !== 'mutasi');
      });
    });

    // Periode & Pill Filter Cepat
    const perInp = ASX.el('keu-periode-input');
    if (perInp) {
      perInp.value = ASX.STATE.keuanganFilter.periode;
      perInp.addEventListener('change', function() {
        ASX.STATE.keuanganFilter.periode = perInp.value || ASX.getCurrentYm();
        ASX.STATE.keuanganFilter.offset = 0;
        loadKeuanganData();
      });
    }

    function setKeuStatusFilter(st) {
      ASX.STATE.keuanganFilter.status = (st === 'SEMUA' || ASX.STATE.keuanganFilter.status === st) ? 'SEMUA' : st;
      ASX.STATE.keuanganFilter.offset = 0;
      loadKeuanganData();
    }
    if (ASX.el('keu-pill-lunas')) ASX.el('keu-pill-lunas').addEventListener('click', function() { setKeuStatusFilter('Lunas'); });
    if (ASX.el('keu-pill-belum')) ASX.el('keu-pill-belum').addEventListener('click', function() { setKeuStatusFilter('Belum Lunas'); });
    if (ASX.el('keu-pill-reset')) ASX.el('keu-pill-reset').addEventListener('click', function() { setKeuStatusFilter('SEMUA'); });

    const wSearch = ASX.el('warga-search-input');
    if (wSearch) {
      wSearch.addEventListener('input', function() {
        ASX.debounce('keu-search', function() {
          ASX.STATE.keuanganFilter.search = wSearch.value.trim();
          ASX.STATE.keuanganFilter.offset = 0;
          loadKeuanganData();
        }, 300);
      });
    }

    // Filter Mutasi Kas (Bulan/Tahun) & Cetak PDF
    const kBulan = ASX.el('kas-filter-bulan');
    const kTahun = ASX.el('kas-filter-tahun');
    if (kBulan) kBulan.addEventListener('change', function() { ASX.STATE.keuanganFilter.bulan = kBulan.value; loadKeuanganData(); });
    if (kTahun) kTahun.addEventListener('change', function() { ASX.STATE.keuanganFilter.tahun = kTahun.value; loadKeuanganData(); });
    if (ASX.el('btn-print-kas-pdf')) ASX.el('btn-print-kas-pdf').addEventListener('click', printLaporanKasPdf_);

    // Delegasi tombol Riwayat, Bayar QRIS, Kwitansi di Tabel & Modal Riwayat
    document.addEventListener('click', function(e) {
      const riwBtn = e.target.closest('[data-open-riwayat]');
      if (riwBtn) { openRiwayatUnit(riwBtn.getAttribute('data-open-riwayat')); return; }

      const qrisBtn = e.target.closest('[data-open-qris-unit]');
      if (qrisBtn) { openBayarQrisModal(qrisBtn.getAttribute('data-open-qris-unit')); return; }

      const quickKw = e.target.closest('[data-quick-kwitansi]');
      if (quickKw) {
        const uid = quickKw.getAttribute('data-quick-kwitansi');
        const row = (ASX.STATE.wargaIuranItems || []).find(function(w) { return w.ID_Hunian === uid; });
        if (row) {
          openKwitansiModal(row, {
            ID_Iuran: 'IUR-' + String(row.Periode || ASX.getCurrentYm()).replace('-', '') + '-' + row.ID_Hunian,
            Periode: row.Periode || ASX.getCurrentYm(),
            Nominal: row.Nominal_Efektif,
            Tgl_Bayar: row.Tgl_Bayar || '-',
            Metode: row.Metode || 'Tunai',
            Keterangan: row.Keterangan || '',
            Diubah_Oleh: 'Bendahara / Pengurus'
          });
        }
        return;
      }

      const ymKw = e.target.closest('[data-print-kwitansi-ym]');
      if (ymKw) {
        const ym = ymKw.getAttribute('data-print-kwitansi-ym');
        const rec = (IURAN_UI.activeRiwayat || []).find(function(r) { return r.Periode === ym; });
        if (rec && IURAN_UI.activeUnitObj) openKwitansiModal(IURAN_UI.activeUnitObj, rec);
      }
    });

    // Kontrol Modal Riwayat, QRIS, Rapel & Kwitansi
    if (ASX.el('riwayat-tahun-select')) {
      ASX.el('riwayat-tahun-select').addEventListener('change', function() {
        if (IURAN_UI.activeUnitId) openRiwayatUnit(IURAN_UI.activeUnitId, this.value);
      });
    }
    if (ASX.el('btn-open-bayar-qris-top')) ASX.el('btn-open-bayar-qris-top').addEventListener('click', function() { openBayarQrisModal(''); });
    if (ASX.el('btn-riwayat-bayar-qris')) ASX.el('btn-riwayat-bayar-qris').addEventListener('click', function() {
      ASX.closeModal('modal-riwayat-iuran');
      openBayarQrisModal(IURAN_UI.activeUnitId);
    });
    if (ASX.el('btn-riwayat-rapel-admin')) ASX.el('btn-riwayat-rapel-admin').addEventListener('click', function() {
      if (IURAN_UI.activeUnitObj) openRapelModal(IURAN_UI.activeUnitObj.ID_Hunian, IURAN_UI.activeUnitObj.ID_Hunian + ' — ' + IURAN_UI.activeUnitObj.NAMA);
    });

    if (ASX.el('qris-unit-select')) ASX.el('qris-unit-select').addEventListener('change', updateQrisTotal_);
    if (ASX.el('form-bayar-qris')) ASX.el('form-bayar-qris').addEventListener('submit', handleBayarQrisSubmit_);
    if (ASX.el('form-rapel-iuran')) ASX.el('form-rapel-iuran').addEventListener('submit', handleRapelSubmit_);

    const qrisBukti = ASX.el('qris-bukti-input');
    if (qrisBukti) {
      qrisBukti.addEventListener('change', async function() {
        const file = qrisBukti.files && qrisBukti.files[0];
        const prev = ASX.el('qris-bukti-preview');
        if (!file) {
          ASX.STATE.uploads.qrisBuktiBase64 = '';
          if (prev) prev.classList.add('hidden');
          return;
        }
        try {
          const b64 = await ASX.compressImage(file, 800, 0.80);
          ASX.STATE.uploads.qrisBuktiBase64 = b64;
          if (prev) { prev.src = b64; prev.classList.remove('hidden'); }
        } catch (err) {
          ASX.showToast(err.message, 'error');
        }
      });
    }

    if (ASX.el('btn-download-kwitansi')) {
      ASX.el('btn-download-kwitansi').addEventListener('click', function() {
        ASX.downloadCanvasPng('kwitansi-canvas', 'Kwitansi-' + IURAN_UI.lastKwitansiId + '.png');
      });
    }

    // Lifecycle Hooks
    ASX.on('onSettingsApplied', renderBlokChips);
    ASX.on('onRefreshAll', function() { if (ASX.hasWargaAccess()) return loadKeuanganData(); });
    ASX.on('onRoleChange', function() { if (ASX.hasWargaAccess()) loadKeuanganData(); });
    ASX.on('onViewChange', function(v) { if (v === 'keuangan' && ASX.hasWargaAccess()) loadKeuanganData(); });
  }

  window.ASX_IURAN = {
    loadKeuanganData: loadKeuanganData,
    renderWargaIuranTable: renderWargaIuranTable,
    openRiwayatUnit: openRiwayatUnit,
    openBayarQrisModal: openBayarQrisModal,
    openRapelModal: openRapelModal,
    openKwitansiModal: openKwitansiModal
  };

  if (document.readyState === 'complete') {
    bindIuranEvents_();
  } else {
    document.addEventListener('DOMContentLoaded', bindIuranEvents_, { once: true });
  }
})();
