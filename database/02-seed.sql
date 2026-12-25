-- Data awal untuk demo dan pengujian.
-- Hash password di bawah adalah bcrypt asli (cost 10) untuk:
-- admin123, petugas123, penumpang123, rina1234.

USE jadwal_kereta;

INSERT INTO users (nama, username, email, password, role) VALUES
('Administrator', 'admin', 'admin@jadwalkereta.test', '$2y$10$SiVubtAiCAANEQd3qtYuVOOusLevJ2pmAiM1LgJbwKVPCSWLXhHR.', 'admin'),
('Petugas Stasiun', 'petugas', 'petugas@jadwalkereta.test', '$2y$10$gM8uZes8j7OORQezaSMzX.8p9ZEns9QhZuc4xo9BUusI4wUtz1Iu6', 'petugas'),
('Penumpang Uji', 'penumpang', 'penumpang@jadwalkereta.test', '$2y$10$fKuxFyyBD0VuYqA0s5EDbOLcVVx5kE531C9VuW1k/NVXeONcxXPcG', 'penumpang'),
('Rina Kartika', 'rina', 'rina@example.com', '$2y$10$Zl8uV4NiHbtix0uOk71N1u8HmfQ/nIV4mFazdk4sNQ7wz2RtMGVWe', 'penumpang');

INSERT INTO kereta
(kode_kereta, nama_kereta, kelas, stasiun_asal, stasiun_tujuan, kota_tujuan, lat_tujuan, lon_tujuan, jam_berangkat, jam_tiba, harga, kapasitas)
VALUES
('ABG-01', 'Argo Bromo Anggrek', 'Eksekutif', 'Gambir', 'Pasar Turi', 'Surabaya', -7.257500, 112.752100, '08:00:00', '16:30:00', 650000, 400),
('TKS-01', 'Taksaka', 'Eksekutif', 'Gambir', 'Yogyakarta', 'Yogyakarta', -7.795600, 110.369500, '09:00:00', '16:00:00', 520000, 350),
('TRG-01', 'Turangga', 'Eksekutif', 'Bandung', 'Surabaya', 'Surabaya', -7.257500, 112.752100, '18:00:00', '05:00:00', 480000, 300),
('MLB-01', 'Malioboro Ekspres', 'Ekonomi', 'Yogyakarta', 'Malang', 'Malang', -7.966600, 112.632600, '07:30:00', '15:45:00', 250000, 500),
('LDY-01', 'Lodaya', 'Bisnis', 'Bandung', 'Solo', 'Surakarta', -7.575500, 110.824300, '06:00:00', '13:00:00', 300000, 400),
('JYB-01', 'Jayabaya', 'Ekonomi', 'Pasar Senen', 'Malang', 'Malang', -7.966600, 112.632600, '17:00:00', '06:30:00', 350000, 450);

INSERT INTO pemesanan
(kode_booking, user_id, kereta_id, tanggal_keberangkatan, jumlah_penumpang, total_harga, status, catatan)
VALUES
('JR-20261220-A1B2C3',
 (SELECT id FROM users WHERE username = 'penumpang'),
 (SELECT id FROM kereta WHERE kode_kereta = 'TKS-01'),
 '2027-01-05', 2, 1040000, 'menunggu', 'Dekat jendela'),
('JR-20261220-D4E5F6',
 (SELECT id FROM users WHERE username = 'rina'),
 (SELECT id FROM kereta WHERE kode_kereta = 'ABG-01'),
 '2027-01-12', 1, 650000, 'dikonfirmasi', NULL);
