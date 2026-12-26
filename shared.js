/* أدوات مشتركة لتحميل البيانات وتنسيق الأسعار والروابط */
(function () {
  const LOCAL_STORE_KEY = "mafraznat_store_data_v1";
  const LOCAL_ORDERS_KEY = "mafraznat_orders_v1";
  const ADMIN_TOKEN_KEY = "mafraznat_admin_token_v1";

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatMoney(amount, currency) {
    const n = Number(amount) || 0;
    const formatted = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.00$/, "");
    return `${formatted} ${currency || "ر.س"}`;
  }

  function applyTheme(themeKey) {
    document.documentElement.setAttribute("data-theme", themeKey || "terracotta");
  }

  function safeImageSrc(src, fallback) {
    const val = String(src || "").trim();
    if (!val) return fallback || "images/hero_spread.jpg";
    if (
      val.startsWith("http://") ||
      val.startsWith("https://") ||
      val.startsWith("data:image/") ||
      val.startsWith("images/") ||
      val.startsWith("uploads/") ||
      val.startsWith("./") ||
      val.startsWith("/")
    ) {
      return val;
    }
    return fallback || "images/hero_spread.jpg";
  }

  function buildWhatsappUrl(phone, text) {
    const digits = String(phone || "").replace(/[^\d]/g, "");
    if (!digits) return "";
    return `https://wa.me/${digits}?text=${encodeURIComponent(text || "")}`;
  }

  function formatOrderMessage(order, settings) {
    const curr = settings.currency || "ر.س";
    const lines = [
      `مرحباً ${settings.storeName || "المتجر"}، أرغب بتأكيد طلب جديد:`,
      `رقم الطلب: ${order.id}`,
      `──────────`,
    ];
    for (const item of order.items) {
      const opt = item.option ? ` (${item.option})` : "";
      lines.push(`• ${item.name}${opt} × ${item.qty} = ${formatMoney(item.lineTotal, curr)}`);
    }
    lines.push(`──────────`);
    lines.push(`المجموع الفرعي: ${formatMoney(order.subtotal, curr)}`);
    if (order.method === "delivery") {
      lines.push(`التوصيل: ${order.deliveryFee === 0 ? "مجاني" : formatMoney(order.deliveryFee, curr)}`);
    } else {
      lines.push(`الاستلام: من الموقع (بدون رسوم توصيل)`);
    }
    lines.push(`الإجمالي: ${formatMoney(order.total, curr)}`);
    lines.push(`──────────`);
    lines.push(`الاسم: ${order.customerName}`);
    lines.push(`الجوال: ${order.customerPhone}`);
    if (order.method === "delivery" && order.address) {
      lines.push(`الحي / العنوان: ${order.address}`);
    }
    if (order.preferredTime) lines.push(`الوقت المفضل: ${order.preferredTime}`);
    if (order.notes) lines.push(`ملاحظات: ${order.notes}`);
    return lines.join("\n");
  }

  function decodeShareHash() {
    try {
      const hash = window.location.hash || "";
      if (!hash.startsWith("#store=")) return null;
      const b64 = hash.slice(7);
      const bin = atob(decodeURIComponent(b64));
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const json = new TextDecoder().decode(bytes);
      const parsed = JSON.parse(json);
      if (parsed && parsed.settings && Array.isArray(parsed.products)) return parsed;
    } catch {
      return null;
    }
    return null;
  }

  function encodeShareHash(storeData) {
    const json = JSON.stringify(storeData);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return "#store=" + encodeURIComponent(btoa(bin));
  }

  async function detectServerMode() {
    if (
      window.location.protocol === "file:" ||
      /\.github\.io$/i.test(window.location.hostname) ||
      /\.netlify\.app$/i.test(window.location.hostname) ||
      /\.pages\.dev$/i.test(window.location.hostname)
    ) {
      return false;
    }
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) return false;
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (!ct.includes("application/json")) return false;
      const data = await res.json();
      return Boolean(data && data.ok === true && data.mode === "server");
    } catch {
      return false;
    }
  }

  function getSeedData() {
    if (window.STORE_SEED_DATA) {
      return JSON.parse(JSON.stringify(window.STORE_SEED_DATA));
    }
    return {
      settings: {
        storeName: "متجر المفرزنات",
        storeTagline: "مفرزنات بيتية طازجة جاهزة للتحضير",
        storeLogoText: "م",
        heroImage: "images/hero_spread.jpg",
        announcement: "",
        announcementEnabled: false,
        whatsappNumber: "",
        currency: "ر.س",
        deliveryFee: 20,
        freeDeliveryThreshold: 200,
        allowPickup: true,
        pickupAddress: "",
        workingHours: "",
        prepNotice: "",
        themeKey: "terracotta",
        orderNotePlaceholder: "ملاحظاتك على الطلب",
        isOpen: true,
        closedMessage: "المتجر مغلق مؤقتاً",
      },
      categories: [],
      products: [],
    };
  }

  function getLocalStore() {
    try {
      const raw = localStorage.getItem(LOCAL_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.settings && Array.isArray(parsed.products)) return parsed;
      }
    } catch {}
    return getSeedData();
  }

  function saveLocalStore(data) {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(data));
  }

  function getLocalOrders() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_ORDERS_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveLocalOrders(orders) {
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(orders));
  }

  async function loadStoreData() {
    const serverMode = await detectServerMode();
    if (serverMode) {
      const res = await fetch("/api/store", { cache: "no-store" });
      if (res.ok) {
        return { mode: "server", data: await res.json() };
      }
    }
    const fromHash = decodeShareHash();
    if (fromHash) {
      return { mode: "static", data: fromHash, fromHash: true };
    }
    return { mode: "static", data: getLocalStore() };
  }

  function showToast(message, type = "") {
    let el = document.getElementById("app-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "app-toast";
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = `toast show ${type}`.trim();
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove("show"), 3000);
  }

  function compressImageFile(file, maxWidth = 900, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          let w = img.width;
          let h = img.height;
          if (w > maxWidth) {
            h = Math.round((h * maxWidth) / w);
            w = maxWidth;
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = () => reject(new Error("تعذر قراءة الصورة"));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error("تعذر فتح الملف"));
      reader.readAsDataURL(file);
    });
  }

  function getAuthToken() {
    try {
      return sessionStorage.getItem(ADMIN_TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function setAuthToken(token) {
    try {
      if (token) sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      else sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {}
  }

  async function apiFetch(url, options = {}) {
    const token = getAuthToken();
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(url, { ...options, headers, credentials: "same-origin" });
  }

  window.StoreUtils = {
    LOCAL_STORE_KEY,
    LOCAL_ORDERS_KEY,
    escapeHtml,
    formatMoney,
    applyTheme,
    safeImageSrc,
    buildWhatsappUrl,
    formatOrderMessage,
    encodeShareHash,
    decodeShareHash,
    detectServerMode,
    getSeedData,
    getLocalStore,
    saveLocalStore,
    getLocalOrders,
    saveLocalOrders,
    loadStoreData,
    showToast,
    compressImageFile,
    getAuthToken,
    setAuthToken,
    apiFetch,
  };
})();
