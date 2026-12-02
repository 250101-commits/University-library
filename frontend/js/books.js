/* ============================================================
   books.js — foydalanuvchi sahifalari
   Bitta fayl bir nechta sahifaga xizmat qiladi (<body data-page="..."> bo'yicha):
     index    -> index.html     (Fanlar, Badiiy, Maqolalar, Leaderboard)
     book     -> book.html      (bitta kitob)
     my-loans -> my-loans.html  (Profil)
   ============================================================ */

/* Maqolalar hozircha shu yerda (backend shart emas). Yangisini qo'shish uchun
   ro'yxatga yana bitta { ... } qo'shing. Rasm: img/articles/ papkasiga qo'ying. */
const ARTICLES = [
  { title: "Sun’iy intellekt va oliy ta’limning kelajagi", author: "Dilnoza Rahimova", date: "28-noyabr, 2026", minutes: 7, image: "img/articles/ai-ta-lim.jpg",
    excerpt: "Sun’iy intellekt vositalari talabalarning o‘qish odatlarini qanday o‘zgartirmoqda va o‘qituvchilar bu jarayonga qanday moslashishi kerak?" },
  { title: "Kitobxonlik madaniyatini qanday shakllantirish mumkin", author: "Jasur Abdullayev", date: "21-noyabr, 2026", minutes: 5, image: "img/articles/kitobxonlik.jpg",
    excerpt: "Kuniga atigi 20 daqiqa o‘qish odati bir yilda o‘nlab kitobni tugatishga yordam beradi. Amaliy maslahatlar va tajribalar." },
  { title: "Ilmiy maqola yozish: boshlovchilar uchun qo‘llanma", author: "prof. Nodir Karimov", date: "14-noyabr, 2026", minutes: 10, image: "img/articles/ilmiy-maqola.jpg",
    excerpt: "Mavzu tanlashdan tortib, adabiyotlar sharhi va xulosa yozishgacha — ilmiy maqolaning tuzilishi bosqichma-bosqich tushuntiriladi." },
  { title: "Alisher Navoiy merosi va zamonaviy o‘quvchi", author: "Madina Yusupova", date: "5-noyabr, 2026", minutes: 8, image: "img/articles/alisher-navoiy.jpg",
    excerpt: "“Xamsa” asarlarining bugungi yoshlar uchun ahamiyati va mumtoz adabiyotni o‘qishni osonlashtiradigan yondashuvlar haqida." },
];

/* ============================================================
   Umumiy: kitob kartasi va "Band qilish" oynasi
   ============================================================ */
function bookCardHTML(book, showGenre = false) {
  const out = book.available_copies <= 0;
  return `<article class="book-card">
    <div class="cover-wrap">
      ${coverHTML(book)}
      ${out ? '<span class="badge-out">Qolmagan</span>' : ""}
    </div>
    ${showGenre ? `<span class="pill badge-genre">${esc(book.category)}</span>` : ""}
    <h3><a href="book.html?id=${book.id}">${esc(book.title)}</a></h3>
    <p class="book-author">${esc(book.author)}</p>
    <div class="spacer"></div>
    <p class="stock ${out ? "out" : ""}">${out ? "Kutubxonada qolmagan" : "Kutubxonada: " + book.available_copies + " ta qoldi"}</p>
    <button class="btn btn-block" data-reserve="${book.id}" ${out ? "disabled" : ""}>Band qilish</button>
  </article>`;
}

// Sahifadagi barcha "Band qilish" tugmalarini ulaydi
function bindReserveButtons(root, books) {
  $$("[data-reserve]", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      const book = books.find((b) => b.id === Number(btn.dataset.reserve));
      if (book) openReserveDialog(book);
    });
  });
}

