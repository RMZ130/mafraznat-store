/* منطق واجهة الزبائن (عرض الأصناف، السلة، إتمام الطلب عبر الواتساب) */
(function () {
  const U = window.StoreUtils;
  const CART_KEY = "mafraznat_cart_v1";

  const state = {
    mode: "static",
    store: null,
    selectedCategory: "all",
    searchQuery: "",
    selectedOptions: {}, // productId -> option string
    cart: loadCart(), // [{ key, id, qty, option }]
    drawerStep: "cart", // cart | checkout | success
    orderMethod: "delivery",
    lastOrder: null,
    lastWhatsappUrl: "",
    lastWhatsappText: "",
  };

  function loadCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
    } catch {}
  }

  function getSettings() {
    return (state.store && state.store.settings) || {};
  }

  function getProducts() {
    return (state.store && state.store.products) || [];
  }

  function getCategories() {
    return ((state.store && state.store.categories) || []).slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
  }

  function getProductById(id) {
    return getProducts().find((p) => p.id === id);
  }

  function getCartItemKey(productId, option) {
    return `${productId}__${option || ""}`;
  }

  function getQtyForSelection(productId, option) {
    const key = getCartItemKey(productId, option);
    const found = state.cart.find((c) => c.key === key);
    return found ? found.qty : 0;
  }

  function addToCart(productId, option) {
    const settings = getSettings();
    if (settings.isOpen === false) {
      U.showToast(settings.closedMessage || "المتجر مغلق مؤقتاً", "error");
      return;
    }
    const product = getProductById(productId);
    if (!product || product.available === false) return;
    const key = getCartItemKey(productId, option);
    const found = state.cart.find((c) => c.key === key);
    if (found) {
      found.qty = Math.min(99, found.qty + 1);
    } else {
      state.cart.push({ key, id: productId, qty: 1, option: option || "" });
    }
    saveCart();
    renderProducts();
    updateCartBadges();
    U.showToast(`تمت إضافة "${product.name}" للسلة`, "success");
  }

  function updateCartQty(key, delta) {
    const idx = state.cart.findIndex((c) => c.key === key);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) {
      state.cart.splice(idx, 1);
    } else if (state.cart[idx].qty > 99) {
      state.cart[idx].qty = 99;
    }
    saveCart();
    renderProducts();
    updateCartBadges();
    if (document.getElementById("cart-drawer").classList.contains("open")) {
      renderDrawer();
    }
  }

  function computeCartTotals() {
    const settings = getSettings();
    const validLines = [];
    let subtotal = 0;
    let totalItems = 0;
    for (const entry of state.cart) {
      const product = getProductById(entry.id);
      if (!product || product.available === false) continue;
      const lineTotal = Math.round(product.price * entry.qty * 100) / 100;
      subtotal += lineTotal;
      totalItems += entry.qty;
      validLines.push({
        ...entry,
        product,
        name: product.name,
        unit: product.unit,
        price: product.price,
        lineTotal,
      });
    }
    subtotal = Math.round(subtotal * 100) / 100;
    const baseDelivery = Number(settings.deliveryFee) || 0;
    const freeThreshold = Number(settings.freeDeliveryThreshold) || 0;
    const deliveryFee =
      state.orderMethod === "pickup"
        ? 0
        : freeThreshold > 0 && subtotal >= freeThreshold
          ? 0
          : baseDelivery;
    const total = Math.round((subtotal + deliveryFee) * 100) / 100;
    return { validLines, subtotal, deliveryFee, total, totalItems, freeThreshold, baseDelivery };
  }

  function renderBranding() {
    const s = getSettings();
    U.applyTheme(s.themeKey);
    document.title = `${s.storeName || "متجر المفرزنات"} | اطلب الآن`;

    const ann = document.getElementById("announcement-bar");
    if (s.isOpen === false) {
      ann.textContent = s.closedMessage || "المتجر متوقف مؤقتاً لاستقبال الطلبات";
      ann.className = "announcement-bar closed";
      ann.hidden = false;
    } else if (s.announcementEnabled && s.announcement) {
      ann.textContent = s.announcement;
      ann.className = "announcement-bar";
      ann.hidden = false;
    } else {
      ann.hidden = true;
    }

    const brandMark = document.getElementById("brand-mark");
    if (s.logoImage) {
      brandMark.innerHTML = `<img src="${U.escapeHtml(U.safeImageSrc(s.logoImage))}" alt="${U.escapeHtml(s.storeName)}" />`;
    } else {
      brandMark.textContent = s.storeLogoText || (s.storeName || "م").slice(0, 1);
    }

    document.getElementById("brand-name").textContent = s.storeName || "متجر المفرزنات";
    const statusEl = document.getElementById("brand-status");
    const statusText = document.getElementById("brand-status-text");
    if (s.isOpen === false) {
      statusEl.classList.add("closed");
      statusText.textContent = "مغلق مؤقتاً";
    } else {
      statusEl.classList.remove("closed");
      statusText.textContent = "متاح للطلبات";
    }

    document.getElementById("hero-title").textContent = s.storeName || "متجر المفرزنات";
    document.getElementById("hero-subtitle").textContent = s.storeTagline || "";
    document.getElementById("hero-image").src = U.safeImageSrc(s.heroImage, "images/hero_spread.jpg");
    document.getElementById("hero-image").alt = s.storeName || "مفرزنات بيتية";

    const metaParts = [];
    if (s.workingHours) {
      metaParts.push(`<span class="hero-meta-item"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>${U.escapeHtml(s.workingHours)}</span>`);
    }
    if (s.prepNotice) {
      metaParts.push(`<span class="hero-meta-item"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/></svg>${U.escapeHtml(s.prepNotice)}</span>`);
    }
    if (Number(s.freeDeliveryThreshold) > 0) {
      metaParts.push(`<span class="hero-meta-item"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>توصيل مجاني للطلبات من ${U.escapeHtml(U.formatMoney(s.freeDeliveryThreshold, s.currency))}</span>`);
    }
    document.getElementById("hero-meta-row").innerHTML = metaParts.join("");

    const deliveryNote = s.freeDeliveryThreshold > 0
      ? `توصيل ${U.formatMoney(s.deliveryFee, s.currency)} — مجاني فوق ${U.formatMoney(s.freeDeliveryThreshold, s.currency)}`
      : `توصيل ${s.deliveryFee > 0 ? U.formatMoney(s.deliveryFee, s.currency) : "مجاني"}${s.allowPickup ? " أو استلام مباشر" : ""}`;
    document.getElementById("trust-delivery-note").textContent = deliveryNote;

    const waUrl = U.buildWhatsappUrl(s.whatsappNumber, `مرحباً ${s.storeName}، لدي استفسار عن المفرزنات.`);
    ["header-wa-link", "hero-wa-link", "footer-wa-link"].forEach((id) => {
      const el = document.getElementById(id);
      if (waUrl) {
        el.href = waUrl;
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });

    document.getElementById("footer-brand").textContent = s.storeName || "";
    document.getElementById("footer-hours").textContent = s.workingHours ? `أوقات العمل: ${s.workingHours}` : "";
    document.getElementById("footer-pickup").textContent = s.allowPickup && s.pickupAddress ? `الاستلام المباشر: ${s.pickupAddress}` : "";

    if (s.allowPickup === false) state.orderMethod = "delivery";
  }

  function renderCategories() {
    const cats = getCategories();
    const wrap = document.getElementById("category-tabs");
    const items = [{ id: "all", name: "الكل" }, ...cats];
    wrap.innerHTML = items
      .map(
        (c) =>
          `<button type="button" role="tab" aria-selected="${state.selectedCategory === c.id}" class="cat-tab ${state.selectedCategory === c.id ? "active" : ""}" data-cat="${U.escapeHtml(c.id)}">${U.escapeHtml(c.name)}</button>`
      )
      .join("");
    wrap.querySelectorAll(".cat-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedCategory = btn.dataset.cat;
        renderCategories();
        renderProducts();
      });
    });
  }

  function getFilteredProducts() {
    const q = state.searchQuery.trim().toLowerCase();
    return getProducts().filter((p) => {
      if (state.selectedCategory !== "all" && p.categoryId !== state.selectedCategory) return false;
      if (!q) return true;
      return (
        (p.name || "").toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q) ||
        (p.unit || "").toLowerCase().includes(q)
      );
    });
  }

  function renderProducts() {
    const s = getSettings();
    const cats = getCategories();
    const activeCatObj = cats.find((c) => c.id === state.selectedCategory);
    document.getElementById("catalog-heading").textContent = activeCatObj ? activeCatObj.name : "جميع الأصناف";

    const list = getFilteredProducts();
    document.getElementById("catalog-count").textContent = `${list.length} ${list.length === 1 ? "صنف" : "أصناف"}`;
    const grid = document.getElementById("products-grid");

    if (list.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><h3>لا توجد أصناف مطابقة</h3><p>جرّب البحث بكلمة أخرى أو اختر قسماً مختلفاً.</p></div>`;
      return;
    }

    grid.innerHTML = list
      .map((p) => {
        const options = Array.isArray(p.options) ? p.options.filter(Boolean) : [];
        if (options.length > 0 && !options.includes(state.selectedOptions[p.id])) {
          state.selectedOptions[p.id] = options[0];
        }
        const selectedOpt = options.length > 0 ? state.selectedOptions[p.id] : "";
        const qty = getQtyForSelection(p.id, selectedOpt);
        const key = getCartItemKey(p.id, selectedOpt);
        const unavailable = p.available === false;
        const badgeHtml = unavailable
          ? `<span class="product-badge sold-out">نفدت الكمية</span>`
          : p.badge
            ? `<span class="product-badge">${U.escapeHtml(p.badge)}</span>`
            : "";

        const optionsHtml =
          options.length > 0
            ? `<div class="option-pills" role="group" aria-label="خيارات ${U.escapeHtml(p.name)}">${options
                .map(
                  (opt) =>
                    `<button type="button" class="option-pill ${opt === selectedOpt ? "active" : ""}" data-opt-product="${U.escapeHtml(p.id)}" data-opt-value="${U.escapeHtml(opt)}">${U.escapeHtml(opt)}</button>`
                )
                .join("")}</div>`
            : "";

        const actionHtml = unavailable
          ? `<button type="button" class="btn btn-secondary btn-sm" disabled>غير متوفر</button>`
          : qty > 0
            ? `<div class="qty-stepper"><button type="button" data-step-key="${U.escapeHtml(key)}" data-step-delta="1" aria-label="زيادة الكمية">+</button><span class="tabular">${qty}</span><button type="button" data-step-key="${U.escapeHtml(key)}" data-step-delta="-1" aria-label="تقليل الكمية">−</button></div>`
            : `<button type="button" class="btn btn-primary btn-sm" data-add-id="${U.escapeHtml(p.id)}">+ أضف للسلة</button>`;

        return `
          <article class="product-card ${unavailable ? "unavailable" : ""}">
            <div class="product-media">
              <img src="${U.escapeHtml(U.safeImageSrc(p.image, "images/sambosa.jpg"))}" alt="${U.escapeHtml(p.name)}" loading="lazy" />
              ${badgeHtml}
            </div>
            <div class="product-body">
              ${p.unit ? `<div class="product-unit">${U.escapeHtml(p.unit)}</div>` : ""}
              <h3 class="product-title">${U.escapeHtml(p.name)}</h3>
              ${p.description ? `<p class="product-desc">${U.escapeHtml(p.description)}</p>` : ""}
              ${optionsHtml}
              <div class="product-footer">
                <div class="price-block tabular">
                  <span class="price-now">${U.escapeHtml(U.formatMoney(p.price, s.currency))}</span>
                  ${p.oldPrice && p.oldPrice > p.price ? `<span class="price-old">${U.escapeHtml(U.formatMoney(p.oldPrice, s.currency))}</span>` : ""}
                </div>
                ${actionHtml}
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-opt-product]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedOptions[btn.dataset.optProduct] = btn.dataset.optValue;
        renderProducts();
      });
    });

    grid.querySelectorAll("[data-add-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.addId;
        addToCart(id, state.selectedOptions[id] || "");
      });
    });

    grid.querySelectorAll("[data-step-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateCartQty(btn.dataset.stepKey, Number(btn.dataset.stepDelta));
      });
    });
  }

  function updateCartBadges() {
    const s = getSettings();
    const { totalItems, subtotal } = computeCartTotals();
    document.getElementById("header-cart-count").textContent = String(totalItems);
    document.getElementById("floating-cart-count").textContent = String(totalItems);
    document.getElementById("floating-cart-total").textContent = U.formatMoney(subtotal, s.currency);
    const bar = document.getElementById("floating-cart-bar");
    bar.classList.toggle("visible", totalItems > 0);
  }

  function openDrawer(step = "cart") {
    state.drawerStep = step;
    document.getElementById("drawer-backdrop").classList.add("open");
    const drawer = document.getElementById("cart-drawer");
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    renderDrawer();
  }

  function closeDrawer() {
    document.getElementById("drawer-backdrop").classList.remove("open");
    const drawer = document.getElementById("cart-drawer");
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function renderDrawer() {
    const s = getSettings();
    const body = document.getElementById("drawer-body");
    const footer = document.getElementById("drawer-footer");
    const title = document.getElementById("drawer-title");
    const totals = computeCartTotals();

    if (state.drawerStep === "success" && state.lastOrder) {
      title.textContent = "تم تجهيز طلبك";
      const waBtn = state.lastWhatsappUrl
        ? `<a href="${U.escapeHtml(state.lastWhatsappUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-lg btn-block">إرسال الطلب عبر الواتساب الآن</a>`
        : "";
      body.innerHTML = `
        <div class="success-panel">
          <div class="success-icon">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
          </div>
          <h3 style="margin:0 0 6px;">شكراً لك! طلبك جاهز للتأكيد</h3>
          <p style="margin:0;color:var(--text-muted);font-size:0.93rem;">رقم الطلب: <strong class="tabular">${U.escapeHtml(state.lastOrder.id)}</strong></p>
          <pre class="order-summary-pre">${U.escapeHtml(state.lastWhatsappText)}</pre>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${waBtn}
            <button type="button" id="copy-order-btn" class="btn btn-secondary btn-block">نسخ تفاصيل الطلب</button>
          </div>
        </div>
      `;
      footer.innerHTML = `<button type="button" id="done-order-btn" class="btn btn-ghost btn-block">العودة لتصفح المتجر</button>`;
      document.getElementById("copy-order-btn").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(state.lastWhatsappText);
          U.showToast("تم نسخ تفاصيل الطلب", "success");
        } catch {
          U.showToast("يمكنك تحديد النص ونسخه يدوياً");
        }
      });
      document.getElementById("done-order-btn").addEventListener("click", closeDrawer);
      return;
    }

    if (totals.validLines.length === 0) {
      title.textContent = "سلة الطلب";
      body.innerHTML = `<div class="empty-state" style="border:none;"><h3>سلتك فارغة حالياً</h3><p>أضف ما تحب من المفرزنات وسنجهزه لك بكل عناية.</p></div>`;
      footer.innerHTML = `<button type="button" id="browse-more-btn" class="btn btn-primary btn-block">تصفح الأصناف</button>`;
      document.getElementById("browse-more-btn").addEventListener("click", closeDrawer);
      return;
    }

    if (state.drawerStep === "checkout") {
      title.textContent = "بيانات التوصيل والطلب";
      const pickupToggle =
        s.allowPickup !== false
          ? `
          <div class="segmented" role="group" aria-label="طريقة الاستلام">
            <button type="button" data-method="delivery" class="${state.orderMethod === "delivery" ? "active" : ""}">توصيل للمنزل</button>
            <button type="button" data-method="pickup" class="${state.orderMethod === "pickup" ? "active" : ""}">استلام من الموقع</button>
          </div>`
          : "";

      body.innerHTML = `
        <form id="checkout-form" novalidate>
          ${pickupToggle}
          ${
            state.orderMethod === "pickup" && s.pickupAddress
              ? `<div class="free-ship-box" style="margin-bottom:14px;">موقع الاستلام: ${U.escapeHtml(s.pickupAddress)}</div>`
              : ""
          }
          <div class="form-group">
            <label class="form-label" for="cust-name">الاسم الكريم *</label>
            <input id="cust-name" class="form-control" type="text" required placeholder="مثال: سارة محمد" />
          </div>
          <div class="form-group">
            <label class="form-label" for="cust-phone">رقم الجوال *</label>
            <input id="cust-phone" class="form-control" type="tel" required placeholder="05xxxxxxxx" dir="ltr" style="text-align:right;" />
          </div>
          ${
            state.orderMethod === "delivery"
              ? `<div class="form-group">
                  <label class="form-label" for="cust-address">الحي / العنوان *</label>
                  <input id="cust-address" class="form-control" type="text" required placeholder="مثال: حي النرجس، شارع..." />
                </div>`
              : ""
          }
          <div class="form-group">
            <label class="form-label" for="cust-time">الوقت المفضل (اختياري)</label>
            <input id="cust-time" class="form-control" type="text" placeholder="مثال: غداً بعد العصر" />
          </div>
          <div class="form-group">
            <label class="form-label" for="cust-notes">ملاحظات إضافية (اختياري)</label>
            <textarea id="cust-notes" class="form-control" placeholder="${U.escapeHtml(s.orderNotePlaceholder || "مثال: بدون حار")}"></textarea>
          </div>
        </form>
      `;

      body.querySelectorAll("[data-method]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.orderMethod = btn.dataset.method;
          renderDrawer();
        });
      });

      footer.innerHTML = `
        <div class="summary-lines tabular">
          <div class="summary-line"><span>المجموع الفرعي</span><span>${U.escapeHtml(U.formatMoney(totals.subtotal, s.currency))}</span></div>
          <div class="summary-line"><span>${state.orderMethod === "delivery" ? "رسوم التوصيل" : "الاستلام"}</span><span>${state.orderMethod === "pickup" ? "بدون رسوم" : totals.deliveryFee === 0 ? "مجاني" : U.escapeHtml(U.formatMoney(totals.deliveryFee, s.currency))}</span></div>
          <div class="summary-line total"><span>الإجمالي</span><span>${U.escapeHtml(U.formatMoney(totals.total, s.currency))}</span></div>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" id="back-to-cart-btn" class="btn btn-secondary">رجوع</button>
          <button type="button" id="submit-order-btn" class="btn btn-whatsapp" style="flex:1;">تأكيد وإرسال الطلب</button>
        </div>
      `;

      document.getElementById("back-to-cart-btn").addEventListener("click", () => {
        state.drawerStep = "cart";
        renderDrawer();
      });
      document.getElementById("submit-order-btn").addEventListener("click", submitOrder);
      return;
    }

    // Cart step
    title.textContent = `سلة الطلب (${totals.totalItems})`;
    let freeShipHtml = "";
    if (totals.freeThreshold > 0 && state.orderMethod === "delivery") {
      const remaining = Math.max(0, totals.freeThreshold - totals.subtotal);
      const pct = Math.min(100, Math.round((totals.subtotal / totals.freeThreshold) * 100));
      freeShipHtml =
        remaining > 0
          ? `<div class="free-ship-box">أضف <span class="tabular">${U.escapeHtml(U.formatMoney(remaining, s.currency))}</span> للحصول على توصيل مجاني<div class="free-ship-track"><div class="free-ship-fill" style="width:${pct}%"></div></div></div>`
          : `<div class="free-ship-box">حصلت على توصيل مجاني لطلبك!<div class="free-ship-track"><div class="free-ship-fill" style="width:100%"></div></div></div>`;
    }

    body.innerHTML =
      freeShipHtml +
      totals.validLines
        .map(
          (line) => `
          <div class="cart-item">
            <img class="cart-thumb" src="${U.escapeHtml(U.safeImageSrc(line.product.image))}" alt="${U.escapeHtml(line.name)}" />
            <div>
              <div class="cart-item-title">${U.escapeHtml(line.name)}</div>
              <div class="cart-item-meta">${line.option ? `${U.escapeHtml(line.option)} • ` : ""}${U.escapeHtml(U.formatMoney(line.price, s.currency))}</div>
            </div>
            <div class="cart-item-actions">
              <strong class="tabular" style="font-size:0.94rem;">${U.escapeHtml(U.formatMoney(line.lineTotal, s.currency))}</strong>
              <div class="qty-stepper">
                <button type="button" data-cart-step="${U.escapeHtml(line.key)}" data-delta="1" aria-label="زيادة">+</button>
                <span class="tabular">${line.qty}</span>
                <button type="button" data-cart-step="${U.escapeHtml(line.key)}" data-delta="-1" aria-label="تقليل">−</button>
              </div>
            </div>
          </div>
        `
        )
        .join("");

    body.querySelectorAll("[data-cart-step]").forEach((btn) => {
      btn.addEventListener("click", () => updateCartQty(btn.dataset.cartStep, Number(btn.dataset.delta)));
    });

    footer.innerHTML = `
      <div class="summary-lines tabular">
        <div class="summary-line"><span>المجموع الفرعي</span><span>${U.escapeHtml(U.formatMoney(totals.subtotal, s.currency))}</span></div>
        <div class="summary-line"><span>التوصيل التقديري</span><span>${totals.deliveryFee === 0 ? "مجاني" : U.escapeHtml(U.formatMoney(totals.deliveryFee, s.currency))}</span></div>
        <div class="summary-line total"><span>الإجمالي</span><span>${U.escapeHtml(U.formatMoney(totals.total, s.currency))}</span></div>
      </div>
      <button type="button" id="go-checkout-btn" class="btn btn-primary btn-lg btn-block">متابعة وإكمال الطلب</button>
    `;

    document.getElementById("go-checkout-btn").addEventListener("click", () => {
      state.drawerStep = "checkout";
      renderDrawer();
    });
  }

  async function submitOrder() {
    const s = getSettings();
    const customerName = document.getElementById("cust-name").value.trim();
    const customerPhone = document.getElementById("cust-phone").value.trim();
    const addressEl = document.getElementById("cust-address");
    const address = addressEl ? addressEl.value.trim() : "";
    const preferredTime = document.getElementById("cust-time").value.trim();
    const notes = document.getElementById("cust-notes").value.trim();

    if (!customerName || !customerPhone) {
      U.showToast("يرجى إدخال الاسم ورقم الجوال", "error");
      return;
    }
    if (state.orderMethod === "delivery" && !address) {
      U.showToast("يرجى كتابة الحي أو العنوان للتوصيل", "error");
      return;
    }

    const totals = computeCartTotals();
    if (totals.validLines.length === 0) {
      U.showToast("السلة فارغة", "error");
      return;
    }

    const payload = {
      customerName,
      customerPhone,
      method: state.orderMethod,
      address,
      preferredTime,
      notes,
      items: totals.validLines.map((l) => ({ id: l.id, qty: l.qty, option: l.option })),
    };

    const submitBtn = document.getElementById("submit-order-btn");
    submitBtn.disabled = true;
    submitBtn.textContent = "جاري تجهيز الطلب...";

    try {
      if (state.mode === "server") {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "تعذر إرسال الطلب");
        state.lastOrder = data.order;
        state.lastWhatsappText = data.whatsappText;
        state.lastWhatsappUrl = data.whatsappUrl;
      } else {
        const orders = U.getLocalOrders();
        const order = {
          id: `ORD-${1001 + orders.length}`,
          createdAt: new Date().toISOString(),
          status: "new",
          ...payload,
          items: totals.validLines.map((l) => ({
            id: l.id,
            name: l.name,
            unit: l.unit,
            price: l.price,
            qty: l.qty,
            option: l.option,
            lineTotal: l.lineTotal,
          })),
          subtotal: totals.subtotal,
          deliveryFee: totals.deliveryFee,
          total: totals.total,
          currency: s.currency || "ر.س",
        };
        orders.unshift(order);
        U.saveLocalOrders(orders);
        state.lastOrder = order;
        state.lastWhatsappText = U.formatOrderMessage(order, s);
        state.lastWhatsappUrl = U.buildWhatsappUrl(s.whatsappNumber, state.lastWhatsappText);
      }

      state.cart = [];
      saveCart();
      renderProducts();
      updateCartBadges();
      state.drawerStep = "success";
      renderDrawer();
    } catch (err) {
      U.showToast(err.message || "حدث خطأ غير متوقع", "error");
      submitBtn.disabled = false;
      submitBtn.textContent = "تأكيد وإرسال الطلب";
    }
  }

  function bindGlobalEvents() {
    document.getElementById("open-cart-btn").addEventListener("click", () => openDrawer("cart"));
    document.getElementById("floating-cart-bar").addEventListener("click", () => openDrawer("cart"));
    document.getElementById("close-cart-btn").addEventListener("click", closeDrawer);
    document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);
    document.getElementById("search-input").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderProducts();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDrawer();
    });
  }

  async function init() {
    bindGlobalEvents();
    const loaded = await U.loadStoreData();
    state.mode = loaded.mode;
    state.store = loaded.data;
    renderBranding();
    renderCategories();
    renderProducts();
    updateCartBadges();
  }

  init();
})();
