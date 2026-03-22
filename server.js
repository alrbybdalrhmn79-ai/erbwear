const express = require("express");
const session = require("express-session");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

const dataDir = path.join(__dirname, "data");
const messagesDir = path.join(__dirname, "messages");
const inboxFile = path.join(messagesDir, "inbox.txt");
const uploadsDir = path.join(__dirname, "uploads");
const productsFile = path.join(dataDir, "products.json");
const ordersFile = path.join(dataDir, "orders.json");
const usersFile = path.join(dataDir, "users.json");

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    return fallback;
  }
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
}

ensureDir(dataDir);
ensureDir(messagesDir);
ensureDir(uploadsDir);
if (!fs.existsSync(inboxFile)) fs.writeFileSync(inboxFile, "", "utf8");

if (!fs.existsSync(productsFile)) {
  writeJson(productsFile, [
    {
      id: crypto.randomUUID(),
      name: "ERB Oversized Tee",
      description: "Soft premium cotton, perfect daily fit.",
      originalPrice: 850,
      discountPrice: 599,
      stock: 18,
      badge: "Hot Deal",
      image: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80"
    }
  ]);
}

if (!fs.existsSync(ordersFile)) {
  writeJson(ordersFile, []);
}

if (!fs.existsSync(usersFile)) {
  const defaultPassword = process.env.ADMIN_PASSWORD || "ChangeMeNow123";
  const passwordHash = bcrypt.hashSync(defaultPassword, 10);
  writeJson(usersFile, [{ username: "admin", passwordHash }]);
  console.log("Default admin user created.");
  console.log("Username: admin");
  console.log(`Password: ${defaultPassword}`);
  console.log("Set ADMIN_PASSWORD env var to customize.");
}

app.use(express.json({ limit: "2mb" }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "erb_wear_session_secret_change_me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: 1000 * 60 * 60 * 8
    }
  })
);

app.use("/uploads", express.static(uploadsDir));
app.use(express.static(__dirname));

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || ".jpg");
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    }
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith("image/")) {
      cb(new Error("Only image files are allowed."));
      return;
    }
    cb(null, true);
  }
});

function requireAuth(req, res, next) {
  if (req.session && req.session.authenticated === true) return next();
  return res.status(401).send("Unauthorized");
}

app.get("/api/products", (_req, res) => {
  res.json(readJson(productsFile, []));
});

app.post("/api/orders", (req, res) => {
  const { fullName, phone, governorate, address, size, productName } = req.body || {};
  if (!fullName || !phone) return res.status(400).send("Missing required fields.");
  const orderRecord = {
    id: crypto.randomUUID(),
    fullName,
    phone,
    governorate,
    address,
    size,
    productName,
    createdAt: new Date().toISOString()
  };
  const orders = readJson(ordersFile, []);
  orders.push(orderRecord);
  writeJson(ordersFile, orders);

  const safeName = String(fullName || "customer").replace(/[^\w\-]+/g, "_").slice(0, 30) || "customer";
  const messageFileName = `${Date.now()}-${safeName}.txt`;
  const messageBody = [
    `Order ID: ${orderRecord.id}`,
    `Order Time: ${orderRecord.createdAt}`,
    `Full Name: ${orderRecord.fullName}`,
    `Phone: ${orderRecord.phone}`,
    `Governorate: ${orderRecord.governorate || ""}`,
    `Detailed Address: ${orderRecord.address || ""}`,
    `Size: ${orderRecord.size || ""}`,
    `Product: ${orderRecord.productName || ""}`
  ].join("\n");
  const messagePath = path.join(messagesDir, messageFileName);
  fs.writeFileSync(messagePath, messageBody, "utf8");
  fs.appendFileSync(inboxFile, `${messageBody}\n${"-".repeat(50)}\n`, "utf8");

  res.json({ ok: true });
});

app.post("/api/admin/login", (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).send("Missing credentials.");

  const users = readJson(usersFile, []);
  const user = users.find((u) => u.username === username);
  if (!user) return res.status(401).send("Invalid credentials.");

  const valid = bcrypt.compareSync(password, user.passwordHash);
  if (!valid) return res.status(401).send("Invalid credentials.");

  req.session.authenticated = true;
  req.session.username = username;
  res.json({ ok: true });
});

app.post("/api/admin/logout", requireAuth, (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get("/api/admin/me", requireAuth, (req, res) => {
  res.json({ username: req.session.username });
});

app.get("/api/admin/products", requireAuth, (_req, res) => {
  res.json(readJson(productsFile, []));
});

app.get("/api/admin/messages", requireAuth, (_req, res) => {
  const files = fs
    .readdirSync(messagesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".txt"))
    .map((entry) => entry.name)
    .sort((a, b) => b.localeCompare(a));
  res.json(files);
});

app.get("/api/admin/messages/:name", requireAuth, (req, res) => {
  const name = path.basename(req.params.name || "");
  if (!name.endsWith(".txt")) return res.status(400).send("Invalid message file.");
  const filePath = path.join(messagesDir, name);
  if (!fs.existsSync(filePath)) return res.status(404).send("Message not found.");
  res.type("text/plain").send(fs.readFileSync(filePath, "utf8"));
});

app.post("/api/admin/products", requireAuth, (req, res) => {
  const payload = req.body || {};
  if (!payload.name || !payload.image) return res.status(400).send("Missing fields.");
  const products = readJson(productsFile, []);
  const product = { ...payload, id: crypto.randomUUID() };
  products.push(product);
  writeJson(productsFile, products);
  res.json(product);
});

app.put("/api/admin/products/:id", requireAuth, (req, res) => {
  const { id } = req.params;
  const payload = req.body || {};
  const products = readJson(productsFile, []);
  const index = products.findIndex((p) => p.id === id);
  if (index < 0) return res.status(404).send("Not found");
  products[index] = { ...products[index], ...payload, id };
  writeJson(productsFile, products);
  res.json(products[index]);
});

app.delete("/api/admin/products/:id", requireAuth, (req, res) => {
  const { id } = req.params;
  const products = readJson(productsFile, []);
  const filtered = products.filter((p) => p.id !== id);
  writeJson(productsFile, filtered);
  res.json({ ok: true });
});

app.post("/api/admin/upload", requireAuth, (req, res) => {
  upload.single("image")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).send("Image too large. Maximum size is 15MB.");
      }
      return res.status(400).send(`Upload error: ${err.message}`);
    }
    if (err) {
      return res.status(400).send(err.message || "Upload failed.");
    }
    if (!req.file) return res.status(400).send("No image uploaded.");
    return res.json({ url: `/uploads/${req.file.filename}` });
  });
});

app.get("/admin", (_req, res) => {
  res.sendFile(path.join(__dirname, "admin.html"));
});

app.listen(PORT, () => {
  console.log(`ERB WEAR server running on http://localhost:${PORT}`);
});