function dayHint(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getDate()}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function openReserveDialog(book) {
  const user = getUser();
  if (!user) {
    toast("Band qilish uchun avval tizimga kiring", "error");
    const next = encodeURIComponent(location.pathname.split("/").pop() + location.search + location.hash);
    setTimeout(() => (location.href = "login.html?next=" + next), 900);
    return;
  }
  if (user.role === "librarian") {
    toast("Kutubxonachi kitob band qila olmaydi", "error", "Talaba hisobi bilan kiring");
    return;
  }

  const dlg = document.createElement("dialog");
  dlg.className = "modal";
  dlg.innerHTML = `
    <h2>Kitobni band qilish</h2>
    <p class="muted" style="font-size:.9rem">Kitobni kutubxonadan olib ketish kunini tanlang.</p>
    <div class="modal-book">
      <div class="thumb">${coverHTML(book, true)}</div>
      <div>
        <b>${esc(book.title)}</b>
        <small>${esc(book.author)}</small>
        <p class="stock">Kutubxonada: ${book.available_copies} ta qoldi</p>
      </div>
    </div>
    <p style="font-size:.85rem;font-weight:500">Olib ketish kuni</p>
    <div class="day-options">
      <label class="day-option"><input type="radio" name="day" value="today" checked><b>Bugun</b><small>${dayHint(0)}</small></label>
      <label class="day-option"><input type="radio" name="day" value="tomorrow"><b>Ertaga</b><small>${dayHint(1)}</small></label>
    </div>
    <p class="note">Kitobni saytdan yuklab olib bo‘lmaydi. Uni talabalik guvohnomangiz bilan kutubxonadan olib ketasiz.</p>
    <div class="modal-actions">
      <button class="btn btn-outline" id="r-cancel">Bekor qilish</button>
      <button class="btn" id="r-ok">Tasdiqlash</button>
    </div>`;
  document.body.appendChild(dlg);
  dlg.showModal();
  dlg.addEventListener("close", () => dlg.remove());
  $("#r-cancel", dlg).addEventListener("click", () => dlg.close());

  $("#r-ok", dlg).addEventListener("click", async () => {
    const day = $("input[name=day]:checked", dlg).value;
    const ok = $("#r-ok", dlg);
    ok.disabled = true;
    try {
      await api.reserve(book.id, day);
      toast("Kitob band qilindi!", "success", `“${book.title}” ni ${day === "today" ? "bugun" : "ertaga"} kutubxonadan olib keting.`);
      dlg.close();
      if (window.refreshPage) window.refreshPage(); // sahifadagi nusxalar sonini yangilash
    } catch (err) {
      toast(err.message, "error");
      ok.disabled = false;
    }
  });
}

/* ============================================================
   index.html — hash orqali sahifalarni almashtirish
   #fanlar            -> fanlar ro'yxati
   #fanlar/<slug>     -> shu fandagi kitoblar
   #badiiy            -> badiiy adabiyotlar
   #maqolalar         -> maqolalar
   #leaderboard       -> reyting
   ============================================================ */
async function route() {
  const app = $("#app");
  const hash = (location.hash || "#fanlar").slice(1);
  const [page, param] = hash.split("/");

  renderHeader(["fanlar", "badiiy", "maqolalar", "leaderboard"].includes(page) ? page : "fanlar");
  app.innerHTML = '<p class="loading">Yuklanmoqda...</p>';
  window.scrollTo(0, 0);

  try {
    if (page === "badiiy") await renderFiction(app);
    else if (page === "maqolalar") renderArticles(app);
    else if (page === "leaderboard") await renderLeaderboard(app);
    else if (param) await renderSubject(app, param);
    else await renderSubjects(app);
  } catch (err) {
    app.innerHTML = `<p class="empty">${esc(err.message)}</p>`;
  }
}

async function renderSubjects(app) {
  const books = await api.getBooks({ kind: "subject" });
  app.innerHTML =
    pageHeader("O‘quv adabiyotlari", "Fanlar", "Fanni tanlang va kerakli darslikni band qiling. Kitobni bugun yoki ertaga kutubxonadan olib ketishingiz mumkin.") +
    `<div class="grid-subjects">` +
    SUBJECTS.map((s) => {
      const count = books.filter((b) => b.category === s.slug).length;
      return `<a class="subject-card" href="#fanlar/${s.slug}">
        <div class="subject-top"><span class="subject-icon" aria-hidden="true">${esc(s.icon)}</span><span class="pill">${count} ta kitob</span></div>
        <div><h3>${esc(s.name)}</h3><p>${esc(s.description)}</p></div>
        <span class="link-primary">Kitoblarni ko‘rish →</span>
      </a>`;
    }).join("") +
    `</div>`;
}

