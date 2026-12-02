/* ============================================================
   api.js — backend bilan ishlash + yordamchi funksiyalar
   Boshqa barcha js fayllar shu fayldagi `api` obyektidan foydalanadi.

   MUHIM: Backend tayyor bo'lmaguncha USE_MOCK = true qoldiring.
   Shunda sayt backendsiz, brauzer xotirasida (localStorage) ishlaydi.
   Backend tayyor bo'lgach USE_MOCK = false qiling.
   ============================================================ */

const USE_MOCK = true;
const API_URL = "http://localhost:3000/api";

/* ---------- Doimiy ro'yxatlar ---------- */
const SUBJECTS = [
  { slug: "informatika-metodikasi", name: "Informatika metodikasi", icon: "🎓", description: "Informatikani o‘qitish nazariyasi va amaliyoti" },
  { slug: "chiziqli-algebra", name: "Chiziqli algebra", icon: "∑", description: "Matritsalar, vektor fazolar va tenglamalar tizimi" },
  { slug: "ingliz-tili", name: "Ingliz tili", icon: "Aa", description: "Grammatika, lug‘at va akademik yozuv" },
  { slug: "rus-tili", name: "Rus tili", icon: "Яя", description: "Amaliy rus tili va nutq madaniyati" },
  { slug: "programming", name: "Programming", icon: "</>", description: "Algoritmlar, ma’lumotlar tuzilmasi va dasturlash" },
  { slug: "web-texnology", name: "Web texnology", icon: "🌐", description: "HTML, CSS, JavaScript va zamonaviy freymvorklar" },
];
const GENRES = ["Roman", "Qissa", "She’riyat", "Tarixiy", "Detektiv", "Fantastika"];

const PICKUP_LABEL = { today: "Bugun", tomorrow: "Ertaga" };
const STATUS_LABEL = {
  pending: "Kutilmoqda",
  picked: "Olib ketildi",
  returned: "Qaytarildi",
  cancelled: "Bekor qilindi",
};

/* ============================================================
   1) HAQIQIY API  (backend bilan gaplashadi)

   Backend dasturchilarga beriladigan "shartnoma":
   POST   /api/auth/login          {login, password} -> {token, user}
   GET    /api/books               ?kind=subject|fiction&category=...  -> [book]
   GET    /api/books/:id           -> book
   POST   /api/books               (kutubxonachi) {title, author, kind, category, total_copies}
   PATCH  /api/books/:id           (kutubxonachi) {total_copies}
   DELETE /api/books/:id           (kutubxonachi)
   POST   /api/loans               {book_id, pickup_day}   (bron qilish)
   GET    /api/loans/my            -> [loan]  (joriy foydalanuvchining barcha bronlari)
   POST   /api/loans/:id/cancel    (bronni bekor qilish)
   GET    /api/loans               (kutubxonachi) ?status=pending|picked&day=today
   POST   /api/loans/:id/give      (kutubxonachi) kitob berildi
   POST   /api/loans/:id/return    (kutubxonachi) kitob qaytarildi
   GET    /api/leaderboard         -> [{name, faculty, books_count}]  (oxirgi 30 kun)
   ============================================================ */
async function request(method, path, body) {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem("token");
  if (token) headers["Authorization"] = "Bearer " + token;

  let res;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error("Serverga ulanib bo‘lmadi. Backend ishlayaptimi?");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.message || "Xatolik yuz berdi");
  return data;
}

const realApi = {
  login: (login, password) => request("POST", "/auth/login", { login, password }),
  getBooks: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request("GET", "/books" + (qs ? "?" + qs : ""));
  },
  getBook: (id) => request("GET", "/books/" + id),
  addBook: (book) => request("POST", "/books", book),
  updateCopies: (id, total) => request("PATCH", "/books/" + id, { total_copies: total }),
  deleteBook: (id) => request("DELETE", "/books/" + id),
  reserve: (bookId, day) => request("POST", "/loans", { book_id: bookId, pickup_day: day }),
  myLoans: () => request("GET", "/loans/my"),
  cancelLoan: (id) => request("POST", "/loans/" + id + "/cancel"),
  getLoans: (params = {}) => request("GET", "/loans?" + new URLSearchParams(params).toString()),
  giveLoan: (id) => request("POST", "/loans/" + id + "/give"),
  returnLoan: (id) => request("POST", "/loans/" + id + "/return"),
  leaderboard: () => request("GET", "/leaderboard"),
};

