/* Halaman masuk. */
(() => {
  'use strict';
  const C = window.Core;
  const form = document.querySelector('#loginForm'), fields = form.elements;
  const alertBox = document.querySelector('#loginError');
  const go = () => location.replace('dashboard.html');
  if (C.auth.current()) go();

  /* ---------- Latar foto kampus: hanya foto yang berhasil dimuat yang diputar ---------- */
  const load = src => new Promise(resolve => {
    const img = new Image();
    img.alt = '';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // file belum ada: lewati, latar warna tetap tampil
    img.src = src;
  });
  Promise.all((window.APP_CONFIG.loginPhotos || []).map(load)).then(results => {
    const slides = results.filter(Boolean);
    if (!slides.length) return;
    document.querySelector('#loginSlides').append(...slides);
    let index = 0;
    slides[0].classList.add('active');
    // Pengguna yang mematikan animasi di sistemnya hanya melihat satu foto.
    if (slides.length < 2 || window.UI.reducedMotion) return;
    setInterval(() => {
      const previous = index;
      index = (index + 1) % slides.length;
      slides.forEach((img, i) => {
        img.classList.toggle('prev', i === previous);
        img.classList.toggle('active', i === index);
      });
    }, 5000);
  });

  function attempt(username, password) {
    if (C.auth.login(username, password)) return go();
    alertBox.hidden = false;
    alertBox.textContent = 'Nama pengguna atau kata sandi tidak sesuai. Periksa kembali kredensial Anda.';
    fields.password.select();
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    let first = null;
    [['username', 'Nama pengguna wajib diisi.'], ['password', 'Kata sandi wajib diisi.']].forEach(([name, message]) => {
      const empty = !fields[name].value.trim();
      fields[name].closest('.field').querySelector('.error').textContent = empty ? message : '';
      fields[name].setAttribute('aria-invalid', empty);
      if (empty) first ||= fields[name];
    });
    if (first) return first.focus();
    attempt(fields.username.value, fields.password.value);
  });

  document.querySelector('#togglePass').addEventListener('click', e => {
    const show = fields.password.type === 'password';
    fields.password.type = show ? 'text' : 'password';
    const btn = e.currentTarget;
    btn.innerHTML = `<i class="ph ph-eye${show ? '-slash' : ''}"></i>`;
    btn.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  });

})();
