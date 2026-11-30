const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "university_library_secret_key";

app.use(express.json());

// Vaqtinchalik xotira (sherigingiz DB model/ulagichni qo'shgach, shu qism bazaga ko'chiriladi)
const users = [];
const loans = [];

// 1. Server holatini tekshirish
app.get("/", (req, res) => {
  res.status(200).json({
    project: "University Library Backend",
    status: "ok",
    endpoints: [
      "GET /",
      "POST /api/auth/register",
      "POST /api/auth/login",
      "GET /api/auth/me",
      "POST /api/loans/borrow",
      "POST /api/loans/return",
      "GET /api/loans/my",
    ],
  });
});

// 2. Foydalanuvchini ro'yxatdan o'tkazish
app.post("/api/auth/register", async (req, res, next) => {
  try {
    const { name, email, password, role = "student" } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Ism, email va parol kiritilishi shart",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = users.find((u) => u.email === normalizedEmail);
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Bu email bilan foydalanuvchi allaqachon mavjud",
      });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const newUser = {
      id: users.length + 1,
      name: String(name).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: role === "librarian" ? "librarian" : "student",
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);

    return res.status(201).json({
      success: true,
      message: "Ro'yxatdan o'tish muvaffaqiyatli yakunlandi",
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

// 3. Tizimga kirish (JWT token qaytaradi)
app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email va parolni kiriting",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = users.find((u) => u.email === normalizedEmail);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Email yoki parol noto'g'ri",
      });
    }

    const isPasswordValid = await bcrypt.compare(String(password), user.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Email yoki parol noto'g'ri",
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.status(200).json({
      success: true,
      message: "Tizimga muvaffaqiyatli kirdingiz",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

// 4. JWT tokenni tekshirish middleware
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Avtorizatsiya tokeni (Bearer) yuborilmagan",
    });
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: "Token noto'g'ri yoki muddati tugagan",
    });
  }
}

// 5. Joriy foydalanuvchi profili
app.get("/api/auth/me", authMiddleware, (req, res) => {
  const user = users.find((u) => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: "Foydalanuvchi topilmadi",
    });
  }

  return res.status(200).json({
    success: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

// 6. Kitob olish (Borrow)
app.post("/api/loans/borrow", authMiddleware, (req, res) => {
  const { bookId } = req.body;

  if (!bookId) {
    return res.status(400).json({
      success: false,
      message: "bookId maydoni majburiy",
    });
  }

  const alreadyBorrowed = loans.find(
    (loan) => loan.bookId === String(bookId) && loan.status === "borrowed"
  );
  if (alreadyBorrowed) {
    return res.status(409).json({
      success: false,
      message: "Ushbu kitob hozir boshqa foydalanuvchida",
    });
  }

  const newLoan = {
    id: loans.length + 1,
    bookId: String(bookId),
    userId: req.user.id,
    userEmail: req.user.email,
    status: "borrowed",
    borrowedAt: new Date().toISOString(),
    returnedAt: null,
  };

  loans.push(newLoan);

  return res.status(201).json({
    success: true,
    message: "Kitob muvaffaqiyatli olindi",
    loan: newLoan,
  });
});

// 7. Kitobni qaytarish (Return)
app.post("/api/loans/return", authMiddleware, (req, res) => {
  const { bookId } = req.body;

  if (!bookId) {
    return res.status(400).json({
      success: false,
      message: "bookId maydoni majburiy",
    });
  }

  const activeLoan = loans.find(
    (loan) =>
      loan.bookId === String(bookId) &&
      loan.userId === req.user.id &&
      loan.status === "borrowed"
  );

  if (!activeLoan) {
    return res.status(404).json({
      success: false,
      message: "Sizda bu bookId bo'yicha qaytariladigan faol kitob topilmadi",
    });
  }

  activeLoan.status = "returned";
  activeLoan.returnedAt = new Date().toISOString();

  return res.status(200).json({
    success: true,
    message: "Kitob qaytarildi",
    loan: activeLoan,
  });
});

// 8. Foydalanuvchining olgan kitoblari ro'yxati
app.get("/api/loans/my", authMiddleware, (req, res) => {
  const myLoans = loans.filter((loan) => loan.userId === req.user.id);
  return res.status(200).json({
    success: true,
    loans: myLoans,
  });
});

// 9. Mavjud bo'lmagan manzil (404)
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Bunday endpoint mavjud emas",
  });
});

// 10. Markazlashgan xato boshqaruvchi (500)
app.use((err, req, res, next) => {
  console.error("Server xatosi:", err);
  res.status(500).json({
    success: false,
    message: "Ichki server xatosi yuz berdi",
  });
});

app.listen(PORT, () => {
  console.log(`Server ishga tushdi: http://localhost:${PORT}`);
});