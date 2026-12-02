-- ============================================================
-- schema.sql — universitet kutubxonasi ma’lumotlar bazasi (SQLite)
-- Har safar server ishga tushganda bajariladi, shuning uchun
-- hamma joyda IF NOT EXISTS ishlatilgan (mavjud ma’lumotlar o‘chmaydi).
--
-- Vaqtlar ISO-8601 (UTC) ko‘rinishida saqlanadi: 2026-12-02T09:15:00.000Z
-- Frontend `new Date(iso)` bilan to‘g‘ri o‘qiydi.
-- ============================================================

-- ---------- Foydalanuvchilar (talabalar va kutubxonachilar) ----------
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  login         TEXT NOT NULL UNIQUE COLLATE NOCASE,      -- talaba ID yoki "kutubxonachi"
  password_hash TEXT NOT NULL,                            -- "salt:hash" (scrypt), db.js ga qarang
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'librarian')),
  student_id    TEXT NOT NULL DEFAULT '',
  faculty       TEXT NOT NULL DEFAULT '',
  group_name    TEXT NOT NULL DEFAULT '',                 -- API da "group" nomi bilan qaytadi
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_student_id
  ON users (student_id) WHERE student_id <> '';

-- ---------- Kitoblar ----------
-- kind = 'subject' -> category fan slug i (masalan "programming")
-- kind = 'fiction' -> category janr nomi (masalan "Roman")
CREATE TABLE IF NOT EXISTS books (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  title            TEXT NOT NULL,
  author           TEXT NOT NULL,
  kind             TEXT NOT NULL CHECK (kind IN ('subject', 'fiction')),
  category         TEXT NOT NULL,
  total_copies     INTEGER NOT NULL CHECK (total_copies >= 0),
  available_copies INTEGER NOT NULL CHECK (available_copies >= 0),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (available_copies <= total_copies)
);

CREATE INDEX IF NOT EXISTS idx_books_kind_category ON books (kind, category);

-- ---------- Bronlar / ijaralar ----------
-- status: pending (kutilmoqda) -> picked (olib ketildi) -> returned (qaytarildi)
--         pending -> cancelled (bekor qilindi)
-- Kitob o‘chirilsa bron tarixi saqlanadi (book_id NULL bo‘ladi),
-- frontend buni "O‘chirilgan kitob" deb ko‘rsatadi.
CREATE TABLE IF NOT EXISTS loans (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id     INTEGER REFERENCES books (id) ON DELETE SET NULL,
  user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  pickup_day  TEXT NOT NULL CHECK (pickup_day IN ('today', 'tomorrow')),  -- foydalanuvchi tanlagani
  pickup_date TEXT NOT NULL,                                              -- shu kunning haqiqiy sanasi (YYYY-MM-DD)
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'picked', 'returned', 'cancelled')),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  picked_at   TEXT,
  returned_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_loans_user        ON loans (user_id);
CREATE INDEX IF NOT EXISTS idx_loans_book        ON loans (book_id);
CREATE INDEX IF NOT EXISTS idx_loans_status_date ON loans (status, pickup_date);

-- Bitta talaba bitta kitobni ikki marta "kutilmoqda" holatida band qila olmaydi
CREATE UNIQUE INDEX IF NOT EXISTS idx_loans_one_pending
  ON loans (user_id, book_id) WHERE status = 'pending';
