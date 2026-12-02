/* ============================================================
   db.js — ma’lumotlar bazasi bilan ishlash qatlami (SQLite)

   Ishlatilishi (backend/routes ichida):
     const store = require("../../database/db");
     const books = store.listBooks({ kind: "subject" });

   Xatoliklar `HttpError` (status + o‘zbekcha xabar) ko‘rinishida tashlanadi:
     catch (err) { res.status(err.status || 500).json({ error: err.message }); }
   Frontend (api.js) aynan `error` maydonini o‘qiydi.

   Terminaldan:
     node ../database/db.js            -> bazani yaratadi (agar yo‘q bo‘lsa)
     node ../database/db.js --reset    -> bazani o‘chirib, seed.sql bilan qaytadan yaratadi
   ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DB_PATH = process.env.DB_PATH || path.join(__dirname, "library.db");

// `node db.js --reset` — eski bazani o‘chirib tashlash (ulanishdan oldin)
if (require.main === module && process.argv.includes("--reset")) {
  for (const f of [DB_PATH, DB_PATH + "-journal"]) fs.rmSync(f, { force: true });
}

/* Node.js ning o‘rnatilgan SQLite moduli (Node 22.13+). Qo‘shimcha paket va `npm install` kerak emas. */
const { DatabaseSync } = require("node:sqlite");

const raw = new DatabaseSync(DB_PATH);
raw.exec("PRAGMA foreign_keys = ON");

const db = {
  exec: (sql) => raw.exec(sql),
  prepare: (sql) => raw.prepare(sql),
  // Funksiyani tranzaksiya ichida bajaradi: xato bo‘lsa hamma o‘zgarish bekor qilinadi
  transaction(fn) {
    return (...args) => {
      raw.exec("BEGIN");
      try {
        const result = fn(...args);
        raw.exec("COMMIT");
        return result;
      } catch (err) {
        raw.exec("ROLLBACK");
        throw err;
      }
    };
  },
};

/* ---------- Bazani tayyorlash ---------- */
db.exec(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));

const isEmpty = db.prepare("SELECT COUNT(*) AS n FROM users").get().n === 0;
if (isEmpty && process.env.DB_SEED !== "0") {
  db.exec(fs.readFileSync(path.join(__dirname, "seed.sql"), "utf8"));
}

/* ============================================================
   Yordamchilar
   ============================================================ */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const TODAY = "date('now','localtime')";
const TOMORROW = "date('now','localtime','+1 day')";
const NOW_ISO = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

function toId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/* ============================================================
   Parollar (qo‘shimcha paket kerak emas — Node ning crypto.scrypt i)
   ============================================================ */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = crypto.scryptSync(String(password), salt, expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

/* ============================================================
   Foydalanuvchilar
   ============================================================ */
// Frontend kutadigan ko‘rinish: {id, name, role, student_id, faculty, group}
function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    student_id: row.student_id,
    faculty: row.faculty,
    group: row.group_name,
  };
}

function findUserById(id) {
  return publicUser(db.prepare("SELECT * FROM users WHERE id = ?").get(toId(id)));
}

// POST /api/auth/login uchun: login+parolni tekshiradi, foydalanuvchini qaytaradi
function authenticate(login, password) {
  if (!login || !password) throw new HttpError(400, "Login va parolni kiriting");
  const row = db.prepare("SELECT * FROM users WHERE login = ?").get(String(login).trim());
  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new HttpError(401, "Login yoki parol noto‘g‘ri");
  }
  return publicUser(row);
}

/* ============================================================
   Muddati o‘tgan bronlar
   Olib ketish kuni o‘tib ketgan, lekin olinmagan ("pending") bronlar
   avtomatik "cancelled" bo‘ladi va nusxalar kitobga qaytadi.
   ============================================================ */
const expireTx = db.transaction(() => {
  const stale = db.prepare(`SELECT id, book_id FROM loans WHERE status = 'pending' AND pickup_date < ${TODAY}`).all();
  for (const l of stale) {
    db.prepare("UPDATE loans SET status = 'cancelled' WHERE id = ?").run(l.id);
    releaseCopy(l.book_id);
  }
});

function releaseCopy(bookId) {
  if (bookId == null) return;
  db.prepare("UPDATE books SET available_copies = MIN(total_copies, available_copies + 1) WHERE id = ?").run(bookId);
}

/* ============================================================
   Kitoblar
   ============================================================ */
const BOOK_COLUMNS = "id, title, author, kind, category, total_copies, available_copies";

