/* ============================================================
   server.js — Backend 1 (lider): server, router va marshrutlarni ulash

   Ishga tushirish:   cd backend && node server.js      (yoki: npm start)
   Manzil:            http://localhost:3000      (frontend ham shu yerdan ochiladi)
   Qo‘shimcha paket (npm install) KERAK EMAS — faqat Node.js ichki modullari.

   ---------- Backend 2 (books.js) uchun qisqa qo‘llanma ----------
   routes/books.js quyidagi ko‘rinishda bo‘lishi kerak:

     const store = require("../../database/db");
     const { requireAuth, requireRole } = require("./auth");

     module.exports = function (app) {
       app.get("/api/books", (req, res) => {
         res.json(store.listBooks({ kind: req.query.kind, category: req.query.category }));
       });
       app.post("/api/books", requireRole("librarian"), (req, res) => {
         res.json(store.addBook(req.body), 201);
       });
     };

   Handlerda mavjud obyektlar:
     req.query   — ?kind=subject  ->  { kind: "subject" }
     req.params  — /api/books/:id ->  { id: "5" }
     req.body    — JSON tanasi (POST / PATCH uchun)
     req.user    — requireAuth / requireRole dan keyin: { id, name, role, ... }
     res.json(data, status = 200)
   Xatolik: `throw new store.HttpError(404, "Kitob topilmadi")` — server o‘zi {error} qaytaradi.
   ============================================================ */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { DB_PATH, HttpError } = require("../database/db");

const PORT = Number(process.env.PORT) || 3000;
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");
const MAX_BODY = 1024 * 1024; // 1 MB

/* ============================================================
   Mini-router (Express o‘rniga)
   ============================================================ */
const routes = [];

function addRoute(method, pattern, handlers) {
  const keys = [];
  const source = pattern.replace(/:([A-Za-z_]+)/g, (_, key) => {
    keys.push(key);
    return "([^/]+)";
  });
  routes.push({ method, keys, regex: new RegExp(`^${source}/?$`), handlers });
}

const app = {
  get: (pattern, ...handlers) => addRoute("GET", pattern, handlers),
  post: (pattern, ...handlers) => addRoute("POST", pattern, handlers),
  patch: (pattern, ...handlers) => addRoute("PATCH", pattern, handlers),
  delete: (pattern, ...handlers) => addRoute("DELETE", pattern, handlers),
};

// Handlerlar zanjirini ketma-ket bajaradi (middleware -> asosiy handler)
async function runChain(handlers, req, res) {
  let i = 0;
  const next = async () => {
    const handler = handlers[i++];
    if (handler) await handler(req, res, next);
  };
  await next();
}

/* ============================================================
   Yordamchilar
   ============================================================ */
function sendJson(res, data, status = 200) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function setCors(res) {
  // Frontend boshqa portdan (masalan Live Server :5500) ochilsa ham ishlashi uchun
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, "So‘rov juda katta"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new HttpError(400, "Noto‘g‘ri JSON formati"));
      }
    });
    req.on("error", reject);
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
};

// Frontend fayllarini beradi (papkadan tashqariga chiqib ketishdan himoyalangan)
function serveStatic(pathname, res) {
  const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const file = path.resolve(FRONTEND_DIR, rel);
  if (file !== FRONTEND_DIR && !file.startsWith(FRONTEND_DIR + path.sep)) {
    return sendJson(res, { error: "Taqiqlangan yo‘l" }, 403);
  }
  fs.readFile(file, (err, data) => {
    if (err) return sendJson(res, { error: "Sahifa topilmadi" }, 404);
    res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(data);
  });
}

/* ============================================================
   Marshrutlarni ulash (routes/*.js)
   Har bir fayl `module.exports = function (app) { ... }` bo‘lishi kerak.
   ============================================================ */
const notReady = []; // hali yozilmagan route fayllar (masalan books.js)

for (const name of ["auth", "books", "loans"]) {
  const mod = require(`./routes/${name}`);
  if (typeof mod === "function") {
    mod(app);
  } else {
    notReady.push(name);
    console.warn(`⚠  routes/${name}.js hali yozilmagan — /api/${name} so‘rovlari 501 qaytaradi`);
  }
}

/* ============================================================
   Server
   ============================================================ */
const server = http.createServer(async (req, res) => {
  setCors(res);
  res.json = (data, status = 200) => sendJson(res, data, status);

  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }

    const url = new URL(req.url, "http://localhost");
    const pathname = decodeURIComponent(url.pathname);
    req.query = Object.fromEntries(url.searchParams);
    req.params = {};
    req.body = {};

    // /api bo‘lmagan so‘rovlar — frontend fayllari
    if (!pathname.startsWith("/api")) {
      if (req.method !== "GET" && req.method !== "HEAD") return res.json({ error: "Ruxsat etilmagan metod" }, 405);
      return serveStatic(pathname, res);
    }

    let pathMatched = false;
    for (const route of routes) {
      const match = route.regex.exec(pathname);
      if (!match) continue;
      pathMatched = true;
      if (route.method !== req.method) continue;

      route.keys.forEach((key, i) => (req.params[key] = decodeURIComponent(match[i + 1])));
      if (req.method !== "GET") req.body = await readJsonBody(req);
      return await runChain(route.handlers, req, res);
    }

    if (pathMatched) return res.json({ error: "Ruxsat etilmagan metod" }, 405);
    if (notReady.some((name) => pathname.startsWith(`/api/${name}`))) {
      return res.json({ error: "Bu bo‘lim hali tayyor emas" }, 501);
    }
    res.json({ error: "Bunday yo‘l mavjud emas" }, 404);
  } catch (err) {
    const status = err.status || (err instanceof URIError ? 400 : 500);
    if (status === 500) console.error(err);
    if (!res.headersSent) {
      res.json({ error: status === 500 ? "Serverda ichki xatolik" : err.message }, status);
    }
  }
});

server.listen(PORT, () => {
  console.log(`✅ Server ishga tushdi: http://localhost:${PORT}`);
  console.log(`   Baza: ${DB_PATH}`);
});
