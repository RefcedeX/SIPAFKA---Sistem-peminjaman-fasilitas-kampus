/* Dashboard Admin: satu peran yang menyetujui pengajuan dan mengelola semuanya. */
(() => {
  'use strict';
  const C = window.Core, U = window.UI, { esc } = C;
  const user = C.auth.current();
  if (!C.auth.isAdmin(user)) { location.replace('login.html'); return; }
  const $ = sel => document.querySelector(sel);
  const view = $('#view');

  const PAGES = [
    { id: 'ringkasan', label: 'Ringkasan', icon: 'squares-four', render: overview },
    { id: 'pengajuan', label: 'Kelola Pengajuan', icon: 'clipboard-text', render: bookings },
    { id: 'fasilitas', label: 'Kelola Fasilitas', icon: 'buildings', render: facilities },
    { id: 'pengguna', label: 'Akun Admin', icon: 'users', render: users },
    { id: 'log', label: 'Log Aktivitas', icon: 'clock-counter-clockwise', render: logs },
    { id: 'profil', label: 'Profil', icon: 'user-circle', render: profile }
  ];

  const filter = { q: '', status: '' };
  let current = PAGES[0];

  const facilityName = b => C.facility(b.facilityId)?.name || 'Fasilitas dihapus';
  const shortDate = iso => C.formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric' });
  const stat = (icon, n, label) => `<div class="stat"><i class="ph-fill ph-${icon}"></i><div><strong>${n}</strong><span>${label}</span></div></div>`;
  const btn = (action, id, icon, label, cls = 'btn-ghost') => `<button type="button" class="btn btn-sm ${cls}" data-action="${action}" data-id="${esc(id)}" data-tip="${label}" aria-label="${label}"><i class="ph-bold ph-${icon}"></i></button>`;
  // Tombol "Selesaikan" diberi teks supaya terlihat. Untuk jadwal mendatang tampil redup dan menjelaskan alasannya.
  const finishBtn = b => {
    const early = b.date > C.today();
    const tip = early ? `Bisa diselesaikan mulai ${shortDate(b.date)}` : 'Barang/ruang sudah dikembalikan';
    return `<button type="button" class="btn btn-sm btn-primary" data-action="finish" data-id="${esc(b.id)}" data-tip="${tip}"${early ? ' aria-disabled="true"' : ''}><i class="ph-bold ph-flag-checkered"></i> Selesaikan</button>`;
  };
  const empty = text => `<div class="empty"><i class="ph ph-tray"></i><p>${text}</p></div>`;
  const table = (heads, rows) => `<div class="table-wrap"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(cells => `<tr>${cells.map((c, i) => `<td data-label="${heads[i]}"><div>${c}</div></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

  /* ---------- Ringkasan ---------- */
  function overview() {
    const list = C.db.bookings;
    const count = s => list.filter(b => b.status === s).length;
    const top = C.db.facilities.map(f => ({ name: f.name, n: list.filter(b => b.facilityId === f.id && ['disetujui', 'selesai'].includes(b.status)).length }))
      .filter(x => x.n).sort((a, b) => b.n - a.n).slice(0, 5);
    const upcoming = list.filter(b => b.status === 'disetujui' && b.date >= C.today()).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 5);
    const loans = C.activeLoans();
    view.innerHTML = `<p class="hint"><i class="ph-fill ph-hand-waving"></i> Halo, <strong>${esc(user.name)}</strong>. Ada ${count('menunggu')} pengajuan menunggu keputusan.</p>
      <div class="stats">${stat('clipboard-text', list.length, 'Total pengajuan')}${stat('hourglass-medium', count('menunggu'), 'Menunggu')}${stat('check-circle', count('disetujui'), 'Disetujui')}${stat('flag-checkered', count('selesai'), 'Selesai')}</div>
      ${loans.length ? `<section class="card loans"><h3>Sedang dipinjam, belum diselesaikan</h3><ul class="list">${loans.map(b => `<li><div><strong>${esc(facilityName(b))}${b.qty > 1 ? ` (${b.qty} unit)` : ''}</strong><span>${esc(b.name)} · ${shortDate(b.date)}, ${b.start}–${b.end}${b.date < C.today() ? ' · <b class="late">lewat jadwal</b>' : ''}</span></div>${finishBtn(b)}</li>`).join('')}</ul></section>` : ''}
      <div class="two">
        <section class="card"><h3>Jadwal mendatang</h3>${upcoming.length ? `<ul class="list">${upcoming.map(b => `<li><strong>${esc(facilityName(b))}</strong><span>${shortDate(b.date)}, ${b.start}–${b.end}</span></li>`).join('')}</ul>` : empty('Belum ada jadwal yang disetujui.')}</section>
        <section class="card"><h3>Paling sering dipinjam</h3>${top.length ? top.map(x => `<div class="bar"><span>${esc(x.name)} <b>${x.n}</b></span><div><i style="width:${x.n / top[0].n * 100}%"></i></div></div>`).join('') : empty('Data akan muncul setelah ada peminjaman disetujui.')}</section>
      </div>
      <div class="actions"><a class="btn btn-primary" href="index.html#formulir"><i class="ph-bold ph-plus"></i> Input peminjaman</a></div>`;
  }

  /* ---------- Pengajuan ---------- */
  function bookingRows() {
    const q = filter.q.toLowerCase();
    return C.db.bookings
      .filter(b => (!filter.status || b.status === filter.status) && `${b.id} ${b.name} ${b.nim} ${facilityName(b)}`.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  function drawBookings() {
    const rows = bookingRows();
    $('#bookingTable').innerHTML = rows.length ? table(['Nomor', 'Peminjam', 'Fasilitas', 'Jadwal', 'Status', 'Aksi'], rows.map(b => {
      const actions = [btn('detail', b.id, 'eye', 'Lihat detail')];
      if (b.status === 'menunggu') actions.push(btn('approve', b.id, 'check', 'Setujui', 'btn-primary'), btn('reject', b.id, 'x', 'Tolak', 'btn-danger'));
      if (b.status === 'disetujui') actions.push(finishBtn(b));
      if (['menunggu', 'disetujui'].includes(b.status)) actions.push(btn('cancel', b.id, 'prohibit', 'Batalkan'));
      if (['disetujui', 'selesai'].includes(b.status)) actions.push(btn('print', b.id, 'printer', 'Cetak bukti'));
      return [`<code>${esc(b.id)}</code>`, `${esc(b.name)}<br><small>${esc(b.nim)}</small>`, esc(facilityName(b)), `${shortDate(b.date)}<br><small>${b.start}–${b.end}</small>`, U.statusBadge(b.status), `<div class="row-actions">${actions.join('')}</div>`];
    })) : empty(filter.q || filter.status ? 'Tidak ada data yang cocok. Ubah kata kunci atau filter.' : 'Belum ada pengajuan.');
  }

  function bookings() {
    const statuses = ['menunggu', 'disetujui', 'ditolak', 'dibatalkan', 'selesai'];
    view.innerHTML = `<div class="toolbar">
        <label class="search"><i class="ph ph-magnifying-glass"></i><input type="search" id="q" value="${esc(filter.q)}" placeholder="Cari nomor, nama, atau fasilitas…" aria-label="Cari pengajuan"></label>
        <select id="status" aria-label="Saring status"><option value="">Semua status</option>${statuses.map(s => `<option value="${s}" ${s === filter.status ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select>
        <button type="button" class="btn btn-ghost" data-action="export"><i class="ph ph-download-simple"></i> Ekspor CSV</button>
      </div><div id="bookingTable"></div>`;
    $('#q').addEventListener('input', e => { filter.q = e.target.value; drawBookings(); });
    $('#status').addEventListener('change', e => { filter.status = e.target.value; drawBookings(); });
    drawBookings();
  }

  const detailList = b => `<dl><dt>Nomor</dt><dd>${esc(b.id)}</dd><dt>Nama</dt><dd>${esc(b.name)}</dd><dt>NIM</dt><dd>${esc(b.nim)}</dd><dt>Fasilitas</dt><dd>${esc(facilityName(b))}</dd>
    <dt>Tanggal</dt><dd>${C.formatDate(b.date)}</dd><dt>Waktu</dt><dd>${b.start}–${b.end}</dd>${b.participants ? `<dt>Peserta</dt><dd>${b.participants} orang</dd>` : `<dt>Jumlah</dt><dd>${b.qty} unit</dd>`}
    <dt>Keperluan</dt><dd>${esc(b.purpose)}</dd>${b.note ? `<dt>Catatan</dt><dd>${esc(b.note)}</dd>` : ''}</dl>`;

  // Kalimat tambahan supaya Admin tahu status fasilitas sesudah aksinya.
  function facilityNote(id, status) {
    const b = C.db.bookings.find(x => x.id === id), f = b && C.facility(b.facilityId);
    if (!f) return '';
    if (f.maintenance) return ` ${f.name} tetap berstatus Perawatan.`;
    const left = f.units - C.unitsOut(f.id);
    if (status === 'disetujui' && b.date > C.today()) return ` Status "Dipakai hari ini" baru berlaku pada ${shortDate(b.date)}.`;
    if (left <= 0) return ` ${f.name} berstatus Dipakai hari ini.`;
    return f.type === 'alat' ? ` ${f.name}: ${left} dari ${f.units} unit tersedia.` : ` ${f.name} berstatus Tersedia.`;
  }

  async function changeStatus(id, status, message, note = '') {
    const result = C.setStatus(id, status, user, note);
    if (!result.ok) U.toast(result.message, { type: 'error' });
    else {
      // Pembatalan dan penyelesaian bisa diurungkan (prinsip kendali dan kebebasan pengguna).
      const action = ['dibatalkan', 'selesai'].includes(status) ? { label: 'Urungkan', run: () => { if (!C.restoreStatus(id, result.previous, user)) U.toast('Tidak bisa diurungkan, jadwalnya sudah diisi pengajuan lain.', { type: 'error' }); render(); } } : undefined;
      U.toast(status === 'disetujui' || status === 'selesai' ? message + facilityNote(id, status) : message, { action });
    }
    render();
  }

  function exportCsv() {
    // Sel yang diawali = + - @ diberi tanda petik agar tidak dijalankan sebagai rumus di Excel.
    const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
    const rows = [['Nomor', 'Nama', 'NIM', 'Fasilitas', 'Tanggal', 'Mulai', 'Selesai', 'Status', 'Keperluan'],
      ...bookingRows().map(b => [b.id, b.name, b.nim, facilityName(b), b.date, b.start, b.end, b.status, b.purpose])];
    const url = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: `peminjaman-${C.today()}.csv` }).click();
    URL.revokeObjectURL(url);
    U.toast(`${rows.length - 1} data diekspor ke CSV.`);
  }

  /* ---------- Fasilitas ---------- */
  function facilities() {
    view.innerHTML = `<div class="actions end"><button type="button" class="btn btn-primary" data-action="facility-add"><i class="ph-bold ph-plus"></i> Tambah fasilitas</button></div>
      ${table(['Nama', 'Kategori', 'Daya tampung', 'Status', 'Aksi'], C.db.facilities.map(f => [
        `<strong>${esc(f.name)}</strong><br><small>${esc(f.location)}</small>`, esc(f.category), f.type === 'alat' ? `${f.units} unit` : `${f.capacity} orang`, U.statusBadge(C.availability(f).key) + (f.type === 'alat' && C.unitsOut(f.id) ? `<br><small>${Math.min(C.unitsOut(f.id), f.units)} dari ${f.units} unit dipinjam</small>` : ''),
        `<div class="row-actions">${btn('maintenance', f.id, f.maintenance ? 'check' : 'wrench', f.maintenance ? 'Aktifkan kembali' : 'Tandai perawatan')}${btn('facility-edit', f.id, 'pencil-simple', 'Ubah')}${btn('facility-delete', f.id, 'trash', 'Hapus', 'btn-danger')}</div>`
      ]))}`;
  }

  const input = (name, label, value = '', attrs = '') => `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" ${attrs}><small class="error"></small></label>`;
  const select = (name, label, options, value) => `<label class="field"><span>${label}</span><select name="${name}">${options.map(([v, t]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${t}</option>`).join('')}</select><small class="error"></small></label>`;

  // Dialog formulir: onSave mengembalikan { namaKolom: pesan } bila ada galat.
  function formDialog(title, body, onSave) {
    const dialog = U.modal(`<h3>${title}</h3><form novalidate>${body}<div class="actions"><button type="button" class="btn btn-ghost" data-close>Batal</button><button class="btn btn-primary">Simpan</button></div></form>`);
    dialog.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      const values = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]));
      const errors = onSave(values) || {};
      [...e.target.elements].filter(el => el.name).forEach(el => {
        el.closest('.field').querySelector('.error').textContent = errors[el.name] || '';
        el.setAttribute('aria-invalid', Boolean(errors[el.name]));
      });
      if (!Object.keys(errors).length) { dialog.close(); render(); U.toast('Data tersimpan.'); }
    });
  }

  function facilityForm(f) {
    formDialog(f ? 'Ubah fasilitas' : 'Tambah fasilitas',
      input('name', 'Nama', f?.name, 'maxlength="60"') +
      select('category', 'Kategori', ['Ruangan', 'Laboratorium', 'Peralatan', 'Olahraga'].map(c => [c, c]), f?.category) +
      select('type', 'Jenis batasan', [['ruang', 'Ruang (kapasitas orang)'], ['alat', 'Alat (jumlah unit)']], f?.type) +
      input('amount', 'Kapasitas orang atau jumlah unit', f ? (f.type === 'alat' ? f.units : f.capacity) : '', 'type="number" min="1"') +
      input('location', 'Lokasi', f?.location, 'maxlength="60"') +
      input('desc', 'Deskripsi', f?.desc, 'maxlength="160"') +
      input('image', 'Path gambar (opsional)', f?.image, 'placeholder="assets/img/fasilitas/nama.jpg"'),
      v => {
        const errors = {}, amount = Number(v.amount);
        if (v.name.length < 3) errors.name = 'Nama minimal 3 karakter.';
        if (!Number.isInteger(amount) || amount < 1) errors.amount = 'Isi angka bulat minimal 1.';
        if (!v.location) errors.location = 'Lokasi wajib diisi.';
        if (v.desc.length < 10) errors.desc = 'Deskripsi minimal 10 karakter.';
        if (Object.keys(errors).length) return errors;
        C.reload();
        const item = { name: v.name, category: v.category, type: v.type, location: v.location, desc: v.desc, image: v.image, capacity: v.type === 'ruang' ? amount : 0, units: v.type === 'alat' ? amount : 1 };
        const target = f && C.facility(f.id);
        if (target) Object.assign(target, item); else C.db.facilities.push({ id: `f${Date.now()}`, maintenance: false, ...item });
        C.log(user, `${f ? 'Mengubah' : 'Menambah'} fasilitas ${v.name}`);
        C.save();
      });
  }

  /* ---------- Akun Admin ---------- */
  function users() {
    view.innerHTML = `<div class="actions end"><button type="button" class="btn btn-primary" data-action="user-add"><i class="ph-bold ph-user-plus"></i> Tambah admin</button></div>
      ${table(['Nama', 'Nama pengguna', 'Nomor induk', 'Aksi'], C.db.users.map(u => [
        esc(u.name), esc(u.username), esc(u.idNumber),
        `<div class="row-actions">${btn('user-edit', u.id, 'pencil-simple', 'Ubah')}${u.id === user.id ? '' : btn('user-delete', u.id, 'trash', 'Hapus', 'btn-danger')}</div>`
      ]))}`;
  }

  function userForm(target) {
    formDialog(target ? 'Ubah akun admin' : 'Tambah akun admin',
      input('name', 'Nama lengkap', target?.name, 'maxlength="60"') +
      input('username', 'Nama pengguna', target?.username, 'maxlength="20" autocomplete="off"') +
      input('idNumber', 'Nomor induk pegawai', target?.idNumber, 'inputmode="numeric" maxlength="18"') +
      input('password', target ? 'Kata sandi baru (kosongkan bila tetap)' : 'Kata sandi', '', 'type="password" autocomplete="new-password"'),
      v => {
        C.reload();
        const errors = {}, username = v.username.toLowerCase();
        if (v.name.length < 3) errors.name = 'Nama minimal 3 karakter.';
        if (!/^[a-z0-9._]{3,20}$/.test(username)) errors.username = '3–20 karakter: huruf kecil, angka, titik, atau garis bawah.';
        else if (C.db.users.some(u => u.username === username && u.id !== target?.id)) errors.username = 'Nama pengguna sudah dipakai.';
        if (!/^\d{8,18}$/.test(v.idNumber)) errors.idNumber = 'Isi 8–18 digit angka.';
        if ((!target || v.password) && v.password.length < 6) errors.password = 'Kata sandi minimal 6 karakter.';
        if (Object.keys(errors).length) return errors;
        const item = { name: v.name, username, idNumber: v.idNumber, role: 'admin' };
        if (v.password) item.password = v.password;
        const existing = target && C.db.users.find(u => u.id === target.id);
        if (existing) Object.assign(existing, item); else C.db.users.push({ id: `u${Date.now()}`, ...item });
        C.log(user, `${target ? 'Mengubah' : 'Menambah'} akun admin ${username}`);
        C.save();
      });
  }

  async function remove(kind, id) {
    const list = kind === 'user' ? 'users' : 'facilities';
    const item = C.db[list].find(x => x.id === id);
    if (!item || (kind === 'user' && id === user.id)) return;
    const active = kind === 'facility' ? C.db.bookings.filter(b => b.facilityId === id && (b.status === 'disetujui' || (b.status === 'menunggu' && b.date >= C.today()))).length : 0;
    if (active) return U.toast(`${item.name} masih punya ${active} pengajuan aktif. Selesaikan atau batalkan dulu.`, { type: 'error' });
    if (await U.confirm({ title: `Hapus ${item.name}?`, message: 'Data akan dihapus. Anda masih bisa mengurungkannya beberapa detik setelah ini.', ok: 'Hapus', danger: true }) === null) return;
    C.reload();
    const index = C.db[list].findIndex(x => x.id === id);
    const [removed] = C.db[list].splice(index, 1);
    C.log(user, `Menghapus ${removed.name}`);
    C.save();
    render();
    U.toast(`${removed.name} dihapus.`, { action: { label: 'Urungkan', run: () => { C.reload(); C.db[list].splice(index, 0, removed); C.log(user, `Mengembalikan ${removed.name}`); C.save(); render(); } } });
  }

  /* ---------- Log dan profil ---------- */
  function logs() {
    view.innerHTML = `<div class="actions end"><button type="button" class="btn btn-danger" data-action="reset"><i class="ph ph-arrow-counter-clockwise"></i> Pulihkan data awal</button></div>
      ${C.db.logs.length ? table(['Waktu', 'Pelaku', 'Aktivitas'], C.db.logs.map(l => [new Date(l.at).toLocaleString('id-ID'), esc(l.actor), esc(l.text)])) : empty('Belum ada aktivitas.')}`;
  }

  function profile() {
    view.innerHTML = `<section class="card profile"><i class="ph-fill ph-user-circle"></i><h3>${esc(user.name)}</h3>
      <dl class="info"><dt>Peran</dt><dd>${C.ROLE_LABEL[user.role]}</dd><dt>Nama pengguna</dt><dd>${esc(user.username)}</dd><dt>Nomor induk</dt><dd>${esc(user.idNumber)}</dd></dl>
      <div class="actions"><button type="button" class="btn btn-ghost" data-action="password"><i class="ph ph-key"></i> Ganti kata sandi</button></div></section>`;
  }

  function passwordForm() {
    formDialog('Ganti kata sandi',
      input('old', 'Kata sandi lama', '', 'type="password" autocomplete="current-password"') +
      input('next', 'Kata sandi baru', '', 'type="password" autocomplete="new-password"') +
      input('again', 'Ulangi kata sandi baru', '', 'type="password" autocomplete="new-password"'),
      v => {
        C.reload();
        const me = C.db.users.find(u => u.id === user.id);
        if (v.old !== me.password) return { old: 'Kata sandi lama salah.' };
        if (v.next.length < 6) return { next: 'Minimal 6 karakter.' };
        if (v.next !== v.again) return { again: 'Ulangan tidak sama dengan kata sandi baru.' };
        me.password = v.next;
        C.log(user, 'Mengganti kata sandi');
        C.save();
      });
  }

  /* ---------- Aksi ---------- */
  view.addEventListener('click', async e => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const { action, id } = el.dataset;
    const b = C.db.bookings.find(x => x.id === id);
    if (action === 'detail') U.modal(`<h3>Detail pengajuan</h3>${U.statusBadge(b.status)}<div class="detail">${detailList(b)}</div>`);
    if (action === 'approve' && await U.confirm({ title: 'Setujui pengajuan?', message: `${facilityName(b)}, ${shortDate(b.date)}, ${b.start}–${b.end}.`, ok: 'Setujui' }) !== null) changeStatus(id, 'disetujui', 'Pengajuan disetujui.');
    if (action === 'reject') {
      const note = await U.confirm({ title: 'Tolak pengajuan?', message: 'Alasan akan terlihat oleh peminjam.', ok: 'Tolak', danger: true, noteLabel: 'Alasan penolakan', noteRequired: true });
      if (note !== null) changeStatus(id, 'ditolak', 'Pengajuan ditolak.', note);
    }
    if (action === 'finish') {
      if (el.getAttribute('aria-disabled') === 'true') U.toast(`Belum bisa diselesaikan, jadwalnya ${shortDate(b.date)}. Kalau tidak jadi dipakai, pilih Batalkan.`, { type: 'info' });
      else changeStatus(id, 'selesai', 'Peminjaman selesai.');
    }
    if (action === 'cancel' && await U.confirm({ title: 'Batalkan pengajuan?', message: `${facilityName(b)}, ${shortDate(b.date)}.`, ok: 'Ya, batalkan', danger: true }) !== null) changeStatus(id, 'dibatalkan', 'Pengajuan dibatalkan.');
    if (action === 'print') {
      $('#printArea').innerHTML = `<h2>Bukti Peminjaman ${esc(window.APP_CONFIG.name)}</h2><p>Status: <strong>${b.status.toUpperCase()}</strong></p>${detailList(b)}<p class="sign">Petugas Sarana dan Prasarana<br><br><br><br>(..............................)</p>`;
      window.print();
    }
    if (action === 'export') exportCsv();
    if (action === 'maintenance') {
      C.reload();
      const f = C.facility(id);
      f.maintenance = !f.maintenance;
      C.log(user, `${f.name}: ${f.maintenance ? 'masuk perawatan' : 'aktif kembali'}`);
      C.save();
      render();
      U.toast(f.maintenance ? `${f.name} ditandai perawatan. Cek pengajuan yang sudah disetujui.` : `${f.name} aktif kembali.`);
    }
    if (action === 'facility-add') facilityForm();
    if (action === 'facility-edit') facilityForm(C.facility(id));
    if (action === 'facility-delete') remove('facility', id);
    if (action === 'user-add') userForm();
    if (action === 'user-edit') userForm(C.db.users.find(u => u.id === id));
    if (action === 'user-delete') remove('user', id);
    if (action === 'reset' && await U.confirm({ title: 'Reset semua data?', message: 'Semua pengajuan, akun tambahan, dan perubahan fasilitas akan hilang permanen.', ok: 'Reset', danger: true }) !== null) {
      C.reset(); render(); U.toast('Data awal berhasil dipulihkan.');
    }
    if (action === 'password') passwordForm();
  });

  /* ---------- Navigasi ---------- */
  const sidebar = $('#sidebar'), menuBtn = $('.menu-btn');
  const toggleMenu = open => { sidebar.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', open); };
  menuBtn.addEventListener('click', () => toggleMenu(!sidebar.classList.contains('open')));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleMenu(false); });
  view.addEventListener('pointerdown', () => toggleMenu(false));
  $('#logout').addEventListener('click', async () => {
    if (await U.confirm({ title: 'Keluar dari akun?', message: 'Anda perlu masuk lagi untuk membuka dashboard.', ok: 'Keluar' }) === null) return;
    C.auth.logout();
    location.replace('index.html');
  });

  function render() {
    current = PAGES.find(p => p.id === location.hash.slice(1)) || PAGES[0];
    $('#viewTitle').textContent = current.label;
    document.title = `${current.label} | ${window.APP_CONFIG.name}`;
    const pending = C.db.bookings.filter(b => b.status === 'menunggu').length;
    $('#menu').innerHTML = PAGES.map(p => `<a href="#${p.id}" ${p === current ? 'aria-current="page"' : ''}><i class="ph${p === current ? '-fill' : ''} ph-${p.icon}"></i>${p.label}${p.id === 'pengajuan' && pending ? `<b>${pending}</b>` : ''}</a>`).join('');
    current.render();
  }

  $('#userChip').innerHTML = `<i class="ph-fill ph-user-circle"></i><span>${esc(user.name)}<small>${C.ROLE_LABEL[user.role]}</small></span>`;
  window.addEventListener('hashchange', () => { toggleMenu(false); render(); window.scrollTo(0, 0); view.focus({ preventScroll: true }); });
  window.addEventListener('storage', e => { if (e.key === 'sipafka:db:v1') { C.reload(); render(); } });
  // Halaman yang dipulihkan lewat tombol Back (bfcache) harus membaca data terbaru.
  window.addEventListener('pageshow', e => { if (e.persisted) { C.reload(); render(); } });
  render();
})();
