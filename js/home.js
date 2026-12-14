/* Halaman utama: navigasi, ringkasan, katalog, formulir, dan ringkasan pengajuan. */
(() => {
  'use strict';
  const C = window.Core, U = window.UI, { esc } = C;
  const { openTime, closeTime, limits } = window.APP_CONFIG;
  const $ = sel => document.querySelector(sel);
  const user = C.auth.current();
  const mode = C.auth.isAdmin(user) ? 'admin' : 'peminjam';
  const limit = limits[mode];
  const DRAFT = 'sipafka:draft', MINE = 'sipafka:mine';
  const LEGACY_SESSION_KEYS = { [DRAFT]: 'sipinjam:draft', [MINE]: 'sipinjam:mine' };
  const session = {
    get(key, fallback) {
      try {
        let raw = sessionStorage.getItem(key);
        if (raw === null && LEGACY_SESSION_KEYS[key]) {
          raw = sessionStorage.getItem(LEGACY_SESSION_KEYS[key]);
          if (raw !== null) sessionStorage.setItem(key, raw);
        }
        return raw === null ? fallback : (JSON.parse(raw) ?? fallback);
      } catch { return fallback; }
    },
    set(key, value) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* abaikan */ } }
  };
  let mine = session.get(MINE, []);

  /* ---------- Navigasi ---------- */
  const nav = $('#nav'), menuBtn = $('.menu-btn');
  $('#navUser').innerHTML = user
    ? `<a class="btn btn-primary btn-sm" href="dashboard.html"><i class="ph-fill ph-user-circle"></i> Dashboard ${esc(C.ROLE_LABEL[user.role])}</a>`
    : '<a class="btn btn-primary btn-sm" href="login.html"><i class="ph-bold ph-sign-in"></i> Masuk</a>';
  const toggleMenu = open => { nav.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', open); };
  menuBtn.addEventListener('click', () => toggleMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) toggleMenu(false); });

  const spy = new IntersectionObserver(entries => entries.forEach(en => {
    if (en.isIntersecting) document.querySelectorAll('.nav > a').forEach(a => a.classList.toggle('active', a.hash === `#${en.target.id}`));
  }), { rootMargin: '-40% 0px -55% 0px' });
  document.querySelectorAll('main section[id]').forEach(s => spy.observe(s));
  window.addEventListener('scroll', () => $('.to-top').classList.toggle('show', window.scrollY > 600), { passive: true });

  /* ---------- Ringkasan dan slider ---------- */
  const capacityText = f => f.type === 'alat' ? `${f.units} unit` : `${f.capacity} orang`;

  // Untuk alat yang sebagian sedang dipinjam, tampilkan sisa unitnya.
  const stockText = f => {
    const out = f.type === 'alat' && !f.maintenance ? C.unitsOut(f.id) : 0;
    return out ? `${Math.max(0, f.units - out)} dari ${f.units} unit tersisa` : capacityText(f);
  };

  function renderHeroPreview() {
    const facilities = C.db.facilities;
    const available = facilities.filter(f => C.availability(f).key === 'tersedia').length;
    $('#heroTotal').textContent = facilities.length;
    $('#heroAvailable').textContent = available;
    const icons = { Ruangan: 'door', Laboratorium: 'flask', Peralatan: 'package', Olahraga: 'volleyball' };
    // Hanya muat 6 baris: yang sedang dipakai atau perawatan didahulukan supaya tidak tersembunyi.
    const rank = f => C.availability(f).key === 'tersedia' ? 1 : 0;
    $('#heroPreview').innerHTML = [...facilities].sort((a, b) => rank(a) - rank(b)).slice(0, 6).map(f => {
      const status = C.availability(f).key;
      return `<div class="hero-facility-row">
        <span class="hero-facility-icon"><i class="ph ph-${icons[f.category] || 'buildings'}"></i></span>
        <span class="hero-facility-copy"><strong>${esc(f.name)}</strong><small>${esc(f.category)} · ${stockText(f)}</small></span>
        ${U.statusBadge(status)}
      </div>`;
    }).join('');
  }

  function renderStats() {
    const list = C.db.facilities;
    const count = key => list.filter(f => C.availability(f).key === key).length;
    const items = [
      ['buildings', list.length, 'Jenis fasilitas'], ['check-circle', count('tersedia'), 'Tersedia hari ini'],
      ['clock', count('dipakai'), 'Dipakai hari ini'], ['wrench', count('perawatan'), 'Dalam perawatan']
    ];
    $('#stats').innerHTML = items.map(([icon, n, label]) => `<div class="stat"><i class="ph-fill ph-${icon}"></i><div><strong>${n}</strong><span>${label}</span></div></div>`).join('');
  }

  function initSliders() {
    $('#highlight').innerHTML = C.db.facilities.map(f => `<div class="swiper-slide"><div class="slide-card">${U.imgTag(f)}<div>${esc(f.name)}<small>${esc(f.category)} · ${capacityText(f)}</small></div></div></div>`).join('');
    if (!window.Swiper) {
      $('.highlight').classList.add('swiper-fallback');
      return;
    }
    const highlight = new window.Swiper('.highlight', {
      slidesPerView: 1.15, spaceBetween: 14, rewind: true,
      autoplay: U.reducedMotion ? false : { delay: 3500, pauseOnMouseEnter: true, disableOnInteraction: false },
      pagination: { el: '.highlight .swiper-pagination', clickable: true },
      navigation: { prevEl: '.hl-prev', nextEl: '.hl-next', addIcons: false },
      breakpoints: { 640: { slidesPerView: 2 }, 960: { slidesPerView: 3 } }
    });
    const toggle = $('.hl-toggle');
    toggle.hidden = U.reducedMotion;
    toggle.addEventListener('click', () => {
      const running = highlight.autoplay.running;
      running ? highlight.autoplay.stop() : highlight.autoplay.start();
      toggle.innerHTML = `<i class="ph-bold ph-${running ? 'play' : 'pause'}"></i>`;
      toggle.setAttribute('aria-label', running ? 'Jalankan geser otomatis' : 'Jeda geser otomatis');
    });
  }

  /* ---------- Katalog: pencarian dan filter ---------- */
  let category = '';
  const search = $('#search'), filterStatus = $('#filterStatus');

  function renderChips() {
    const cats = ['', ...new Set(C.db.facilities.map(f => f.category))];
    $('#chips').innerHTML = cats.map(c => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${c === category}">${esc(c || 'Semua kategori')}</button>`).join('');
  }

  function renderCatalog() {
    const q = search.value.trim().toLowerCase();
    const list = C.db.facilities.filter(f => f.name.toLowerCase().includes(q)
      && (!category || f.category === category)
      && (!filterStatus.value || C.availability(f).key === filterStatus.value));
    $('#resultCount').textContent = `Menampilkan ${list.length} dari ${C.db.facilities.length} fasilitas`;
    $('#catalog').innerHTML = list.length ? list.map(f => {
      const status = C.availability(f).key;
      return `<article class="card facility">${U.imgTag(f)}
        <div class="facility-body">${U.statusBadge(status)}<h3>${esc(f.name)}</h3>
          <div class="meta"><span><i class="ph ph-${f.type === 'alat' ? 'package' : 'users-three'}"></i>${stockText(f)}</span><span><i class="ph ph-map-pin"></i>${esc(f.location)}</span></div>
          <p>${esc(f.desc)}</p>
          <div class="actions">
            <button type="button" class="btn btn-ghost btn-sm" data-detail="${esc(f.id)}">Detail dan jadwal</button>
            <button type="button" class="btn btn-primary btn-sm" data-book="${esc(f.id)}" ${f.maintenance ? 'disabled' : ''}>${f.maintenance ? 'Tidak tersedia' : 'Pinjam'}</button>
          </div>
        </div></article>`;
    }).join('') : `<div class="empty"><i class="ph ph-magnifying-glass"></i><h3>Fasilitas tidak ditemukan</h3><p>Coba kata kunci lain atau hapus filter.</p><button type="button" class="btn btn-ghost" id="resetFilter">Hapus filter</button></div>`;
  }

  const slotsHtml = (id, date) => {
    const slots = C.scheduleOn(id, date);
    return slots.length ? `<ul class="slots">${slots.map(b => `<li>${b.start}–${b.end}${C.facility(id).type === 'alat' ? ` (${b.qty} unit)` : ''}</li>`).join('')}</ul>`
      : '<p class="muted">Belum ada jadwal yang disetujui pada tanggal ini.</p>';
  };

  function openDetail(id) {
    const f = C.facility(id);
    const dialog = U.modal(`<h3>${esc(f.name)}</h3>${U.imgTag(f, 'detail-img')}${U.statusBadge(C.availability(f).key)}
      <p>${esc(f.desc)}</p>
      <p class="meta"><span><i class="ph ph-map-pin"></i>${esc(f.location)}</span><span><i class="ph ph-${f.type === 'alat' ? 'package' : 'users-three'}"></i>${stockText(f)}</span></p>
      <label class="field"><span>Cek jadwal pada tanggal</span><input type="date" id="slotDate" min="${C.today()}" value="${C.today()}"></label>
      <div id="slotList">${slotsHtml(id, C.today())}</div>
      <div class="actions"><button type="button" class="btn btn-primary" id="bookNow" ${f.maintenance ? 'disabled' : ''}>Pinjam fasilitas ini</button></div>`, { wide: true });
    const dateInput = dialog.querySelector('#slotDate');
    dateInput.addEventListener('change', () => { dialog.querySelector('#slotList').innerHTML = slotsHtml(id, dateInput.value); });
    dialog.querySelector('#bookNow').addEventListener('click', () => { const date = dateInput.value; dialog.close(); pick(id, date); });
  }

  /* ---------- Formulir ---------- */
  const form = $('#bookingForm'), fields = form.elements;
  const NAMES = ['name', 'nim', 'facilityId', 'date', 'start', 'end', 'amount', 'purpose'];
  const touched = new Set();
  const data = () => Object.fromEntries(NAMES.map(n => [n, fields[n].value]));

  function fillOptions() {
    const chosen = fields.facilityId.value;
    fields.facilityId.innerHTML = '<option value="">Pilih fasilitas</option>' + C.db.facilities.map(f =>
      `<option value="${esc(f.id)}" ${f.maintenance ? 'disabled' : ''}>${esc(f.name)}${f.maintenance ? ' (perawatan)' : ''}</option>`).join('');
    fields.facilityId.value = chosen;
  }

  function initForm() {
    const times = [];
    for (let m = C.toMinutes(openTime); m <= C.toMinutes(closeTime); m += 30) times.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    const options = list => '<option value="">Pilih jam</option>' + list.map(t => `<option>${t}</option>`).join('');
    fields.start.innerHTML = options(times.slice(0, -1));
    fields.end.innerHTML = options(times.slice(1));
    fields.date.min = C.today();
    fields.date.max = C.addDays(C.today(), limit.maxDays);
    fillOptions();
    $('#roleHint').innerHTML = `<i class="ph-fill ph-info"></i> ${user ? 'Anda masuk sebagai Admin, isikan data peminjam. Batas' : 'Batas peminjaman'}: maksimal ${limit.maxHours} jam, ${limit.maxDays} hari ke depan, ${limit.maxQty} unit alat.`;
    restoreDraft();
  }

  function restoreDraft() {
    const draft = session.get(DRAFT, {});
    NAMES.forEach(n => { if (draft[n]) fields[n].value = draft[n]; });
    syncFacility();
  }

  function syncFacility() {
    const f = C.facility(fields.facilityId.value);
    $('#amountLabel').textContent = f?.type === 'alat' ? 'Jumlah unit' : 'Jumlah peserta';
    fields.amount.max = f ? (f.type === 'alat' ? Math.min(f.units, limit.maxQty) : f.capacity) : '';
    $('#counter').textContent = `${fields.purpose.value.length}/200`;
    renderPreview();
  }

  function renderPreview() {
    const f = C.facility(fields.facilityId.value);
    if (!f) { $('#preview').innerHTML = '<h3><i class="ph-fill ph-eye"></i> Pratinjau fasilitas</h3><p class="muted">Pilih fasilitas untuk melihat kapasitas dan jadwalnya.</p>'; return; }
    const date = fields.date.value || C.today();
    $('#preview').innerHTML = `${U.imgTag(f)}<h3>${esc(f.name)}</h3><p class="meta"><span><i class="ph ph-users-three"></i>${capacityText(f)}</span><span><i class="ph ph-map-pin"></i>${esc(f.location)}</span></p>
      <strong>Terpakai ${C.formatDate(date, { day: 'numeric', month: 'long' })}:</strong>${slotsHtml(f.id, date)}`;
  }

  function showError(name, message = '') {
    const input = fields[name];
    const box = input.closest('.field').querySelector('.error');
    box.id = `err-${name}`;
    box.textContent = message;
    input.setAttribute('aria-invalid', Boolean(message));
    message ? input.setAttribute('aria-describedby', box.id) : input.removeAttribute('aria-describedby');
  }

  // Tampilkan galat hanya pada kolom yang sudah disentuh, supaya pengguna tidak dimarahi sebelum mengetik.
  const refreshErrors = () => {
    const errors = C.validate(data(), mode);
    touched.forEach(n => showError(n, errors[n]));
    return errors;
  };

  function onEdit(e) {
    if (e.target.name === 'facilityId' || e.target.name === 'date') syncFacility();
    $('#counter').textContent = `${fields.purpose.value.length}/200`;
    session.set(DRAFT, data());
    $('#formErrors').hidden = true;
    refreshErrors();
  }
  form.addEventListener('input', onEdit);
  form.addEventListener('change', e => { touched.add(e.target.name); onEdit(e); });
  form.addEventListener('focusout', e => { if (e.target.name && e.target.value) { touched.add(e.target.name); refreshErrors(); } });

  function clearForm() {
    form.reset();
    touched.clear();
    NAMES.forEach(n => showError(n));
    session.set(DRAFT, {});
    $('#formErrors').hidden = true;
    restoreDraft();
  }

  $('#clearForm').addEventListener('click', () => {
    const backup = data();
    clearForm();
    U.toast('Formulir dikosongkan.', { type: 'info', action: { label: 'Urungkan', run: () => { NAMES.forEach(n => { fields[n].value = backup[n]; }); session.set(DRAFT, backup); syncFacility(); } } });
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    NAMES.forEach(n => touched.add(n));
    const errors = refreshErrors();
    const invalid = NAMES.filter(n => errors[n]);
    if (invalid.length) {
      $('#formErrors').hidden = false;
      $('#formErrors').textContent = `Ada ${invalid.length} kolom yang perlu diperbaiki. Lihat pesan merah di bawah tiap kolom.`;
      fields[invalid[0]].focus();
      return;
    }
    const d = data(), f = C.facility(d.facilityId);
    const agreed = await U.confirm({
      title: 'Kirim pengajuan?', ok: 'Ya, kirim',
      message: `${f.name}, ${C.formatDate(d.date)}, pukul ${d.start}–${d.end}. Pastikan data sudah benar.`
    });
    if (agreed === null) return;
    const button = $('#submitBtn');
    button.disabled = true; // cegah klik ganda
    button.innerHTML = '<i class="ph ph-spinner spin"></i> Mengirim…';
    setTimeout(() => { // jeda singkat meniru pengiriman ke server
      const result = C.createBooking(d, user);
      button.disabled = false;
      button.innerHTML = '<i class="ph-bold ph-paper-plane-tilt"></i> Kirim pengajuan';
      if (result.errors) { refreshErrors(); U.toast(Object.values(result.errors)[0], { type: 'error' }); return; }
      mine = [result.booking.id, ...mine];
      session.set(MINE, mine);
      clearForm();
      renderAll();
      U.toast(`Pengajuan ${result.booking.id} terkirim. Status fasilitas berubah setelah ${mode === 'admin' ? 'Anda setujui di Dashboard' : 'disetujui Admin'}.`);
      $('#summaryCard').focus({ preventScroll: true });
      $('#summaryCard').scrollIntoView({ behavior: U.reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }, 600);
  });

  /* ---------- Ringkasan pengajuan (DOM manipulation, tanpa muat ulang) ---------- */
  function renderSummary() {
    const list = C.db.bookings.filter(b => mine.includes(b.id));
    $('#summary').innerHTML = list.length ? list.map(b => `<div class="summary-item">${U.statusBadge(b.status)}
      <dl><dt>Nomor</dt><dd>${esc(b.id)}</dd><dt>Nama</dt><dd>${esc(b.name)}</dd><dt>Fasilitas</dt><dd>${esc(C.facility(b.facilityId)?.name || 'Fasilitas dihapus')}</dd>
      <dt>Tanggal</dt><dd>${C.formatDate(b.date)}</dd><dt>Waktu</dt><dd>${b.start}–${b.end}</dd><dt>Keperluan</dt><dd>${esc(b.purpose)}</dd>${b.note ? `<dt>Catatan</dt><dd>${esc(b.note)}</dd>` : ''}</dl></div>`).join('')
      : '<p class="muted">Belum ada pengajuan. Ringkasan akan muncul di sini setelah formulir dikirim.</p>';
  }

  function pick(id, date) {
    fields.facilityId.value = id;
    if (date) fields.date.value = date;
    touched.add('facilityId');
    syncFacility();
    session.set(DRAFT, data());
    refreshErrors();
    $('#formulir').scrollIntoView({ behavior: U.reducedMotion ? 'auto' : 'smooth' });
    fields.facilityId.focus({ preventScroll: true });
  }

  $('#catalog').addEventListener('click', e => {
    const detail = e.target.closest('[data-detail]'), book = e.target.closest('[data-book]');
    if (detail) openDetail(detail.dataset.detail);
    if (book) pick(book.dataset.book);
    if (e.target.closest('#resetFilter')) { search.value = ''; filterStatus.value = ''; category = ''; renderChips(); renderCatalog(); }
  });
  $('#chips').addEventListener('click', e => {
    const chip = e.target.closest('[data-cat]');
    if (chip) { category = chip.dataset.cat; renderChips(); renderCatalog(); $(`[data-cat="${category}"]`).focus(); }
  });
  search.addEventListener('input', renderCatalog);
  filterStatus.addEventListener('change', renderCatalog);
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); search.focus(); }
  });

  function renderAll() { renderHeroPreview(); renderStats(); renderChips(); renderCatalog(); renderSummary(); renderPreview(); }

  // Sinkron bila data berubah di tab lain (mis. admin menyetujui pengajuan).
  window.addEventListener('storage', e => { if (e.key === 'sipafka:db:v1') { C.reload(); fillOptions(); renderAll(); } });
  // Halaman yang dipulihkan lewat tombol Back (bfcache) harus membaca data terbaru.
  window.addEventListener('pageshow', e => { if (e.persisted) { C.reload(); fillOptions(); renderAll(); } });

  initForm();
  renderAll();
  initSliders();
  U.smoothScroll();
  window.AOS?.init({ duration: 600, once: true, offset: 40, disable: U.reducedMotion });
  window.addEventListener('load', () => window.AOS?.refresh());
})();
