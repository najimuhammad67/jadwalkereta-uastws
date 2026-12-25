-- Skema database aplikasi Jadwal Kereta.
-- File ini dijalankan otomatis oleh container MariaDB saat volume masih kosong.

CREATE DATABASE IF NOT EXISTS jadwal_kereta
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE jadwal_kereta;

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  username VARCHAR(30) NOT NULL UNIQUE,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin','petugas','penumpang') NOT NULL DEFAULT 'penumpang',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE kereta (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode_kereta VARCHAR(10) NOT NULL UNIQUE,
  nama_kereta VARCHAR(100) NOT NULL,
  kelas ENUM('Ekonomi','Bisnis','Eksekutif') NOT NULL,
  stasiun_asal VARCHAR(100) NOT NULL,
  stasiun_tujuan VARCHAR(100) NOT NULL,
  kota_tujuan VARCHAR(100) NOT NULL,
  lat_tujuan DECIMAL(9,6) NOT NULL,
  lon_tujuan DECIMAL(9,6) NOT NULL,
  jam_berangkat TIME NOT NULL,
  jam_tiba TIME NOT NULL,
  harga INT UNSIGNED NOT NULL,
  kapasitas SMALLINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE pemesanan (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode_booking VARCHAR(20) NOT NULL UNIQUE,
  user_id INT UNSIGNED NOT NULL,
  kereta_id INT UNSIGNED NOT NULL,
  tanggal_keberangkatan DATE NOT NULL,
  jumlah_penumpang TINYINT UNSIGNED NOT NULL,
  total_harga INT UNSIGNED NOT NULL,
  status ENUM('menunggu','dikonfirmasi','dibatalkan') NOT NULL DEFAULT 'menunggu',
  catatan VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pemesanan_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_pemesanan_kereta FOREIGN KEY (kereta_id) REFERENCES kereta(id) ON DELETE RESTRICT,
  INDEX idx_kereta_tanggal (kereta_id, tanggal_keberangkatan)
) ENGINE=InnoDB;

CREATE TABLE log_api (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  waktu DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  tipe ENUM('request','pihak_ketiga') NOT NULL DEFAULT 'request',
  method VARCHAR(10) NOT NULL,
  path VARCHAR(255) NOT NULL,
  status SMALLINT UNSIGNED NOT NULL,
  ip VARCHAR(45) NOT NULL,
  username VARCHAR(30) NULL,
  durasi_ms INT UNSIGNED NOT NULL,
  keterangan VARCHAR(255) NULL,
  INDEX idx_waktu (waktu),
  INDEX idx_status (status),
  INDEX idx_username (username),
  INDEX idx_tipe (tipe)
) ENGINE=InnoDB;

CREATE TABLE login_attempts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ip VARCHAR(45) NOT NULL,
  username VARCHAR(150) NOT NULL,
  berhasil TINYINT(1) NOT NULL DEFAULT 0,
  waktu DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ip_username_waktu (ip, username, waktu)
) ENGINE=InnoDB;

CREATE TABLE cache_pihak_ketiga (
  cache_key VARCHAR(191) PRIMARY KEY,
  nilai LONGTEXT NOT NULL,
  diambil_pada DATETIME NOT NULL,
  kedaluwarsa_pada DATETIME NOT NULL
) ENGINE=InnoDB;
