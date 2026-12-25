/**
 * ============================================================================
 * app-admin.js — Panel Admin RBAC (Pengurus & Owner), Optimistic Toggle Iuran,
 * Inline Auto-Save Keterangan, WA Pengingat, Import/Export CSV UTF-8 BOM,
 * CRUD Warga/Kas/Berita/Surat/Aduan/Direktori, White-Label, Media & Log Audit.
 * Template White-Label: Asix Lingkungan Warga (ASX-LRT)
 * ============================================================================
 */

(function() {
  'use strict';

  function getCore() { return window.ASX; }

  const ADM_UI = {
    activeTab: 'warga',
    csvParsedRows: []
  };

  /* ==========================================================================
   * 1. NAVIGASI TAB ADMIN & MUAT DATA PANEL (RBAC)
   * ========================================================================== */
  function switchAdminTab(tabName) {
    const ASX = getCore();
    const ownerOnlyTabs = ['kas', 'direktori', 'settings', 'logs'];
    let target = tabName || 'warga';
    if (ownerOnlyTabs.indexOf(target) !== -1 && !ASX.isOwner()) {
      target = 'warga';
    }
    ADM_UI.activeTab = target;

    document.querySelectorAll('.adm-tab').forEach(function(btn) {
      btn.classList.toggle('active', btn.getAttribute('data-admtab') === target);
    });
    document.querySelectorAll('.adm-panel').forEach(function(panel) {
      panel.classList.add('hidden');
    });
    const elPanel = ASX.el('adm-panel-' + target);
    if (elPanel) elPanel.classList.remove('hidden');

    if (target === 'settings' && ASX.isOwner()) {
      populateSettingsForm_();
      ASX.renderQrCardCanvas('admin-qr-canvas');
    }
  }

  async function loadAdminPanelData() {
    const ASX = getCore();
    if (!ASX || !ASX.STATE.apiUrl || !ASX.isAdmin()) return;

    const perInp = ASX.el('adm-periode-input');
    if (perInp && !perInp.value) perInp.value = ASX.STATE.adminPeriode || ASX.getCurrentYm();
    if (perInp && perInp.value) ASX.STATE.adminPeriode = perInp.value;

    try {
      const data = await ASX.apiGet('getAdminData', { periode: ASX.STATE.adminPeriode });
      ASX.STATE.adminData = {
        warga: data.warga || [],
        kas: data.kas || [],
        berita: data.berita || [],
        direktori: data.direktori || [],
        surat: data.surat || [],
        aduan: data.aduan || [],
        logs: data.logs || []
      };
      if (data.settings) {
        ASX.STATE.settings = Object.assign({}, ASX.DEFAULT_SETTINGS, data.settings);
        ASX.applyWhiteLabelSettings();
      }
      if (data.kasSummary) ASX.STATE.kasSummary = data.kasSummary;

      ASX.updateRoleUiState();
      renderAdminWargaTable();
      renderAdminBeritaList_();
      renderAdminLayananList_();

      if (ASX.isOwner()) {
        renderAdminKasList_();
        renderAdminDirektoriList_();
        renderAdminLogsTable_();
        populateSettingsForm_();
        if (ADM_UI.activeTab === 'settings') ASX.renderQrCardCanvas('admin-qr-canvas');
      } else if (['kas', 'direktori', 'settings', 'logs'].indexOf(ADM_UI.activeTab) !== -1) {
        switchAdminTab('warga');
      }
    } catch (err) {
      ASX.showToast(err.message, 'error');
    }
  }

  /* ==========================================================================
   * 2. TAB WARGA & IURAN (OPTIMISTIC UI, INLINE AUTO-SAVE, WA PENGINGAT)
   * ========================================================================== */
  function updateAdminWargaCounts_() {
    const ASX = getCore();
    const all = ASX.STATE.adminData.warga || [];
    const total = all.length;
    let lunas = 0;
    all.forEach(function(w) {
      if (String(w.Status_Iuran || w.Status_Iuran_Bulan_Ini || '').trim().toLowerCase() === 'lunas') lunas++;
    });
    const belum = total - lunas;

    ASX.setText('adm-count-lunas', lunas);
    ASX.setText('adm-count-belum', belum);
    ASX.setText('adm-tab-warga-count', total);
    document.querySelectorAll('.adm-count-total').forEach(function(n) { n.textContent = total; });

    const f = ASX.STATE.adminWargaFilterStatus;
    const pL = ASX.el('adm-pill-lunas');
    const pB = ASX.el('adm-pill-belum');
    const pR = ASX.el('adm-pill-reset');
    if (pL) { pL.classList.toggle('ring-2', f === 'Lunas'); pL.classList.toggle('opacity-55', f === 'Belum Lunas'); }
    if (pB) { pB.classList.toggle('ring-2', f === 'Belum Lunas'); pB.classList.toggle('opacity-55', f === 'Lunas'); }
    if (pR) pR.classList.toggle('hidden', f === 'SEMUA');
  }

  function renderAdminWargaTable() {
    const ASX = getCore();
    const tbody = ASX.el('adm-warga-tbody');
    if (!tbody) return;
    updateAdminWargaCounts_();

    const isOwner = ASX.isOwner();
    const q = (ASX.el('adm-warga-search') ? ASX.el('adm-warga-search').value : '').trim().toLowerCase();
    const stFilter = ASX.STATE.adminWargaFilterStatus;

    const list = (ASX.STATE.adminData.warga || []).filter(function(w) {
      const st = String(w.Status_Iuran || w.Status_Iuran_Bulan_Ini || '').trim().toLowerCase();
      const isLunas = st === 'lunas';
      if (stFilter === 'Lunas' && !isLunas) return false;
      if (stFilter === 'Belum Lunas' && isLunas) return false;
      if (!q) return true;
      return (
        String(w.ID_Hunian || '').toLowerCase().indexOf(q) !== -1 ||
        String(w.NAMA || '').toLowerCase().indexOf(q) !== -1 ||
        String(w.No_Telp_WA || '').toLowerCase().indexOf(q) !== -1 ||
        String(w.Keterangan || '').toLowerCase().indexOf(q) !== -1
      );
    });

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="py-8 text-center text-sm asx-text-muted">Tidak ada data hunian sesuai filter.</td></tr>';
      return;
    }

    const periodeLabel = ASX.formatPeriodeLabel(ASX.STATE.adminPeriode);
    const appName = ASX.STATE.settings.nama_aplikasi || 'Pengurus Lingkungan';

    tbody.innerHTML = list.map(function(w) {
      const st = String(w.Status_Iuran || w.Status_Iuran_Bulan_Ini || 'Belum Lunas');
      const stLow = st.toLowerCase();
      const isLunas = stLow === 'lunas';
      const badgeCls = isLunas ? 'badge-lunas' : (stLow.indexOf('menunggu') !== -1 ? 'badge-menunggu' : 'badge-belum');
      const nom = Number(w.Nominal_Efektif) || Number(ASX.STATE.settings.nominal_iuran_bulanan) || 100000;
      const ket = String(w.Keterangan || '').trim();
      const waDigits = ASX.cleanDigits(w.No_Telp_WA || '');

      const reminderMsg = encodeURIComponent(
        'Assalamualaikum / Halo Bapak/Ibu ' + w.NAMA + ' (' + w.ID_Hunian + '), izin mengingatkan dengan hormat untuk iuran lingkungan periode ' +
        periodeLabel + ' sebesar ' + ASX.formatRupiah(nom) + '. Jika sudah membayar, mohon abaikan pesan ini atau kirim bukti ke Bendahara. Terima kasih — ' + appName + '.'
      );

      return (
        '<tr class="align-top">' +
          '<td class="py-3 px-3 font-mono font-bold asx-text-primary whitespace-nowrap asx-freeze-col">' + ASX.escapeHtml(w.ID_Hunian) + '</td>' +
          '<td class="py-3 px-3"><div class="font-semibold asx-text-main">' + ASX.escapeHtml(w.NAMA) + '</div><div class="text-[11px] asx-text-muted">' + ASX.escapeHtml(w.Status_Hunian || '-') + '</div></td>' +
          (isOwner ? '<td class="py-3 px-3 font-mono text-xs asx-text-muted whitespace-nowrap">' + ASX.escapeHtml(w.No_Telp_WA || '-') + '</td>' : '') +
          '<td class="py-3 px-3 font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap">' +
            ASX.formatRupiah(nom) + (Number(w.Nominal_Iuran_Khusus) > 0 ? '<div class="text-[10px] font-bold text-amber-600">Tarif Khusus</div>' : '') +
          '</td>' +
          '<td class="py-3 px-3 whitespace-nowrap">' +
            '<button type="button" data-adm-toggle-iuran="' + ASX.escapeAttr(w.ID_Hunian) + '" title="Klik ubah Lunas / Belum Lunas" class="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer active:scale-95 transition-transform ' + badgeCls + '">' +
              ASX.escapeHtml(st) + ' &#8635;' +
            '</button>' +
            (w.Bukti_URL ? '<div><button type="button" data-view-img="' + ASX.escapeAttr(w.Bukti_URL) + '" data-view-cap="Bukti Bayar ' + ASX.escapeAttr(w.ID_Hunian) + '" class="mt-1 text-[11px] font-bold asx-text-primary hover:underline">Lihat Bukti</button></div>' : '') +
          '</td>' +
          '<td class="py-2.5 px-3 min-w-[200px]">' +
            '<textarea rows="2" data-adm-ket-id="' + ASX.escapeAttr(w.ID_Hunian) + '" data-orig="' + ASX.escapeAttr(ket) + '" placeholder="Catatan (Ctrl+Enter / klik luar)..." class="asx-input !py-1.5 !px-2.5 text-xs leading-snug resize-y">' + ASX.escapeHtml(ket) + '</textarea>' +
            '<span class="ket-save-status text-[11px] font-bold hidden"></span>' +
          '</td>' +
          '<td class="py-3 px-3 text-right whitespace-nowrap">' +
            '<div class="inline-flex flex-wrap justify-end gap-1">' +
              '<button type="button" data-open-riwayat="' + ASX.escapeAttr(w.ID_Hunian) + '" class="px-2.5 py-1.5 rounded-lg asx-surface-low border asx-border-std text-xs font-bold">Riwayat</button>' +
              '<button type="button" data-adm-rapel="' + ASX.escapeAttr(w.ID_Hunian) + '" class="px-2.5 py-1.5 rounded-lg bg-emerald-600/15 text-emerald-700 text-xs font-bold">Rapel</button>' +
              (isOwner && !isLunas && waDigits
                ? '<a href="https://wa.me/' + waDigits + '?text=' + reminderMsg + '" target="_blank" rel="noopener" title="Kirim Pengingat Iuran WA" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-0.5"><span class="material-symbols-outlined text-[15px]">notifications_active</span><span>WA</span></a>'
                : '') +
              (isOwner
                ? '<button type="button" data-adm-edit-warga="' + ASX.escapeAttr(w.ID_Hunian) + '" class="px-2.5 py-1.5 rounded-lg asx-surface-low border asx-border-std text-xs font-bold">Edit</button>' +
                  '<button type="button" data-adm-del-entity="warga" data-adm-del-id="' + ASX.escapeAttr(w.ID_Hunian) + '" class="px-2.5 py-1.5 rounded-lg bg-red-600/15 text-red-600 text-xs font-bold">Hapus</button>'
                : '') +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
  }

  async function handleToggleIuran_(idHunian) {
    const ASX = getCore();
    const item = (ASX.STATE.adminData.warga || []).find(function(w) { return w.ID_Hunian === idHunian; });
    if (!item) return;

    const prevStatus = item.Status_Iuran || item.Status_Iuran_Bulan_Ini || 'Belum Lunas';
    const nextStatus = String(prevStatus).toLowerCase() === 'lunas' ? 'Belum Lunas' : 'Lunas';

    // 1. Optimistic UI instan
    item.Status_Iuran = nextStatus;
    item.Status_Iuran_Bulan_Ini = nextStatus;
    const pubItem = (ASX.STATE.wargaIuranItems || []).find(function(w) { return w.ID_Hunian === idHunian; });
    if (pubItem && ASX.STATE.keuanganFilter.periode === ASX.STATE.adminPeriode) {
      pubItem.Status_Iuran = nextStatus;
      pubItem.Status_Iuran_Bulan_Ini = nextStatus;
    }
    renderAdminWargaTable();
    if (window.ASX_IURAN && window.ASX_IURAN.renderWargaIuranTable) window.ASX_IURAN.renderWargaIuranTable();

    // 2. Sinkron ke backend
    try {
      await ASX.apiPost({
        action: 'toggleIuran',
        idHunian: idHunian,
        periode: ASX.STATE.adminPeriode,
        status: nextStatus
      });
      ASX.showToast(idHunian + ' (' + ASX.STATE.adminPeriode + ') -> ' + nextStatus, 'success');
    } catch (err) {
      // 3. Rollback otomatis bila gagal
      item.Status_Iuran = prevStatus;
      item.Status_Iuran_Bulan_Ini = prevStatus;
      if (pubItem) {
        pubItem.Status_Iuran = prevStatus;
        pubItem.Status_Iuran_Bulan_Ini = prevStatus;
      }
      renderAdminWargaTable();
      if (window.ASX_IURAN && window.ASX_IURAN.renderWargaIuranTable) window.ASX_IURAN.renderWargaIuranTable();
      ASX.showToast('Gagal menyimpan status ' + idHunian + ': ' + err.message, 'error');
    }
  }

  async function handleInlineKetSave_(textareaEl) {
    const ASX = getCore();
    const idHunian = textareaEl.getAttribute('data-adm-ket-id');
    const newVal = String(textareaEl.value || '').trim();
    const oldVal = String(textareaEl.getAttribute('data-orig') || '').trim();
    if (!idHunian || newVal === oldVal) return;

    const statusEl = textareaEl.parentElement ? textareaEl.parentElement.querySelector('.ket-save-status') : null;
    const item = (ASX.STATE.adminData.warga || []).find(function(w) { return w.ID_Hunian === idHunian; });
    const pubItem = (ASX.STATE.wargaIuranItems || []).find(function(w) { return w.ID_Hunian === idHunian; });

    textareaEl.setAttribute('data-orig', newVal);
    if (item) item.Keterangan = newVal;
    if (pubItem) {
      pubItem.Keterangan = newVal;
      if (window.ASX_IURAN && window.ASX_IURAN.renderWargaIuranTable) window.ASX_IURAN.renderWargaIuranTable();
    }

    if (statusEl) {
      statusEl.textContent = 'Menyimpan...';
      statusEl.className = 'ket-save-status text-[11px] font-bold text-amber-600 block mt-0.5';
    }

    try {
      await ASX.apiPost({
        action: 'updateKeteranganWarga',
        idHunian: idHunian,
        periode: ASX.STATE.adminPeriode,
        keterangan: newVal
      });
      if (statusEl) {
        statusEl.textContent = '✓ Tersimpan';
        statusEl.className = 'ket-save-status text-[11px] font-bold text-emerald-600 block mt-0.5';
        setTimeout(function() { if (statusEl.textContent === '✓ Tersimpan') statusEl.classList.add('hidden'); }, 2200);
      }
    } catch (err) {
      textareaEl.value = oldVal;
      textareaEl.setAttribute('data-orig', oldVal);
      if (item) item.Keterangan = oldVal;
      if (pubItem) pubItem.Keterangan = oldVal;
      if (statusEl) {
        statusEl.textContent = 'Gagal menyimpan';
        statusEl.className = 'ket-save-status text-[11px] font-bold text-red-600 block mt-0.5';
      }
      ASX.showToast(err.message, 'error');
    }
  }

  /* --- CRUD WARGA (OWNER ONLY) --- */
  function openWargaModal_(idHunian) {
    const ASX = getCore();
    if (!ASX.isOwner()) return;
    const item = idHunian ? (ASX.STATE.adminData.warga || []).find(function(w) { return w.ID_Hunian === idHunian; }) : null;
    ASX.setText('modal-warga-title', item ? 'Edit Unit ' + item.ID_Hunian : 'Tambah Unit Hunian Baru');
    ASX.el('crud-warga-original-id').value = item ? item.ID_Hunian : '';
    ASX.el('crud-warga-blok').value = item ? item.REG_BLOK : '';
    ASX.el('crud-warga-id').value = item ? item.ID_Hunian : '';
    ASX.el('crud-warga-nama').value = item ? item.NAMA : '';
    ASX.el('crud-warga-wa').value = item ? (item.No_Telp_WA || '') : '';
    ASX.el('crud-warga-nominal').value = item ? (item.Nominal_Iuran_Khusus || '') : '';
    ASX.el('crud-warga-status').value = item ? (item.Status_Hunian || 'Pemilik') : 'Pemilik';
    ASX.el('crud-warga-iuran').value = item ? (item.Status_Iuran_Bulan_Ini || 'Belum Lunas') : 'Belum Lunas';
    ASX.el('crud-warga-aktif').value = item ? (item.Aktif || 'Ya') : 'Ya';
    ASX.el('crud-warga-keterangan').value = item ? (item.Keterangan || '') : '';
    ASX.openModal('modal-crud-warga');
  }

  async function submitWargaCrud_(e) {
    e.preventDefault();
    const ASX = getCore();
    const btn = ASX.el('btn-submit-warga');
    ASX.setBtnLoading(btn, true, 'Menyimpan...');
    try {
      await ASX.apiPost({
        action: 'saveWarga',
        item: {
          originalId: ASX.el('crud-warga-original-id').value,
          REG_BLOK: ASX.el('crud-warga-blok').value.trim().toUpperCase(),
          ID_Hunian: ASX.el('crud-warga-id').value.trim().toUpperCase(),
          NAMA: ASX.el('crud-warga-nama').value.trim(),
          No_Telp_WA: ASX.el('crud-warga-wa').value.trim(),
          Nominal_Iuran_Khusus: ASX.el('crud-warga-nominal').value.trim(),
          Status_Hunian: ASX.el('crud-warga-status').value,
          Status_Iuran_Bulan_Ini: ASX.el('crud-warga-iuran').value,
          Aktif: ASX.el('crud-warga-aktif').value,
          Keterangan: ASX.el('crud-warga-keterangan').value.trim()
        }
      });
      ASX.closeModal('modal-crud-warga');
      ASX.showToast('Data hunian berhasil disimpan.', 'success');
      await loadAdminPanelData();
      if (window.ASX_IURAN) window.ASX_IURAN.loadKeuanganData();
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false);
    }
  }

  /* ==========================================================================
   * 3. IMPORT MASSAL & DOWNLOAD CSV UTF-8 BOM EXCEL-READY (OWNER ONLY)
   * ========================================================================== */
  function downloadCsvFile_(filename, headerArr, rowsArr) {
    const escCell = function(val) {
      const s = String(val === undefined || val === null ? '' : val);
      return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [headerArr.map(escCell).join(',')];
    rowsArr.forEach(function(r) { lines.push(r.map(escCell).join(',')); });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
  }

  function downloadCsvTemplate_() {
    const ASX = getCore();
    const prefix = ASX.STATE.settings.prefix_id_hunian || 'WG-';
    downloadCsvFile_(
      'Template-Import-Warga-' + (ASX.STATE.settings.kode_aplikasi || 'ASX-LRT') + '.csv',
      ['REG_BLOK', 'ID_Hunian', 'NAMA', 'No_Telp_WA', 'Status_Hunian', 'Status_Iuran_Bulan_Ini', 'Nominal_Iuran_Khusus', 'Keterangan'],
      [
        ['A06', prefix + 'A06', 'Contoh Warga Satu', '6281234567890', 'Pemilik', 'Belum Lunas', '', ''],
        ['B06', prefix + 'B06', 'Contoh Unit Kosong', '', 'Kosong', 'Belum Lunas', '50000', 'Tarif khusus unit kosong']
      ]
    );
  }

  function exportWargaCsv_() {
    const ASX = getCore();
    const list = ASX.STATE.adminData.warga || [];
    if (!list.length) { ASX.showToast('Belum ada data warga untuk diunduh.', 'info'); return; }
    downloadCsvFile_(
      'Rekap-Warga-Iuran-' + ASX.STATE.adminPeriode + '.csv',
      ['NO', 'REG_BLOK', 'ID_Hunian', 'NAMA', 'No_Telp_WA', 'Status_Hunian', 'Periode', 'Nominal_Efektif', 'Status_Iuran', 'Keterangan'],
      list.map(function(w, i) {
        return [i + 1, w.REG_BLOK, w.ID_Hunian, w.NAMA, w.No_Telp_WA || '', w.Status_Hunian || '', ASX.STATE.adminPeriode, w.Nominal_Efektif || 0, w.Status_Iuran || '', w.Keterangan || ''];
      })
    );
    ASX.showToast('File CSV rekap warga & iuran berhasil diunduh.', 'success');
  }

  function parseCsvText_(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const firstLine = clean.split(/\r?\n/)[0] || '';
    const delim = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';
    const rows = [];
    let row = [], cell = '', inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') { inQuotes = false; }
        else { cell += ch; }
      } else {
        if (ch === '"') { inQuotes = true; }
        else if (ch === delim) { row.push(cell.trim()); cell = ''; }
        else if (ch === '\n') { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; }
        else if (ch !== '\r') { cell += ch; }
      }
    }
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  function handleCsvFileSelected_(evt) {
    const ASX = getCore();
    const file = evt.target.files && evt.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
      const matrix = parseCsvText_(e.target.result);
      if (matrix.length < 2) {
        ASX.showToast('File CSV tidak memiliki baris data.', 'error');
        return;
      }

      const headers = matrix[0].map(function(h) { return h.trim().toLowerCase(); });
      const idx = function(names) {
        for (let i = 0; i < names.length; i++) {
          const p = headers.indexOf(names[i]);
          if (p !== -1) return p;
        }
        return -1;
      };
      const cId = idx(['id_hunian', 'id', 'kode_hunian']);
      const cBlok = idx(['reg_blok', 'blok']);
      const cNama = idx(['nama', 'nama_warga']);
      const cWa = idx(['no_telp_wa', 'no_wa', 'wa', 'telepon']);
      const cStH = idx(['status_hunian']);
      const cStI = idx(['status_iuran_bulan_ini', 'status_iuran']);
      const cNom = idx(['nominal_iuran_khusus', 'nominal_khusus']);
      const cKet = idx(['keterangan']);

      if (cId === -1 || cNama === -1) {
        ASX.showToast('Kolom wajib ID_Hunian dan NAMA tidak ditemukan di header CSV.', 'error');
        return;
      }

      const existingIds = {};
      (ASX.STATE.adminData.warga || []).forEach(function(w) { existingIds[String(w.ID_Hunian || '').toUpperCase()] = true; });
      const seenInFile = {};
      const validRows = [];
      const previewHtml = [];
      let dupCount = 0, invalidCount = 0;
      const dataSlice = matrix.slice(1, 501);

      dataSlice.forEach(function(r) {
        const id = String(r[cId] || '').trim().toUpperCase();
        const blok = cBlok !== -1 ? String(r[cBlok] || '').trim().toUpperCase() : id.replace(/^[A-Z0-9]+-/, '');
        const nama = String(r[cNama] || '').trim();
        let statusTag = '<span class="px-2 py-0.5 rounded-full badge-lunas font-bold">Siap Import</span>';

        if (!id || !nama) {
          invalidCount++;
          statusTag = '<span class="px-2 py-0.5 rounded-full badge-belum font-bold">Tidak Lengkap</span>';
        } else if (existingIds[id] || seenInFile[id]) {
          dupCount++;
          statusTag = '<span class="px-2 py-0.5 rounded-full badge-menunggu font-bold">Duplikat (Lewati)</span>';
        } else {
          seenInFile[id] = true;
          validRows.push({
            REG_BLOK: blok,
            ID_Hunian: id,
            NAMA: nama,
            No_Telp_WA: cWa !== -1 ? r[cWa] : '',
            Status_Hunian: cStH !== -1 && r[cStH] ? r[cStH] : 'Pemilik',
            Status_Iuran_Bulan_Ini: cStI !== -1 && r[cStI] ? r[cStI] : 'Belum Lunas',
            Nominal_Iuran_Khusus: cNom !== -1 ? r[cNom] : '',
            Keterangan: cKet !== -1 ? r[cKet] : ''
          });
        }

        if (previewHtml.length < 100) {
          previewHtml.push('<tr><td class="p-2 font-mono font-bold">' + ASX.escapeHtml(id || '-') + '</td><td class="p-2 font-mono">' + ASX.escapeHtml(blok || '-') + '</td><td class="p-2">' + ASX.escapeHtml(nama || '-') + '</td><td class="p-2">' + statusTag + '</td></tr>');
        }
      });

      ADM_UI.csvParsedRows = validRows;
      const sumBox = ASX.el('csv-preview-summary');
      sumBox.textContent = 'Total baris dibaca: ' + dataSlice.length + (matrix.length - 1 > 500 ? ' (dibatasi 500/upload)' : '') + ' | Siap Import: ' + validRows.length + ' | Duplikat: ' + dupCount + ' | Tidak Lengkap: ' + invalidCount;
      sumBox.classList.remove('hidden');
      ASX.el('csv-preview-tbody').innerHTML = previewHtml.join('');
      ASX.el('csv-preview-wrap').classList.remove('hidden');
      ASX.el('btn-submit-csv-import').disabled = validRows.length === 0;
    };
    reader.readAsText(file, 'UTF-8');
  }

  async function submitCsvImport_() {
    const ASX = getCore();
    if (!ADM_UI.csvParsedRows.length) return;
    const btn = ASX.el('btn-submit-csv-import');
    ASX.setBtnLoading(btn, true, 'Mengimpor batch...');
    try {
      const res = await ASX.apiPost({ action: 'importWargaCsv', rows: ADM_UI.csvParsedRows });
      ASX.closeModal('modal-csv-import');
      ASX.showToast('Import selesai! Masuk: ' + res.inserted + ' unit, Dilewati: ' + res.skipped + '.', 'success');
      ADM_UI.csvParsedRows = [];
      await loadAdminPanelData();
      if (window.ASX_IURAN) window.ASX_IURAN.loadKeuanganData();
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false, 'Proses Import Batch');
    }
  }

  /* ==========================================================================
   * 4. TAB KAS, BERITA, SURAT/ADUAN, DIREKTORI, PIN WARGA & LOG AKTIVITAS
   * ========================================================================== */
  function renderAdminKasList_() {
    const ASX = getCore();
    const box = ASX.el('adm-kas-list');
    if (!box) return;
    const list = ASX.STATE.adminData.kas || [];
    if (!list.length) { box.innerHTML = '<div class="asx-card p-6 rounded-2xl text-center text-sm asx-text-muted">Belum ada mutasi kas.</div>'; return; }
    box.innerHTML = list.map(function(k) {
      const isMasuk = String(k.Jenis || '').toLowerCase() === 'masuk';
      return (
        '<div class="asx-card p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">' +
          '<div class="min-w-0">' +
            '<p class="font-mono text-xs asx-text-muted">' + ASX.escapeHtml(k.ID_Kas) + ' &bull; ' + ASX.escapeHtml(k.Tanggal) + ' &bull; ' + ASX.escapeHtml(k.Kategori) + '</p>' +
            '<p class="text-sm sm:text-base font-bold mt-0.5">' + ASX.escapeHtml(k.Keterangan) + '</p>' +
          '</div>' +
          '<div class="flex items-center gap-2 shrink-0 flex-wrap">' +
            '<span class="font-mono font-bold text-sm sm:text-base ' + (isMasuk ? 'text-emerald-600' : 'text-red-600') + '">' + (isMasuk ? '+' : '-') + ASX.formatRupiah(k.Nominal) + '</span>' +
            '<button type="button" data-adm-edit-kas="' + ASX.escapeAttr(k.ID_Kas) + '" class="px-3 py-1.5 rounded-lg asx-surface-low border asx-border-std text-xs font-bold">Edit</button>' +
            '<button type="button" data-adm-del-entity="kas" data-adm-del-id="' + ASX.escapeAttr(k.ID_Kas) + '" class="px-3 py-1.5 rounded-lg bg-red-600/15 text-red-600 text-xs font-bold">Hapus</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function openKasModal_(idKas) {
    const ASX = getCore();
    const item = idKas ? (ASX.STATE.adminData.kas || []).find(function(k) { return k.ID_Kas === idKas; }) : null;
    ASX.STATE.uploads.kasBuktiBase64 = '';
    ASX.el('crud-kas-bukti-input').value = '';
    const prev = ASX.el('crud-kas-bukti-preview');

    ASX.setText('modal-kas-title', item ? 'Edit Mutasi ' + item.ID_Kas : 'Catat Mutasi Kas Baru');
    ASX.el('crud-kas-id').value = item ? item.ID_Kas : '';
    ASX.el('crud-kas-jenis').value = item ? item.Jenis : 'Masuk';
    ASX.el('crud-kas-tanggal').value = item ? item.Tanggal : new Date().toISOString().slice(0, 10);
    ASX.el('crud-kas-kategori').value = item ? item.Kategori : '';
    ASX.el('crud-kas-nominal').value = item ? item.Nominal : '';
    ASX.el('crud-kas-keterangan').value = item ? item.Keterangan : '';
    ASX.el('crud-kas-bukti-url').value = item ? (item.Bukti_URL || '') : '';
    if (item && item.Bukti_URL) { prev.src = item.Bukti_URL; prev.classList.remove('hidden'); } else { prev.classList.add('hidden'); }
    ASX.openModal('modal-crud-kas');
  }

  async function submitKasCrud_(e) {
    e.preventDefault();
    const ASX = getCore();
    const btn = ASX.el('btn-submit-kas');
    ASX.setBtnLoading(btn, true, 'Menyimpan...');
    try {
      await ASX.apiPost({
        action: 'saveKas',
        item: {
          ID_Kas: ASX.el('crud-kas-id').value,
          Jenis: ASX.el('crud-kas-jenis').value,
          Tanggal: ASX.el('crud-kas-tanggal').value,
          Kategori: ASX.el('crud-kas-kategori').value.trim(),
          Nominal: Number(ASX.el('crud-kas-nominal').value),
          Keterangan: ASX.el('crud-kas-keterangan').value.trim(),
          Bukti_URL: ASX.el('crud-kas-bukti-url').value,
          buktiBase64: ASX.STATE.uploads.kasBuktiBase64 || ''
        }
      });
      ASX.closeModal('modal-crud-kas');
      ASX.showToast('Mutasi kas tersimpan.', 'success');
      await ASX.refreshAllData();
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false);
    }
  }

  function renderAdminBeritaList_() {
    const ASX = getCore();
    const box = ASX.el('adm-berita-list');
    if (!box) return;
    const isOwner = ASX.isOwner();
    const list = ASX.STATE.adminData.berita || [];
    if (!list.length) { box.innerHTML = '<div class="asx-card p-6 rounded-2xl text-center text-sm asx-text-muted">Belum ada pengumuman.</div>'; return; }
    box.innerHTML = list.map(function(b) {
      return (
        '<div class="asx-card p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">' +
          '<div class="min-w-0">' +
            '<p class="font-mono text-xs asx-text-muted">' + ASX.escapeHtml(b.ID_Berita) + ' &bull; ' + ASX.escapeHtml(b.Tanggal) + ' &bull; ' + ASX.escapeHtml(b.Kategori) + '</p>' +
            '<p class="text-sm sm:text-base font-bold mt-0.5">' + ASX.escapeHtml(b.Judul) + '</p>' +
          '</div>' +
          '<div class="flex items-center gap-2 shrink-0">' +
            '<button type="button" data-adm-edit-berita="' + ASX.escapeAttr(b.ID_Berita) + '" class="px-3 py-1.5 rounded-lg asx-surface-low border asx-border-std text-xs font-bold">Edit</button>' +
            (isOwner ? '<button type="button" data-adm-del-entity="berita" data-adm-del-id="' + ASX.escapeAttr(b.ID_Berita) + '" class="px-3 py-1.5 rounded-lg bg-red-600/15 text-red-600 text-xs font-bold">Hapus</button>' : '') +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function openBeritaModal_(idBerita) {
    const ASX = getCore();
    const item = idBerita ? (ASX.STATE.adminData.berita || []).find(function(b) { return b.ID_Berita === idBerita; }) : null;
    ASX.STATE.uploads.beritaFotoBase64 = '';
    ASX.el('crud-berita-foto-input').value = '';
    const prev = ASX.el('crud-berita-foto-preview');

    ASX.setText('modal-berita-title', item ? 'Edit Pengumuman ' + item.ID_Berita : 'Tulis Pengumuman Baru');
    ASX.el('crud-berita-id').value = item ? item.ID_Berita : '';
    ASX.el('crud-berita-judul').value = item ? item.Judul : '';
    ASX.el('crud-berita-kategori').value = item ? item.Kategori : 'Kerja Bakti';
    ASX.el('crud-berita-tanggal').value = item ? item.Tanggal : new Date().toISOString().slice(0, 10);
    ASX.el('crud-berita-ringkasan').value = item ? item.Ringkasan : '';
    ASX.el('crud-berita-isi').value = item ? (item.Isi_Lengkap || '') : '';
    ASX.el('crud-berita-foto-url').value = item ? (item.Foto_URL || '') : '';
    if (item && item.Foto_URL) { prev.src = item.Foto_URL; prev.classList.remove('hidden'); } else { prev.classList.add('hidden'); }
    ASX.openModal('modal-crud-berita');
  }

  async function submitBeritaCrud_(e) {
    e.preventDefault();
    const ASX = getCore();
    const btn = ASX.el('btn-submit-berita');
    ASX.setBtnLoading(btn, true, 'Menyimpan...');
    try {
      await ASX.apiPost({
        action: 'saveBerita',
        item: {
          ID_Berita: ASX.el('crud-berita-id').value,
          Judul: ASX.el('crud-berita-judul').value.trim(),
          Kategori: ASX.el('crud-berita-kategori').value,
          Tanggal: ASX.el('crud-berita-tanggal').value,
          Ringkasan: ASX.el('crud-berita-ringkasan').value.trim(),
          Isi_Lengkap: ASX.el('crud-berita-isi').value.trim(),
          Foto_URL: ASX.el('crud-berita-foto-url').value,
          fotoBase64: ASX.STATE.uploads.beritaFotoBase64 || ''
        }
      });
      ASX.closeModal('modal-crud-berita');
      ASX.showToast('Pengumuman berhasil disimpan.', 'success');
      await ASX.refreshAllData();
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false);
    }
  }

  function renderAdminLayananList_() {
    const ASX = getCore();
    const isOwner = ASX.isOwner();
    const sBox = ASX.el('adm-surat-list');
    const aBox = ASX.el('adm-aduan-list');

    if (sBox) {
      const sList = ASX.STATE.adminData.surat || [];
      sBox.innerHTML = sList.length ? sList.map(function(s) {
        return (
          '<div class="asx-card p-4 rounded-2xl space-y-2.5">' +
            '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">' +
              '<div>' +
                '<p class="font-mono text-xs asx-text-primary font-bold">' + ASX.escapeHtml(s.ID_Surat) + ' &bull; ' + ASX.escapeHtml(s.Blok_Hunian) + ' &bull; WA: ' + ASX.escapeHtml(s.No_WA || '-') + '</p>' +
                '<p class="font-bold text-sm sm:text-base mt-0.5">' + ASX.escapeHtml(s.Jenis_Surat) + ' &mdash; ' + ASX.escapeHtml(s.Nama_Pemohon) + '</p>' +
                '<p class="text-xs sm:text-sm asx-text-muted">' + ASX.escapeHtml(s.Keperluan) + '</p>' +
              '</div>' +
              (isOwner ? '<button type="button" data-adm-del-entity="surat" data-adm-del-id="' + ASX.escapeAttr(s.ID_Surat) + '" class="self-start px-3 py-1 rounded-lg bg-red-600/15 text-red-600 text-xs font-bold">Hapus</button>' : '') +
            '</div>' +
            '<div class="flex flex-col sm:flex-row gap-2 pt-2 border-t asx-border-std">' +
              '<select data-ticket-st="surat:' + ASX.escapeAttr(s.ID_Surat) + '" class="asx-input sm:!w-36 !py-1.5 text-xs font-bold">' +
                '<option value="Diproses"' + (s.Status === 'Diproses' ? ' selected' : '') + '>Diproses</option>' +
                '<option value="Selesai"' + (s.Status === 'Selesai' ? ' selected' : '') + '>Selesai</option>' +
              '</select>' +
              '<input type="text" data-ticket-note="surat:' + ASX.escapeAttr(s.ID_Surat) + '" value="' + ASX.escapeAttr(s.Catatan_Pengurus || '') + '" placeholder="Catatan pengurus untuk warga..." class="asx-input !py-1.5 text-xs flex-1">' +
              '<button type="button" data-save-ticket="updateStatusSurat" data-ticket-id="' + ASX.escapeAttr(s.ID_Surat) + '" data-ticket-kind="surat" class="px-4 py-1.5 rounded-full asx-bg-primary text-xs font-bold shrink-0">Simpan</button>' +
            '</div>' +
          '</div>'
        );
      }).join('') : '<div class="asx-card p-5 rounded-2xl text-center text-sm asx-text-muted">Belum ada pengajuan surat.</div>';
    }

    if (aBox) {
      const aList = ASX.STATE.adminData.aduan || [];
      aBox.innerHTML = aList.length ? aList.map(function(a) {
        return (
          '<div class="asx-card p-4 rounded-2xl space-y-2.5">' +
            '<div class="flex flex-col sm:flex-row sm:items-start justify-between gap-2">' +
              '<div>' +
                '<p class="font-mono text-xs asx-text-primary font-bold">' + ASX.escapeHtml(a.ID_Aduan) + ' &bull; ' + ASX.escapeHtml(a.Kategori) + ' &bull; ' + ASX.escapeHtml(a.Blok_Hunian) + '</p>' +
                '<p class="font-bold text-sm sm:text-base mt-0.5">' + ASX.escapeHtml(a.Nama_Pelapor) + ': ' + ASX.escapeHtml(a.Deskripsi) + '</p>' +
              '</div>' +
              '<div class="flex items-center gap-2 shrink-0">' +
                (a.Foto_URL ? '<button type="button" data-view-img="' + ASX.escapeAttr(a.Foto_URL) + '" data-view-cap="Aduan ' + ASX.escapeAttr(a.ID_Aduan) + '" class="px-2.5 py-1 rounded-lg asx-bg-primary-soft asx-text-primary text-xs font-bold">Foto</button>' : '') +
                (isOwner ? '<button type="button" data-adm-del-entity="aduan" data-adm-del-id="' + ASX.escapeAttr(a.ID_Aduan) + '" class="px-3 py-1 rounded-lg bg-red-600/15 text-red-600 text-xs font-bold">Hapus</button>' : '') +
              '</div>' +
            '</div>' +
            '<div class="flex flex-col sm:flex-row gap-2 pt-2 border-t asx-border-std">' +
              '<select data-ticket-st="aduan:' + ASX.escapeAttr(a.ID_Aduan) + '" class="asx-input sm:!w-40 !py-1.5 text-xs font-bold">' +
                '<option value="Baru"' + (a.Status === 'Baru' ? ' selected' : '') + '>Baru</option>' +
                '<option value="Ditindaklanjuti"' + (a.Status === 'Ditindaklanjuti' ? ' selected' : '') + '>Ditindaklanjuti</option>' +
                '<option value="Selesai"' + (a.Status === 'Selesai' ? ' selected' : '') + '>Selesai</option>' +
              '</select>' +
              '<input type="text" data-ticket-note="aduan:' + ASX.escapeAttr(a.ID_Aduan) + '" value="' + ASX.escapeAttr(a.Tanggapan_Pengurus || '') + '" placeholder="Tanggapan pengurus..." class="asx-input !py-1.5 text-xs flex-1">' +
              '<button type="button" data-save-ticket="updateStatusAduan" data-ticket-id="' + ASX.escapeAttr(a.ID_Aduan) + '" data-ticket-kind="aduan" class="px-4 py-1.5 rounded-full asx-bg-primary text-xs font-bold shrink-0">Simpan</button>' +
            '</div>' +
          '</div>'
        );
      }).join('') : '<div class="asx-card p-5 rounded-2xl text-center text-sm asx-text-muted">Belum ada laporan aduan.</div>';
    }
  }

  function renderAdminDirektoriList_() {
    const ASX = getCore();
    const box = ASX.el('adm-direktori-list');
    if (!box) return;
    const list = ASX.STATE.adminData.direktori || [];
    if (!list.length) { box.innerHTML = '<div class="asx-card p-6 rounded-2xl text-center text-sm asx-text-muted">Belum ada data direktori.</div>'; return; }
    box.innerHTML = list.map(function(d) {
      return (
        '<div class="asx-card p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">' +
          '<div class="min-w-0">' +
            '<p class="font-mono text-xs asx-text-muted">' + ASX.escapeHtml(d.Tipe) + ' &bull; Blok ' + ASX.escapeHtml(d.Blok) + ' &bull; WA: ' + ASX.escapeHtml(d.No_WA) + '</p>' +
            '<p class="text-sm sm:text-base font-bold mt-0.5">' + ASX.escapeHtml(d.Nama) + ' &mdash; ' + ASX.escapeHtml(d.Peran_Usaha) + '</p>' +
          '</div>' +
          '<div class="flex items-center gap-2 shrink-0">' +
            '<button type="button" data-adm-edit-dir="' + ASX.escapeAttr(d.ID_Dir) + '" class="px-3 py-1.5 rounded-lg asx-surface-low border asx-border-std text-xs font-bold">Edit</button>' +
            '<button type="button" data-adm-del-entity="direktori" data-adm-del-id="' + ASX.escapeAttr(d.ID_Dir) + '" class="px-3 py-1.5 rounded-lg bg-red-600/15 text-red-600 text-xs font-bold">Hapus</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function openDirektoriModal_(idDir) {
    const ASX = getCore();
    const item = idDir ? (ASX.STATE.adminData.direktori || []).find(function(d) { return d.ID_Dir === idDir; }) : null;
    ASX.setText('modal-dir-title', item ? 'Edit Direktori ' + item.ID_Dir : 'Tambah Pengurus / UMKM');
    ASX.el('crud-dir-id').value = item ? item.ID_Dir : '';
    ASX.el('crud-dir-tipe').value = item ? item.Tipe : 'Pengurus';
    ASX.el('crud-dir-blok').value = item ? item.Blok : '';
    ASX.el('crud-dir-nama').value = item ? item.Nama : '';
    ASX.el('crud-dir-peran').value = item ? item.Peran_Usaha : '';
    ASX.el('crud-dir-wa').value = item ? item.No_WA : '';
    ASX.el('crud-dir-ket').value = item ? (item.Keterangan || '') : '';
    ASX.openModal('modal-crud-direktori');
  }

  async function submitDirektoriCrud_(e) {
    e.preventDefault();
    const ASX = getCore();
    const btn = ASX.el('btn-submit-dir');
    ASX.setBtnLoading(btn, true, 'Menyimpan...');
    try {
      await ASX.apiPost({
        action: 'saveDirektori',
        item: {
          ID_Dir: ASX.el('crud-dir-id').value,
          Tipe: ASX.el('crud-dir-tipe').value,
          Blok: ASX.el('crud-dir-blok').value.trim().toUpperCase(),
          Nama: ASX.el('crud-dir-nama').value.trim(),
          Peran_Usaha: ASX.el('crud-dir-peran').value.trim(),
          No_WA: ASX.el('crud-dir-wa').value.trim(),
          Keterangan: ASX.el('crud-dir-ket').value.trim()
        }
      });
      ASX.closeModal('modal-crud-direktori');
      ASX.showToast('Data direktori tersimpan.', 'success');
      await ASX.refreshAllData();
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false);
    }
  }

  function renderAdminLogsTable_() {
    const ASX = getCore();
    const tbody = ASX.el('adm-logs-tbody');
    if (!tbody) return;
    const logs = ASX.STATE.adminData.logs || [];
    if (!logs.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="py-6 text-center text-sm asx-text-muted">Belum ada catatan aktivitas.</td></tr>';
      return;
    }
    tbody.innerHTML = logs.map(function(l) {
      return (
        '<tr>' +
          '<td class="py-2.5 px-3 font-mono text-xs whitespace-nowrap asx-text-muted">' + ASX.escapeHtml(l.Waktu) + '</td>' +
          '<td class="py-2.5 px-3 font-bold whitespace-nowrap">' + ASX.escapeHtml(l.Aktor_Role) + '</td>' +
          '<td class="py-2.5 px-3 font-mono text-xs asx-text-primary font-bold whitespace-nowrap">' + ASX.escapeHtml(l.Aksi) + '</td>' +
          '<td class="py-2.5 px-3 font-mono text-xs whitespace-nowrap">' + ASX.escapeHtml(l.Target_ID) + '</td>' +
          '<td class="py-2.5 px-3 text-xs">' + ASX.escapeHtml(l.Detail) + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  /* ==========================================================================
   * 5. PENGATURAN WHITE-LABEL, TEMA, 6 KARTU DARURAT & MEDIA (OWNER ONLY)
   * ========================================================================== */
  function renderDaruratSettingsInputs_(s) {
    const ASX = getCore();
    const box = ASX.el('set-darurat-container');
    if (!box) return;
    const html = [];
    for (let i = 1; i <= 6; i++) {
      const lbl = s['darurat_' + i + '_label'] || '';
      const sub = s['darurat_' + i + '_sub'] || '';
      const no = s['darurat_' + i + '_no'] || '';
      const tipe = s['darurat_' + i + '_tipe'] || (i <= 3 ? 'wa_tel' : 'tel');
      html.push(
        '<div class="p-3 rounded-xl asx-surface-low border asx-border-std space-y-2">' +
          '<p class="font-mono text-[11px] font-bold asx-text-primary">Kartu Darurat #' + i + '</p>' +
          '<div class="grid grid-cols-2 gap-2">' +
            '<input type="text" id="set-d' + i + '-label" value="' + ASX.escapeAttr(lbl) + '" placeholder="Label kartu" class="asx-input !py-1.5 text-xs">' +
            '<input type="text" id="set-d' + i + '-sub" value="' + ASX.escapeAttr(sub) + '" placeholder="Subjudul" class="asx-input !py-1.5 text-xs">' +
            '<input type="text" id="set-d' + i + '-no" value="' + ASX.escapeAttr(no) + '" placeholder="No. WA / Telp" class="asx-input !py-1.5 text-xs font-mono">' +
            '<select id="set-d' + i + '-tipe" class="asx-input !py-1.5 text-xs"><option value="wa_tel"' + (tipe === 'wa_tel' ? ' selected' : '') + '>WA + Telp</option><option value="tel"' + (tipe === 'tel' ? ' selected' : '') + '>Telepon Saja</option></select>' +
          '</div>' +
        '</div>'
      );
    }
    box.innerHTML = html.join('');
  }

  function populateSettingsForm_() {
    const ASX = getCore();
    if (!ASX.isOwner()) return;
    const s = ASX.STATE.settings;
    const hex = ASX.normalizeHex(s.warna_tema || '#0047C1');

    ASX.el('set-warna-tema').value = hex;
    ASX.setText('set-warna-tema-hex', hex);
    ASX.el('set-hero-anim').value = s.hero_animation || 'fade-slide';
    ASX.el('set-theme-default').value = s.theme_mode_default || 'light';
    ASX.el('set-running-text').value = s.running_text || '';
    ASX.el('set-running-text-active').checked = String(s.running_text_active !== undefined ? s.running_text_active : 'true').toLowerCase() !== 'false';

    ASX.el('set-nama-aplikasi').value = s.nama_aplikasi || '';
    ASX.el('set-judul-wilayah').value = s.judul_wilayah || '';
    ASX.el('set-tagline').value = s.tagline || '';
    ASX.el('set-alamat').value = s.alamat_sekretariat || '';
    ASX.el('set-nominal-iuran').value = s.nominal_iuran_bulanan || '100000';
    ASX.el('set-daftar-blok').value = s.daftar_blok || 'A,B,C,D';
    ASX.el('set-prefix-id').value = s.prefix_id_hunian || 'WG-';
    ASX.el('set-wa-support').value = s.wa_support || '0851-1314-8357';
    ASX.el('set-jam-operasional').value = s.jam_operasional || '';
    ASX.el('set-info-rekening').value = s.info_rekening || '';
    ASX.el('set-no-ketua').value = s.no_ketua_rt || '';
    ASX.el('set-no-bendahara').value = s.no_bendahara || '';
    ASX.el('set-grup-wa').value = s.link_grup_wa || '';
    ASX.el('set-medsos-ig').value = s.link_medsos_ig || '';
    ASX.el('set-medsos-fb').value = s.link_medsos_fb || '';
    ASX.el('set-medsos-yt').value = s.link_medsos_yt || '';
    ASX.el('set-maps-url').value = s.lokasi_maps_url || '';
    ASX.el('set-maps-embed').value = s.lokasi_maps_embed || '';

    renderDaruratSettingsInputs_(s);

    const setPrev = function(imgId, url) {
      const img = ASX.el(imgId);
      if (!img) return;
      if (url) { img.src = url; img.classList.remove('hidden'); }
      else { img.classList.add('hidden'); }
    };
    setPrev('prev-set-logo', s.logo_url);
    setPrev('prev-set-hero', s.banner_hero_url || s.banner_musholla_url);
    setPrev('prev-set-darurat', s.banner_darurat_url || s.banner_pos_url);
    setPrev('prev-set-qris', s.qris_url);

    ASX.el('set-new-owner-pass').value = '';
    ASX.el('set-new-pengurus-pass').value = '';
    ASX.STATE.mediaResetFlags = { logo: false, hero: false, darurat: false, qris: false };
  }

  async function submitSettingsForm_(e) {
    e.preventDefault();
    const ASX = getCore();
    const btn = ASX.el('btn-save-settings');
    ASX.setBtnLoading(btn, true, 'Menyimpan...');

    try {
      const settingsObj = {
        warna_tema: ASX.normalizeHex(ASX.el('set-warna-tema').value),
        hero_animation: ASX.el('set-hero-anim').value,
        theme_mode_default: ASX.el('set-theme-default').value,
        running_text: ASX.el('set-running-text').value.trim(),
        running_text_active: ASX.el('set-running-text-active').checked ? 'true' : 'false',
        nama_aplikasi: ASX.el('set-nama-aplikasi').value.trim(),
        judul_wilayah: ASX.el('set-judul-wilayah').value.trim(),
        tagline: ASX.el('set-tagline').value.trim(),
        alamat_sekretariat: ASX.el('set-alamat').value.trim(),
        nominal_iuran_bulanan: ASX.el('set-nominal-iuran').value.trim() || '100000',
        daftar_blok: ASX.el('set-daftar-blok').value.trim().toUpperCase(),
        prefix_id_hunian: ASX.el('set-prefix-id').value.trim().toUpperCase(),
        wa_support: ASX.el('set-wa-support').value.trim() || '0851-1314-8357',
        jam_operasional: ASX.el('set-jam-operasional').value.trim(),
        info_rekening: ASX.el('set-info-rekening').value.trim(),
        no_ketua_rt: ASX.el('set-no-ketua').value.trim(),
        no_darurat: ASX.el('set-no-ketua').value.trim(),
        no_bendahara: ASX.el('set-no-bendahara').value.trim(),
        link_grup_wa: ASX.el('set-grup-wa').value.trim(),
        link_medsos_ig: ASX.el('set-medsos-ig').value.trim(),
        link_medsos_fb: ASX.el('set-medsos-fb').value.trim(),
        link_medsos_yt: ASX.el('set-medsos-yt').value.trim(),
        lokasi_maps_url: ASX.el('set-maps-url').value.trim(),
        lokasi_maps_embed: ASX.el('set-maps-embed').value.trim()
      };

      for (let i = 1; i <= 6; i++) {
        settingsObj['darurat_' + i + '_label'] = (ASX.el('set-d' + i + '-label') ? ASX.el('set-d' + i + '-label').value.trim() : '');
        settingsObj['darurat_' + i + '_sub'] = (ASX.el('set-d' + i + '-sub') ? ASX.el('set-d' + i + '-sub').value.trim() : '');
        settingsObj['darurat_' + i + '_no'] = (ASX.el('set-d' + i + '-no') ? ASX.el('set-d' + i + '-no').value.trim() : '');
        settingsObj['darurat_' + i + '_tipe'] = (ASX.el('set-d' + i + '-tipe') ? ASX.el('set-d' + i + '-tipe').value : 'tel');
      }

      if (ASX.STATE.mediaResetFlags.logo) settingsObj.logo_url = '';
      if (ASX.STATE.mediaResetFlags.hero) { settingsObj.banner_hero_url = ''; settingsObj.banner_musholla_url = ''; }
      if (ASX.STATE.mediaResetFlags.darurat) { settingsObj.banner_darurat_url = ''; settingsObj.banner_pos_url = ''; }
      if (ASX.STATE.mediaResetFlags.qris) settingsObj.qris_url = '';

      const updated = await ASX.apiPost({
        action: 'saveSettings',
        settings: settingsObj,
        logoBase64: ASX.STATE.uploads.logoBase64 || '',
        bannerHeroBase64: ASX.STATE.uploads.bannerHeroBase64 || '',
        bannerDaruratBase64: ASX.STATE.uploads.bannerDaruratBase64 || '',
        qrisBase64: ASX.STATE.uploads.qrisBase64 || '',
        newOwnerPassword: ASX.el('set-new-owner-pass').value.trim(),
        newPengurusPassword: ASX.el('set-new-pengurus-pass').value.trim()
      });

      ASX.STATE.uploads.logoBase64 = '';
      ASX.STATE.uploads.bannerHeroBase64 = '';
      ASX.STATE.uploads.bannerDaruratBase64 = '';
      ASX.STATE.uploads.qrisBase64 = '';
      ['file-set-logo', 'file-set-hero', 'file-set-darurat', 'file-set-qris'].forEach(function(id) { if (ASX.el(id)) ASX.el(id).value = ''; });

      ASX.STATE.settings = Object.assign({}, ASX.DEFAULT_SETTINGS, updated);
      ASX.applyWhiteLabelSettings();
      populateSettingsForm_();
      ASX.renderQrCardCanvas('admin-qr-canvas');
      ASX.showToast('Pengaturan White-Label, Tema & Media berhasil disimpan!', 'success');
    } catch (err) {
      ASX.showToast(err.message, 'error');
    } finally {
      ASX.setBtnLoading(btn, false);
    }
  }

  /* ==========================================================================
   * 6. EVENT BINDING & HOOKS
   * ========================================================================== */
  function bindMediaUpload_(inputId, previewId, uploadKey, resetFlagKey, maxWidth) {
    const ASX = getCore();
    const inp = ASX.el(inputId);
    if (!inp) return;
    inp.addEventListener('change', async function() {
      const file = inp.files && inp.files[0];
      if (!file) { ASX.STATE.uploads[uploadKey] = ''; return; }
      try {
        const b64 = await ASX.compressImage(file, maxWidth, 0.82);
        ASX.STATE.uploads[uploadKey] = b64;
        if (resetFlagKey) ASX.STATE.mediaResetFlags[resetFlagKey] = false;
        const prev = ASX.el(previewId);
        if (prev) { prev.src = b64; prev.classList.remove('hidden'); }
        ASX.showToast('Gambar siap diunggah saat klik Simpan.', 'info');
      } catch (err) {
        ASX.showToast(err.message, 'error');
      }
    });
  }

  function bindAdminEvents_() {
    const ASX = getCore();
    if (!ASX) return;

    // Tab Switcher Admin
    document.querySelectorAll('.adm-tab').forEach(function(btn) {
      btn.addEventListener('click', function() { switchAdminTab(btn.getAttribute('data-admtab')); });
    });

    // Periode, Search & Pill Filter Warga Admin
    const admPer = ASX.el('adm-periode-input');
    if (admPer) {
      admPer.value = ASX.STATE.adminPeriode;
      admPer.addEventListener('change', function() {
        ASX.STATE.adminPeriode = admPer.value || ASX.getCurrentYm();
        loadAdminPanelData();
      });
    }
    if (ASX.el('adm-warga-search')) ASX.el('adm-warga-search').addEventListener('input', renderAdminWargaTable);
    function setAdmFilter(st) {
      ASX.STATE.adminWargaFilterStatus = (st === 'SEMUA' || ASX.STATE.adminWargaFilterStatus === st) ? 'SEMUA' : st;
      renderAdminWargaTable();
    }
    if (ASX.el('adm-pill-lunas')) ASX.el('adm-pill-lunas').addEventListener('click', function() { setAdmFilter('Lunas'); });
    if (ASX.el('adm-pill-belum')) ASX.el('adm-pill-belum').addEventListener('click', function() { setAdmFilter('Belum Lunas'); });
    if (ASX.el('adm-pill-reset')) ASX.el('adm-pill-reset').addEventListener('click', function() { setAdmFilter('SEMUA'); });

    // Auto-prefix ID Hunian saat ketik blok pada tambah warga baru
    const blokInp = ASX.el('crud-warga-blok');
    if (blokInp) {
      blokInp.addEventListener('input', function() {
        if (!ASX.el('crud-warga-original-id').value) {
          const pref = String(ASX.STATE.settings.prefix_id_hunian || 'WG-').toUpperCase();
          ASX.el('crud-warga-id').value = blokInp.value.trim() ? (pref + blokInp.value.trim().toUpperCase()) : '';
        }
      });
    }

    // Tombol Tambah & CSV
    if (ASX.el('btn-adm-add-warga')) ASX.el('btn-adm-add-warga').addEventListener('click', function() { openWargaModal_(''); });
    if (ASX.el('btn-adm-add-kas')) ASX.el('btn-adm-add-kas').addEventListener('click', function() { openKasModal_(''); });
    if (ASX.el('btn-adm-add-berita')) ASX.el('btn-adm-add-berita').addEventListener('click', function() { openBeritaModal_(''); });
    if (ASX.el('btn-adm-add-dir')) ASX.el('btn-adm-add-dir').addEventListener('click', function() { openDirektoriModal_(''); });

    if (ASX.el('btn-open-csv-modal')) {
      ASX.el('btn-open-csv-modal').addEventListener('click', function() {
        ADM_UI.csvParsedRows = [];
        ASX.el('csv-file-input').value = '';
        ASX.el('csv-preview-summary').classList.add('hidden');
        ASX.el('csv-preview-wrap').classList.add('hidden');
        ASX.el('btn-submit-csv-import').disabled = true;
        ASX.openModal('modal-csv-import');
      });
    }
    if (ASX.el('btn-download-csv-template')) ASX.el('btn-download-csv-template').addEventListener('click', downloadCsvTemplate_);
    if (ASX.el('csv-file-input')) ASX.el('csv-file-input').addEventListener('change', handleCsvFileSelected_);
    if (ASX.el('btn-submit-csv-import')) ASX.el('btn-submit-csv-import').addEventListener('click', submitCsvImport_);
    if (ASX.el('btn-export-csv')) ASX.el('btn-export-csv').addEventListener('click', exportWargaCsv_);

    // Submit Forms CRUD & PIN & Settings
    if (ASX.el('form-crud-warga')) ASX.el('form-crud-warga').addEventListener('submit', submitWargaCrud_);
    if (ASX.el('form-crud-kas')) ASX.el('form-crud-kas').addEventListener('submit', submitKasCrud_);
    if (ASX.el('form-crud-berita')) ASX.el('form-crud-berita').addEventListener('submit', submitBeritaCrud_);
    if (ASX.el('form-crud-direktori')) ASX.el('form-crud-direktori').addEventListener('submit', submitDirektoriCrud_);
    if (ASX.el('adm-panel-settings')) ASX.el('adm-panel-settings').addEventListener('submit', submitSettingsForm_);

    if (ASX.el('form-update-pin-warga')) {
      ASX.el('form-update-pin-warga').addEventListener('submit', async function(e) {
        e.preventDefault();
        const pin = ASX.el('adm-new-pin-warga').value.trim();
        const btn = ASX.el('btn-save-pin-warga');
        ASX.setBtnLoading(btn, true, 'Menyimpan...');
        try {
          const res = await ASX.apiPost({ action: 'updatePinWarga', newPin: pin });
          ASX.el('adm-new-pin-warga').value = '';
          ASX.showToast('PIN Warga diperbarui (versi v' + res.pinVersion + '). Sesi warga lama otomatis diminta PIN baru.', 'success');
        } catch (err) {
          ASX.showToast(err.message, 'error');
        } finally {
          ASX.setBtnLoading(btn, false);
        }
      });
    }

    // Swatch & Color Picker Live Preview
    document.querySelectorAll('.asx-swatch[data-theme-color]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        const hex = ASX.normalizeHex(btn.getAttribute('data-theme-color'));
        ASX.el('set-warna-tema').value = hex;
        ASX.setText('set-warna-tema-hex', hex);
        ASX.applyThemeColor(hex);
      });
    });
    const picker = ASX.el('set-warna-tema');
    if (picker) {
      picker.addEventListener('input', function() {
        const hex = ASX.normalizeHex(picker.value);
        ASX.setText('set-warna-tema-hex', hex);
        ASX.applyThemeColor(hex);
      });
    }

    // Kompres Upload Media (400px untuk Logo, 800px untuk Foto/Banner/QRIS)
    bindMediaUpload_('file-set-logo', 'prev-set-logo', 'logoBase64', 'logo', 400);
    bindMediaUpload_('file-set-hero', 'prev-set-hero', 'bannerHeroBase64', 'hero', 800);
    bindMediaUpload_('file-set-darurat', 'prev-set-darurat', 'bannerDaruratBase64', 'darurat', 800);
    bindMediaUpload_('file-set-qris', 'prev-set-qris', 'qrisBase64', 'qris', 800);
    bindMediaUpload_('crud-kas-bukti-input', 'crud-kas-bukti-preview', 'kasBuktiBase64', '', 800);
    bindMediaUpload_('crud-berita-foto-input', 'crud-berita-foto-preview', 'beritaFotoBase64', '', 800);

    document.querySelectorAll('[data-reset-media]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        const kind = btn.getAttribute('data-reset-media');
        ASX.STATE.mediaResetFlags[kind] = true;
        const map = { logo: ['logoBase64', 'prev-set-logo', 'file-set-logo'], hero: ['bannerHeroBase64', 'prev-set-hero', 'file-set-hero'], darurat: ['bannerDaruratBase64', 'prev-set-darurat', 'file-set-darurat'], qris: ['qrisBase64', 'prev-set-qris', 'file-set-qris'] };
        if (map[kind]) {
          ASX.STATE.uploads[map[kind][0]] = '';
          if (ASX.el(map[kind][1])) ASX.el(map[kind][1]).classList.add('hidden');
          if (ASX.el(map[kind][2])) ASX.el(map[kind][2]).value = '';
          ASX.showToast('Media ditandai untuk dihapus saat klik Simpan Pengaturan.', 'info');
        }
      });
    });

    // Delegasi Klik Aksi Tabel & Daftar Admin
    document.addEventListener('click', async function(e) {
      const tog = e.target.closest('[data-adm-toggle-iuran]');
      if (tog) { handleToggleIuran_(tog.getAttribute('data-adm-toggle-iuran')); return; }

      const rap = e.target.closest('[data-adm-rapel]');
      if (rap) {
        const uid = rap.getAttribute('data-adm-rapel');
        const u = (ASX.STATE.adminData.warga || []).find(function(w) { return w.ID_Hunian === uid; });
        if (window.ASX_IURAN) window.ASX_IURAN.openRapelModal(uid, u ? (u.ID_Hunian + ' — ' + u.NAMA) : uid);
        return;
      }

      const ew = e.target.closest('[data-adm-edit-warga]');
      if (ew) { openWargaModal_(ew.getAttribute('data-adm-edit-warga')); return; }

      const ek = e.target.closest('[data-adm-edit-kas]');
      if (ek) { openKasModal_(ek.getAttribute('data-adm-edit-kas')); return; }

      const eb = e.target.closest('[data-adm-edit-berita]');
      if (eb) { openBeritaModal_(eb.getAttribute('data-adm-edit-berita')); return; }

      const ed = e.target.closest('[data-adm-edit-dir]');
      if (ed) { openDirektoriModal_(ed.getAttribute('data-adm-edit-dir')); return; }

      const del = e.target.closest('[data-adm-del-entity]');
      if (del) {
        if (!ASX.isOwner()) return;
        const entity = del.getAttribute('data-adm-del-entity');
        const id = del.getAttribute('data-adm-del-id');
        const ok = await ASX.confirmDialog('Hapus Permanen?', 'Yakin ingin menghapus data ' + entity.toUpperCase() + ' (' + id + ') secara permanen?');
        if (!ok) return;
        try {
          await ASX.apiPost({ action: 'deleteEntity', entity: entity, id: id });
          ASX.showToast('Data ' + id + ' berhasil dihapus.', 'success');
          await ASX.refreshAllData();
        } catch (err) {
          ASX.showToast(err.message, 'error');
        }
        return;
      }

      const saveTkt = e.target.closest('[data-save-ticket]');
      if (saveTkt) {
        const action = saveTkt.getAttribute('data-save-ticket');
        const id = saveTkt.getAttribute('data-ticket-id');
        const kind = saveTkt.getAttribute('data-ticket-kind');
        const stEl = document.querySelector('[data-ticket-st="' + kind + ':' + id + '"]');
        const noteEl = document.querySelector('[data-ticket-note="' + kind + ':' + id + '"]');
        ASX.setBtnLoading(saveTkt, true, '...');
        try {
          await ASX.apiPost({ action: action, id: id, status: stEl ? stEl.value : '', catatan: noteEl ? noteEl.value.trim() : '' });
          ASX.showToast('Status ' + id + ' berhasil diperbarui.', 'success');
          await ASX.refreshAllData();
        } catch (err) {
          ASX.showToast(err.message, 'error');
        } finally {
          ASX.setBtnLoading(saveTkt, false, 'Simpan');
        }
      }
    });

    // Inline Auto-Save Keterangan (onblur & Ctrl+Enter / Cmd+Enter)
    document.addEventListener('blur', function(e) {
      if (e.target && e.target.matches('[data-adm-ket-id]')) {
        handleInlineKetSave_(e.target);
      }
    }, true);
    document.addEventListener('keydown', function(e) {
      if (e.target && e.target.matches('[data-adm-ket-id]') && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.target.blur();
      }
    });

    // Lifecycle Hooks
    ASX.on('onRefreshAll', function() { if (ASX.isAdmin()) return loadAdminPanelData(); });
    ASX.on('onViewChange', function(v) { if (v === 'admin' && ASX.isAdmin()) loadAdminPanelData(); });
    ASX.on('onRoleChange', function() { if (ASX.isAdmin() && ASX.STATE.currentView === 'admin') loadAdminPanelData(); });
  }

  window.ASX_ADMIN = {
    loadAdminPanelData: loadAdminPanelData,
    switchAdminTab: switchAdminTab,
    renderAdminWargaTable: renderAdminWargaTable
  };

  if (document.readyState === 'complete') {
    bindAdminEvents_();
  } else {
    document.addEventListener('DOMContentLoaded', bindAdminEvents_, { once: true });
  }
})();
