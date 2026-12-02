/* ============================================================
   librarian.js — kutubxonachi paneli (librarian.html)
   - kitob qo'shish / o'chirish / nusxalar sonini o'zgartirish
   - bugungi bronlar: "Berildi" tugmasi
   - qaytarilishi kutilayotgan kitoblar: "Qaytarildi" tugmasi
   ============================================================ */

let allBooks = [];
let search = "";

async function initLibrarian() {
  renderFooter();
  renderHeader("admin");
  if (!requireLogin("librarian")) return;

  $("#app").innerHTML = `
    ${pageHeader("Kutubxonachi", "Admin panel", "Kitoblar fondini boshqaring va bugungi bronlarni bering.",
      '<button class="btn" id="add-btn" style="align-self:flex-start">+ Kitob qo‘shish</button>')}
    <div class="admin-grid">
      <section>
        <div class="section-head">
          <h2 id="books-title">Kitoblar</h2>
          <input class="input" id="admin-search" type="search" placeholder="Nomi, muallif yoki fan..." aria-label="Kitob qidirish">
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr>
              <th style="width:4rem">Muqova</th><th>Nomi</th><th class="col-md">Muallif</th><th class="col-lg">Fan/janr</th>
              <th class="t-center">Jami nusxa</th><th class="t-center">Qolgan</th><th class="t-right">Amallar</th>
            </tr></thead>
            <tbody id="books-body"></tbody>
          </table>
        </div>
      </section>
      <div class="side-stack">
        <section><h2>Bugungi bronlar <span class="count-badge" id="today-count">0</span></h2><div id="today-box" style="margin-top:1rem"></div></section>
        <section><h2>Qaytarilishi kutilmoqda <span class="count-badge" id="picked-count">0</span></h2><div id="picked-box" style="margin-top:1rem"></div></section>
      </div>
    </div>`;

  $("#add-btn").addEventListener("click", openAddDialog);
  $("#admin-search").addEventListener("input", (e) => { search = e.target.value; drawBooks(); });

  await Promise.all([loadBooks(), loadLoans()]);
}

/* ---------- Kitoblar jadvali ---------- */
async function loadBooks() {
  try {
    allBooks = await api.getBooks();
    drawBooks();
  } catch (err) {
    $("#books-body").innerHTML = `<tr><td colspan="7" class="t-center muted">${esc(err.message)}</td></tr>`;
  }
}

function drawBooks() {
  const q = search.trim().toLowerCase();
  const list = !q ? allBooks : allBooks.filter((b) =>
    b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || categoryName(b).toLowerCase().includes(q)
  );
  $("#books-title").textContent = `Kitoblar (${allBooks.length})`;

  if (!list.length) {
    $("#books-body").innerHTML = `<tr><td colspan="7" class="t-center muted" style="padding:2.5rem">Hech narsa topilmadi</td></tr>`;
    return;
  }

  $("#books-body").innerHTML = list.map((b) => {
    const reserved = b.total_copies - b.available_copies;
    return `<tr>
      <td><div style="width:2.5rem">${coverHTML(b, true)}</div></td>
      <td style="max-width:14rem"><b style="font-weight:500">${esc(b.title)}</b><div class="muted col-md-hide" style="font-size:.75rem">${esc(b.author)}</div></td>
      <td class="col-md muted">${esc(b.author)}</td>
      <td class="col-lg"><span class="pill pill-secondary">${esc(categoryName(b))}</span></td>
      <td><div class="copies-ctl">
        <button class="btn btn-outline btn-xs" data-minus="${b.id}" ${b.total_copies <= reserved || b.total_copies <= 1 ? "disabled" : ""} aria-label="Nusxani kamaytirish">−</button>
        <span>${b.total_copies}</span>
        <button class="btn btn-outline btn-xs" data-plus="${b.id}" aria-label="Nusxani ko‘paytirish">+</button>
      </div></td>
      <td class="t-center num" style="color:${b.available_copies === 0 ? "var(--danger)" : "var(--primary)"}">${b.available_copies}</td>
      <td class="t-right"><button class="btn btn-ghost btn-sm btn-danger-text" data-del="${b.id}">O‘chirish</button></td>
    </tr>`;
  }).join("");

  $$("[data-plus]").forEach((btn) => btn.addEventListener("click", () => changeCopies(btn.dataset.plus, +1)));
  $$("[data-minus]").forEach((btn) => btn.addEventListener("click", () => changeCopies(btn.dataset.minus, -1)));
  $$("[data-del]").forEach((btn) => btn.addEventListener("click", () => deleteBook(btn.dataset.del)));
}

async function changeCopies(id, delta) {
  const book = allBooks.find((b) => b.id === Number(id));
  try {
    await api.updateCopies(id, book.total_copies + delta);
    await loadBooks();
  } catch (err) {
    toast(err.message, "error");
  }
}

