/* ============================================================
   routes/books.js — Backend 2: kitoblar CRUD va qidiruv

   GET    /api/books            ?kind=&category=&q=&available=1   hamma uchun: ro‘yxat + qidiruv
   GET    /api/books/:id                                          hamma uchun: bitta kitob
   POST   /api/books            {title, author, kind, category, total_copies}   kutubxonachi
   PATCH  /api/books/:id        {total_copies}                    kutubxonachi: nusxalar sonini o‘zgartirish
   DELETE /api/books/:id                                          kutubxonachi

   Qidiruv (?q=...):
     nomi, muallifi yoki fan/janr bo‘yicha qidiradi. Katta-kichik harf farq qilmaydi
     va o‘zbekcha tutuq belgilari (o‘, g‘, ʻ, ’, ') bir xil deb olinadi:
     "otkan" ham "O‘tkan kunlar" ni topadi.
     Qo‘shimcha: ?title=... (faqat nomi bo‘yicha), ?author=... (faqat muallif bo‘yicha).

   Asosiy mantiq (tekshiruv, tranzaksiya, nusxalar hisobi) database/db.js da —
   bu yerda faqat so‘rov parametrlarini tekshirib, db funksiyalarini chaqiramiz.
   ============================================================ */
"use strict";

const store = require("../../database/db");
const { requireRole } = require("./auth");
const { HttpError } = store;

const KINDS = ["subject", "fiction"];

/* ---------- Qidiruv yordamchilari ---------- */
// Matnni solishtirish uchun tayyorlaydi: kichik harf, tutuq belgilari olib tashlanadi,
// ortiqcha bo‘shliqlar bitta bo‘shliqqa aylanadi.
function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[‘’ʻʼ`'´]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Kitob berilgan so‘zlarning HAMMASINI o‘z ichiga olsa mos keladi ("kormen algoritm" -> Kormen kitobi)
function matches(haystack, query) {
  const text = normalize(haystack);
  return normalize(query)
    .split(" ")
    .every((word) => text.includes(word));
}

// Frontend fanni slug (masalan "chiziqli-algebra") bilan saqlaydi.
// Foydalanuvchi "chiziqli algebra" yozsa ham topilishi uchun "-" ni bo‘shliqqa almashtiramiz.
function searchableCategory(book) {
  return book.category.replace(/-/g, " ");
}

function filterBooks(books, { q, title, author }) {
  return books.filter(
    (b) =>
      (!q || matches(`${b.title} ${b.author} ${searchableCategory(b)}`, q)) &&
      (!title || matches(b.title, title)) &&
      (!author || matches(b.author, author))
  );
}

/* ---------- Marshrutlar ---------- */
module.exports = function (app) {
  // Ro‘yxat + filtr + qidiruv (login talab qilinmaydi — mehmonlar ham katalogni ko‘ra oladi)
  app.get("/api/books", (req, res) => {
    const { kind, category, q, title, author, available } = req.query;

    if (kind && !KINDS.includes(kind)) {
      throw new HttpError(400, "Kitob turi noto‘g‘ri (subject yoki fiction bo‘lishi kerak)");
    }

    let books = store.listBooks({ kind, category });
    books = filterBooks(books, { q, title, author });

    // ?available=1 — faqat nusxasi bor kitoblar
    if (available === "1" || available === "true") {
      books = books.filter((b) => b.available_copies > 0);
    }

    res.json(books);
  });

  // Bitta kitob
  app.get("/api/books/:id", (req, res) => {
    res.json(store.getBook(req.params.id)); // topilmasa 404 tashlaydi
  });

  // Yangi kitob qo‘shish (kutubxonachi)
  app.post("/api/books", requireRole("librarian"), (req, res) => {
    res.json(store.addBook(req.body), 201);
  });

  // Nusxalar sonini o‘zgartirish (kutubxonachi) — body: { total_copies }
  app.patch("/api/books/:id", requireRole("librarian"), (req, res) => {
    const { total_copies } = req.body || {};
    if (total_copies === undefined || total_copies === null || total_copies === "") {
      throw new HttpError(400, "total_copies maydonini yuboring");
    }
    res.json(store.updateCopies(req.params.id, total_copies));
  });

  // Kitobni o‘chirish (kutubxonachi). Bron tarixi saqlanadi (loans.book_id NULL bo‘ladi).
  app.delete("/api/books/:id", requireRole("librarian"), (req, res) => {
    res.json(store.deleteBook(req.params.id));
  });
};