async function renderSubject(app, slug) {
  const subject = SUBJECTS.find((s) => s.slug === slug);
  if (!subject) { app.innerHTML = '<p class="empty">Bunday fan topilmadi.</p>'; return; }
  const books = await api.getBooks({ kind: "subject", category: slug });
  app.innerHTML =
    `<a class="back-link" href="#fanlar">← Barcha fanlar</a>` +
    pageHeader("Fan", subject.name, subject.description) +
    (books.length
      ? `<div class="grid-books">${books.map((b) => bookCardHTML(b)).join("")}</div>`
      : `<p class="empty">Bu fan bo‘yicha hozircha kitoblar yo‘q.</p>`);
  bindReserveButtons(app, books);
}

async function renderFiction(app) {
  const all = await api.getBooks({ kind: "fiction" });
  let mode = "genre", genre = "", author = "", title = "";

  app.innerHTML =
    pageHeader("Kitobxonlar uchun", "Badiiy adabiyotlar", "O‘zbek va jahon adabiyoti durdonalari. Janr, muallif yoki kitob nomi bo‘yicha qidiring.") +
    `<div class="panel">
      <div class="tabs" role="tablist">
        <button class="tab active" data-mode="genre">Janr bo‘yicha</button>
        <button class="tab" data-mode="author">Muallif nomi bo‘yicha</button>
        <button class="tab" data-mode="title">Kitob nomi bo‘yicha</button>
      </div>
      <div class="tab-body" id="controls"></div>
    </div>
    <p class="result-count" id="count" aria-live="polite"></p>
    <div id="results"></div>`;

  const controls = $("#controls");

  function drawControls() {
    if (mode === "genre") {
      controls.innerHTML = `<label class="sr-only" for="f-genre">Janrni tanlang</label>
        <select class="select" id="f-genre" style="max-width:18rem">
          <option value="">Barcha janrlar</option>
          ${GENRES.map((g) => `<option value="${esc(g)}" ${g === genre ? "selected" : ""}>${esc(g)}</option>`).join("")}
        </select>`;
      $("#f-genre").addEventListener("change", (e) => { genre = e.target.value; drawResults(); });
    } else {
      const isAuthor = mode === "author";
      controls.innerHTML = `<label class="sr-only" for="f-text">Qidiruv</label>
        <input class="input" id="f-text" type="search" placeholder="${isAuthor ? "Masalan: Abdulla Qodiriy" : "Masalan: O‘tkan kunlar"}" value="${esc(isAuthor ? author : title)}">`;
      $("#f-text").addEventListener("input", (e) => {
        if (isAuthor) author = e.target.value; else title = e.target.value;
        drawResults();
      });
    }
  }

  function drawResults() {
    let list = all;
    if (mode === "genre" && genre) list = all.filter((b) => b.category === genre);
    if (mode === "author" && author.trim()) list = all.filter((b) => b.author.toLowerCase().includes(author.trim().toLowerCase()));
    if (mode === "title" && title.trim()) list = all.filter((b) => b.title.toLowerCase().includes(title.trim().toLowerCase()));

    $("#count").textContent = list.length + " ta kitob topildi";
    $("#results").innerHTML = list.length
      ? `<div class="grid-books">${list.map((b) => bookCardHTML(b, true)).join("")}</div>`
      : `<p class="empty">Hech narsa topilmadi. Boshqa so‘z bilan qidirib ko‘ring.</p>`;
    bindReserveButtons($("#results"), list);
  }

  $$(".tab", app).forEach((t) =>
    t.addEventListener("click", () => {
      mode = t.dataset.mode;
      $$(".tab", app).forEach((x) => x.classList.toggle("active", x === t));
      drawControls();
      drawResults();
    })
  );

  drawControls();
  drawResults();
}