async function deleteBook(id) {
  const book = allBooks.find((b) => b.id === Number(id));
  if (!confirm(`“${book.title}” kutubxona fondidan butunlay o‘chiriladi. Davom etasizmi?`)) return;
  try {
    await api.deleteBook(id);
    toast("Kitob o‘chirildi", "success", book.title);
    await Promise.all([loadBooks(), loadLoans()]);
  } catch (err) {
    toast(err.message, "error");
  }
}

/* ---------- Kitob qo'shish oynasi ---------- */
function openAddDialog() {
  const dlg = document.createElement("dialog");
  dlg.className = "modal";
  dlg.innerHTML = `
    <h2>Yangi kitob qo‘shish</h2>
    <p class="muted" style="font-size:.9rem;margin-bottom:1rem">Kitob ma’lumotlarini kiriting.</p>
    <form id="add-form" novalidate>
      <div class="field"><label for="n-title">Nomi</label><input class="input" id="n-title" placeholder="Kitob nomi" required></div>
      <div class="field"><label for="n-author">Muallif</label><input class="input" id="n-author" placeholder="Muallif ismi" required></div>
      <div class="field"><label for="n-cat">Fan yoki janr</label>
        <select class="select" id="n-cat" required>
          <option value="">Tanlang</option>
          <optgroup label="Fanlar">${SUBJECTS.map((s) => `<option value="subject:${s.slug}">${esc(s.name)}</option>`).join("")}</optgroup>
          <optgroup label="Badiiy janrlar">${GENRES.map((g) => `<option value="fiction:${esc(g)}">${esc(g)}</option>`).join("")}</optgroup>
        </select>
      </div>
      <div class="field"><label for="n-copies">Nusxalar soni</label><input class="input" id="n-copies" type="number" min="1" value="1" required></div>
      <p class="form-error" id="n-error" role="alert"></p>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" id="n-cancel">Bekor qilish</button>
        <button type="submit" class="btn">Saqlash</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  dlg.showModal();
  dlg.addEventListener("close", () => dlg.remove());
  $("#n-cancel", dlg).addEventListener("click", () => dlg.close());

  $("#add-form", dlg).addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = $("#n-title", dlg).value.trim();
    const author = $("#n-author", dlg).value.trim();
    const cat = $("#n-cat", dlg).value;
    const copies = Number($("#n-copies", dlg).value);
    if (!title || !author || !cat || !Number.isInteger(copies) || copies < 1) {
      $("#n-error", dlg).textContent = "Iltimos, barcha maydonlarni to‘g‘ri to‘ldiring.";
      return;
    }
    const [kind, category] = cat.split(":");
    try {
      await api.addBook({ title, author, kind, category, total_copies: copies });
      toast("Kitob qo‘shildi", "success", title);
      dlg.close();
      loadBooks();
    } catch (err) {
      $("#n-error", dlg).textContent = err.message;
    }
  });
}

/* ---------- Bronlar ---------- */
async function loadLoans() {
  try {
    const [today, picked] = await Promise.all([
      api.getLoans({ status: "pending", day: "today" }),
      api.getLoans({ status: "picked" }),
    ]);
    drawLoanList("#today-box", "#today-count", today, "give", "Berildi", "Bugun uchun kutilayotgan bronlar yo‘q");
    drawLoanList("#picked-box", "#picked-count", picked, "return", "Qaytarildi", "Qaytarilishi kutilayotgan kitoblar yo‘q");
  } catch (err) {
    $("#today-box").innerHTML = `<p class="empty">${esc(err.message)}</p>`;
  }
}

function drawLoanList(boxSel, countSel, loans, action, btnText, emptyText) {
  $(countSel).textContent = loans.length;
  $(boxSel).innerHTML = loans.length
    ? `<ul class="mini-list">${loans.map((l) => `<li>
        <div class="grow">
          <b>${esc(l.book_title)}</b>
          <small>${esc(l.student_name)} · ${esc(l.student_id)}</small>
          <small>${formatDateTime(l.created_at)}</small>
        </div>
        <button class="btn btn-sm" data-${action}="${l.id}">${btnText}</button>
      </li>`).join("")}</ul>`
    : `<p class="empty" style="padding:1.5rem">${emptyText}</p>`;

  $$(`[data-${action}]`, $(boxSel)).forEach((btn) =>
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        if (action === "give") await api.giveLoan(btn.dataset.give);
        else await api.returnLoan(btn.dataset.return);
        toast(action === "give" ? "Kitob berildi" : "Kitob qaytarildi", "success");
        await Promise.all([loadBooks(), loadLoans()]);
      } catch (err) {
        toast(err.message, "error");
        btn.disabled = false;
      }
    })
  );
}

initLibrarian();
