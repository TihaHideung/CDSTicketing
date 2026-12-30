// Tabel ENOM 3.0 (semua berawalan enom3_, terpisah dari data ENOM 2.0). Dibuat otomatis saat server start.
import { pool } from '../db.js';

const TABLES = [
`CREATE TABLE IF NOT EXISTS enom3_meta (
  k VARCHAR(50) NOT NULL PRIMARY KEY,
  v VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
`CREATE TABLE IF NOT EXISTS enom3_master_site (
  site_id VARCHAR(30) NOT NULL PRIMARY KEY,
  nop VARCHAR(100) NULL,
  site_class VARCHAR(30) NULL,
  tier VARCHAR(20) NOT NULL,
  site_name VARCHAR(150) NULL,
  city VARCHAR(100) NULL,
  subdistrict VARCHAR(100) NULL,
  INDEX idx_tier (tier)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
`CREATE TABLE IF NOT EXISTS enom3_run (
  id INT AUTO_INCREMENT PRIMARY KEY,
  period VARCHAR(10) NULL,
  source_file VARCHAR(255) NULL,
  total_rows INT NOT NULL DEFAULT 0,
  matched_rows INT NOT NULL DEFAULT 0,
  skipped_no_master INT NOT NULL DEFAULT 0,
  skipped_no_value INT NOT NULL DEFAULT 0,
  target_final DECIMAL(7,4) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
`CREATE TABLE IF NOT EXISTS enom3_pivot (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  run_id INT NOT NULL,
  regional VARCHAR(50) NOT NULL,
  networksite VARCHAR(100) NOT NULL,
  tier VARCHAR(20) NOT NULL,
  site_class VARCHAR(30) NOT NULL,
  total_site INT NOT NULL,
  achieved_site INT NOT NULL,
  achievement DOUBLE NOT NULL,
  achievement_adj DOUBLE NOT NULL,
  INDEX idx_run (run_id),
  CONSTRAINT fk_enom3_pivot_run FOREIGN KEY (run_id) REFERENCES enom3_run(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
`CREATE TABLE IF NOT EXISTS enom3_final (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  run_id INT NOT NULL,
  regional VARCHAR(50) NOT NULL,
  networksite VARCHAR(100) NOT NULL,
  tier VARCHAR(20) NOT NULL,
  target DOUBLE NOT NULL,
  diamond DOUBLE NULL,
  platinum DOUBLE NULL,
  gold DOUBLE NULL,
  silver DOUBLE NULL,
  bronze DOUBLE NULL,
  geomean DOUBLE NULL,
  ava_final DOUBLE NULL,
  INDEX idx_run (run_id),
  CONSTRAINT fk_enom3_final_run FOREIGN KEY (run_id) REFERENCES enom3_run(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
`CREATE TABLE IF NOT EXISTS enom3_wali_site (
  site_id VARCHAR(30) NOT NULL PRIMARY KEY,
  site_name VARCHAR(150) NULL,
  regional VARCHAR(50) NULL,
  nop VARCHAR(100) NULL,
  site_class VARCHAR(30) NULL,
  wali VARCHAR(100) NULL,
  city VARCHAR(100) NULL,
  subdistrict VARCHAR(100) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
`CREATE TABLE IF NOT EXISTS enom3_site (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  run_id INT NOT NULL,
  site_id VARCHAR(30) NOT NULL,
  networksite VARCHAR(100) NOT NULL,
  tier VARCHAR(20) NOT NULL,
  site_class VARCHAR(30) NOT NULL,
  availability DOUBLE NOT NULL,
  achieved TINYINT(1) NOT NULL,
  INDEX idx_run (run_id),
  CONSTRAINT fk_enom3_site_run FOREIGN KEY (run_id) REFERENCES enom3_run(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
`CREATE TABLE IF NOT EXISTS enom3_site_area (
  site_id VARCHAR(30) NOT NULL PRIMARY KEY,
  city VARCHAR(100) NULL,
  subdistrict VARCHAR(100) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

export async function ensureEnom3Schema() {
  try {
    for (const sql of TABLES) await pool.query(sql);
    console.log('Migrasi: tabel ENOM 3.0 (enom3_*) siap dipakai.');
  } catch (err) {
    console.error('Gagal membuat tabel ENOM 3.0:', err.message);
  }
}

export async function setMeta(conn, k, v) {
  await conn.query('REPLACE INTO enom3_meta (k, v) VALUES (?, ?)', [k, String(v)]);
}

export async function getMeta() {
  const [rows] = await pool.query('SELECT k, v FROM enom3_meta');
  return Object.fromEntries(rows.map((r) => [r.k, r.v]));
}
