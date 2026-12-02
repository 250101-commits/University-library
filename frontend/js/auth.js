/* ============================================================
   auth.js — kirish/chiqish, rolni tekshirish, umumiy header va footer
   ============================================================ */

function getUser() {
  try { return JSON.parse(localStorage.getItem("user")); } catch (e) { return null; }
}

function saveSession(token, user) {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  location.href = "login.html";
}

// Sahifa faqat kirgan foydalanuvchilar uchun. role = "librarian" bo'lsa faqat kutubxonachi.
// true qaytarsa — sahifani davom ettirish mumkin.
function requireLogin(role) {
  const user = getUser();
  if (!user) {
    const next = encodeURIComponent(location.pathname.split("/").pop() + location.search);
    location.href = "login.html?next=" + next;
    return false;
  }
  if (role && user.role !== role) {
    document.getElementById("app").innerHTML =
      `<div class="panel" style="max-width:28rem;margin:3rem auto;text-align:center">
        <h1 style="font-size:1.4rem;margin-bottom:.5rem">Ruxsat yo‘q</h1>
        <p class="muted" style="margin-bottom:1rem">Bu sahifa faqat kutubxonachilar uchun.</p>
        <a class="btn" href="index.html">Bosh sahifaga qaytish</a>
      </div>`;
    return false;
  }
  return true;
}

/* ---------- Header va footer ---------- */
const NAV_LINKS = [
  { key: "fanlar", href: "index.html#fanlar", label: "Fanlar" },
  { key: "badiiy", href: "index.html#badiiy", label: "Badiiy adabiyotlar" },
  { key: "maqolalar", href: "index.html#maqolalar", label: "Maqolalar" },
  { key: "leaderboard", href: "index.html#leaderboard", label: "Leaderboard" },
  { key: "profil", href: "my-loans.html", label: "Profil" },
];

// active — qaysi menyu band ekanini bildiradi: "fanlar", "badiiy", "profil", "admin" ...
function renderHeader(active) {
  const user = getUser();
  const links = [...NAV_LINKS];
  if (user && user.role === "librarian") {
    links.push({ key: "admin", href: "librarian.html", label: "Admin panel" });
  }

  const navHTML = links
    .map((l) => `<a href="${l.href}" class="${l.key === active ? "active" : ""}" ${l.key === active ? 'aria-current="page"' : ""}>${esc(l.label)}</a>`)
    .join("");

  const rightHTML = user
    ? `<div class="user-chip">
         <span class="avatar">${esc(initials(user.name))}</span>
         <span class="user-info"><b>${esc(user.name.split(" ")[0])}</b><small>${user.role === "librarian" ? "Kutubxonachi" : "Talaba"}</small></span>
         <button class="btn btn-outline btn-sm" id="logout-btn">Chiqish</button>
       </div>`
    : `<a class="btn btn-sm" href="login.html">Kirish</a>`;

  document.getElementById("header").innerHTML = `
    <header class="site-header">
      <div class="container header-inner">
        <a class="brand" href="index.html#fanlar">
          <span class="brand-logo" aria-hidden="true">📚</span>
          <span>Universitet<br><span style="font-weight:600">kutubxonasi</span></span>
        </a>
        <nav class="nav" id="nav" aria-label="Asosiy menyu">${navHTML}</nav>
        <div class="header-right">
          ${rightHTML}
          <button class="btn btn-outline btn-icon burger" id="burger" aria-label="Menyuni ochish">☰</button>
        </div>
      </div>
    </header>`;

  $("#burger").addEventListener("click", () => $("#nav").classList.toggle("open"));
  $$("#nav a").forEach((a) => a.addEventListener("click", () => $("#nav").classList.remove("open")));
  const out = $("#logout-btn");
  if (out) out.addEventListener("click", logout);
}

function renderFooter() {
  const el = document.getElementById("footer");
  if (el) {
    el.innerHTML = `<footer class="site-footer">© 2026 Universitet kutubxonasi. Kitoblarni faqat kutubxonadan olib ketish mumkin.</footer>`;
  }
}

/* ---------- Login sahifasi (login.html) ---------- */
function initLogin() {
  renderHeader("");
  renderFooter();

  // Allaqachon kirgan bo'lsa — bosh sahifaga
  if (getUser()) { location.href = "index.html"; return; }

  if (USE_MOCK) $("#mock-hint").classList.remove("hidden");

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const login = $("#login").value.trim();
    const password = $("#password").value;
    const errorBox = $("#login-error");
    const btn = $("#login-btn");
    errorBox.textContent = "";
    btn.disabled = true;
    try {
      const data = await api.login(login, password);
      saveSession(data.token, data.user);
      // Qayerdan kelgan bo'lsa o'sha yerga qaytish (faqat sayt ichida)
      const next = new URLSearchParams(location.search).get("next");
      const safe = next && !/^([a-z]+:)?\/\//i.test(next) && !next.startsWith("/");
      if (safe) location.href = next;
      else location.href = data.user.role === "librarian" ? "librarian.html" : "index.html";
    } catch (err) {
      errorBox.textContent = err.message;
      btn.disabled = false;
    }
  });
}

if (document.body.dataset.page === "login") initLogin();