/* ============================================================
   2) MOCK API  (backend yo'q paytda sinash uchun)
   Ma'lumotlar brauzerning localStorage ida saqlanadi.
   Boshidan boshlash uchun: brauzer konsolida  localStorage.clear()
   ============================================================ */
const MOCK_BOOKS = [
  // [nomi, muallif, tur, fan/janr, jami, qolgan]
  ["Informatika o‘qitish metodikasi", "M. Lapchik", "subject", "informatika-metodikasi", 8, 3],
  ["Informatikadan amaliy mashg‘ulotlar", "U. Yuldashev", "subject", "informatika-metodikasi", 5, 0],
  ["Raqamli pedagogika asoslari", "N. Tayloqov", "subject", "informatika-metodikasi", 6, 4],
  ["Chiziqli algebra va analitik geometriya", "T. Jo‘rayev", "subject", "chiziqli-algebra", 10, 6],
  ["Matritsalar nazariyasi", "F. Gantmaxer", "subject", "chiziqli-algebra", 4, 1],
  ["Linear Algebra Done Right", "Sheldon Axler", "subject", "chiziqli-algebra", 3, 2],
  ["English Grammar in Use", "Raymond Murphy", "subject", "ingliz-tili", 12, 5],
  ["Academic Vocabulary in Use", "Michael McCarthy", "subject", "ingliz-tili", 6, 0],
  ["IELTS Cambridge 18", "Cambridge University Press", "subject", "ingliz-tili", 7, 3],
  ["Rus tili amaliy kursi", "L. Raximova", "subject", "rus-tili", 9, 7],
  ["Русский язык и культура речи", "V. Maksimov", "subject", "rus-tili", 5, 2],
  ["Algoritmlar: qurish va tahlil", "T. Kormen", "subject", "programming", 6, 1],
  ["Python dasturlash asoslari", "A. Sayfiyev", "subject", "programming", 10, 4],
  ["Clean Code", "Robert C. Martin", "subject", "programming", 4, 0],
  ["C++ tilida dasturlash", "B. Straustrup", "subject", "programming", 7, 3],
  ["HTML va CSS: veb-saytlar yaratish", "J. Dakett", "subject", "web-texnology", 8, 5],
  ["JavaScript: The Good Parts", "Douglas Crockford", "subject", "web-texnology", 5, 2],
  ["React bilan zamonaviy veb", "S. Karimov", "subject", "web-texnology", 4, 1],
  ["O‘tkan kunlar", "Abdulla Qodiriy", "fiction", "Roman", 10, 3],
  ["Mehrobdan chayon", "Abdulla Qodiriy", "fiction", "Roman", 6, 2],
  ["Kecha va kunduz", "Cho‘lpon", "fiction", "Roman", 5, 0],
  ["Sariq devni minib", "Xudoyberdi To‘xtaboyev", "fiction", "Qissa", 8, 5],
  ["Shum bola", "G‘afur G‘ulom", "fiction", "Qissa", 7, 4],
  ["Xamsa", "Alisher Navoiy", "fiction", "She’riyat", 4, 1],
  ["Tanlangan she’rlar", "Erkin Vohidov", "fiction", "She’riyat", 6, 6],
  ["Yulduzli tunlar", "Pirimqul Qodirov", "fiction", "Tarixiy", 9, 2],
  ["Ulug‘bek xazinasi", "Odil Yoqubov", "fiction", "Tarixiy", 5, 3],
  ["Sherlok Xolms sarguzashtlari", "Artur Konan Doyl", "fiction", "Detektiv", 6, 0],
  ["Sharq ekspressidagi qotillik", "Agata Kristi", "fiction", "Detektiv", 4, 2],
  ["Dyuna", "Frank Gerbert", "fiction", "Fantastika", 3, 1],
  ["Ufq", "Said Ahmad", "fiction", "Roman", 5, 4],
  ["Dunyoning ishlari", "O‘tkir Hoshimov", "fiction", "Qissa", 8, 6],
];

