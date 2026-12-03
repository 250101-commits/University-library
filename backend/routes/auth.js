/* ============================================================
   routes/auth.js — Backend 1 (lider): login va token tekshiruvi

   POST /api/auth/login   {login, password}  ->  {token, user}

   Boshqa route fayllar uchun (books.js, loans.js):
     const { requireAuth, requireRole } = require("./auth");
     app.get("/api/x", requireAuth, handler);                 // istalgan kirgan foydalanuvchi
     app.post("/api/x", requireRole("librarian"), handler);   // faqat kutubxonachi
   Ulardan keyin handlerda `req.user` mavjud bo‘ladi.

   Token: "<payload>.<imzo>" — HMAC-SHA256 bilan imzolangan (JWT ga o‘xshash),
   qo‘shimcha paket kerak emas. Muddati: 8 soat.
   ============================================================ */
"use strict";

const crypto = require("crypto");
const store = require("../../database/db");
const { HttpError } = store;

const TOKEN_TTL_SECONDS = 8 * 60 * 60;
const DEV_SECRET = "dev-secret-ozgartiring";
const SECRET = process.env.TOKEN_SECRET || DEV_SECRET;
if (SECRET === DEV_SECRET) {
  console.warn("⚠  TOKEN_SECRET o‘rnatilmagan — sinov uchun standart kalit ishlatilmoqda (production da almashtiring)");
}

/* ---------- Token ---------- */
function sign(data) {
  return crypto.createHmac("sha256", SECRET).update(data).digest("base64url");
}

function createToken(user) {
  const payload = Buffer.from(
    JSON.stringify({ id: user.id, role: user.role, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS })
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

// Token to‘g‘ri va muddati o‘tmagan bo‘lsa payload, aks holda null
function verifyToken(token) {
  const [payload, signature] = String(token || "").split(".");
  if (!payload || !signature) return null;
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(payload));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data.exp > Math.floor(Date.now() / 1000) ? data : null;
  } catch {
    return null;
  }
}

/* ---------- Middleware ---------- */
// Authorization: Bearer <token> ni tekshiradi va req.user ni o‘rnatadi
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const data = verifyToken(header.startsWith("Bearer ") ? header.slice(7) : "");
  if (!data) throw new HttpError(401, "Tizimga kiring (token yo‘q yoki muddati tugagan)");
  const user = store.findUserById(data.id);
  if (!user) throw new HttpError(401, "Foydalanuvchi topilmadi, qayta kiring");
  req.user = user;
  return next();
}

// Faqat berilgan rol egasi (masalan "librarian" yoki "student") o‘ta oladi
function requireRole(role) {
  return (req, res, next) =>
    requireAuth(req, res, () => {
      if (req.user.role !== role) throw new HttpError(403, "Bu amal uchun ruxsatingiz yo‘q");
      return next();
    });
}

/* ---------- Marshrutlar ---------- */
function register(app) {
  app.post("/api/auth/login", (req, res) => {
    const { login, password } = req.body || {};
    const user = store.authenticate(login, password); // xato bo‘lsa 400 / 401 tashlaydi
    res.json({ token: createToken(user), user });
  });
}

module.exports = register;
module.exports.requireAuth = requireAuth;
module.exports.requireRole = requireRole;
module.exports.createToken = createToken;
module.exports.verifyToken = verifyToken;
