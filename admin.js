/* منطق لوحة تحكم المالك (تعديل الاسم، الأصناف، الأسعار، الطلبات، والروابط) */
(function () {
  const U = window.StoreUtils;

  const PRESET_IMAGES = [
    { label: "سمبوسة", url: "images/sambosa.jpg" },
    { label: "كبة", url: "images/kibbeh.jpg" },
    { label: "سبرنق رول", url: "images/spring_rolls.jpg" },
    { label: "ورق عنب", url: "images/warak_enab.jpg" },
    { label: "فطائر", url: "images/fatayer.jpg" },
    { label: "تشكيلة", url: "images/hero_spread.jpg" },
  ];

  const THEMES = [
    { key: "terracotta", name: "طيني دافئ", color: "#b84a27" },
    { key: "saffron", name: "زعفراني", color: "#a66213" },
    { key: "olive", name: "زيتوني", color: "#3f6239" },
    { key: "berry", name: "توتي", color: "#8c3447" },
  ];

  const STATUS_LABELS = {
    new: { label: "جديد", cls: "red" },
    preparing: { label: "قيد التجهيز", cls: "muted" },
    ready: { label: "جاهز للتسليم", cls: "green" },
    completed: { label: "مكتمل", cls: "green" },
    cancelled: { label: "ملغي", cls: "muted" },
  };

  const state = {
    mode: "static",
    store: null,
    orders: [],
    activeTab: "products",
    dirty: false,
    productSearch: "",
    productCategoryFilter: "all",
  };

  function markDirty(val = true) {
    state.dirty = val;
    document.getElementById("dirty-pill").hidden = !val;
  }

  function getCustomerUrl() {
    const base = window.location.origin + window.location.pathname.replace(/\/admin(\.html)?\/?$/, "");
    return base.replace(/\/$/, "") + "/";
  }

  function getAdminUrl() {
    return window.location.href.split("#")[0];
  }

  async function saveStoreData() {
    const btn = document.getElementById("save-all-btn");
    btn.disabled = true;
    btn.textContent = "جاري الحفظ...";
    try {
      if (state.mode === "server") {
        const res = await U.apiFetch("/api/store", {
          method: "PUT",
          body: JSON.stringify(state.store),
        });
        const data = await res.json();
        if (res.status === 401) {
          showPinScreen();
          throw new Error("انتهت الجلسة، يرجى إعادة إدخال رمز الدخول");
        }
        if (!res.ok) throw new Error(data.error || "تعذر حفظ التغييرات");
        state.store = data.store;
        markDirty(false);
        U.showToast("تم الحفظ ونشر التغييرات على رابط الزبائن فوراً", "success");
      } else {
        U.saveLocalStore(state.store);
        markDirty(false);
        U.showToast("تم الحفظ في هذا المتصفح. لتعميمه للزبائن استخدم تبويب الروابط", "success");
      }
      renderHeaderAndKpis();
      renderActiveTab();
    } catch (err) {
      U.showToast(err.message || "خطأ أثناء الحفظ", "error");
    } finally {
      btn.disabled = false;
      btn.textContent = state.mode === "server" ? "حفظ ونشر التغييرات" : "حفظ التغييرات";
    }
  }

  async function loadOrders() {
    if (state.mode === "server") {
      const res = await U.apiFetch("/api/orders");
      if (res.ok) {
        const data = await res.json();
        state.orders = data.orders || [];
      }
    } else {
      state.orders = U.getLocalOrders();
    }
  }

  async function uploadOrEncodeImage(file) {
    const dataUrl = await U.compressImageFile(file, 900, 0.78);
    if (state.mode === "server") {
      const res = await U.apiFetch("/api/upload", {
        method: "POST",
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر رفع الصورة");
      return data.url;
    }
    return dataUrl;
  }

  function renderHeaderAndKpis() {
    const s = state.store.settings;
    U.applyTheme(s.themeKey);
    document.title = `لوحة التحكم | ${s.storeName}`;
    document.getElementById("admin-store-title").textContent = s.storeName;

    const mark = document.getElementById("admin-brand-mark");
    if (s.logoImage) {
      mark.innerHTML = `<img src="${U.escapeHtml(U.safeImageSrc(s.logoImage))}" alt="" />`;
    } else {
      mark.textContent = s.storeLogoText || (s.storeName || "م").slice(0, 1);
    }

    const modeBadge = document.getElementById("mode-badge");
    if (state.mode === "server") {
      modeBadge.textContent = "متصل بالمتجر المباشر";
      modeBadge.className = "mode-badge";
      document.getElementById("logout-btn").hidden = false;
      document.getElementById("preview-store-link").href = "/";
      document.getElementById("save-all-btn").textContent = "حفظ ونشر التغييرات";
    } else {
      modeBadge.textContent = "وضع محلي (بدون خادم)";
      modeBadge.className = "mode-badge static";
      document.getElementById("logout-btn").hidden = true;
      document.getElementById("preview-store-link").href = "./";
      document.getElementById("save-all-btn").textContent = "حفظ التغييرات";
    }

    const newCount = state.orders.filter((o) => o.status === "new").length;
    const badge = document.getElementById("new-orders-count");
    badge.textContent = String(newCount);
    badge.hidden = newCount === 0;

    const availCount = state.store.products.filter((p) => p.available !== false).length;
    const revenue = state.orders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    document.getElementById("admin-kpis").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">إجمالي الأصناف</div>
        <div class="kpi-val tabular">${state.store.products.length}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">المتوفر الآن</div>
        <div class="kpi-val tabular" style="color:var(--accent);">${availCount}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">الطلبات المسجلة</div>
        <div class="kpi-val tabular">${state.orders.length}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">مجموع الطلبات</div>
        <div class="kpi-val tabular" style="font-size:1.2rem;">${U.escapeHtml(U.formatMoney(revenue, s.currency))}</div>
      </div>
    `;
  }

  function renderActiveTab() {
    document.querySelectorAll(".admin-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === state.activeTab);
    });
    const root = document.getElementById("tab-content");
    if (state.activeTab === "products") renderProductsTab(root);
    else if (state.activeTab === "categories") renderCategoriesTab(root);
    else if (state.activeTab === "settings") renderSettingsTab(root);
    else if (state.activeTab === "orders") renderOrdersTab(root);
    else if (state.activeTab === "links") renderLinksTab(root);
  }

  /* 1) تبويب المنتجات */
  function renderProductsTab(root) {
    const s = state.store.settings;
    const cats = state.store.categories;
    const catMap = new Map(cats.map((c) => [c.id, c.name]));

    const filtered = state.store.products.filter((p) => {
      if (state.productCategoryFilter !== "all" && p.categoryId !== state.productCategoryFilter) return false;
      const q = state.productSearch.trim().toLowerCase();
      if (!q) return true;
      return (p.name || "").toLowerCase().includes(q) || (p.unit || "").toLowerCase().includes(q);
    });

    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2>المنتجات والأسعار</h2>
            <p>أضف الأصناف التي تبيعها، عدّل أسعارها أو صورها، أو أخفِ أي صنف نفدت كميته بضغطة زر.</p>
          </div>
          <button type="button" id="add-product-btn" class="btn btn-primary">+ إضافة صنف جديد</button>
        </div>

        <div class="admin-toolbar">
          <input id="admin-prod-search" class="form-control" style="flex:1;min-width:200px;" type="search" placeholder="ابحث في أصنافك..." value="${U.escapeHtml(state.productSearch)}" />
          <select id="admin-prod-cat" class="form-control" style="width:auto;min-width:160px;">
            <option value="all">كل الأقسام</option>
            ${cats.map((c) => `<option value="${U.escapeHtml(c.id)}" ${state.productCategoryFilter === c.id ? "selected" : ""}>${U.escapeHtml(c.name)}</option>`).join("")}
          </select>
        </div>

        <div class="admin-product-list">
          ${
            filtered.length === 0
              ? `<div class="empty-state"><h3>لا توجد منتجات</h3><p>اضغط على "إضافة صنف جديد" للبدء.</p></div>`
              : filtered
                  .map(
                    (p) => `
                  <div class="admin-product-row ${p.available === false ? "unavailable" : ""}">
                    <img class="admin-thumb" src="${U.escapeHtml(U.safeImageSrc(p.image, "images/sambosa.jpg"))}" alt="" />
                    <div>
                      <div class="admin-row-title">
                        <span>${U.escapeHtml(p.name)}</span>
                        <span class="mini-pill muted">${U.escapeHtml(catMap.get(p.categoryId) || "عام")}</span>
                        ${p.badge ? `<span class="mini-pill">${U.escapeHtml(p.badge)}</span>` : ""}
                        ${p.available === false ? `<span class="mini-pill red">غير متوفر</span>` : ""}
                      </div>
                      <div class="admin-row-meta tabular">
                        <strong>${U.escapeHtml(U.formatMoney(p.price, s.currency))}</strong>
                        ${p.oldPrice && p.oldPrice > p.price ? `<span style="text-decoration:line-through;margin-right:6px;">${U.escapeHtml(U.formatMoney(p.oldPrice, s.currency))}</span>` : ""}
                        ${p.unit ? ` • ${U.escapeHtml(p.unit)}` : ""}
                        ${p.options && p.options.length ? ` • خيارات: ${U.escapeHtml(p.options.join(" / "))}` : ""}
                      </div>
                    </div>
                    <div class="admin-row-actions">
                      <label class="toggle-wrap" title="تفعيل أو إيقاف توفر الصنف">
                        <input type="checkbox" data-toggle-avail="${U.escapeHtml(p.id)}" ${p.available !== false ? "checked" : ""} hidden />
                        <span class="switch"></span>
                        <span>${p.available !== false ? "متوفر" : "نفد"}</span>
                      </label>
                      <button type="button" class="btn btn-secondary btn-sm" data-edit-prod="${U.escapeHtml(p.id)}">تعديل</button>
                      <button type="button" class="btn btn-danger btn-sm" data-del-prod="${U.escapeHtml(p.id)}">حذف</button>
                    </div>
                  </div>
                `
                  )
                  .join("")
          }
        </div>
      </div>
    `;

    document.getElementById("add-product-btn").addEventListener("click", () => openProductModal(null));
    document.getElementById("admin-prod-search").addEventListener("input", (e) => {
      state.productSearch = e.target.value;
      renderProductsTab(root);
      const inp = document.getElementById("admin-prod-search");
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    document.getElementById("admin-prod-cat").addEventListener("change", (e) => {
      state.productCategoryFilter = e.target.value;
      renderProductsTab(root);
    });

    root.querySelectorAll("[data-toggle-avail]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const prod = state.store.products.find((x) => x.id === cb.dataset.toggleAvail);
        if (prod) {
          prod.available = cb.checked;
          markDirty(true);
          renderHeaderAndKpis();
          renderProductsTab(root);
        }
      });
    });

    root.querySelectorAll("[data-edit-prod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prod = state.store.products.find((x) => x.id === btn.dataset.editProd);
        if (prod) openProductModal(prod);
      });
    });

    root.querySelectorAll("[data-del-prod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prod = state.store.products.find((x) => x.id === btn.dataset.delProd);
        if (!prod) return;
        if (confirm(`هل أنت متأكد من حذف "${prod.name}"؟`)) {
          state.store.products = state.store.products.filter((x) => x.id !== prod.id);
          markDirty(true);
          renderHeaderAndKpis();
          renderProductsTab(root);
        }
      });
    });
  }

  /* نافذة إضافة/تعديل المنتج */
  function openProductModal(prod) {
    const modal = document.getElementById("product-modal");
    document.getElementById("modal-title").textContent = prod ? "تعديل الصنف" : "إضافة صنف جديد";
    document.getElementById("prod-id").value = prod ? prod.id : "";
    document.getElementById("prod-name").value = prod ? prod.name : "";
    document.getElementById("prod-unit").value = prod ? prod.unit || "" : "50 حبة (مفرزنة)";
    document.getElementById("prod-badge").value = prod ? prod.badge || "" : "";
    document.getElementById("prod-price").value = prod ? prod.price : "";
    document.getElementById("prod-old-price").value = prod && prod.oldPrice ? prod.oldPrice : "";
    document.getElementById("prod-desc").value = prod ? prod.description || "" : "";
    document.getElementById("prod-options").value = prod && Array.isArray(prod.options) ? prod.options.join(", ") : "";
    document.getElementById("prod-available").checked = prod ? prod.available !== false : true;

    const catSelect = document.getElementById("prod-category");
    const cats = state.store.categories;
    catSelect.innerHTML = cats
      .map((c) => `<option value="${U.escapeHtml(c.id)}" ${prod && prod.categoryId === c.id ? "selected" : ""}>${U.escapeHtml(c.name)}</option>`)
      .join("");

    const imgVal = prod && prod.image ? prod.image : "images/sambosa.jpg";
    document.getElementById("prod-img-url").value = imgVal;
    document.getElementById("prod-img-preview").src = U.safeImageSrc(imgVal, "images/sambosa.jpg");

    const picksWrap = document.getElementById("gallery-picks");
    picksWrap.innerHTML = PRESET_IMAGES.map(
      (g) => `<button type="button" class="gallery-pick ${imgVal === g.url ? "active" : ""}" data-pick="${g.url}" title="${g.label}"><img src="${g.url}" alt="${g.label}" /></button>`
    ).join("");
    picksWrap.querySelectorAll("[data-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("prod-img-url").value = btn.dataset.pick;
        document.getElementById("prod-img-preview").src = btn.dataset.pick;
        picksWrap.querySelectorAll(".gallery-pick").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
      });
    });

    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeProductModal() {
    const modal = document.getElementById("product-modal");
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  }

  /* 2) تبويب الأقسام */
  function renderCategoriesTab(root) {
    const cats = state.store.categories.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
    state.store.categories = cats;
    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2>أقسام المتجر</h2>
            <p>نظّم الأصناف تحت أقسام واضحة ليسهل على الزبائن التصفح والطلب.</p>
          </div>
          <button type="button" id="add-cat-btn" class="btn btn-primary">+ قسم جديد</button>
        </div>
        <div class="cat-list">
          ${cats
            .map(
              (c, i) => `
            <div class="cat-row">
              <input class="form-control" type="text" data-cat-rename="${U.escapeHtml(c.id)}" value="${U.escapeHtml(c.name)}" />
              <button type="button" class="btn btn-secondary btn-sm" data-cat-up="${i}" ${i === 0 ? "disabled" : ""} aria-label="أعلى">↑</button>
              <button type="button" class="btn btn-secondary btn-sm" data-cat-down="${i}" ${i === cats.length - 1 ? "disabled" : ""} aria-label="أسفل">↓</button>
              <button type="button" class="btn btn-danger btn-sm" data-cat-del="${U.escapeHtml(c.id)}">حذف</button>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;

    document.getElementById("add-cat-btn").addEventListener("click", () => {
      const name = prompt("اكتب اسم القسم الجديد (مثال: محاشي / صواني):");
      if (!name || !name.trim()) return;
      state.store.categories.push({
        id: `cat-${Date.now()}`,
        name: name.trim(),
        sort: state.store.categories.length + 1,
      });
      markDirty(true);
      renderCategoriesTab(root);
    });

    root.querySelectorAll("[data-cat-rename]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const c = state.store.categories.find((x) => x.id === inp.dataset.catRename);
        if (c) {
          c.name = inp.value;
          markDirty(true);
        }
      });
    });

    root.querySelectorAll("[data-cat-up]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.catUp);
        if (idx <= 0) return;
        const arr = state.store.categories;
        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
        arr.forEach((c, i) => (c.sort = i + 1));
        markDirty(true);
        renderCategoriesTab(root);
      });
    });

    root.querySelectorAll("[data-cat-down]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.catDown);
        const arr = state.store.categories;
        if (idx >= arr.length - 1) return;
        [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
        arr.forEach((c, i) => (c.sort = i + 1));
        markDirty(true);
        renderCategoriesTab(root);
      });
    });

    root.querySelectorAll("[data-cat-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.store.categories.length <= 1) {
          U.showToast("يجب أن يبقى قسم واحد على الأقل", "error");
          return;
        }
        const id = btn.dataset.catDel;
        const count = state.store.products.filter((p) => p.categoryId === id).length;
        if (!confirm(count > 0 ? `يوجد ${count} أصناف في هذا القسم، ستُنقل تلقائياً لأول قسم متبقٍ. متابعة؟` : "حذف هذا القسم؟")) return;
        state.store.categories = state.store.categories.filter((c) => c.id !== id);
        const fallback = state.store.categories[0].id;
        state.store.products.forEach((p) => {
          if (p.categoryId === id) p.categoryId = fallback;
        });
        markDirty(true);
        renderCategoriesTab(root);
      });
    });
  }

  /* 3) تبويب إعدادات المتجر والتوصيل */
  function renderSettingsTab(root) {
    const s = state.store.settings;
    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2>هوية المتجر والمظهر</h2>
            <p>عدّل اسم متجرك، الوصف، اللون الرئيسي، وصورة الواجهة.</p>
          </div>
          <label class="toggle-wrap">
            <input id="set-isOpen" type="checkbox" ${s.isOpen !== false ? "checked" : ""} hidden />
            <span class="switch"></span>
            <span>${s.isOpen !== false ? "المتجر مفتوح للطلبات" : "المتجر مغلق مؤقتاً"}</span>
          </label>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="set-storeName">اسم المتجر</label>
            <input id="set-storeName" class="form-control" value="${U.escapeHtml(s.storeName)}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="set-logoText">حروف الشعار المختصرة (1-3 أحرف)</label>
            <input id="set-logoText" class="form-control" maxlength="3" value="${U.escapeHtml(s.storeLogoText || "")}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="set-tagline">الوصف الترحيبي أسفل اسم المتجر</label>
          <textarea id="set-tagline" class="form-control">${U.escapeHtml(s.storeTagline || "")}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label">لون المتجر الرئيسي</label>
          <div class="theme-swatches">
            ${THEMES.map(
              (t) => `<button type="button" class="theme-swatch ${s.themeKey === t.key ? "active" : ""}" data-theme-key="${t.key}"><span class="swatch-dot" style="background:${t.color}"></span>${t.name}</button>`
            ).join("")}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">صورة الغلاف الرئيسية (Hero)</label>
          <div class="img-preview-box">
            <img id="set-hero-preview" class="img-preview" style="width:140px;" src="${U.escapeHtml(U.safeImageSrc(s.heroImage, "images/hero_spread.jpg"))}" alt="" />
            <div style="flex:1;min-width:200px;display:flex;flex-direction:column;gap:8px;">
              <input id="set-heroImage" class="form-control" value="${U.escapeHtml(s.heroImage || "")}" placeholder="رابط الصورة" />
              <label class="btn btn-secondary btn-sm" style="align-self:flex-start;">
                <span>رفع صورة غلاف جديدة</span>
                <input id="set-hero-file" type="file" accept="image/jpeg,image/png,image/webp" hidden />
              </label>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">شريط الإعلان العلوي</label>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px;">
            <label class="toggle-wrap">
              <input id="set-annEnabled" type="checkbox" ${s.announcementEnabled ? "checked" : ""} hidden />
              <span class="switch"></span>
              <span>إظهار الشريط للزبائن</span>
            </label>
          </div>
          <input id="set-announcement" class="form-control" value="${U.escapeHtml(s.announcement || "")}" placeholder="مثال: التوصيل يومياً داخل الرياض خلال 24 ساعة" />
        </div>

        <div class="form-group">
          <label class="form-label" for="set-closedMessage">رسالة الإغلاق المؤقت</label>
          <input id="set-closedMessage" class="form-control" value="${U.escapeHtml(s.closedMessage || "")}" />
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2>الواتساب والتوصيل والاستلام</h2>
            <p>تُستخدم هذه البيانات لحساب إجمالي الطلب وتجهيز رسالة الواتساب تلقائياً.</p>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="set-whatsapp">رقم الواتساب (مع رمز الدولة بدون +)</label>
            <input id="set-whatsapp" class="form-control tabular" dir="ltr" style="text-align:right;" value="${U.escapeHtml(s.whatsappNumber || "")}" placeholder="9665xxxxxxxx" />
            <span class="form-hint">مثال للسعودية: 966501234567</span>
          </div>
          <div class="form-group">
            <label class="form-label" for="set-currency">العملة</label>
            <input id="set-currency" class="form-control" value="${U.escapeHtml(s.currency || "ر.س")}" />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="set-deliveryFee">رسوم التوصيل</label>
            <input id="set-deliveryFee" class="form-control tabular" type="number" min="0" step="1" value="${U.escapeHtml(s.deliveryFee)}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="set-freeThreshold">التوصيل المجاني للطلبات من (0 = بدون)</label>
            <input id="set-freeThreshold" class="form-control tabular" type="number" min="0" step="5" value="${U.escapeHtml(s.freeDeliveryThreshold || 0)}" />
          </div>
        </div>

        <div class="form-group">
          <label class="toggle-wrap" style="margin-bottom:8px;">
            <input id="set-allowPickup" type="checkbox" ${s.allowPickup !== false ? "checked" : ""} hidden />
            <span class="switch"></span>
            <span>السماح للزبائن بالاستلام المباشر من الموقع (بدون رسوم توصيل)</span>
          </label>
          <input id="set-pickupAddress" class="form-control" value="${U.escapeHtml(s.pickupAddress || "")}" placeholder="مثال: الرياض - حي الياسمين" />
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="set-workingHours">أوقات العمل</label>
            <input id="set-workingHours" class="form-control" value="${U.escapeHtml(s.workingHours || "")}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="set-prepNotice">ملاحظة التجهيز / الحجز المسبق</label>
            <input id="set-prepNotice" class="form-control" value="${U.escapeHtml(s.prepNotice || "")}" />
          </div>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="set-notePlaceholder">نص المساعدة داخل خانة ملاحظات الطلب</label>
          <input id="set-notePlaceholder" class="form-control" value="${U.escapeHtml(s.orderNotePlaceholder || "")}" />
        </div>
      </div>
    `;

    const bind = (id, key, transform = (v) => v) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(el.type === "checkbox" ? "change" : "input", () => {
        s[key] = transform(el.type === "checkbox" ? el.checked : el.value);
        markDirty(true);
        if (id === "set-storeName" || id === "set-logoText") renderHeaderAndKpis();
        if (id === "set-isOpen") {
          el.parentElement.querySelector("span:last-child").textContent = el.checked ? "المتجر مفتوح للطلبات" : "المتجر مغلق مؤقتاً";
        }
      });
    };

    bind("set-isOpen", "isOpen");
    bind("set-storeName", "storeName");
    bind("set-logoText", "storeLogoText");
    bind("set-tagline", "storeTagline");
    bind("set-heroImage", "heroImage");
    bind("set-annEnabled", "announcementEnabled");
    bind("set-announcement", "announcement");
    bind("set-closedMessage", "closedMessage");
    bind("set-whatsapp", "whatsappNumber", (v) => String(v).replace(/[^\d]/g, ""));
    bind("set-currency", "currency");
    bind("set-deliveryFee", "deliveryFee", (v) => Math.max(0, Number(v) || 0));
    bind("set-freeThreshold", "freeDeliveryThreshold", (v) => Math.max(0, Number(v) || 0));
    bind("set-allowPickup", "allowPickup");
    bind("set-pickupAddress", "pickupAddress");
    bind("set-workingHours", "workingHours");
    bind("set-prepNotice", "prepNotice");
    bind("set-notePlaceholder", "orderNotePlaceholder");

    document.getElementById("set-heroImage").addEventListener("input", (e) => {
      document.getElementById("set-hero-preview").src = U.safeImageSrc(e.target.value, "images/hero_spread.jpg");
    });

    document.getElementById("set-hero-file").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const url = await uploadOrEncodeImage(file);
        s.heroImage = url;
        document.getElementById("set-heroImage").value = url;
        document.getElementById("set-hero-preview").src = url;
        markDirty(true);
        U.showToast("تم رفع صورة الغلاف", "success");
      } catch (err) {
        U.showToast(err.message, "error");
      }
    });

    root.querySelectorAll("[data-theme-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        s.themeKey = btn.dataset.themeKey;
        U.applyTheme(s.themeKey);
        markDirty(true);
        root.querySelectorAll(".theme-swatch").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      });
    });
  }

  /* 4) تبويب الطلبات */
  function renderOrdersTab(root) {
    const s = state.store.settings;
    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2>الطلبات الواردة</h2>
            <p>كل طلب يُرسله الزبون من المتجر يظهر هنا تلقائياً مع إمكانية متابعة حالته والتواصل عبر الواتساب.</p>
          </div>
          <button type="button" id="refresh-orders-btn" class="btn btn-secondary btn-sm">تحديث القائمة</button>
        </div>

        ${
          state.orders.length === 0
            ? `<div class="empty-state"><h3>لا توجد طلبات مسجلة بعد</h3><p>عندما يُرسل أول زبون طلباً من رابط المتجر سيظهر هنا مباشرة.</p></div>`
            : state.orders
                .map((o) => {
                  const st = STATUS_LABELS[o.status] || STATUS_LABELS.new;
                  const dt = o.createdAt ? new Date(o.createdAt).toLocaleString("ar-SA") : "";
                  const custWa = U.buildWhatsappUrl(o.customerPhone.replace(/^0/, "966"), `مرحباً ${o.customerName}، بخصوص طلبك رقم ${o.id} من ${s.storeName}`);
                  return `
                  <div class="order-card">
                    <div class="order-head">
                      <div>
                        <strong class="tabular">${U.escapeHtml(o.id)}</strong>
                        <span class="mini-pill ${st.cls}" style="margin-right:8px;">${st.label}</span>
                        <div style="font-size:0.8rem;color:var(--text-muted);">${U.escapeHtml(dt)}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <select class="form-control" style="width:auto;padding:6px 10px;font-size:0.86rem;" data-order-status="${U.escapeHtml(o.id)}">
                          ${Object.entries(STATUS_LABELS)
                            .map(([k, v]) => `<option value="${k}" ${o.status === k ? "selected" : ""}>${v.label}</option>`)
                            .join("")}
                        </select>
                        ${custWa ? `<a href="${U.escapeHtml(custWa)}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">مراسلة الزبون</a>` : ""}
                        <button type="button" class="btn btn-danger btn-sm" data-order-del="${U.escapeHtml(o.id)}">حذف</button>
                      </div>
                    </div>
                    <div style="font-size:0.92rem;">
                      <strong>${U.escapeHtml(o.customerName)}</strong> — <span dir="ltr" class="tabular">${U.escapeHtml(o.customerPhone)}</span>
                      <div style="color:var(--text-muted);font-size:0.86rem;">
                        ${o.method === "pickup" ? "استلام من الموقع" : `توصيل إلى: ${U.escapeHtml(o.address || "")}`}
                        ${o.preferredTime ? ` • الوقت: ${U.escapeHtml(o.preferredTime)}` : ""}
                      </div>
                    </div>
                    <ul class="order-items-list">
                      ${(o.items || []).map((it) => `<li>${U.escapeHtml(it.name)}${it.option ? ` (${U.escapeHtml(it.option)})` : ""} × ${it.qty} — <span class="tabular">${U.escapeHtml(U.formatMoney(it.lineTotal, o.currency || s.currency))}</span></li>`).join("")}
                    </ul>
                    ${o.notes ? `<div style="font-size:0.86rem;background:var(--bg);padding:8px 10px;border-radius:8px;margin-bottom:6px;">ملاحظات: ${U.escapeHtml(o.notes)}</div>` : ""}
                    <div style="font-weight:800;" class="tabular">الإجمالي: ${U.escapeHtml(U.formatMoney(o.total, o.currency || s.currency))} ${o.method === "delivery" ? `(شامل التوصيل: ${o.deliveryFee === 0 ? "مجاني" : U.formatMoney(o.deliveryFee, o.currency || s.currency)})` : ""}</div>
                  </div>
                `;
                })
                .join("")
        }
      </div>
    `;

    document.getElementById("refresh-orders-btn").addEventListener("click", async () => {
      await loadOrders();
      renderHeaderAndKpis();
      renderOrdersTab(root);
      U.showToast("تم تحديث الطلبات");
    });

    root.querySelectorAll("[data-order-status]").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const id = sel.dataset.orderStatus;
        const newStatus = sel.value;
        if (state.mode === "server") {
          const res = await U.apiFetch(`/api/orders/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: JSON.stringify({ status: newStatus }),
          });
          if (!res.ok) {
            U.showToast("تعذر تحديث حالة الطلب", "error");
            return;
          }
        }
        const ord = state.orders.find((o) => o.id === id);
        if (ord) ord.status = newStatus;
        if (state.mode !== "server") U.saveLocalOrders(state.orders);
        renderHeaderAndKpis();
        renderOrdersTab(root);
        U.showToast("تم تحديث حالة الطلب", "success");
      });
    });

    root.querySelectorAll("[data-order-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.orderDel;
        if (!confirm(`حذف الطلب ${id}؟`)) return;
        if (state.mode === "server") {
          await U.apiFetch(`/api/orders/${encodeURIComponent(id)}`, { method: "DELETE" });
        }
        state.orders = state.orders.filter((o) => o.id !== id);
        if (state.mode !== "server") U.saveLocalOrders(state.orders);
        renderHeaderAndKpis();
        renderOrdersTab(root);
      });
    });
  }

  /* 5) تبويب الروابط والنسخ الاحتياطي */
  function renderLinksTab(root) {
    const custUrl = getCustomerUrl();
    const admUrl = getAdminUrl();
    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2>روابط متجرك (رابط للزبائن + رابط لك)</h2>
            <p>احتفظ برابط المالك لنفسك فقط، وشارك رابط الزبائن في الواتساب وإنستغرام وتيك توك.</p>
          </div>
        </div>

        <div class="link-box">
          <div style="flex:1;min-width:220px;">
            <strong style="display:block;margin-bottom:4px;">رابط الزبائن (للنشر والمشاركة)</strong>
            <div class="link-box-url">${U.escapeHtml(custUrl)}</div>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" data-copy="${U.escapeHtml(custUrl)}">نسخ الرابط</button>
            <a href="${U.escapeHtml(custUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">فتح</a>
          </div>
        </div>

        <div class="link-box">
          <div style="flex:1;min-width:220px;">
            <strong style="display:block;margin-bottom:4px;">رابط لوحة التحكم (خاص بك فقط)</strong>
            <div class="link-box-url">${U.escapeHtml(admUrl)}</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-copy="${U.escapeHtml(admUrl)}">نسخ الرابط</button>
        </div>

        ${
          state.mode === "server"
            ? `<div class="info-banner">أنت تعمل الآن على <strong>وضع الخادم المباشر</strong>: أي تغيير تحفظه هنا يظهر فوراً لجميع الزبائن الذين يفتحون رابط المتجر.</div>`
            : `<div class="info-banner">أنت حالياً على <strong>الوضع المحلي</strong> (بدون خادم). التعديلات تُحفظ في هذا المتصفح فقط. لنشرها لجميع الزبائن على استضافة مجانية مثل Netlify Drop، اضغط <strong>تحميل store-data.js</strong> واستبدل الملف داخل مجلد الموقع.</div>`
        }
      </div>

      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2>النسخ الاحتياطي وتصدير البيانات</h2>
            <p>احفظ نسخة من كل أصنافك وأسعارك وإعداداتك أو استعدها في أي وقت.</p>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <button type="button" id="download-seed-btn" class="btn btn-primary">تحميل store-data.js للنشر</button>
          <button type="button" id="export-json-btn" class="btn btn-secondary">تصدير نسخة احتياطية JSON</button>
          <label class="btn btn-secondary">
            <span>استيراد نسخة احتياطية JSON</span>
            <input id="import-json-file" type="file" accept="application/json" hidden />
          </label>
        </div>
      </div>

      ${
        state.mode === "server"
          ? `
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <h2>تغيير رمز دخول لوحة التحكم</h2>
              <p>يُنصح بتغيير الرمز الافتراضي (1234) إلى رمز خاص بك.</p>
            </div>
          </div>
          <form id="change-pin-form" class="form-grid-2" style="align-items:end;">
            <div class="form-group" style="margin:0;">
              <label class="form-label" for="old-pin">الرمز الحالي</label>
              <input id="old-pin" class="form-control" type="password" inputmode="numeric" required />
            </div>
            <div class="form-group" style="margin:0;">
              <label class="form-label" for="new-pin">الرمز الجديد (4 خانات على الأقل)</label>
              <input id="new-pin" class="form-control" type="password" inputmode="numeric" minlength="4" required />
            </div>
            <div>
              <button type="submit" class="btn btn-primary">تحديث رمز الدخول</button>
            </div>
          </form>
        </div>`
          : ""
      }
    `;

    root.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copy);
          U.showToast("تم نسخ الرابط", "success");
        } catch {
          U.showToast("تعذر النسخ التلقائي");
        }
      });
    });

    document.getElementById("download-seed-btn").addEventListener("click", () => {
      const js = `/* بيانات المتجر المحدثة */\nwindow.STORE_SEED_DATA = ${JSON.stringify(state.store, null, 2)};\n`;
      downloadFile("store-data.js", js, "application/javascript");
      U.showToast("تم تحميل store-data.js", "success");
    });

    document.getElementById("export-json-btn").addEventListener("click", () => {
      downloadFile("mafraznat-backup.json", JSON.stringify(state.store, null, 2), "application/json");
    });

    document.getElementById("import-json-file").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed.settings || !Array.isArray(parsed.products)) throw new Error("الملف غير صالح");
          state.store = parsed;
          markDirty(true);
          renderHeaderAndKpis();
          renderActiveTab();
          U.showToast("تم استيراد النسخة الاحتياطية — لا تنسَ الضغط على حفظ", "success");
        } catch {
          U.showToast("تعذر قراءة ملف النسخة الاحتياطية", "error");
        }
      };
      reader.readAsText(file);
    });

    const pinForm = document.getElementById("change-pin-form");
    if (pinForm) {
      pinForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const currentPin = document.getElementById("old-pin").value;
        const newPin = document.getElementById("new-pin").value;
        const res = await U.apiFetch("/api/admin/change-pin", {
          method: "POST",
          body: JSON.stringify({ currentPin, newPin }),
        });
        const data = await res.json();
        if (!res.ok) {
          U.showToast(data.error || "تعذر تغيير الرمز", "error");
          return;
        }
        pinForm.reset();
        U.showToast("تم تحديث رمز الدخول بنجاح", "success");
      });
    }
  }

  function downloadFile(name, content, type) {
    const blob = new Blob([content], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  function showPinScreen() {
    document.getElementById("admin-app").hidden = true;
    document.getElementById("pin-screen").hidden = false;
  }

  async function showAdminApp() {
    document.getElementById("pin-screen").hidden = true;
    document.getElementById("admin-app").hidden = false;
    await loadOrders();
    renderHeaderAndKpis();
    renderActiveTab();
  }

  function bindGlobalEvents() {
    document.getElementById("save-all-btn").addEventListener("click", saveStoreData);
    document.querySelectorAll(".admin-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeTab = btn.dataset.tab;
        renderActiveTab();
      });
    });

    document.getElementById("close-modal-btn").addEventListener("click", closeProductModal);
    document.getElementById("cancel-modal-btn").addEventListener("click", closeProductModal);
    document.getElementById("product-modal").addEventListener("click", (e) => {
      if (e.target.id === "product-modal") closeProductModal();
    });

    document.getElementById("prod-img-url").addEventListener("input", (e) => {
      document.getElementById("prod-img-preview").src = U.safeImageSrc(e.target.value, "images/sambosa.jpg");
    });

    document.getElementById("prod-img-file").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const url = await uploadOrEncodeImage(file);
        document.getElementById("prod-img-url").value = url;
        document.getElementById("prod-img-preview").src = url;
        U.showToast("تم رفع الصورة بنجاح", "success");
      } catch (err) {
        U.showToast(err.message, "error");
      }
    });

    document.getElementById("product-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = document.getElementById("prod-id").value || `p-${Date.now()}`;
      const oldPriceVal = document.getElementById("prod-old-price").value.trim();
      const optionsRaw = document.getElementById("prod-options").value;
      const productObj = {
        id,
        categoryId: document.getElementById("prod-category").value,
        name: document.getElementById("prod-name").value.trim(),
        unit: document.getElementById("prod-unit").value.trim(),
        badge: document.getElementById("prod-badge").value.trim(),
        price: Math.max(0, Number(document.getElementById("prod-price").value) || 0),
        oldPrice: oldPriceVal ? Math.max(0, Number(oldPriceVal)) : null,
        description: document.getElementById("prod-desc").value.trim(),
        options: optionsRaw
          .split(/[،,]/)
          .map((x) => x.trim())
          .filter(Boolean),
        image: document.getElementById("prod-img-url").value.trim() || "images/sambosa.jpg",
        available: document.getElementById("prod-available").checked,
      };
      const existingIdx = state.store.products.findIndex((x) => x.id === id);
      if (existingIdx >= 0) state.store.products[existingIdx] = productObj;
      else state.store.products.unshift(productObj);
      markDirty(true);
      closeProductModal();
      renderHeaderAndKpis();
      renderActiveTab();
      U.showToast(existingIdx >= 0 ? "تم تحديث الصنف — اضغط حفظ لتثبيت التغيير" : "تمت إضافة الصنف — اضغط حفظ لتثبيت التغيير", "success");
    });

    document.getElementById("pin-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const pin = document.getElementById("pin-input").value;
      const errEl = document.getElementById("pin-error");
      errEl.hidden = true;
      if (state.mode !== "server") {
        document.getElementById("pin-input").value = "";
        await showAdminApp();
        return;
      }
      try {
        const res = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ pin }),
        });
        if (res.status === 405) {
          state.mode = "static";
          document.getElementById("pin-input").value = "";
          await showAdminApp();
          U.showToast("تم فتح لوحة التحكم بالوضع الثابت (بدون خادم)", "success");
          return;
        }
        const rawText = await res.text();
        let data = {};
        try { data = JSON.parse(rawText); } catch {}
        if (!res.ok) throw new Error(data.error || `تعذر تسجيل الدخول (${res.status})`);
        U.setAuthToken(data.token);
        document.getElementById("pin-input").value = "";
        await showAdminApp();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      }
    });

    document.getElementById("logout-btn").addEventListener("click", async () => {
      await U.apiFetch("/api/admin/logout", { method: "POST" });
      U.setAuthToken("");
      showPinScreen();
    });

    window.addEventListener("beforeunload", (e) => {
      if (state.dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  async function init() {
    bindGlobalEvents();
    const loaded = await U.loadStoreData();
    state.mode = loaded.mode;
    state.store = loaded.data;

    if (state.mode === "server") {
      const statusRes = await U.apiFetch("/api/admin/status");
      const statusData = await statusRes.json().catch(() => ({ authenticated: false }));
      if (!statusData.authenticated) {
        U.applyTheme(state.store.settings.themeKey);
        showPinScreen();
        return;
      }
    }
    await showAdminApp();
  }

  init();
})();