function daysAgo(n, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

function mockSeed() {
  const books = MOCK_BOOKS.map((b, i) => ({
    id: i + 1, title: b[0], author: b[1], kind: b[2], category: b[3],
    total_copies: b[4], available_copies: b[5],
  }));
  const me = { user_id: 1, student_name: "Azizbek Karimov", student_id: "ST-2023-04187" };
  const mk = (id, book_id, who, day, status, created, returned) => ({
    id, book_id, ...who, pickup_day: day, status, created_at: created, returned_at: returned || null,
  });
  const loans = [
    mk(1, 4, me, "today", "pending", daysAgo(0, 9)),
    mk(2, 26, me, "tomorrow", "pending", daysAgo(0, 10)),
    mk(3, 16, me, "today", "picked", daysAgo(1, 15)),
    mk(4, 20, me, "tomorrow", "cancelled", daysAgo(7, 12)),
    mk(5, 12, { user_id: 2, student_name: "Malika Tursunova", student_id: "ST-2022-01145" }, "today", "pending", daysAgo(0, 8)),
    mk(6, 24, { user_id: 3, student_name: "Sardor Ergashev", student_id: "ST-2023-02210" }, "today", "pending", daysAgo(0, 11)),
    mk(7, 9, { user_id: 4, student_name: "Aziza Qodirova", student_id: "ST-2024-00398" }, "today", "pending", daysAgo(0, 11)),
    mk(8, 19, me, "today", "returned", daysAgo(20), daysAgo(14)),
    mk(9, 13, me, "today", "returned", daysAgo(25), daysAgo(23)),
    mk(10, 23, me, "today", "returned", daysAgo(36), daysAgo(35)),
    mk(11, 7, me, "today", "returned", daysAgo(52), daysAgo(50)),
  ];
  return { books, loans };
}

let mockDb = null;
function db() {
  if (!mockDb) {
    try { mockDb = JSON.parse(localStorage.getItem("mock_db")); } catch (e) { mockDb = null; }
    if (!mockDb) mockDb = mockSeed();
  }
  return mockDb;
}
function dbSave() { localStorage.setItem("mock_db", JSON.stringify(mockDb)); }
function findBook(id) { return db().books.find((b) => b.id === Number(id)); }
function withBook(loan) {
  const b = findBook(loan.book_id);
  return { ...loan, book_title: b ? b.title : "O‘chirilgan kitob", book_author: b ? b.author : "" };
}
function mockUserId() {
  const u = JSON.parse(localStorage.getItem("user") || "null");
  return u ? u.id : 0;
}
function mockLoan(id) {
  const l = db().loans.find((x) => x.id === Number(id));
  if (!l) throw new Error("Bron topilmadi");
  return l;
}

const mockApi = {
  async login(login, password) {
    if (!login || !password) throw new Error("Login va parolni kiriting");
    if (login.toLowerCase() === "kutubxonachi") {
      return { token: "mock", user: { id: 100, name: "Kutubxonachi", role: "librarian", student_id: "", faculty: "", group: "" } };
    }
    return {
      token: "mock",
      user: { id: 1, name: "Azizbek Karimov", role: "student", student_id: "ST-2023-04187", faculty: "Matematika va informatika", group: "IT-301" },
    };
  },
  async getBooks(params = {}) {
    return db().books.filter((b) =>
      (!params.kind || b.kind === params.kind) && (!params.category || b.category === params.category)
    );
  },
  async getBook(id) {
    const b = findBook(id);
    if (!b) throw new Error("Kitob topilmadi");
    return b;
  },
  async addBook(book) {
    const total = Number(book.total_copies);
    const id = Math.max(0, ...db().books.map((b) => b.id)) + 1;
    db().books.unshift({ ...book, id, total_copies: total, available_copies: total });
    dbSave();
  },
  async updateCopies(id, total) {
    const b = findBook(id);
    const reserved = b.total_copies - b.available_copies;
    if (total < reserved) throw new Error("Band qilingan nusxalardan kam bo‘lishi mumkin emas");
    b.total_copies = total;
    b.available_copies = total - reserved;
    dbSave();
  },
  async deleteBook(id) {
    db().books = db().books.filter((b) => b.id !== Number(id));
    dbSave();
  },
  async reserve(bookId, day) {
    const b = findBook(bookId);
    const uid = mockUserId();
    if (!b) throw new Error("Kitob topilmadi");
    if (b.available_copies <= 0) throw new Error("Afsuski, bu kitob nusxalari qolmagan");
    if (db().loans.some((l) => l.user_id === uid && l.book_id === b.id && l.status === "pending")) {
      throw new Error("Siz bu kitobni allaqachon band qilgansiz");
    }
    const u = JSON.parse(localStorage.getItem("user"));
    b.available_copies -= 1;
    const id = Math.max(0, ...db().loans.map((l) => l.id)) + 1;
    db().loans.unshift({
      id, book_id: b.id, user_id: uid, student_name: u.name, student_id: u.student_id,
      pickup_day: day, status: "pending", created_at: new Date().toISOString(), returned_at: null,
    });
    dbSave();
  },
  async myLoans() {
    return db().loans.filter((l) => l.user_id === mockUserId()).map(withBook);
  },
  async cancelLoan(id) {
    const l = mockLoan(id);
    if (l.status !== "pending") throw new Error("Faqat kutilayotgan bronni bekor qilish mumkin");
    l.status = "cancelled";
    findBook(l.book_id).available_copies += 1;
    dbSave();
  },
  async getLoans(params = {}) {
    return db().loans
      .filter((l) => (!params.status || l.status === params.status) && (!params.day || l.pickup_day === params.day))
      .map(withBook);
  },
  async giveLoan(id) {
    mockLoan(id).status = "picked";
    dbSave();
  },
  async returnLoan(id) {
    const l = mockLoan(id);
    l.status = "returned";
    l.returned_at = new Date().toISOString();
    const b = findBook(l.book_id);
    if (b) b.available_copies += 1;
    dbSave();
  },
  async leaderboard() {
    return [
      { name: "Malika Tursunova", faculty: "Matematika va informatika", books_count: 14 },
      { name: "Sardor Ergashev", faculty: "Filologiya", books_count: 12 },
      { name: "Aziza Qodirova", faculty: "Xorijiy tillar", books_count: 11 },
      { name: "Bekzod Nurmatov", faculty: "Matematika va informatika", books_count: 9 },
      { name: "Shahnoza Alimova", faculty: "Tarix", books_count: 8 },
      { name: "Jamshid Rahmonov", faculty: "Fizika", books_count: 8 },
      { name: "Nilufar Saidova", faculty: "Filologiya", books_count: 7 },
      { name: "Otabek Islomov", faculty: "Iqtisodiyot", books_count: 6 },
      { name: "Zarina Hamidova", faculty: "Xorijiy tillar", books_count: 6 },
      { name: "Ulug‘bek Sobirov", faculty: "Matematika va informatika", books_count: 5 },
    ];
  },
};

// Barcha fayllar shu `api` dan foydalanadi
const api = USE_MOCK ? mockApi : realApi;

/* ============================================================
   3) YORDAMCHI FUNKSIYALAR
   ============================================================ */

// Matnni HTML ga xavfsiz qo'yish (hujumlardan himoya). Har doim ishlating!
function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function $(selector, root = document) { return root.querySelector(selector); }
function $$(selector, root = document) { return [...root.querySelectorAll(selector)]; }

// Xabar chiqarish: toast("Matn", "success" | "error", "qo'shimcha matn")
function toast(message, type = "info", extra = "") {
  let box = $("#toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    document.body.appendChild(box);
  }
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.innerHTML = esc(message) + (extra ? "<small>" + esc(extra) + "</small>" : "");
  box.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// Kitob muqovasi (rasm yo'q, shuning uchun nomi bo'yicha rang tanlanadi)
const COVER_COLORS = ["#1e3a8a", "#b45309", "#0f766e", "#7c2d12", "#334155", "#1d4ed8", "#9f1239", "#3f6212"];
function coverHTML(book, small = false) {
  const color = COVER_COLORS[Number(book.book_id || book.id || 0) % COVER_COLORS.length];
  const title = book.title || book.book_title;
  const author = book.author || book.book_author;
  if (small) {
    return `<div class="cover sm" style="background:${color}" role="img" aria-label="${esc(title)}"><div class="cover-text"><i></i></div></div>`;
  }
  return `<div class="cover" style="background:${color}" role="img" aria-label="${esc(title)} muqovasi">
    <small>Kutubxona</small>
    <div class="cover-text"><i></i><b>${esc(title)}</b><span>${esc(author)}</span></div>
  </div>`;
}

function categoryName(book) {
  if (book.kind === "subject") {
    const s = SUBJECTS.find((x) => x.slug === book.category);
    return s ? s.name : book.category;
  }
  return book.category;
}

function pad(n) { return String(n).padStart(2, "0"); }
function formatDate(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}
function formatDateTime(iso) {
  const d = new Date(iso);
  return `${formatDate(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function initials(name) {
  return String(name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

function pageHeader(eyebrow, title, description, extraHTML = "") {
  return `<div class="page-header ${extraHTML ? "row" : ""}">
    <div>
      ${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ""}
      <h1>${esc(title)}</h1>
      ${description ? `<p>${esc(description)}</p>` : ""}
    </div>${extraHTML}
  </div>`;
}
