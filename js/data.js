/* Konfigurasi dan data awal SIPAFKA.
   Data awal disalin ke penyimpanan browser saat pertama kali dijalankan. */
window.APP_CONFIG = {
  name: 'SIPAFKA',
  openTime: '07:00',
  closeTime: '21:00',
  // Batas peminjaman. "peminjam" = formulir publik, "admin" = diinput saat Admin sedang login.
  limits: {
    peminjam: { maxHours: 4, maxDays: 14, maxQty: 2 },
    admin: { maxHours: 8, maxDays: 60, maxQty: 5 }
  },
  // Foto latar halaman masuk (bergantian otomatis). Tambah atau kurangi baris sesuai jumlah foto.
  loginPhotos: [
    'assets/img/kampus/kampus-1.jpeg',
    'assets/img/kampus/kampus-2.jpeg',
    'assets/img/kampus/kampus-3.jpeg'
  ]
};

window.SEED = {
  users: [
    { id: 'u1', username: 'admin', password: 'admin123', name: 'Administrator', role: 'admin', idNumber: '10000001' }
  ],
  // type "ruang": dibatasi kapasitas orang. type "alat": dibatasi jumlah unit.
  facilities: [
    { id: 'aula', name: 'Aula Serbaguna', category: 'Ruangan', type: 'ruang', capacity: 300, units: 1, location: 'Gedung A, Lantai 1', desc: 'Aula untuk seminar, pelantikan, dan acara besar. Dilengkapi panggung, AC, dan sound system.', image: 'assets/img/fasilitas/aula.jpeg', maintenance: false },
    { id: 'labkimia', name: 'Laboratorium Kimia', category: 'Laboratorium', type: 'ruang', capacity: 30, units: 1, location: 'Gedung C, Lantai 1', desc: 'Ruang Biologi untuk praktek dan pembelajaran mahasiswa prodi biologi.', image: 'assets/img/fasilitas/biologi.jpeg', maintenance: false },
    { id: 'kelas', name: 'Ruang Kelas A-201', category: 'Ruangan', type: 'ruang', capacity: 40, units: 1, location: 'Gedung A, Lantai 2', desc: 'Ruang kelas untuk kuliah pengganti, diskusi kelompok, atau rapat organisasi.', image: 'assets/img/fasilitas/kelas.jpeg', maintenance: false },
    { id: 'rapat', name: 'Ruang Rapat', category: 'Ruangan', type: 'ruang', capacity: 12, units: 1, location: 'Gedung B, Lantai 2', desc: 'Ruang rapat kecil dengan meja bundar, TV presentasi, dan papan tulis.', image: 'assets/img/fasilitas/rapat.jpeg', maintenance: false },
    { id: 'labkom', name: 'Laboratorium Komputer', category: 'Laboratorium', type: 'ruang', capacity: 35, units: 1, location: 'Gedung B, Lantai 3', desc: '35 unit PC dengan koneksi internet untuk praktikum dan pelatihan.', image: 'assets/img/fasilitas/lab-komputer.jpeg', maintenance: false },
    { id: 'kamera', name: 'Kamera', category: 'Peralatan', type: 'alat', capacity: 0, units: 3, location: 'Ruang Sarpras', desc: 'Camera Canon.', image: 'assets/img/fasilitas/camera.png', maintenance: false },
    { id: 'tenda', name: 'Stand untuk bazzar', category: 'Peralatan', type: 'alat', capacity: 0, units: 3, location: 'Ruang Sarpras', desc: 'Stand untuk acara atau bazzar.', image: 'assets/img/fasilitas/tenda.png', maintenance: false },
    { id: 'proyektor', name: 'Proyektor Portable', category: 'Peralatan', type: 'alat', capacity: 0, units: 6, location: 'Ruang Sarpras', desc: 'Proyektor beserta kabel HDMI dan layar lipat.', image: 'assets/img/fasilitas/proyektor.png', maintenance: false },
    { id: 'sound', name: 'Sound System', category: 'Peralatan', type: 'alat', capacity: 0, units: 3, location: 'Ruang Sarpras', desc: 'Speaker aktif, mixer, dan dua mikrofon nirkabel.', image: 'assets/img/fasilitas/sound.png', maintenance: false },
    { id: 'futsal', name: 'Lapangan Mini Soccer', category: 'Olahraga', type: 'ruang', capacity: 20, units: 1, location: 'Area Belakang Kampus', desc: 'Lapangan Mini Soccer terbuka untuk latihan UKM dan turnamen antar kelas/prodi dan kampus.', image: 'assets/img/fasilitas/soccer.jpeg', maintenance: false }
  ]
};