function listBooks({ kind, category } = {}) {
  expireTx();
  const where = [];
  const args = [];
  if (kind) { where.push("kind = ?"); args.push(kind); }
  if (category) { where.push("category = ?"); args.push(category); }
  const sql = `SELECT ${BOOK_COLUMNS} FROM books ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY id`;
  return db.prepare(sql).all(...args);
}

function getBook(id) {
  expireTx();
  const book = db.prepare(`SELECT ${BOOK_COLUMNS} FROM books WHERE id = ?`).get(toId(id));
  if (!book) throw new HttpError(404, "Kitob topilmadi");
  return book;
}

function addBook({ title, author, kind, category, total_copies } = {}) {
  title = String(title || "").trim();
  author = String(author || "").trim();
  category = String(category || "").trim();
  const total = Number(total_copies);
  if (!title || !author || !category || !["subject", "fiction"].includes(kind) || !Number.isInteger(total) || total < 1) {
    throw new HttpError(400, "Iltimos, barcha maydonlarni to‘g‘ri to‘ldiring.");
  }
  const info = db.prepare(
    "INSERT INTO books (title, author, kind, category, total_copies, available_copies) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(title, author, kind, category, total, total);
  return db.prepare(`SELECT ${BOOK_COLUMNS} FROM books WHERE id = ?`).get(Number(info.lastInsertRowid));
}

const updateCopiesTx = db.transaction((id, total) => {
  const book = db.prepare("SELECT total_copies, available_copies FROM books WHERE id = ?").get(id);
  if (!book) throw new HttpError(404, "Kitob topilmadi");
  const reserved = book.total_copies - book.available_copies; // band qilingan/qo‘lda bo‘lgan nusxalar
  if (total < reserved) throw new HttpError(400, "Band qilingan nusxalardan kam bo‘lishi mumkin emas");
  db.prepare("UPDATE books SET total_copies = ?, available_copies = ? WHERE id = ?").run(total, total - reserved, id);
});

function updateCopies(id, totalCopies) {
  const total = Number(totalCopies);
  if (!Number.isInteger(total) || total < 0) throw new HttpError(400, "Nusxalar soni noto‘g‘ri");
  updateCopiesTx(toId(id), total);
  return getBook(id);
}

function deleteBook(id) {
  const info = db.prepare("DELETE FROM books WHERE id = ?").run(toId(id));
  if (info.changes === 0) throw new HttpError(404, "Kitob topilmadi");
  return { ok: true };
}

/* ============================================================
   Bronlar
   ============================================================ */
const LOAN_SELECT = `
  SELECT l.id, l.book_id, l.user_id,
         u.name AS student_name, u.student_id,
         CASE WHEN l.pickup_date = ${TODAY}    THEN 'today'
              WHEN l.pickup_date = ${TOMORROW} THEN 'tomorrow'
              ELSE l.pickup_day END AS pickup_day,
         l.status, l.created_at, l.picked_at, l.returned_at,
         COALESCE(b.title, 'O‘chirilgan kitob') AS book_title,
         COALESCE(b.author, '')                 AS book_author
  FROM loans l
  JOIN users u      ON u.id = l.user_id
  LEFT JOIN books b ON b.id = l.book_id`;

function loanById(id) {
  return db.prepare(`${LOAN_SELECT} WHERE l.id = ?`).get(id);
}

const reserveTx = db.transaction((userId, bookId, day) => {
  const book = db.prepare("SELECT id, available_copies FROM books WHERE id = ?").get(bookId);
  if (!book) throw new HttpError(404, "Kitob topilmadi");
  const dup = db.prepare("SELECT 1 FROM loans WHERE user_id = ? AND book_id = ? AND status = 'pending'").get(userId, bookId);
  if (dup) throw new HttpError(409, "Siz bu kitobni allaqachon band qilgansiz");
  if (book.available_copies <= 0) throw new HttpError(409, "Afsuski, bu kitob nusxalari qolmagan");

  db.prepare("UPDATE books SET available_copies = available_copies - 1 WHERE id = ?").run(bookId);
  const info = db.prepare(
    `INSERT INTO loans (book_id, user_id, pickup_day, pickup_date, status)
     VALUES (?, ?, ?, ${day === "today" ? TODAY : TOMORROW}, 'pending')`
  ).run(bookId, userId, day);
  return Number(info.lastInsertRowid);
});

// POST /api/loans
function reserveBook(userId, bookId, pickupDay) {
  if (!["today", "tomorrow"].includes(pickupDay)) throw new HttpError(400, "Olib ketish kunini tanlang");
  expireTx();
  return loanById(reserveTx(toId(userId), toId(bookId), pickupDay));
}

// GET /api/loans/my
function myLoans(userId) {
  expireTx();
  return db.prepare(`${LOAN_SELECT} WHERE l.user_id = ? ORDER BY l.created_at DESC, l.id DESC`).all(toId(userId));
}

const cancelTx = db.transaction((userId, loanId) => {
  const loan = db.prepare("SELECT id, book_id, status FROM loans WHERE id = ? AND user_id = ?").get(loanId, userId);
  if (!loan) throw new HttpError(404, "Bron topilmadi");
  if (loan.status !== "pending") throw new HttpError(400, "Faqat kutilayotgan bronni bekor qilish mumkin");
  db.prepare("UPDATE loans SET status = 'cancelled' WHERE id = ?").run(loanId);
  releaseCopy(loan.book_id);
});

// POST /api/loans/:id/cancel  (faqat o‘z broni)
function cancelLoan(userId, loanId) {
  cancelTx(toId(userId), toId(loanId));
  return loanById(toId(loanId));
}

// GET /api/loans?status=pending|picked|returned|cancelled&day=today|tomorrow  (kutubxonachi)
function listLoans({ status, day } = {}) {
  expireTx();
  const where = [];
  const args = [];
  if (status) {
    if (!["pending", "picked", "returned", "cancelled"].includes(status)) throw new HttpError(400, "Holat noto‘g‘ri");
    where.push("l.status = ?");
    args.push(status);
  }
  if (day) {
    if (!["today", "tomorrow"].includes(day)) throw new HttpError(400, "Kun noto‘g‘ri");
    where.push(`l.pickup_date = ${day === "today" ? TODAY : TOMORROW}`);
  }
  const sql = `${LOAN_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY l.created_at DESC, l.id DESC`;
  return db.prepare(sql).all(...args);
}

const giveTx = db.transaction((loanId) => {
  const loan = db.prepare("SELECT status FROM loans WHERE id = ?").get(loanId);
  if (!loan) throw new HttpError(404, "Bron topilmadi");
  if (loan.status !== "pending") throw new HttpError(400, "Faqat kutilayotgan bron uchun kitob berish mumkin");
  db.prepare(`UPDATE loans SET status = 'picked', picked_at = ${NOW_ISO} WHERE id = ?`).run(loanId);
});

// POST /api/loans/:id/give  (kutubxonachi)
function giveLoan(loanId) {
  giveTx(toId(loanId));
  return loanById(toId(loanId));
}

const returnTx = db.transaction((loanId) => {
  const loan = db.prepare("SELECT book_id, status FROM loans WHERE id = ?").get(loanId);
  if (!loan) throw new HttpError(404, "Bron topilmadi");
  if (loan.status !== "picked") throw new HttpError(400, "Faqat olib ketilgan kitobni qabul qilish mumkin");
  db.prepare(`UPDATE loans SET status = 'returned', returned_at = ${NOW_ISO} WHERE id = ?`).run(loanId);
  releaseCopy(loan.book_id);
});

// POST /api/loans/:id/return  (kutubxonachi)
function returnLoan(loanId) {
  returnTx(toId(loanId));
  return loanById(toId(loanId));
}

/* ============================================================
   Leaderboard — oxirgi 30 kunda eng ko‘p kitob olgan talabalar (TOP 10)
   ============================================================ */
function leaderboard() {
  return db.prepare(`
    SELECT u.name, u.faculty, COUNT(*) AS books_count
    FROM loans l
    JOIN users u ON u.id = l.user_id
    WHERE u.role = 'student'
      AND l.status IN ('picked', 'returned')
      AND COALESCE(l.picked_at, l.created_at) >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')
    GROUP BY u.id
    ORDER BY books_count DESC, u.name
    LIMIT 10`).all();
}

/* ============================================================ */
module.exports = {
  db, DB_PATH, HttpError,
  hashPassword, verifyPassword, authenticate, findUserById, publicUser,
  listBooks, getBook, addBook, updateCopies, deleteBook,
  reserveBook, myLoans, cancelLoan, listLoans, giveLoan, returnLoan,
  leaderboard,
};

if (require.main === module) {
  console.log("Ma’lumotlar bazasi tayyor:", DB_PATH);
}