function renderArticles(app) {
  app.innerHTML =
    pageHeader("Blog", "Maqolalar", "Ta’lim, ilm-fan va kitobxonlik haqida o‘qituvchi va talabalarimizning maqolalari.") +
    `<div class="articles">` +
    ARTICLES.map((a) => `<article class="article">
      <img src="${esc(a.image)}" alt="" loading="lazy">
      <div class="body">
        <div class="meta"><span>👤 ${esc(a.author)}</span><span>📅 ${esc(a.date)}</span><span>⏱ ${a.minutes} daqiqa</span></div>
        <h2>${esc(a.title)}</h2>
        <p>${esc(a.excerpt)}</p>
      </div>
    </article>`).join("") +
    `</div>`;
}

async function renderLeaderboard(app) {
  const list = (await api.leaderboard()).sort((a, b) => b.books_count - a.books_count);
  const top = list.slice(0, 3);
  const rest = list.slice(3);
  const cls = ["first", "second", "third"];
  const order = [1, 0, 2].filter((i) => top[i]); // ko'rinish tartibi: 2, 1, 3

  app.innerHTML =
    pageHeader("Eng faol kitobxonlar", "Leaderboard", "Oxirgi bir oyda kutubxonadan eng ko‘p kitob olgan talabalar reytingi.",
      '<span class="pill pill-secondary" style="align-self:flex-start">Oxirgi oy</span>') +
    (list.length === 0 ? '<p class="empty">Hozircha ma’lumot yo‘q.</p>' : "") +
    `<ol class="podium" aria-label="Eng yaxshi uchlik">` +
    order.map((i) => `<li class="${cls[i]}">
      <div class="who">
        <div class="avatar">${esc(initials(top[i].name))}</div>
        <b>${esc(top[i].name)}</b><small>${esc(top[i].faculty)}</small>
        <p class="cnt">${top[i].books_count} ta kitob</p>
      </div>
      <div class="step" aria-hidden="true">${i + 1}</div>
    </li>`).join("") +
    `</ol>` +
    (rest.length
      ? `<div class="table-wrap lb-table"><table>
        <thead><tr><th style="width:4rem">O‘rin</th><th>Ism</th><th class="col-sm">Fakultet</th><th class="t-right">Olingan kitoblar soni</th></tr></thead>
        <tbody>${rest.map((e, i) => `<tr>
          <td><span class="rank-dot">${i + 4}</span></td>
          <td><div class="name-cell"><span class="avatar primary">${esc(initials(e.name))}</span>${esc(e.name)}</div></td>
          <td class="col-sm muted">${esc(e.faculty)}</td>
          <td class="t-right num">${e.books_count}</td>
        </tr>`).join("")}</tbody></table></div>`
      : "");
}

function initIndex() {
  renderFooter();
  window.refreshPage = route;
  window.addEventListener("hashchange", route);
  route();
}

/* ============================================================
   book.html?id=5 — bitta kitob sahifasi
   ============================================================ */
async function initBook() {
  renderFooter();
  window.refreshPage = initBook;
  renderHeader("fanlar");
  const app = $("#app");
  const id = new URLSearchParams(location.search).get("id");
  try {
    const book = await api.getBook(id);
    const out = book.available_copies <= 0;
    document.title = book.title + " — Universitet kutubxonasi";
    app.innerHTML = `
      <a class="back-link" href="${book.kind === "fiction" ? "index.html#badiiy" : "index.html#fanlar/" + esc(book.category)}">← Orqaga</a>
      <div class="book-detail">
        <div>${coverHTML(book)}</div>
        <div class="info">
          <span class="pill">${esc(categoryName(book))}</span>
          <h1>${esc(book.title)}</h1>
          <p class="muted">${esc(book.author)}</p>
          <p class="stock ${out ? "out" : ""}" style="font-size:1rem">
            ${out ? "Kutubxonada qolmagan" : "Kutubxonada: " + book.available_copies + " ta qoldi"}
            <span class="muted" style="font-weight:400"> (jami ${book.total_copies} nusxa)</span>
          </p>
          <button class="btn" id="reserve-btn" ${out ? "disabled" : ""}>Band qilish</button>
          <p class="note">Kitob saytdan olinmaydi — faqat band qilinadi va bugun yoki ertaga kutubxonadan olib ketiladi.</p>
        </div>
      </div>`;
    $("#reserve-btn").addEventListener("click", () => openReserveDialog(book));
  } catch (err) {
    app.innerHTML = `<p class="empty">${esc(err.message)}</p>`;
  }
}

