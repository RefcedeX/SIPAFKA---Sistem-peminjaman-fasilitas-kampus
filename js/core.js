/* Logika inti: tanggal, penyimpanan, autentikasi, dan aturan peminjaman. Tidak menyentuh tampilan. */
(() => {
  'use strict';
  const DB_KEY = 'sipafka:db:v1';
  const SESSION_KEY = 'sipafka:session';
  const LEGACY_DB_KEY = 'sipinjam:db:v1';
  const LEGACY_SESSION_KEY = 'sipinjam:session';
  const { openTime, closeTime, limits } = window.APP_CONFIG;

  /* ---------- Tanggal (pakai waktu LOKAL, bukan toISOString yang berbasis UTC) ---------- */
  const pad = n => String(n).padStart(2, '0');
  const toISODate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => toISODate(new Date());
  const addDays = (iso, n) => { const d = parseDate(iso); d.setDate(d.getDate() + n); return toISODate(d); };
  const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const toMinutes = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const formatDate = (iso, opts = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) =>
    new Intl.DateTimeFormat('id-ID', opts).format(parseDate(iso));

  /* Semua teks dari pengguna WAJIB lewat esc() sebelum masuk innerHTML (mencegah XSS). */
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Penyimpanan ---------- */
  const memory = {};
  const read = (store, key) => { try { return JSON.parse(window[store].getItem(key)); } catch { return memory[key] ?? null; } };
  const write = (store, key, value) => { memory[key] = value; try { window[store].setItem(key, JSON.stringify(value)); } catch { /* mode privat: tetap jalan di memori */ } };

  function seed() {
    const t = today();
    const sample = (n, facilityId, userId, name, nim, offset, start, end, status, purpose, extra = {}) => ({
      id: `PJM-DEMO-${pad(n)}`, facilityId, userId, name, nim, date: addDays(t, offset), start, end,
      qty: 1, participants: 0, purpose, status, note: '', createdAt: Date.now() - n * 3600000, ...extra
    });
    return {
      users: structuredClone(window.SEED.users),
      facilities: structuredClone(window.SEED.facilities),
      bookings: [
        sample(1, 'aula', null, 'Budi Santoso, M.Kom.', '0412098801', 0, '08:00', '16:00', 'disetujui', 'Seminar nasional teknologi informasi', { participants: 200 }),
        sample(2, 'labkom', null, 'Andi Pratama', '231011700001', 2, '09:00', '12:00', 'menunggu', 'Pelatihan dasar pemrograman web untuk himpunan', { participants: 30 }),
        sample(3, 'proyektor', null, 'Andi Pratama', '231011700001', 3, '13:00', '15:00', 'disetujui', 'Presentasi tugas kelompok mata kuliah', { qty: 2 }),
        sample(4, 'futsal', null, 'Rina Wulandari', '231011700045', 1, '16:00', '18:00', 'menunggu', 'Latihan rutin UKM futsal', { participants: 14 })
      ],
      logs: []
    };
  }

  let db = read('localStorage', DB_KEY);
  // Migrasi otomatis dari kunci versi lama agar data pengguna yang sudah tersimpan tetap terbaca.
  if (!db) {
    db = read('localStorage', LEGACY_DB_KEY);
    if (db) write('localStorage', DB_KEY, db);
  }
  if (!db || !Array.isArray(db.users)) { db = seed(); write('localStorage', DB_KEY, db); }
  // Data lama di browser masih berisi akun master/staff/dosen/mahasiswa: sisakan akun Admin saja.
  // Fasilitas, pengajuan, dan log tidak disentuh.
  function keepAdminOnly() {
    if (db.users.length && db.users.every(u => u.role === 'admin')) return;
    const admins = db.users.filter(u => u.role === 'admin');
    db.users = admins.length ? admins : structuredClone(window.SEED.users);
    write('localStorage', DB_KEY, db);
  }
  keepAdminOnly();
  const save = () => write('localStorage', DB_KEY, db);
  const reload = () => { db = read('localStorage', DB_KEY) || db; keepAdminOnly(); };
  const reset = () => { db = seed(); save(); };
  const log = (actor, text) => { db.logs.unshift({ at: Date.now(), actor: actor?.name || 'Tamu', text }); db.logs.length = Math.min(db.logs.length, 100); };

  /* ---------- Autentikasi (DEMO: sisi klien saja, bukan pengaman sungguhan) ---------- */
  const ROLE_LABEL = { admin: 'Admin' };
  const auth = {
    current() {
      let sessionId = read('sessionStorage', SESSION_KEY);
      if (sessionId === null) {
        sessionId = read('sessionStorage', LEGACY_SESSION_KEY);
        if (sessionId !== null) write('sessionStorage', SESSION_KEY, sessionId);
      }
      return db.users.find(u => u.id === sessionId) || null;
    },
    login(username, password) {
      const user = db.users.find(u => u.username === username.trim().toLowerCase() && u.password === password);
      if (user) write('sessionStorage', SESSION_KEY, user.id);
      return user || null;
    },
    logout() { write('sessionStorage', SESSION_KEY, null); write('sessionStorage', LEGACY_SESSION_KEY, null); },
    isAdmin: user => user?.role === 'admin'
  };

  /* ---------- Ketersediaan ---------- */
  const facility = id => db.facilities.find(f => f.id === id);
  const overlaps = (a, b) => a.start < b.end && b.start < a.end;

  // Jumlah unit terpakai PALING BANYAK pada rentang waktu tersebut (hanya yang sudah disetujui).
  function peakUsage(facilityId, date, start, end, excludeId) {
    const list = db.bookings.filter(b => b.facilityId === facilityId && b.date === date && b.status === 'disetujui' && b.id !== excludeId && overlaps(b, { start, end }));
    const points = [start, ...list.map(b => b.start).filter(t => t > start)];
    return Math.max(...points.map(p => list.filter(b => b.start <= p && p < b.end).reduce((sum, b) => sum + b.qty, 0)));
  }

  // Peminjaman yang masih "di luar": sudah disetujui, jadwalnya hari ini atau sudah lewat,
  // dan belum ditandai selesai oleh Admin. Jadwal besok dan seterusnya belum dihitung.
  const activeLoans = facilityId => db.bookings
    .filter(b => b.status === 'disetujui' && b.date <= today() && (!facilityId || b.facilityId === facilityId))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const unitsOut = facilityId => activeLoans(facilityId).reduce((sum, b) => sum + b.qty, 0);

  // Status kartu fasilitas. Bentrok jadwal per jam tetap diurus peakUsage().
  function availability(f) {
    if (f.maintenance) return { key: 'perawatan', label: 'Perawatan' };
    const full = unitsOut(f.id) >= f.units;
    return full ? { key: 'dipakai', label: 'Dipakai hari ini' } : { key: 'tersedia', label: 'Tersedia' };
  }

  const scheduleOn = (facilityId, date) => db.bookings
    .filter(b => b.facilityId === facilityId && b.date === date && b.status === 'disetujui')
    .sort((a, b) => a.start.localeCompare(b.start));

  /* ---------- Validasi ---------- */
  function validate(data, mode = 'peminjam') {
    const e = {};
    const limit = limits[mode];
    const name = data.name.trim(), nim = data.nim.trim(), purpose = data.purpose.trim();
    const f = facility(data.facilityId);

    if (!name) e.name = 'Nama peminjam wajib diisi.';
    else if (name.length < 3 || !/^[\p{L} .,'’-]+$/u.test(name)) e.name = 'Nama minimal 3 huruf dan tidak boleh berisi angka atau simbol.';

    if (!nim) e.nim = 'NIM wajib diisi.';
    else if (!/^\d+$/.test(nim)) e.nim = 'NIM hanya boleh angka, tanpa spasi atau huruf.';
    else if (nim.length < 8 || nim.length > 15) e.nim = `NIM harus 8 sampai 15 digit. Sekarang ${nim.length} digit.`;

    if (!f) e.facilityId = 'Pilih fasilitas yang ingin dipinjam.';
    else if (f.maintenance) e.facilityId = `${f.name} sedang dalam perawatan. Pilih fasilitas lain.`;

    const last = addDays(today(), limit.maxDays);
    if (!data.date) e.date = 'Tanggal peminjaman wajib diisi.';
    else if (data.date < today()) e.date = 'Tanggal sudah lewat. Pilih hari ini atau setelahnya.';
    else if (data.date > last) e.date = `Paling jauh ${limit.maxDays} hari ke depan (${formatDate(last, { day: 'numeric', month: 'long', year: 'numeric' })}).`;

    if (!data.start) e.start = 'Jam mulai wajib dipilih.';
    else if (data.start < openTime || data.start >= closeTime) e.start = `Jam operasional ${openTime}–${closeTime}.`;
    else if (data.date === today() && data.start <= nowTime()) e.start = 'Jam mulai sudah lewat. Pilih jam setelah sekarang.';

    if (!data.end) e.end = 'Jam selesai wajib dipilih.';
    else if (data.end > closeTime) e.end = `Jam operasional berakhir ${closeTime}.`;
    else if (data.start && data.end <= data.start) e.end = 'Jam selesai harus setelah jam mulai.';
    else if (data.start && toMinutes(data.end) - toMinutes(data.start) > limit.maxHours * 60) e.end = `Durasi maksimal ${limit.maxHours} jam.`;

    if (!f && data.amount === '') e.amount = 'Jumlah wajib diisi.';
    if (f) {
      const isTool = f.type === 'alat';
      const amount = Number(data.amount);
      const max = isTool ? Math.min(f.units, limit.maxQty) : f.capacity;
      const what = isTool ? 'Jumlah unit' : 'Jumlah peserta';
      if (data.amount === '') e.amount = `${what} wajib diisi.`;
      else if (!Number.isInteger(amount) || amount < 1 || amount > max) e.amount = `${what} harus 1 sampai ${max}.`;
    }

    if (!purpose) e.purpose = 'Keperluan wajib diisi.';
    else if (purpose.length < 10) e.purpose = `Jelaskan keperluan minimal 10 karakter (kurang ${10 - purpose.length}).`;
    else if (purpose.length > 200) e.purpose = 'Keperluan maksimal 200 karakter.';

    if (f && !e.facilityId && !e.date && !e.start && !e.end && !e.amount) {
      const free = f.units - peakUsage(f.id, data.date, data.start, data.end);
      const need = f.type === 'alat' ? Number(data.amount) : 1;
      if (need > free) {
        const busy = scheduleOn(f.id, data.date).map(b => `${b.start}–${b.end}`).join(', ');
        e.start = free > 0 ? `Hanya tersisa ${free} unit pada jam tersebut.` : `Jadwal bentrok. Sudah dipakai pukul ${busy}.`;
      }
      const duplicate = db.bookings.some(b => b.nim === nim && b.facilityId === f.id && b.date === data.date && ['menunggu', 'disetujui'].includes(b.status) && overlaps(b, data));
      if (duplicate) e.date = 'NIM ini sudah mengajukan fasilitas tersebut pada waktu yang sama.';
    }
    return e;
  }

  /* ---------- Aksi pengajuan ---------- */
  function createBooking(data, user) {
    reload();
    const errors = validate(data, auth.isAdmin(user) ? 'admin' : 'peminjam');
    if (Object.keys(errors).length) return { errors };
    const f = facility(data.facilityId);
    const booking = {
      id: `PJM-${data.date.replaceAll('-', '')}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
      facilityId: f.id, userId: null, name: data.name.trim(), nim: data.nim.trim(),
      date: data.date, start: data.start, end: data.end,
      qty: f.type === 'alat' ? Number(data.amount) : 1,
      participants: f.type === 'ruang' ? Number(data.amount) : 0,
      purpose: data.purpose.trim(), status: 'menunggu', note: '', createdAt: Date.now()
    };
    db.bookings.unshift(booking);
    log(user, `Mengajukan ${f.name} (${booking.id})`);
    save();
    return { booking };
  }

  const TRANSITIONS = { menunggu: ['disetujui', 'ditolak', 'dibatalkan'], disetujui: ['selesai', 'dibatalkan'] };

  function setStatus(id, status, actor, note = '') {
    reload();
    const b = db.bookings.find(x => x.id === id);
    if (!b || !TRANSITIONS[b.status]?.includes(status)) return { ok: false, message: 'Status pengajuan sudah berubah. Daftar diperbarui.' };
    if (!auth.isAdmin(actor)) return { ok: false, message: 'Anda tidak punya izin untuk tindakan ini.' };
    const f = facility(b.facilityId);
    if (status === 'disetujui') {
      if (!f || f.maintenance) return { ok: false, message: 'Fasilitas tidak tersedia (dihapus atau dalam perawatan).' };
      if (b.date < today()) return { ok: false, message: 'Tanggal pengajuan sudah lewat. Tolak pengajuan ini.' };
      if (b.qty > f.units - peakUsage(b.facilityId, b.date, b.start, b.end, b.id)) return { ok: false, message: 'Tidak bisa disetujui: jadwal bentrok dengan pengajuan yang sudah disetujui.' };
    }
    if (status === 'selesai' && b.date > today()) return { ok: false, message: 'Peminjaman belum berlangsung, belum bisa ditandai selesai.' };
    const previous = b.status;
    b.status = status;
    b.note = note;
    log(actor, `Mengubah ${b.id}: ${previous} → ${status}`);
    save();
    return { ok: true, previous };
  }

  function restoreStatus(id, previous, actor) {
    reload();
    const b = db.bookings.find(x => x.id === id);
    if (!b) return false;
    const f = facility(b.facilityId);
    if (previous === 'disetujui' && (!f || b.qty > f.units - peakUsage(b.facilityId, b.date, b.start, b.end, b.id))) return false;
    b.status = previous;
    log(actor, `Mengurungkan perubahan ${b.id}`);
    save();
    return true;
  }

  window.Core = {
    get db() { return db; },
    save, reload, reset, log, esc, today, addDays, nowTime, toMinutes, toISODate, formatDate,
    auth, ROLE_LABEL, facility, availability, activeLoans, unitsOut, peakUsage, scheduleOn, validate, createBooking, setStatus, restoreStatus
  };
})();
