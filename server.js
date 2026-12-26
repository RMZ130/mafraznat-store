#!/usr/bin/env node
/**
 * خادم متجر المفرزنات (بدون أي مكتبات خارجية)
 * - رابط الزبائن:  http://localhost:PORT/
 * - رابط المالك:   http://localhost:PORT/admin
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const UPLOADS_DIR = path.join(ROOT_DIR, "uploads");
const STORE_FILE = path.join(DATA_DIR, "store.json");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");
const AUTH_FILE = path.join(DATA_DIR, "auth.json");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const MAX_BODY_BYTES = 6 * 1024 * 1024; // 6 MB for image uploads
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const sessions = new Map();

function ensureDirsAndFiles() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  if (!fs.existsSync(ORDERS_FILE)) {
    fs.writeFileSync(ORDERS_FILE, "[]", "utf8");
  }
  if (!fs.existsSync(AUTH_FILE)) {
    const initialPin = process.env.ADMIN_PIN || "1234";
    saveAuthPin(initialPin);
  }
}

function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin), salt, 64).toString("hex");
}

function saveAuthPin(pin) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPin(pin, salt);
  fs.writeFileSync(AUTH_FILE, JSON.stringify({ salt, hash }, null, 2), "utf8");
}

function verifyPin(pin) {
  try {
    const { salt, hash } = JSON.parse(fs.readFileSync(AUTH_FILE, "utf8"));
    const candidate = hashPin(pin, salt);
    return crypto.timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(hash, "hex"));
  } catch {
    return false;
  }
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  const tmp = filePath + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(body);
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function getSessionToken(req) {
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return parseCookies(req).mafraznat_admin || "";
}

function isAdminAuthenticated(req) {
  const token = getSessionToken(req);
  if (!token) return false;
  const entry = sessions.get(token);
  if (!entry) return false;
  if (Date.now() > entry.expiresAt) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function readJsonBody(req) {
  return readBody(req).then((buf) => {
    const text = buf.toString("utf8");
    if (!text) return {};
    try {
      return JSON.parse(text);
    } catch {
      throw Object.assign(new Error("Invalid JSON"), { status: 400 });
    }
  });
}

function sanitizeText(val, maxLen = 500) {
  return String(val == null ? "" : val).trim().slice(0, maxLen);
}

function sanitizeStorePayload(body) {
  if (!body || typeof body !== "object") {
    throw Object.assign(new Error("بيانات المتجر غير صالحة"), { status: 400 });
  }
  const s = body.settings || {};
  const allowedThemes = new Set(["terracotta", "saffron", "olive", "berry"]);
  const settings = {
    storeName: sanitizeText(s.storeName, 80) || "متجر المفرزنات",
    storeTagline: sanitizeText(s.storeTagline, 240),
    storeLogoText: sanitizeText(s.storeLogoText, 4) || "م",
    logoImage: sanitizeText(s.logoImage, 400),
    heroImage: sanitizeText(s.heroImage, 400) || "images/hero_spread.jpg",
    announcement: sanitizeText(s.announcement, 240),
    announcementEnabled: Boolean(s.announcementEnabled),
    whatsappNumber: sanitizeText(s.whatsappNumber, 25).replace(/[^\d]/g, ""),
    currency: sanitizeText(s.currency, 12) || "ر.س",
    deliveryFee: Math.max(0, Number(s.deliveryFee) || 0),
    freeDeliveryThreshold: Math.max(0, Number(s.freeDeliveryThreshold) || 0),
    allowPickup: s.allowPickup !== false,
    pickupAddress: sanitizeText(s.pickupAddress, 240),
    workingHours: sanitizeText(s.workingHours, 120),
    prepNotice: sanitizeText(s.prepNotice, 200),
    themeKey: allowedThemes.has(s.themeKey) ? s.themeKey : "terracotta",
    orderNotePlaceholder: sanitizeText(s.orderNotePlaceholder, 140),
    isOpen: s.isOpen !== false,
    closedMessage: sanitizeText(s.closedMessage, 240),
  };

  const categories = Array.isArray(body.categories)
    ? body.categories
        .map((c, idx) => ({
          id: sanitizeText(c.id, 60) || `cat-${Date.now()}-${idx}`,
          name: sanitizeText(c.name, 60),
          sort: Number.isFinite(Number(c.sort)) ? Number(c.sort) : idx + 1,
        }))
        .filter((c) => c.name.length > 0)
    : [];

  const validCatIds = new Set(categories.map((c) => c.id));
  const fallbackCatId = categories[0] ? categories[0].id : "cat-general";

  const products = Array.isArray(body.products)
    ? body.products
        .map((p, idx) => {
          const oldP = p.oldPrice !== null && p.oldPrice !== "" && p.oldPrice !== undefined ? Number(p.oldPrice) : null;
          return {
            id: sanitizeText(p.id, 60) || `p-${Date.now()}-${idx}`,
            categoryId: validCatIds.has(p.categoryId) ? p.categoryId : fallbackCatId,
            name: sanitizeText(p.name, 100),
            description: sanitizeText(p.description, 450),
            unit: sanitizeText(p.unit, 80),
            price: Math.max(0, Math.round((Number(p.price) || 0) * 100) / 100),
            oldPrice: oldP && oldP > 0 ? Math.round(oldP * 100) / 100 : null,
            badge: sanitizeText(p.badge, 40),
            available: p.available !== false,
            image: sanitizeText(p.image, 400),
            options: Array.isArray(p.options)
              ? p.options.map((o) => sanitizeText(o, 50)).filter(Boolean).slice(0, 8)
              : [],
          };
        })
        .filter((p) => p.name.length > 0)
    : [];

  return { settings, categories, products };
}

function buildWhatsappUrl(whatsappNumber, text) {
  const digits = String(whatsappNumber || "").replace(/[^\d]/g, "");
  if (!digits) return "";
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function formatOrderWhatsappText(order, settings) {
  const curr = settings.currency || "ر.س";
  const lines = [
    `مرحباً ${settings.storeName}، أرغب بتأكيد طلب جديد:`,
    `رقم الطلب: ${order.id}`,
    `──────────`,
  ];
  for (const item of order.items) {
    const opt = item.option ? ` (${item.option})` : "";
    lines.push(`• ${item.name}${opt} × ${item.qty} = ${item.lineTotal} ${curr}`);
  }
  lines.push(`──────────`);
  lines.push(`المجموع الفرعي: ${order.subtotal} ${curr}`);
  if (order.method === "delivery") {
    lines.push(`رسوم التوصيل: ${order.deliveryFee === 0 ? "مجاني" : `${order.deliveryFee} ${curr}`}`);
  } else {
    lines.push(`الاستلام: من الموقع (بدون رسوم توصيل)`);
  }
  lines.push(`الإجمالي: ${order.total} ${curr}`);
  lines.push(`──────────`);
  lines.push(`الاسم: ${order.customerName}`);
  lines.push(`الجوال: ${order.customerPhone}`);
  if (order.method === "delivery") {
    lines.push(`الحي / العنوان: ${order.address}`);
  }
  if (order.preferredTime) {
    lines.push(`الوقت المفضل: ${order.preferredTime}`);
  }
  if (order.notes) {
    lines.push(`ملاحظات: ${order.notes}`);
  }
  return lines.join("\n");
}

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || "application/octet-stream";
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(err.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(err.code === "ENOENT" ? "غير موجود" : "خطأ في الخادم");
      return;
    }
    const cache = ext === ".html" || ext === ".js" || ext === ".css" ? "no-cache" : "public, max-age=86400";
    res.writeHead(200, { "Content-Type": mime, "Cache-Control": cache });
    res.end(content);
  });
}

async function handleApi(req, res, pathname) {
  // Public store config
  if (pathname === "/api/store" && req.method === "GET") {
    const store = readJson(STORE_FILE, { settings: {}, categories: [], products: [] });
    return sendJson(res, 200, store);
  }

  // Health/mode check
  if (pathname === "/api/health" && req.method === "GET") {
    return sendJson(res, 200, { ok: true, mode: "server" });
  }

  // Admin auth status
  if (pathname === "/api/admin/status" && req.method === "GET") {
    return sendJson(res, 200, { authenticated: isAdminAuthenticated(req) });
  }

  // Admin login
  if (pathname === "/api/admin/login" && req.method === "POST") {
    const body = await readJsonBody(req);
    const pin = String(body.pin || "");
    if (!verifyPin(pin)) {
      return sendJson(res, 401, { error: "رمز الدخول غير صحيح" });
    }
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
    return sendJson(
      res,
      200,
      { ok: true, token },
      { "Set-Cookie": `mafraznat_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}` }
    );
  }

  // Admin logout
  if (pathname === "/api/admin/logout" && req.method === "POST") {
    const token = getSessionToken(req);
    if (token) sessions.delete(token);
    return sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": "mafraznat_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" }
    );
  }

  // Customer order submission (public)
  if (pathname === "/api/orders" && req.method === "POST") {
    const body = await readJsonBody(req);
    const store = readJson(STORE_FILE, { settings: {}, products: [] });
    const settings = store.settings || {};

    if (settings.isOpen === false) {
      return sendJson(res, 400, { error: settings.closedMessage || "المتجر مغلق مؤقتاً" });
    }

    const customerName = sanitizeText(body.customerName, 80);
    const customerPhone = sanitizeText(body.customerPhone, 30);
    const method = body.method === "pickup" && settings.allowPickup !== false ? "pickup" : "delivery";
    const address = sanitizeText(body.address, 240);
    const preferredTime = sanitizeText(body.preferredTime, 80);
    const notes = sanitizeText(body.notes, 300);

    if (!customerName || !customerPhone) {
      return sendJson(res, 400, { error: "يرجى إدخال الاسم ورقم الجوال" });
    }
    if (method === "delivery" && !address) {
      return sendJson(res, 400, { error: "يرجى كتابة الحي أو العنوان للتوصيل" });
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return sendJson(res, 400, { error: "السلة فارغة" });
    }

    const productMap = new Map((store.products || []).map((p) => [p.id, p]));
    const validatedItems = [];
    let subtotal = 0;

    for (const rawItem of body.items) {
      const product = productMap.get(String(rawItem.id || ""));
      if (!product || product.available === false) continue;
      const qty = Math.max(1, Math.min(99, Math.floor(Number(rawItem.qty) || 1)));
      const option = sanitizeText(rawItem.option, 50);
      const lineTotal = Math.round(product.price * qty * 100) / 100;
      subtotal += lineTotal;
      validatedItems.push({
        id: product.id,
        name: product.name,
        unit: product.unit,
        price: product.price,
        qty,
        option,
        lineTotal,
      });
    }

    if (validatedItems.length === 0) {
      return sendJson(res, 400, { error: "الأصناف المختارة غير متاحة حالياً" });
    }

    subtotal = Math.round(subtotal * 100) / 100;
    const baseDelivery = Number(settings.deliveryFee) || 0;
    const freeThreshold = Number(settings.freeDeliveryThreshold) || 0;
    const deliveryFee =
      method === "pickup" ? 0 : freeThreshold > 0 && subtotal >= freeThreshold ? 0 : baseDelivery;
    const total = Math.round((subtotal + deliveryFee) * 100) / 100;

    const orders = readJson(ORDERS_FILE, []);
    const shortNum = String(1001 + orders.length);
    const order = {
      id: `ORD-${shortNum}`,
      createdAt: new Date().toISOString(),
      status: "new",
      customerName,
      customerPhone,
      method,
      address,
      preferredTime,
      notes,
      items: validatedItems,
      subtotal,
      deliveryFee,
      total,
      currency: settings.currency || "ر.س",
    };

    orders.unshift(order);
    writeJsonAtomic(ORDERS_FILE, orders);

    const whatsappText = formatOrderWhatsappText(order, settings);
    const whatsappUrl = buildWhatsappUrl(settings.whatsappNumber, whatsappText);
    return sendJson(res, 201, { order, whatsappText, whatsappUrl });
  }

  // Protected admin endpoints below
  if (!isAdminAuthenticated(req)) {
    return sendJson(res, 401, { error: "يلزم تسجيل الدخول كمالك للمتجر" });
  }

  if (pathname === "/api/store" && req.method === "PUT") {
    const body = await readJsonBody(req);
    const sanitized = sanitizeStorePayload(body);
    writeJsonAtomic(STORE_FILE, sanitized);
    return sendJson(res, 200, { ok: true, store: sanitized });
  }

  if (pathname === "/api/admin/change-pin" && req.method === "POST") {
    const body = await readJsonBody(req);
    const currentPin = String(body.currentPin || "");
    const newPin = String(body.newPin || "").trim();
    if (!verifyPin(currentPin)) {
      return sendJson(res, 400, { error: "الرمز الحالي غير صحيح" });
    }
    if (newPin.length < 4 || newPin.length > 20) {
      return sendJson(res, 400, { error: "الرمز الجديد يجب أن يكون بين 4 و20 خانة" });
    }
    saveAuthPin(newPin);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/orders" && req.method === "GET") {
    const orders = readJson(ORDERS_FILE, []);
    return sendJson(res, 200, { orders });
  }

  const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
  if (orderMatch) {
    const orderId = decodeURIComponent(orderMatch[1]);
    const orders = readJson(ORDERS_FILE, []);
    const idx = orders.findIndex((o) => o.id === orderId);
    if (idx === -1) return sendJson(res, 404, { error: "الطلب غير موجود" });

    if (req.method === "PATCH") {
      const body = await readJsonBody(req);
      const allowed = new Set(["new", "preparing", "ready", "completed", "cancelled"]);
      if (allowed.has(body.status)) {
        orders[idx].status = body.status;
        writeJsonAtomic(ORDERS_FILE, orders);
      }
      return sendJson(res, 200, { ok: true, order: orders[idx] });
    }

    if (req.method === "DELETE") {
      orders.splice(idx, 1);
      writeJsonAtomic(ORDERS_FILE, orders);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (pathname === "/api/upload" && req.method === "POST") {
    const body = await readJsonBody(req);
    const dataUrl = String(body.dataUrl || "");
    const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      return sendJson(res, 400, { error: "صيغة الصورة غير مدعومة (JPG / PNG / WebP فقط)" });
    }
    const ext = match[1] === "jpeg" ? "jpg" : match[1];
    const buf = Buffer.from(match[2], "base64");
    if (buf.length > 4 * 1024 * 1024) {
      return sendJson(res, 400, { error: "حجم الصورة كبير جداً (الحد الأقصى 4 ميجابايت)" });
    }
    const fileName = `prod-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buf);
    return sendJson(res, 201, { ok: true, url: `uploads/${fileName}` });
  }

  return sendJson(res, 404, { error: "المسار غير موجود" });
}

ensureDirsAndFiles();

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname.startsWith("/api/")) {
      return await handleApi(req, res, pathname);
    }

    // Two clean dedicated links:
    if (pathname === "/" || pathname === "/store" || pathname === "/store/" || pathname === "/index.html") {
      return serveFile(res, path.join(ROOT_DIR, "index.html"));
    }
    if (pathname === "/admin" || pathname === "/admin/" || pathname === "/admin.html") {
      return serveFile(res, path.join(ROOT_DIR, "admin.html"));
    }

    // Block direct access to internal server/data files
    if (pathname.startsWith("/data/") || pathname === "/server.js" || pathname.includes("..")) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("غير مسموح");
      return;
    }

    const candidate = path.resolve(ROOT_DIR, "." + pathname);
    if (!candidate.startsWith(ROOT_DIR)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    serveFile(res, candidate);
  } catch (err) {
    const status = err.status || 500;
    sendJson(res, status, { error: err.message || "خطأ داخلي في الخادم" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ خادم متجر المفرزنات يعمل الآن على المنفذ ${PORT}`);
  console.log(`   رابط الزبائن : http://localhost:${PORT}/`);
  console.log(`   رابط المالك  : http://localhost:${PORT}/admin`);
  console.log(`   رمز الدخول الافتراضي للوحة التحكم: ${process.env.ADMIN_PIN || "1234"}`);
});
