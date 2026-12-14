/* Komponen tampilan yang dipakai bersama: toast, dialog, tooltip, scroll halus, gambar cadangan. */
(() => {
  'use strict';
  const { esc } = window.Core;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Ilustrasi SVG cadangan bila foto fasilitas belum ditaruh ---------- */
  const ART = {
    Ruangan: '<path d="M90 70h140v100H90z" fill="#fff"/><path d="M80 70 160 35l80 35z" fill="#c98b56"/><path d="M108 88h24v24h-24zM148 88h24v24h-24zM188 88h24v24h-24z" fill="#a7cdb9"/><path d="M145 170v-40h30v40z" fill="#25454a"/>',
    Laboratorium: '<rect x="85" y="45" width="150" height="95" rx="8" fill="#fff"/><rect x="95" y="55" width="130" height="75" rx="3" fill="#25454a"/><path d="m125 78-16 15 16 15M195 78l16 15-16 15M170 70l-20 46" stroke="#c98b56" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M145 140h30v18h-30zM115 158h90v10h-90z" fill="#fff"/>',
    Peralatan: '<rect x="80" y="70" width="160" height="80" rx="14" fill="#fff"/><circle cx="125" cy="110" r="28" fill="#25454a"/><circle cx="125" cy="110" r="14" fill="#c98b56"/><path d="M175 92h45M175 108h45M175 124h28" stroke="#416c66" stroke-width="7" stroke-linecap="round"/><path d="M100 150h20v12h-20zM200 150h20v12h-20z" fill="#fff"/>',
    Olahraga: '<rect x="60" y="45" width="200" height="120" rx="6" fill="none" stroke="#fff" stroke-width="5"/><path d="M160 45v120M60 80h30v50H60M260 80h-30v50h30" stroke="#fff" stroke-width="5" fill="none"/><circle cx="160" cy="105" r="28" fill="#c98b56" stroke="#fff" stroke-width="5"/>'
  };
  const placeholder = category => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="#6e9b83"/><circle cx="270" cy="30" r="70" fill="#416c66" opacity=".55"/><circle cx="30" cy="190" r="80" fill="#25454a" opacity=".35"/>${ART[category] || ART.Ruangan}</svg>`)}`;

  const imgTag = (f, cls = '') => `<img class="${cls}" src="${esc(f.image || placeholder(f.category))}" data-fallback="${esc(placeholder(f.category))}" alt="Foto ${esc(f.name)}" loading="lazy">`;

  const useFallback = img => {
    if (img.tagName === 'IMG' && img.dataset.fallback) { img.src = img.dataset.fallback; delete img.dataset.fallback; }
  };
  document.addEventListener('error', e => useFallback(e.target), true);
  document.querySelectorAll('img[data-fallback]').forEach(img => { if (img.complete && !img.naturalWidth) useFallback(img); });

  /* ---------- Toast ---------- */
  const region = document.createElement('div');
  region.className = 'toasts';
  region.setAttribute('aria-live', 'polite');
  document.body.append(region);
  const ICONS = { success: 'check-circle', error: 'warning-circle', info: 'info' };

  function toast(message, { type = 'success', action, duration = 4500 } = {}) {
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<i class="ph-fill ph-${ICONS[type]}"></i><span>${esc(message)}</span>`;
    if (action) {
      const btn = document.createElement('button');
      btn.className = 'toast-action';
      btn.textContent = action.label;
      btn.onclick = () => { action.run(); el.remove(); };
      el.append(btn);
      duration = 8000;
    }
    const close = document.createElement('button');
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Tutup notifikasi');
    close.innerHTML = '<i class="ph ph-x"></i>';
    close.onclick = () => el.remove();
    el.append(close);
    region.append(el);
    setTimeout(() => el.remove(), duration);
  }

  /* ---------- Dialog (elemen <dialog> asli: fokus terkunci dan tombol Esc otomatis) ---------- */
  let lenis = null;
  function modal(html, { wide = false } = {}) {
    const dialog = document.createElement('dialog');
    dialog.className = `modal${wide ? ' modal-wide' : ''}`;
    dialog.innerHTML = `<button type="button" class="modal-x" data-close aria-label="Tutup"><i class="ph ph-x"></i></button><div class="modal-body" data-lenis-prevent>${html}</div>`;
    document.body.append(dialog);
    dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
    dialog.addEventListener('close', () => { dialog.remove(); lenis?.start(); });
    lenis?.stop();
    dialog.showModal();
    return dialog;
  }

  // Mengembalikan null bila dibatalkan; bila disetujui mengembalikan isi catatan (string).
  function confirm({ title, message, ok = 'Ya, lanjutkan', danger = false, noteLabel, noteRequired = false }) {
    return new Promise(resolve => {
      const dialog = modal(`<h3>${esc(title)}</h3><p>${esc(message)}</p>
        <form novalidate>
          ${noteLabel ? `<label class="field"><span>${esc(noteLabel)}</span><textarea name="note" rows="3" maxlength="150"></textarea><small class="error"></small></label>` : ''}
          <div class="actions"><button type="button" class="btn btn-ghost" data-close>Batal</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(ok)}</button></div>
        </form>`);
      let result = null;
      dialog.querySelector('form').addEventListener('submit', e => {
        e.preventDefault();
        const note = e.target.elements.note?.value.trim() || '';
        if (noteRequired && !note) { dialog.querySelector('.error').textContent = 'Kolom ini wajib diisi.'; return; }
        result = note;
        dialog.close();
      });
      dialog.addEventListener('close', () => resolve(result));
    });
  }

  /* ---------- Tooltip (Tippy.js) untuk semua elemen ber-atribut data-tip, termasuk yang dibuat belakangan ---------- */
  if (window.tippy) {
    window.tippy.delegate(document.body, {
      target: '[data-tip]',
      content: el => el.getAttribute('data-tip'),
      appendTo: el => el.closest('dialog') || document.body
    });
  }

  function smoothScroll() {
    if (window.Lenis && !reducedMotion) lenis = new window.Lenis({ autoRaf: true, anchors: true }); // Lenis sudah memperhitungkan scroll-padding-top dari CSS
    return lenis;
  }

  const statusBadge = status => {
    const icon = { menunggu: 'hourglass-medium', disetujui: 'check-circle', ditolak: 'x-circle', dibatalkan: 'prohibit', selesai: 'flag-checkered', tersedia: 'check-circle', dipakai: 'clock', perawatan: 'wrench' }[status];
    const label = { dipakai: 'Dipakai hari ini', menunggu: 'Menunggu persetujuan' }[status] || status[0].toUpperCase() + status.slice(1);
    return `<span class="badge badge-${status}"><i class="ph-fill ph-${icon}"></i>${label}</span>`;
  };

  window.UI = { toast, modal, confirm, smoothScroll, statusBadge, imgTag, reducedMotion };
})();
