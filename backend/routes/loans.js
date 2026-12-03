/* ============================================================
   routes/loans.js — Backend 1 (lider): qarz berish / qaytarish (bronlar)

   POST /api/loans              {book_id, pickup_day}   talaba: kitobni bron qiladi
   GET  /api/loans/my                                   talaba: o‘z bronlari
   POST /api/loans/:id/cancel                           talaba: o‘z bronini bekor qiladi
   GET  /api/loans              ?status=&day=           kutubxonachi: bronlar ro‘yxati
   POST /api/loans/:id/give                             kutubxonachi: kitob berildi
   POST /api/loans/:id/return                           kutubxonachi: kitob qaytarildi
   GET  /api/leaderboard                                hamma uchun: oxirgi 30 kun TOP-10

   Asosiy mantiq (nusxalar sonini kamaytirish, muddati o‘tgan bronlarni
   bekor qilish, tranzaksiyalar) database/db.js ichida — bu yerda faqat
   so‘rovni tekshirib, db funksiyalarini chaqiramiz.
   ============================================================ */
"use strict";

const store = require("../../database/db");
const { requireAuth, requireRole } = require("./auth");

module.exports = function (app) {
  // Talaba kitobni bron qiladi
  app.post("/api/loans", requireRole("student"), (req, res) => {
    const { book_id, pickup_day } = req.body || {};
    res.json(store.reserveBook(req.user.id, book_id, pickup_day), 201);
  });

  // Joriy foydalanuvchining barcha bronlari
  app.get("/api/loans/my", requireAuth, (req, res) => {
    res.json(store.myLoans(req.user.id));
  });

  // Talaba o‘z bronini bekor qiladi (faqat "pending" holatda)
  app.post("/api/loans/:id/cancel", requireAuth, (req, res) => {
    res.json(store.cancelLoan(req.user.id, req.params.id));
  });

  // Kutubxonachi: bronlar ro‘yxati (filtr: status, day)
  app.get("/api/loans", requireRole("librarian"), (req, res) => {
    res.json(store.listLoans({ status: req.query.status, day: req.query.day }));
  });

  // Kutubxonachi: kitobni talabaga berdi (pending -> picked)
  app.post("/api/loans/:id/give", requireRole("librarian"), (req, res) => {
    res.json(store.giveLoan(req.params.id));
  });

  // Kutubxonachi: kitobni qaytarib oldi (picked -> returned)
  app.post("/api/loans/:id/return", requireRole("librarian"), (req, res) => {
    res.json(store.returnLoan(req.params.id));
  });

  // Reyting — login talab qilinmaydi
  app.get("/api/leaderboard", (req, res) => {
    res.json(store.leaderboard());
  });
};