/* ============================================================
   my-loans.html — Profil: o'qigan va band qilingan kitoblar
   ============================================================ */
async function initMyLoans() {
  renderFooter();
  renderHeader("profil");
  if (!requireLogin()) return;
  window.refreshPage = initMyLoans;

  const app = $("#app");
  const user = getUser();
  let tab = window.__loansTab || "read";

  try {
    const loans = await api.myLoans();
    const read = loans.filter((l) => l.status === "returned");
    const reserved = loans.filter((l) => l.status !== "returned");

    const itemMain = (l, sideText) => `<div class="item-main">
        <div class="thumb">${coverHTML(l, true)}</div>
        <div><b>${esc(l.book_title)}</b><small>${esc(l.book_author)}${sideText ? " · " + sideText : ""}</small></div>
      </div>`;

    const readHTML = read.length
      ? `<ul class="list">${read.map((l) => `<li>${itemMain(l)}
          <div class="item-side muted" style="font-size:.85rem">Qaytarilgan: ${formatDate(l.returned_at)}</div></li>`).join("")}</ul>`
      : `<p class="empty">Hozircha o‘qilgan kitoblar yo‘q.</p>`;

    const reservedHTML = reserved.length
      ? `<ul class="list">${reserved.map((l) => `<li>${itemMain(l, "Olib ketish: " + PICKUP_LABEL[l.pickup_day] + " · " + formatDateTime(l.created_at))}
          <div class="item-side">
            <span class="status ${l.status}">${STATUS_LABEL[l.status]}</span>
            ${l.status === "pending" ? `<button class="btn btn-outline btn-sm btn-danger-text" data-cancel="${l.id}">Bronni bekor qilish</button>` : ""}
          </div></li>`).join("")}</ul>`
      : `<p class="empty">Hozircha band qilingan kitoblar yo‘q.</p>`;

    app.innerHTML = `
      <section class="hero">
        <div class="hero-inner">
          <div class="avatar">${esc(initials(user.name))}</div>
          <div>
            <h1>${esc(user.name)}</h1>
            <dl>
              ${user.student_id ? `<div>🪪 ${esc(user.student_id)}</div>` : ""}
              ${user.faculty ? `<div>🎓 ${esc(user.faculty)}</div>` : ""}
              ${user.group ? `<div>👥 ${esc(user.group)}-guruh</div>` : ""}
            </dl>
          </div>
        </div>
      </section>
      <div class="tabs">
        <button class="tab ${tab === "read" ? "active" : ""}" data-tab="read">O‘qigan kitoblarim<span class="count">${read.length}</span></button>
        <button class="tab ${tab === "reserved" ? "active" : ""}" data-tab="reserved">Band qilingan kitoblarim<span class="count">${reserved.length}</span></button>
      </div>
      <div style="padding-top:1rem">
        <div id="tab-read" class="${tab === "read" ? "" : "hidden"}">${readHTML}</div>
        <div id="tab-reserved" class="${tab === "reserved" ? "" : "hidden"}">${reservedHTML}</div>
      </div>`;

    $$(".tab", app).forEach((t) =>
      t.addEventListener("click", () => {
        tab = window.__loansTab = t.dataset.tab;
        $$(".tab", app).forEach((x) => x.classList.toggle("active", x === t));
        $("#tab-read").classList.toggle("hidden", tab !== "read");
        $("#tab-reserved").classList.toggle("hidden", tab !== "reserved");
      })
    );

    $$("[data-cancel]", app).forEach((btn) =>
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await api.cancelLoan(btn.dataset.cancel);
          toast("Bron bekor qilindi", "success");
          initMyLoans();
        } catch (err) {
          toast(err.message, "error");
          btn.disabled = false;
        }
      })
    );
  } catch (err) {
    app.innerHTML = `<p class="empty">${esc(err.message)}</p>`;
  }
}

/* ---------- Qaysi sahifa ekanini aniqlab, mos funksiyani ishga tushirish ---------- */
const PAGE = document.body.dataset.page;
if (PAGE === "index") initIndex();
else if (PAGE === "book") initBook();
else if (PAGE === "my-loans") initMyLoans();
