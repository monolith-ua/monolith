"use strict";

const FREE_SHIPPING_UAH = 1500;
const PAGE_SIZE = 24;

const SUPABASE_URL = "https://cdnydfqmxqhqskailrhr.supabase.co";
const SUPABASE_KEY = "sb_publishable_X0LkNUQKWQ4AvxP2HPHAkg_tEiATQlY";
const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const CAT_LABELS_UK = {
  all: "Усі товари",
  cases: "Чохли",
  glass: "Захисне скло та плівки",
  camera_protection: "Захист камери",
  magsafe: "MagSafe гаманці та візитниці",
  charging: "Зарядні пристрої",
  power: "Повербанки та АКБ",
  cables: "Кабелі та перехідники",
  audio: "Навушники та аудіо",
  car: "Автоаксесуари",
  holders: "Тримачі та підставки",
  smartwatch: "Смарт-годинники та ремінці",
  lamps: "Лампи та освітлення",
  photo: "Штативи та моноподи",
  projectors: "Проектори",
  cameras: "Камери та відеоспостереження",
  furniture: "Крісла та меблі",
  transport: "Вело та транспорт",
  home: "Для дому та техніка",
  stylus: "Стилуси",
  trackers: "Трекери та пульти",
  gaming: "Геймінг",
  bags: "Сумки та рюкзаки",
  memory: "Пам'ять та накопичувачі",
  periphery: "Комп'ютерна периферія",
  other: "Інше",
};

const state = {
  allProducts: [],
  categories: [],
  filtered: [],
  visibleCount: PAGE_SIZE,
  category: "all",
  categoryGrouped: false,
  subcategory: null,
  manufacturer: "all",
  brand: null,
  model: null,
  brandModelFilter: "",
  search: "",
  sort: "featured",
  onlyAvailable: true,
  cart: loadCart(),
  user: null,
  profile: null,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const nf = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 0 });
function formatPrice(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "Ціну уточнюйте";
  return `${nf.format(Math.round(Number(val)))} ₴`;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

/* ---------- Оригінальні зображення товарів ---------- */
function imgTag(url, attrs = "") {
  return `<img src="${esc(url)}" referrerpolicy="no-referrer" ${attrs}>`;
}

function catTitle(slug, fallback) {
  return CAT_LABELS_UK[slug] || fallback || "Аксесуари";
}

function availMeta(text) {
  const t = (text || "").toLowerCase();
  if (t.includes("немає") || t.includes("нет") || t.includes("снят")) {
    return { label: "Немає", color: "var(--danger)" };
  }
  if (t.includes("закінч") || t.includes("заканч") || t.includes("ожид") || t.includes("очіку")) {
    return { label: "Закінчується", color: "var(--warn)" };
  }
  return { label: "В наявності", color: "var(--ok)" };
}

/* ---------- Theme ---------- */
function syncThemeColor(theme) {
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#1a1a20" : "#ffffff");
}

function initTheme() {
  const saved = localStorage.getItem("monolith_theme_v2");
  const theme = saved === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", theme);
  syncThemeColor(theme);
}

function toggleTheme() {
  const html = document.documentElement;
  const cur = html.getAttribute("data-theme") || "light";
  const next = cur === "dark" ? "light" : "dark";
  const apply = () => {
    html.classList.add("theme-switching");
    html.setAttribute("data-theme", next);
    localStorage.setItem("monolith_theme_v2", next);
    syncThemeColor(next);
    void html.offsetHeight;
    html.classList.remove("theme-switching");
  };
  if (document.startViewTransition) {
    document.startViewTransition(apply);
  } else {
    apply();
  }
}

function syncBodyScrollLock() {
  const anyOpen =
    !$("#product-backdrop")?.hidden ||
    !$("#checkout-backdrop")?.hidden ||
    !$("#account-backdrop")?.hidden ||
    !$("#cart-backdrop")?.hidden;
  document.body.style.overflow = anyOpen ? "hidden" : "";
}

/* ---------- Toast ---------- */
let toastTimer = null;
function toast(msg) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}

/* ---------- Cart Storage ---------- */
function loadCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem("monolith_cart") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem("monolith_cart", JSON.stringify(state.cart));
  renderCartBadge();
}

function canBuyProduct(p) {
  return Boolean(p && isInStock(p) && p.price !== null && p.price !== undefined && Number(p.price) > 0);
}

function askManagerAboutProduct(product) {
  if (!product) return;
  const prodBackdrop = $("#product-backdrop");
  if (prodBackdrop) {
    clearTimeout(prodBackdrop._hideTimer);
    prodBackdrop.classList.remove("is-closing");
    prodBackdrop.hidden = true;
  }
  syncBodyScrollLock();
  const contacts = $("#contacts");
  if (contacts) {
    if (contacts.hidden) setView("contacts");
    contacts.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const form = $("#contact-form");
  if (form?.elements?.message) {
    form.elements.message.value = `Доброго дня! Цікавить актуальна ціна та замовлення товару: ${product.name} (Артикул: ${product.sku})`;
    setTimeout(() => (form.elements.name?.value ? form.elements.phone : form.elements.name)?.focus(), 450);
  }
  toast("Залиште контакти — менеджер повідомить ціну");
}

function reconcileCart() {
  if (!state.cart.length || !state.allProducts.length) return;
  const byId = new Map(state.allProducts.map((p) => [p.id, p]));
  const cleaned = [];
  for (const item of state.cart) {
    const prod = byId.get(item.id);
    if (!prod || !canBuyProduct(prod)) continue;
    const rawKey = String(item.cartKey || "");
    const variantNote = String(
      item.variantNote ?? (rawKey.includes("#") ? rawKey.slice(rawKey.indexOf("#") + 1) : "")
    );
    let variantImage = "";
    if (variantNote && Array.isArray(prod.variants) && prod.variants.length) {
      const matchedVar = prod.variants.find((v) => v.name === variantNote);
      if (matchedVar) {
        if (!matchedVar.in_stock) continue;
        variantImage = matchedVar.image || "";
      }
    }
    const qty = Math.max(1, Math.min(99, Math.floor(Number(item.qty) || 1)));
    cleaned.push({
      id: prod.id,
      cartKey: variantNote ? `${prod.id}#${variantNote}` : prod.id,
      variantNote,
      supplier: prod.supplier || "",
      name: variantNote ? `${prod.name} (${variantNote})` : prod.name,
      price: Number(prod.price),
      cost_price: Number(prod.cost_price) || 0,
      image: variantImage || (variantNote ? item.image : "") || prod.images?.[0] || item.image || "",
      sku: prod.sku,
      qty,
    });
  }
  if (JSON.stringify(cleaned) !== JSON.stringify(state.cart)) {
    state.cart = cleaned;
    saveCart();
  }
}

function addToCart(productId, qty = 1, customImage = null, variantNote = "") {
  const product = state.allProducts.find((p) => p.id === productId);
  if (!product) return;
  if (!isInStock(product)) {
    toast("Цього товару зараз немає в наявності");
    return;
  }
  if (product.price === null || product.price === undefined || Number(product.price) <= 0) {
    askManagerAboutProduct(product);
    return;
  }
  const cartKey = variantNote ? `${product.id}#${variantNote}` : product.id;
  const existing = state.cart.find((c) => (c.cartKey || c.id) === cartKey);
  if (existing) {
    existing.qty = Math.min(99, existing.qty + qty);
  } else {
    state.cart.push({
      id: product.id,
      cartKey,
      variantNote: variantNote || "",
      supplier: product.supplier || "",
      name: variantNote ? `${product.name} (${variantNote})` : product.name,
      price: Number(product.price),
      cost_price: Number(product.cost_price) || 0,
      image: customImage || product.images?.[0] || "",
      sku: product.sku,
      qty: Math.min(99, Math.max(1, qty)),
    });
  }
  saveCart();
  toast("Додано в кошик");
}

function updateCartQty(cartKey, delta) {
  const item = state.cart.find((c) => (c.cartKey || c.id) === cartKey);
  if (!item) return;
  item.qty = Math.min(99, item.qty + delta);
  if (item.qty <= 0) {
    state.cart = state.cart.filter((c) => (c.cartKey || c.id) !== cartKey);
  }
  saveCart();
  renderCartDrawer();
}

function cartTotal() {
  return state.cart.reduce((sum, item) => sum + (Number(item.price) || 0) * item.qty, 0);
}

function cartCount() {
  return state.cart.reduce((sum, item) => sum + item.qty, 0);
}

function renderCartBadge() {
  $("#cart-count").textContent = String(cartCount());
}

function isInStock(p) {
  return availMeta(p.availability).label !== "Немає";
}

/* ---------- Розумний пошук (кирилиця ↔ латиниця + синоніми) ---------- */
const SEARCH_SYNONYMS = {
  айфон: ["iphone"],
  іфон: ["iphone"],
  про: ["pro"],
  макс: ["max"],
  плюс: ["plus"],
  міні: ["mini"],
  мини: ["mini"],
  ультра: ["ultra"],
  ейр: ["air"],
  эйр: ["air"],
  аир: ["air"],
  самсунг: ["samsung"],
  гелакси: ["galaxy"],
  гелаксі: ["galaxy"],
  галакси: ["galaxy"],
  сяоми: ["xiaomi"],
  сяомі: ["xiaomi"],
  ксяоми: ["xiaomi"],
  ксяомі: ["xiaomi"],
  редми: ["redmi"],
  редмі: ["redmi"],
  поко: ["poco"],
  реалми: ["realme"],
  реалмі: ["realme"],
  пиксель: ["pixel"],
  піксель: ["pixel"],
  хуавей: ["huawei"],
  онор: ["honor"],
  хонор: ["honor"],
  моторола: ["motorola", "moto"],
  оппо: ["oppo"],
  виво: ["vivo"],
  віво: ["vivo"],
  ванплас: ["oneplus"],
  хоко: ["hoco"],
  басеус: ["baseus"],
  борофон: ["borofone"],
  бенкс: ["benks"],
  магсейф: ["magsafe"],
  магсейв: ["magsafe"],
  тайпси: ["type-c", "typec", "usb-c"],
  тайпсі: ["type-c", "typec", "usb-c"],
  лайтнинг: ["lightning"],
  лайтнінг: ["lightning"],
  аирподс: ["airpods"],
  ейрподс: ["airpods"],
  эйрподс: ["airpods"],
  аиртаг: ["airtag"],
  ейртаг: ["airtag"],
  эпл: ["apple"],
  епл: ["apple"],
  вотч: ["watch"],
  воч: ["watch"],
  повербанк: ["powerbank", "power bank"],
  павербанк: ["powerbank", "power bank"],
  блютуз: ["bluetooth"],
  блютус: ["bluetooth"],
  лед: ["led"],
  ргб: ["rgb"],
  чохол: ["чохол", "чехол", "case"],
  чехол: ["чохол", "чехол", "case"],
  чохли: ["чохол", "чехол", "case"],
  чехлы: ["чохол", "чехол", "case"],
  скло: ["скло", "стекло", "glass"],
  стекло: ["скло", "стекло", "glass"],
  плівка: ["плівк", "пленк", "film"],
  пленка: ["плівк", "пленк", "film"],
  зарядка: ["заряд", "charger", "adapter"],
  кабель: ["кабел", "cable"],
  навушники: ["навушник", "наушник", "earpods", "airpods", "tws"],
  наушники: ["навушник", "наушник", "earpods", "airpods", "tws"],
  ремінець: ["ремінец", "ремешок", "strap"],
  ремешок: ["ремінец", "ремешок", "strap"],
  тримач: ["тримач", "держател", "holder"],
  держатель: ["тримач", "держател", "holder"],
  с: ["s", "c"],
  а: ["a"],
};

const CYR_TO_LAT = {
  а: "a", б: "b", в: "v", г: "g", ґ: "g", д: "d", е: "e", є: "e", ё: "e",
  ж: "zh", з: "z", и: "i", і: "i", ї: "i", й: "y", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h",
  ц: "c", ч: "ch", ш: "sh", щ: "shch", ь: "", ъ: "", ы: "y", э: "e",
  ю: "yu", я: "ya",
};

function translitToLat(str) {
  let out = "";
  for (const ch of str) out += CYR_TO_LAT[ch] ?? ch;
  return out;
}

function escRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSearchText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/(iphone|ipad|airpods|redmi|note|poco|pixel|galaxy|xiaomi|honor|huawei|realme)(\d)/g, "$1 $2")
    .replace(/(\d)(pro|max|plus|mini|ultra|air)\b/g, "$1 $2")
    .replace(/\bpro(max)\b/g, "pro $1");
}

function tokenVariants(token) {
  const set = new Set([token]);
  if (SEARCH_SYNONYMS[token]) {
    for (const s of SEARCH_SYNONYMS[token]) set.add(s);
  }
  // Для комбінацій типу "с24", "а55", "м3" (кирилична літера + цифри)
  const letterNum = token.match(/^([а-яіїєґ])(\d+.*)$/);
  if (letterNum) {
    const lat = CYR_TO_LAT[letterNum[1]];
    if (lat) set.add(lat + letterNum[2]);
  }
  const tr = translitToLat(token);
  if (tr && tr !== token) set.add(tr);
  return Array.from(set);
}

function buildVariantRegex(v) {
  const e = escRe(v);
  // Чисті числа ("15", "13", "18") — суворі межі без десяткових крапок (0.15) та кодів (A1502)
  if (/^\d+$/.test(v)) {
    return new RegExp(`(?:^|[^a-zа-яіїєґ0-9.,])${e}(?=$|[^a-zа-яіїєґ0-9.,])`);
  }
  // Короткі слова/модифікатори ("pro", "max", "air", "mini", "plus", "s24") — точні межі слова
  if (v.length <= 4 || /^[a-z]\d+$/i.test(v)) {
    return new RegExp(`(?:^|[^a-zа-яіїєґ0-9])${e}(?=$|[^a-zа-яіїєґ0-9])`);
  }
  // Довші слова — межа початку слова
  return new RegExp(`(?:^|[^a-zа-яіїєґ0-9])${e}`);
}

/* ---------- Filtering & Sorting ---------- */
function applyFilters(resetPage = true) {
  if (resetPage) state.visibleCount = PAGE_SIZE;
  const rawTokens = normalizeSearchText(state.search)
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const tokenRegexGroups = rawTokens.map((t) => tokenVariants(t).map(buildVariantRegex));

  // Визначаємо модифікатори моделі у запиті ("15 про" не має показувати "15 Pro Max" або "12 Pro Max")
  const flatVariants = new Set(rawTokens.flatMap(tokenVariants));
  const hasPro = flatVariants.has("pro");
  const hasMax = flatVariants.has("max");
  const hasPlus = flatVariants.has("plus");
  const hasMini = flatVariants.has("mini");
  const hasUltra = flatVariants.has("ultra");
  const modelNums = rawTokens.filter((t) => /^\d{1,2}$/.test(t));

  const modelChecks = [];
  for (const n of modelNums) {
    const ne = escRe(n);
    if (hasPro && hasMax) {
      modelChecks.push(new RegExp(`(?:^|[^a-zа-яіїєґ0-9.,])${ne}\\s+pro\\s+max(?=$|[^a-zа-яіїєґ0-9])`));
    } else if (hasPro && !hasMax) {
      modelChecks.push(new RegExp(`(?:^|[^a-zа-яіїєґ0-9.,])${ne}\\s+pro(?=$|[^a-zа-яіїєґ0-9])(?!\\s+max(?:$|[^a-zа-яіїєґ0-9]))`));
    } else if (hasPlus) {
      modelChecks.push(new RegExp(`(?:^|[^a-zа-яіїєґ0-9.,])${ne}\\s+plus(?=$|[^a-zа-яіїєґ0-9])`));
    } else if (hasMini) {
      modelChecks.push(new RegExp(`(?:^|[^a-zа-яіїєґ0-9.,])${ne}\\s+mini(?=$|[^a-zа-яіїєґ0-9])`));
    } else if (hasUltra) {
      modelChecks.push(new RegExp(`(?:^|[^a-zа-яіїєґ0-9.,])${ne}\\s+ultra(?=$|[^a-zа-яіїєґ0-9])`));
    } else if (!hasMax) {
      // Якщо шукають просто "15" або "айфон 15" без Pro/Max/Plus/Mini — не підмішуємо Pro/Max/Plus/Mini для iPhone
      modelChecks.push({
        onlyIfIphone: true,
        re: new RegExp(`(?:^|[^a-zа-яіїєґ0-9.,])${ne}(?=$|[^a-zа-яіїєґ0-9.,])(?!\\s+(?:pro|max|plus|mini)(?:$|[^a-zа-яіїєґ0-9]))`),
      });
    }
  }

  const activeBrandIds = getActiveBrandProductIds();
  const activeSubcat = getActiveSubcategoryObj();
  const mainCatObj = state.categoryGrouped ? MAIN_11_CATEGORIES.find((c) => c.id === state.category) : null;
  let list = state.allProducts.filter((p) => {
    if (state.onlyAvailable && !isInStock(p)) return false;
    if (activeBrandIds && !activeBrandIds.has(p.id)) return false;
    if (activeSubcat) {
      const allowedCats = activeSubcat.cats || (mainCatObj ? mainCatObj.slugs : [state.category]);
      if (!allowedCats.includes(p.category_slug)) return false;
      if (!activeSubcat.match(p)) return false;
    } else if (mainCatObj) {
      if (!mainCatObj.slugs.includes(p.category_slug)) return false;
    } else if (state.category !== "all" && p.category_slug !== state.category) {
      return false;
    }
    if (state.manufacturer && state.manufacturer !== "all") {
      if ((p.brand || "").trim() !== state.manufacturer) return false;
    }
    if (tokenRegexGroups.length) {
      const hay = p._searchHay || (p._searchHay = normalizeSearchText(`${p.name} ${p.brand} ${catTitle(p.category_slug, p.category)}`));
      for (const regexes of tokenRegexGroups) {
        if (!regexes.some((re) => re.test(hay))) return false;
      }
      for (const chk of modelChecks) {
        if (chk instanceof RegExp) {
          if (!chk.test(hay)) return false;
        } else if (chk.onlyIfIphone && hay.includes("iphone")) {
          if (!chk.re.test(hay)) return false;
        }
      }
    }
    return true;
  });

  if (state.sort === "price_asc") {
    list = [...list].sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9));
  } else if (state.sort === "price_desc") {
    list = [...list].sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
  } else if (state.sort === "name") {
    list = [...list].sort((a, b) => a.name.localeCompare(b.name, "uk"));
  } else {
    list = [...list].sort((a, b) => (b._pop ?? 0) - (a._pop ?? 0) || (a._idx ?? 0) - (b._idx ?? 0));
    const isBroadBrowse =
      !state.brand &&
      !state.model &&
      !state.search.trim() &&
      (!state.manufacturer || state.manufacturer === "all") &&
      !activeSubcat;
    if (isBroadBrowse) {
      list = interleaveFeatured(list, state.category === "all");
    }
  }

  state.filtered = list;
  renderCategories();
  renderSubcategories();
  renderGrid();
}

/* ---------- Renderers ---------- */
let heroTimer = null;
let heroSlides = [];
let heroIdx = 0;

function pickRandomSlides(pool, count = 5) {
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
}

function renderHeroSlide(animate = false) {
  const box = $("#hero-showcase");
  const featured = heroSlides[heroIdx];
  if (!featured) return;

  const renderContent = () => {
    box.innerHTML = `
      <div class="showcase-slide">
        <div class="showcase-img-wrap">
          ${imgTag(featured.images[0], `alt="${esc(featured.name)}"`)}
        </div>
        <div class="showcase-tag">${esc(featured.brand || catTitle(featured.category_slug, featured.category))}</div>
        <h3 class="showcase-title">${esc(featured.name)}</h3>
        <div class="showcase-foot">
          <span class="showcase-price">${formatPrice(featured.price)}</span>
          <span class="showcase-link">Детальніше →</span>
        </div>
      </div>
      ${
        heroSlides.length > 1
          ? `<div class="showcase-dots" aria-label="Слайд">${heroSlides
              .map(
                (_, i) =>
                  `<button class="showcase-dot ${i === heroIdx ? "active" : ""}" data-slide="${i}" aria-label="Товар ${i + 1}"></button>`
              )
              .join("")}</div>`
          : ""
      }
    `;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        box.classList.remove("is-fading");
      });
    });
  };

  if (animate) {
    box.classList.add("is-fading");
    setTimeout(renderContent, 380);
  } else {
    renderContent();
  }
}

function renderHero() {
  const total = state.allProducts.length;
  $("#hero-total-text").textContent = `${nf.format(total)} товарів у каталозі`;

  const candidates = state.allProducts.filter(
    (p) => p.price != null && p.images?.length && isInStock(p)
  );
  const pool = candidates.length >= 5
    ? candidates
    : state.allProducts.filter((p) => p.images?.length);

  const box = $("#hero-showcase");
  if (!pool.length) {
    box.hidden = true;
    return;
  }

  heroSlides = pickRandomSlides(pool, 5);
  heroSlides.forEach((p) => {
    if (p.images?.[0]) {
      const preload = new Image();
      preload.referrerPolicy = "no-referrer";
      preload.src = p.images[0];
    }
  });
  heroIdx = 0;
  renderHeroSlide(false);

  const startAuto = () => {
    clearInterval(heroTimer);
    if (heroSlides.length <= 1) return;
    heroTimer = setInterval(() => {
      heroIdx = (heroIdx + 1) % heroSlides.length;
      renderHeroSlide(true);
    }, 5000);
  };

  box.onclick = (e) => {
    const dot = e.target.closest(".showcase-dot[data-slide]");
    if (dot) {
      e.stopPropagation();
      heroIdx = Number(dot.dataset.slide);
      renderHeroSlide(true);
      startAuto();
      return;
    }
    const cur = heroSlides[heroIdx];
    if (cur) openProductModal(cur.id);
  };

  box.onmouseenter = () => clearInterval(heroTimer);
  box.onmouseleave = startAuto;
  startAuto();
}

const CAT_ORDER = [
  "cases",
  "glass",
  "camera_protection",
  "magsafe",
  "charging",
  "power",
  "cables",
  "audio",
  "holders",
  "car",
  "smartwatch",
  "lamps",
  "photo",
  "gaming",
  "memory",
  "periphery",
  "bags",
  "stylus",
  "trackers",
  "home",
  "cameras",
  "projectors",
  "transport",
  "furniture",
  "other",
];

function renderCategories() {
  const bar = $("#category-bar");
  const activeBrandIds = getActiveBrandProductIds();
  const pool = state.allProducts.filter((p) => {
    if (state.onlyAvailable && !isInStock(p)) return false;
    if (activeBrandIds && !activeBrandIds.has(p.id)) return false;
    return true;
  });

  const counts = { all: pool.length };
  for (const p of pool) {
    counts[p.category_slug] = (counts[p.category_slug] || 0) + 1;
  }

  const orderedSlugs = [
    ...CAT_ORDER.filter((slug) => counts[slug]),
    ...state.categories.map((c) => c.slug).filter((slug) => counts[slug] && !CAT_ORDER.includes(slug)),
  ];

  const pills = [{ slug: "all", title: CAT_LABELS_UK.all, count: counts.all }];
  for (const slug of orderedSlugs) {
    pills.push({ slug, title: catTitle(slug, slug), count: counts[slug] });
  }

  bar.innerHTML = pills
    .map(
      (c) => `
      <button type="button" class="cat-pill ${state.category === c.slug ? "active" : ""}" data-cat="${esc(c.slug)}" role="tab">
        <span>${esc(c.title)}</span>
        <span class="cnt">${c.count}</span>
      </button>`
    )
    .join("");

  // Separate Manufacturer row
  const mfgGroup = $("#mfg-row-group");
  const mfgBar = $("#mfg-bar");
  if (mfgGroup && mfgBar) {
    const mainCatObj = state.categoryGrouped ? MAIN_11_CATEGORIES.find((c) => c.id === state.category) : null;
    const catPool = mainCatObj
      ? pool.filter((p) => mainCatObj.slugs.includes(p.category_slug))
      : state.category !== "all"
        ? pool.filter((p) => p.category_slug === state.category)
        : pool;
    const mfgCounts = new Map();
    for (const p of catPool) {
      const b = String(p.brand || "").trim();
      if (!b || b.length < 2) continue;
      mfgCounts.set(b, (mfgCounts.get(b) || 0) + 1);
    }
    const mfgs = Array.from(mfgCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30);

    const hasActiveMfg = state.manufacturer && state.manufacturer !== "all";
    if (mfgs.length > 1 || hasActiveMfg) {
      mfgGroup.hidden = false;
      const mPills = [{ slug: "all", title: "Усі виробники", count: catPool.length }];
      for (const [name, cnt] of mfgs) {
        mPills.push({ slug: name, title: name, count: cnt });
      }
      if (hasActiveMfg && !mfgs.some(([n]) => n === state.manufacturer)) {
        mPills.push({ slug: state.manufacturer, title: state.manufacturer, count: mfgCounts.get(state.manufacturer) || 0 });
      }
      mfgBar.innerHTML = mPills
        .map(
          (c) => `
          <button type="button" class="cat-pill ${state.manufacturer === c.slug ? "active" : ""}" data-mfg="${esc(c.slug)}" role="tab">
            <span>${esc(c.title)}</span>
            <span class="cnt">${c.count}</span>
          </button>`
        )
        .join("");
    } else {
      mfgGroup.hidden = true;
      mfgBar.innerHTML = "";
    }
  }

  renderMegaCatalog();
  requestAnimationFrame(() => {
    syncTrackArrows("#category-bar", "#cat-prev", "#cat-next");
    syncTrackArrows("#mfg-bar", "#mfg-prev", "#mfg-next");
  });
}

function renderGrid() {
  const grid = $("#product-grid");
  const empty = $("#empty-state");
  const moreWrap = $("#load-more-wrap");
  const sub = $("#catalog-subtitle");

  const total = state.filtered.length;
  const q = state.search.trim();
  sub.textContent = q
    ? `Результати за запитом «${q}» · знайдено ${nf.format(total)} товарів`
    : `Знайдено ${nf.format(total)} товарів`;

  if (!total) {
    grid.innerHTML = "";
    empty.hidden = false;
    moreWrap.hidden = true;
    return;
  }

  empty.hidden = true;
  const slice = state.filtered.slice(0, state.visibleCount);
  grid.innerHTML = slice.map(cardHTML).join("");

  if (state.visibleCount < total) {
    moreWrap.hidden = false;
    $("#load-more-meta").textContent = `Показано ${slice.length} з ${nf.format(total)}`;
  } else {
    moreWrap.hidden = true;
  }
}

function cardHTML(p) {
  const img = p.images?.[0];
  const avail = availMeta(p.availability);
  const inStock = isInStock(p);
  const hasPrice = p.price !== null && p.price !== undefined && Number(p.price) > 0;
  let actionBtn = `<button class="add-mini" data-add="${esc(p.id)}" title="Додати в кошик" aria-label="Додати в кошик">+</button>`;
  if (!inStock) {
    actionBtn = `<button class="add-mini" disabled title="Немає в наявності" aria-label="Немає в наявності">✕</button>`;
  } else if (!hasPrice) {
    actionBtn = `<button class="add-mini" data-ask="${esc(p.id)}" title="Уточнити ціну у менеджера" aria-label="Уточнити ціну">?</button>`;
  }
  return `
    <article class="product-card" data-id="${esc(p.id)}">
      <div class="card-media">
        ${
          img
            ? imgTag(img, `alt="${esc(p.name)}" loading="lazy" onerror="this.closest('.product-card')?.remove()"`)
            : `<span class="card-fallback">◻</span>`
        }
      </div>
      <div class="card-body">
        <div class="card-meta">
          <span class="card-brand">${esc(p.brand || catTitle(p.category_slug, p.category))}</span>
          <span class="card-avail"><i style="background:${avail.color}"></i>${avail.label}${p.variant_count >= 2 ? ` · ${p.variant_count} кол.` : ""}</span>
        </div>
        <h3 class="card-title">${esc(p.name)}</h3>
        <div class="card-footer">
          <span class="card-price ${!hasPrice ? "muted" : ""}">${formatPrice(p.price)}</span>
          ${actionBtn}
        </div>
      </div>
    </article>`;
}

/* ---------- Палітра кольорів (групування варіантів) ---------- */
const COLOR_HEX_MAP = [
  [/black|чорн|черн|midnight|graphite|графіт|графит|obsidian|space\s*gray/i, "#1c1c20"],
  [/white|біл|бел|starlight|cream|крем|ivory|молочн/i, "#f4f4f2"],
  [/dark\s*blue|navy|темно[\s-]*син/i, "#1e3a5f"],
  [/sierra\s*blue|light\s*blue|sky|блакит|голуб|ice/i, "#7aa7d2"],
  [/blue|син/i, "#2563eb"],
  [/deep\s*purple|темно[\s-]*фіолет|plum|слив/i, "#4c1d95"],
  [/purple|violet|lavender|lilac|фіолет|фиолет|лаванд|бузк/i, "#8b5cf6"],
  [/dark\s*green|pine|forest|alpine|khaki|хакі|хаки|оливк|olive/i, "#2f4f38"],
  [/mint|м'ят|мят|бірюз|бирюз|teal|turquoise/i, "#34d399"],
  [/green|зелен/i, "#16a34a"],
  [/red|червон|красн|burgundy|бордо|wine|вишн|coral/i, "#dc2626"],
  [/pink|rose|рожев|розов|peach|персик/i, "#f472b6"],
  [/orange|помаранч|оранж|terracotta|апельсин/i, "#ea580c"],
  [/yellow|жовт|желт|lemon|лимон/i, "#eab308"],
  [/brown|коричн|coffee|кав|chocolate|шоколад|tan|sand|пісоч|беж|beige/i, "#8b5a2b"],
  [/gold|золот|champagne|шампан/i, "#d4af37"],
  [/silver|сріб|серебр/i, "#cbd5e1"],
  [/titanium|титан|grey|gray|сір|сер/i, "#6b7280"],
  [/clear|transparent|прозор|прозрач/i, "linear-gradient(135deg, #ffffff 45%, #e2e8f0 55%)"],
  [/colorfull|rainbow|різнокольор|разноцвет/i, "conic-gradient(#ef4444, #eab308, #22c55e, #3b82f6, #a855f7, #ef4444)"],
];

function guessColorCss(label) {
  for (const [re, css] of COLOR_HEX_MAP) {
    if (re.test(label)) return css;
  }
  return "linear-gradient(135deg, #9ca3af, #4b5563)";
}

let colorFamilyIndex = null;

function parseColorSplit(name) {
  const m = String(name || "").match(/^(.+?)\s*[—–-]\s*([A-Za-zА-Яа-яІіЇїЄєҐґ0-9\s/]+)$/);
  if (!m) return null;
  const base = m[1].trim();
  const label = m[2].trim();
  if (!label || label.length > 28) return null;
  return { base: base.toLowerCase(), label };
}

function getColorSiblings(product) {
  if (!colorFamilyIndex) {
    colorFamilyIndex = new Map();
    for (const p of state.allProducts) {
      let key = p.family_key || null;
      let label = p.color_label || null;
      if (!key) {
        const sp = parseColorSplit(p.name);
        if (sp) {
          key = `${p.category_slug}|${sp.base}`;
          label = sp.label;
        }
      }
      if (!key || !label) continue;
      if (!colorFamilyIndex.has(key)) colorFamilyIndex.set(key, []);
      colorFamilyIndex.get(key).push({ product: p, label });
    }
  }
  let key = product.family_key || null;
  if (!key) {
    const sp = parseColorSplit(product.name);
    if (sp) key = `${product.category_slug}|${sp.base}`;
  }
  if (!key) return [];
  const group = colorFamilyIndex.get(key) || [];
  if (group.length < 2) return [];
  // Унікальні кольори (якщо є дублі — беремо перший в наявності)
  const seen = new Map();
  for (const entry of group) {
    const lk = entry.label.toLowerCase();
    if (!seen.has(lk) || (isInStock(entry.product) && !isInStock(seen.get(lk).product))) {
      seen.set(lk, entry);
    }
  }
  // Спочатку ті, що в наявності, потім відсутні
  return Array.from(seen.values()).sort((a, b) => {
    const sa = isInStock(a.product) ? 1 : 0;
    const sb = isInStock(b.product) ? 1 : 0;
    return sb - sa;
  });
}

/* ---------- Product Modal ---------- */
function openProductModal(id) {
  const p = state.allProducts.find((item) => item.id === id);
  if (!p) return;
  const images = p.images || [];
  const avail = availMeta(p.availability);
  const inStock = isInStock(p);
  const hasPrice = p.price !== null && p.price !== undefined && Number(p.price) > 0;
  const colorSiblings = getColorSiblings(p);
  const currentSplit = parseColorSplit(p.name);
  let selectedImgIdx = 0;

  const rawVars = Array.isArray(p.variants) && p.variants.length ? p.variants : null;
  const realVariants = rawVars
    ? [...rawVars].sort((a, b) => (b.in_stock ? 1 : 0) - (a.in_stock ? 1 : 0))
    : null;
  let selectedVarIdx = realVariants ? Math.max(0, realVariants.findIndex((v) => v.in_stock)) : -1;

  let colorPickerHtml = "";
  let inStockVariantsHtml = "";

  if (realVariants && realVariants.length >= 1) {
    const inStockVars = realVariants.filter((v) => v.in_stock);
    const activeVar = realVariants[selectedVarIdx] || realVariants[0];
    colorPickerHtml = `
      <div class="color-picker-wrap">
        <div class="color-picker-label">Варіант / колір: <strong id="detail-var-label">${esc(activeVar.name)}</strong> · в наявності ${inStockVars.length} з ${realVariants.length}</div>
        <div class="color-swatches">
          ${realVariants
            .map((v, idx) => {
              const ok = Boolean(v.in_stock);
              return `
            <button type="button" class="color-swatch ${idx === selectedVarIdx ? "active" : ""} ${!ok ? "out-of-stock" : ""}" data-real-var="${idx}" ${!ok ? 'disabled title="Немає в наявності"' : ""}>
              <span class="color-swatch-dot" style="background:${guessColorCss(v.name)}"></span>
              <span>${esc(v.name)}</span>
              ${!ok ? `<span class="swatch-oos">Немає</span>` : ""}
            </button>`;
            })
            .join("")}
        </div>
      </div>`;

    if (inStockVars.length >= 1) {
      inStockVariantsHtml = `
        <div class="variant-strip-wrap">
          <div class="variant-strip-head">
            <h4>Актуальні варіанти в наявності (${inStockVars.length})</h4>
            <span>Натисніть, щоб обрати</span>
          </div>
          <div class="variant-strip">
            ${realVariants
              .map((v, idx) => {
                if (!v.in_stock) return "";
                const vImg = v.image || images[0] || "";
                const vAvail = availMeta(v.availability);
                return `
              <button type="button" class="variant-mini-card ${idx === selectedVarIdx ? "active" : ""}" data-real-var="${idx}">
                <div class="variant-mini-thumb">
                  ${vImg ? imgTag(vImg, `alt="${esc(v.name)}" decoding="async" onerror="if(this.dataset.fb!=='1'){this.dataset.fb='1';this.src='${esc(images[0] || "")}';}else{this.style.display='none';}"`) : "◻"}
                </div>
                <div class="variant-mini-info">
                  <div class="variant-mini-color">
                    <span class="color-swatch-dot" style="background:${guessColorCss(v.name)}"></span>
                    <span>${esc(v.name)}</span>
                  </div>
                  <div class="variant-mini-meta">
                    <strong>${formatPrice(p.price)}</strong>
                    <span class="variant-mini-avail"><i style="background:${vAvail.color}"></i>${esc(v.availability || vAvail.label)}</span>
                  </div>
                </div>
              </button>`;
              })
              .join("")}
          </div>
        </div>`;
    }
  } else if (colorSiblings.length >= 2) {
    const activeLabel = p.color_label || (currentSplit ? currentSplit.label : "");
    const inStockList = colorSiblings.filter((c) => isInStock(c.product));
    colorPickerHtml = `
      <div class="color-picker-wrap">
        <div class="color-picker-label">Колір: <strong>${esc(activeLabel)}</strong> · в наявності ${inStockList.length} з ${colorSiblings.length}</div>
        <div class="color-swatches">
          ${colorSiblings
            .map((c) => {
              const ok = isInStock(c.product);
              return `
            <button type="button" class="color-swatch ${c.product.id === p.id ? "active" : ""} ${!ok ? "out-of-stock" : ""}" data-variant-id="${esc(c.product.id)}" ${!ok ? 'disabled title="Немає в наявності"' : ""}>
              <span class="color-swatch-dot" style="background:${guessColorCss(c.label)}"></span>
              <span>${esc(c.label)}</span>
              ${!ok ? `<span class="swatch-oos">Немає</span>` : ""}
            </button>`;
            })
            .join("")}
        </div>
      </div>`;

    if (inStockList.length >= 2) {
      inStockVariantsHtml = `
        <div class="variant-strip-wrap">
          <div class="variant-strip-head">
            <h4>Актуальні варіанти в наявності (${inStockList.length})</h4>
            <span>Натисніть, щоб перемкнути</span>
          </div>
          <div class="variant-strip">
            ${inStockList
              .map((c) => {
                const vImg = c.product.images?.[0] || "";
                const vAvail = availMeta(c.product.availability);
                return `
              <button type="button" class="variant-mini-card ${c.product.id === p.id ? "active" : ""}" data-variant-id="${esc(c.product.id)}">
                <div class="variant-mini-thumb">
                  ${vImg ? imgTag(vImg, `alt="${esc(c.label)}" decoding="async" onerror="this.style.display='none'"`) : "◻"}
                </div>
                <div class="variant-mini-info">
                  <div class="variant-mini-color">
                    <span class="color-swatch-dot" style="background:${guessColorCss(c.label)}"></span>
                    <span>${esc(c.label)}</span>
                  </div>
                  <div class="variant-mini-meta">
                    <strong>${formatPrice(c.product.price)}</strong>
                    <span class="variant-mini-avail"><i style="background:${vAvail.color}"></i>${vAvail.label}</span>
                  </div>
                </div>
              </button>`;
              })
              .join("")}
          </div>
        </div>`;
    }
  }

  const allVarsOos = Boolean(realVariants && !realVariants.some((v) => v.in_stock));
  let modalBtnHtml = `<button class="btn btn-primary btn-full" id="modal-add-btn">Додати в кошик</button>`;
  if (!inStock || allVarsOos) {
    modalBtnHtml = `<button class="btn btn-primary btn-full" disabled>Немає в наявності</button>`;
  } else if (!hasPrice) {
    modalBtnHtml = `<button class="btn btn-primary btn-full" id="modal-ask-btn">Уточнити ціну у менеджера</button>`;
  }

  $("#product-modal").innerHTML = `
    <div class="modal-head">
      <h2>Картка товару</h2>
      <button class="icon-btn" data-close-product aria-label="Закрити">✕</button>
    </div>
    <div class="modal-body">
      <div class="detail-layout">
        <div>
          <div class="detail-stage">
            ${
              images[0]
                ? imgTag(images[0], `id="detail-main-img" alt="${esc(p.name)}"`)
                : `<span class="card-fallback">◻</span>`
            }
          </div>
          ${
            images.length > 1
              ? `<div class="detail-thumbs">${images
                  .map(
                    (src, idx) => `
                  <button class="detail-thumb ${idx === 0 ? "active" : ""}" data-src="${esc(src)}" data-idx="${idx}">
                    ${imgTag(src, `alt="" decoding="async" fetchpriority="high" onerror="this.closest('.detail-thumb')?.remove()"`)}
                  </button>`
                  )
                  .join("")}</div>`
              : ""
          }
        </div>
        <div>
          <div class="card-meta" style="margin-bottom:6px">
            <span class="card-brand">${esc(p.brand || "MONOLITH")}</span>
            <span class="card-avail"><i style="background:${avail.color}"></i>${avail.label}</span>
          </div>
          <h3 class="detail-title">${esc(p.name)}</h3>
          <div class="detail-price">${formatPrice(p.price)}</div>
          ${colorPickerHtml}
          <dl class="detail-specs">
            <dt>Артикул</dt><dd>${esc(p.sku)}</dd>
            <dt>Категорія</dt><dd>${esc(catTitle(p.category_slug, p.category))}</dd>
            <dt>Доставка</dt><dd>Нова Пошта (1–2 дні по Україні)</dd>
          </dl>
          ${p.description ? `<div class="detail-desc">${esc(p.description)}</div>` : ""}
          ${modalBtnHtml}
        </div>
      </div>
      ${inStockVariantsHtml}
    </div>
  `;

  showOverlay($("#product-backdrop"));

  $$("#product-modal [data-variant-id]").forEach((btn) => {
    btn.onclick = () => {
      if (btn.disabled) return;
      if (btn.dataset.variantId && btn.dataset.variantId !== p.id) {
        openProductModal(btn.dataset.variantId);
      }
    };
  });

  $$("#product-modal [data-real-var]").forEach((btn) => {
    btn.onclick = () => {
      if (btn.disabled || !realVariants) return;
      selectedVarIdx = Number(btn.dataset.realVar);
      const v = realVariants[selectedVarIdx];
      if (!v) return;
      $$("#product-modal [data-real-var]").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.realVar) === selectedVarIdx);
      });
      const lbl = $("#detail-var-label");
      if (lbl) lbl.textContent = v.name;
      const main = $("#detail-main-img");
      const nextSrc = v.image || images[0] || "";
      if (main && nextSrc) main.src = nextSrc;
    };
  });

  const mainStage = $("#product-modal .detail-stage");
  if (mainStage) {
    mainStage.onclick = () => {
      const mainImg = $("#detail-main-img");
      if (!mainImg || !mainImg.src) return;
      $(".img-lightbox")?.remove();
      const lb = document.createElement("div");
      lb.className = "img-lightbox";
      lb.setAttribute("role", "dialog");
      lb.setAttribute("aria-modal", "true");
      lb.setAttribute("aria-label", p.name || "Перегляд фото");
      lb.innerHTML = `<div class="img-lightbox-box"><img src="${esc(mainImg.src)}" alt="${esc(p.name)}" referrerpolicy="no-referrer"></div>`;
      const closeLb = () => lb.remove();
      lb.onclick = closeLb;
      document.body.appendChild(lb);
    };
  }

  $$("#product-modal .detail-thumb").forEach((btn) => {
    btn.onclick = () => {
      $$("#product-modal .detail-thumb").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedImgIdx = Number(btn.dataset.idx || 0);
      const main = $("#detail-main-img");
      if (main) main.src = btn.dataset.src;
    };
  });

  const addBtn = $("#modal-add-btn");
  if (addBtn) {
    addBtn.onclick = () => {
      if (realVariants && selectedVarIdx >= 0 && realVariants[selectedVarIdx]) {
        const v = realVariants[selectedVarIdx];
        addToCart(p.id, 1, v.image || images[0] || "", v.name);
      } else {
        const chosenImg = images[selectedImgIdx] || images[0] || "";
        addToCart(p.id, 1, chosenImg, "");
      }
      animatedHide($("#product-backdrop"), 240, syncBodyScrollLock);
    };
  }
  const askBtn = $("#modal-ask-btn");
  if (askBtn) {
    askBtn.onclick = () => askManagerAboutProduct(p);
  }
}

/* ---------- Cart Drawer ---------- */
function showOverlay(el) {
  if (!el) return;
  clearTimeout(el._hideTimer);
  el.classList.remove("is-closing");
  el.hidden = false;
  syncBodyScrollLock();
}

function openCartDrawer() {
  renderCartDrawer();
  showOverlay($("#cart-backdrop"));
}

function animatedHide(el, ms = 260, after) {
  if (!el || el.hidden) return;
  el.classList.add("is-closing");
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => {
    el.hidden = true;
    el.classList.remove("is-closing");
    if (after) after();
  }, ms);
}

function closeCartDrawer() {
  animatedHide($("#cart-backdrop"), 280, syncBodyScrollLock);
}

function renderCartDrawer() {
  const total = cartTotal();
  const count = cartCount();
  $("#drawer-count").textContent = String(count);
  $("#cart-total").textContent = formatPrice(total);

  const box = $("#cart-items");
  const foot = $("#cart-foot");
  if (!state.cart.length) {
    box.innerHTML = `<div style="text-align:center;padding:48px 16px;color:var(--ink-muted)">
      <div style="font-size:32px;margin-bottom:8px">○</div>
      <p style="margin:0">Кошик порожній</p>
    </div>`;
    foot.style.display = "none";
    return;
  }

  foot.style.display = "block";
  box.innerHTML = state.cart
    .map(
      (item) => `
      <div class="cart-item">
        <div class="cart-thumb">
          ${item.image ? imgTag(item.image, 'alt=""') : "◻"}
        </div>
        <div>
          <div class="cart-item-title">${esc(item.name)}</div>
          <div class="cart-item-row">
            <strong>${formatPrice(item.price * item.qty)}</strong>
            <div class="qty-control">
              <button data-qty="-1" data-id="${esc(item.cartKey || item.id)}">−</button>
              <span>${item.qty}</span>
              <button data-qty="1" data-id="${esc(item.cartKey || item.id)}">+</button>
            </div>
          </div>
        </div>
      </div>`
    )
    .join("");
}

const TG_BOT_TOKEN = "9095722902:AAHVU63U4xSF4p_znTkrjvIV5fFdRTFtYhE";
const TG_CHAT_ID = "7805722836";

const DELIVERY_LABELS = {
  np_branch: "Нова Пошта — відділення",
  np_postomat: "Нова Пошта — поштомат",
  np_courier: "Нова Пошта — кур'єр",
};

const PAYMENT_LABELS = {
  full_prepay: "Повна передоплата на картку",
  cod_prepay: "Післяплата (за мінімальною передоплатою)",
  // Готові до повернення після відкриття ФОП:
  cod: "Післяплата при отриманні",
  mono: "Карткою онлайн (Monobank / Приват24)",
  iban: "За реквізитами ФОП (IBAN)",
};

const CONTACT_CHANNEL_LABELS = {
  telegram: "Telegram",
  viber: "Viber",
  whatsapp: "WhatsApp",
  phone_call: "Телефонний дзвінок",
};

const SUPPLIER_LABELS = {
  itsellopt: "Itsellopt (itsellopt.ua)",
  mma: "MMA (mma.ua)",
  uax: "UAX (uax.in.ua)",
  kmt5: "КМТ5 (kmt5.com.ua)",
};

const IS_LOCAL = location.hostname === "127.0.0.1" || location.hostname === "localhost";

async function npDirect(model, method, props) {
  const res = await fetch("https://api.novaposhta.ua/v2.0/json/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: "", modelName: model, calledMethod: method, methodProperties: props }),
  });
  if (!res.ok) throw new Error(`NP API error: ${res.status}`);
  const data = await res.json();
  return data.success ? (data.data || []) : [];
}

async function npFetchCities(q) {
  if (IS_LOCAL) {
    try {
      const res = await fetch(`/api/np/cities?q=${encodeURIComponent(q)}`);
      if (res.ok) return (await res.json()).items || [];
    } catch {}
  }
  const rows = await npDirect("Address", "getCities", { FindByString: q, Limit: "15" });
  return rows.filter((r) => r.Ref).map((r) => ({ ref: r.Ref, name: r.Description, area: r.AreaDescription || "" }));
}

async function npFetchWarehouses(cityRef, type, q) {
  if (IS_LOCAL) {
    try {
      const url = `/api/np/warehouses?city_ref=${encodeURIComponent(cityRef)}&type=${encodeURIComponent(type)}&q=${encodeURIComponent(q)}`;
      const res = await fetch(url);
      if (res.ok) return (await res.json()).items || [];
    } catch {}
  }
  const props = { CityRef: cityRef, Limit: "50" };
  if (q) props.FindByString = q;
  if (type === "np_postomat") props.TypeOfWarehouseRef = "f9316480-5f2d-425d-bc2c-ac7cd29decf0";
  const rows = await npDirect("Address", "getWarehouses", props);
  return rows
    .filter((r) => !(type === "np_branch" && (r.Description || "").toLowerCase().includes("поштомат")))
    .slice(0, 40)
    .map((r) => ({ ref: r.Ref, name: r.Description }));
}

async function sendTelegramDirect(text) {
  const res = await fetch(`https://api.telegram.org/bot${TG_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: TG_CHAT_ID,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) throw new Error("Telegram API error");
}

function escTg(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function submitOrder(payload) {
  if (IS_LOCAL) {
    try {
      const res = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) return;
    } catch {}
  }
  const now = new Date().toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const totalQty = (payload.items || []).reduce((s, it) => s + (Number(it.qty) || 1), 0);
  const phoneDigits = String(payload.phone || "").replace(/\D/g, "");
  const channelLabel = CONTACT_CHANNEL_LABELS[payload.contact_channel] || payload.contact_channel || "Telegram / Телефон";
  const quickLinks = phoneDigits.length === 12
    ? `   ↪ <a href="https://t.me/+${phoneDigits}">Telegram</a> · <a href="https://wa.me/${phoneDigits}">WhatsApp</a>`
    : "";
  const lines = [
    `🛍 <b>НОВА ЗАЯВКА НА ЗАМОВЛЕННЯ #${escTg(payload.order_num)}</b>`,
    `🕒 <i>${now}</i>`,
    "━━━━━━━━━━━━━━━━━━━━",
    "👤 <b>Покупець</b>",
    `• Ім'я: <b>${escTg(payload.name)}</b>`,
    `• Телефон: <code>${escTg(payload.phone)}</code>`,
    `• Де зв'язатись: <b>${escTg(channelLabel)}</b>`,
  ];
  if (quickLinks) lines.push(quickLinks);
  lines.push(
    "",
    "🚚 <b>Доставка та оплата</b>",
    `• Служба: ${escTg(DELIVERY_LABELS[payload.delivery] || payload.delivery)}`,
    `• Місто: <b>${escTg(payload.city)}</b>`,
    `• Адреса / Відділення: ${escTg(payload.branch)}`,
    `• Оплата: <b>${escTg(PAYMENT_LABELS[payload.payment] || payload.payment)}</b>`,
    "━━━━━━━━━━━━━━━━━━━━",
    `📦 <b>Товари (${totalQty} шт.)</b>`
  );
  let totalCost = 0;
  (payload.items || []).forEach((it, idx) => {
    const qty = Number(it.qty) || 1;
    const price = Math.round(Number(it.price) || 0);
    const cost = Math.round(Number(it.cost_price) || 0);
    const sub = price * qty;
    totalCost += cost * qty;
    const supCode = it.supplier || (String(it.id || "").includes(":") ? String(it.id).split(":")[0] : "");
    const supLabel = SUPPLIER_LABELS[supCode] || supCode;
    lines.push(`${idx + 1}. <b>${escTg(it.name)}</b>`);
    let meta = `   ${qty} шт × ${nf.format(price)} ₴ = <b>${nf.format(sub)} ₴</b>`;
    if (cost > 0) meta += `  <i>(закуп: ${nf.format(cost * qty)} ₴)</i>`;
    lines.push(meta);
    const srcParts = [];
    if (supLabel) srcParts.push(`🏪 Постачальник: <b>${escTg(supLabel)}</b>`);
    if (it.sku) srcParts.push(`SKU: <code>${escTg(it.sku)}</code>`);
    if (srcParts.length) lines.push(`   ${srcParts.join("  |  ")}`);
  });
  const totalRetail = Math.round(Number(payload.total) || 0);
  lines.push("━━━━━━━━━━━━━━━━━━━━");
  lines.push(`💰 <b>Клієнт платить: ${nf.format(totalRetail)} ₴</b>`);
  if (totalCost > 0) {
    const profit = totalRetail - totalCost;
    lines.push(`📦 <b>Закупка (постачальник):</b> ${nf.format(totalCost)} ₴`);
    lines.push(`📈 <b>Чистий прибуток: +${nf.format(profit)} ₴</b>`);
  }
  await sendTelegramDirect(lines.join("\n"));
}

async function submitContact(payload) {
  if (IS_LOCAL) {
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) return;
    } catch {}
  }
  const now = new Date().toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const lines = [
    "✉️ <b>ЗВЕРНЕННЯ З САЙТУ MONOLITH</b>",
    `🕒 <i>${now}</i>`,
    "━━━━━━━━━━━━━━━━━━━━",
    `👤 <b>Ім'я:</b> ${escTg(payload.name)}`,
    `📞 <b>Телефон:</b> <code>${escTg(payload.phone)}</code>`,
  ];
  if (payload.email) lines.push(`📧 <b>Email:</b> ${escTg(payload.email)}`);
  if (payload.message) {
    lines.push("━━━━━━━━━━━━━━━━━━━━");
    lines.push(`💬 <b>Повідомлення:</b>\n${escTg(payload.message)}`);
  }
  await sendTelegramDirect(lines.join("\n"));
}

/* ---------- Українська маска телефону (+380 (XX) XXX-XX-XX) ---------- */
function formatUaPhone(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("380")) digits = digits.slice(3);
  else if (digits.startsWith("80")) digits = digits.slice(2);
  // Якщо у вже підставлене "+380 (" вставили повний номер "+38068..."
  if (digits.length >= 12 && digits.startsWith("380")) digits = digits.slice(3);
  // Прибираємо ведучий нуль оператора (коли після "+380 (" вводять "068...")
  digits = digits.replace(/^0+/, "").slice(0, 9);
  if (!digits.length) return "";
  let out = "+380";
  if (digits.length > 0) out += " (" + digits.slice(0, 2);
  if (digits.length >= 2) out += ")";
  if (digits.length > 2) out += " " + digits.slice(2, 5);
  if (digits.length > 5) out += "-" + digits.slice(5, 7);
  if (digits.length > 7) out += "-" + digits.slice(7, 9);
  return out;
}

function isValidUaPhone(val) {
  const digits = String(val || "").replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("380") && digits[3] !== "0";
}

function bindPhoneMask(input) {
  if (!input) return;
  input.addEventListener("input", (e) => {
    if (e.inputType === "deleteContentBackward" && /^\+380 \(\d{2}$/.test(input.value)) return;
    input.value = formatUaPhone(input.value);
  });
  input.addEventListener("focus", () => {
    if (!input.value) input.value = "+380 (";
  });
  input.addEventListener("blur", () => {
    if (input.value === "+380 (" || input.value === "+380") input.value = "";
  });
}

/* ---------- Ukraine Checkout Modal ---------- */
function openCheckoutModal() {
  if (!state.cart.length) {
    toast("Кошик порожній");
    return;
  }
  closeCartDrawer();
  const total = cartTotal();
  $("#checkout-modal").innerHTML = `
    <div class="modal-head">
      <h2>Оформлення замовлення · Україна</h2>
      <button class="icon-btn" data-close-checkout aria-label="Закрити">✕</button>
    </div>
    <div class="modal-body">
      <form id="checkout-form" class="form-grid" autocomplete="off">
        <div class="order-summary">
          <span>Товарів: <strong>${cartCount()}</strong></span>
          <strong>${formatPrice(total)}</strong>
        </div>
        <label class="field-label">
          Ім'я та прізвище отримувача *
          <input class="field-input" name="name" required minlength="5" maxlength="60" placeholder="Олександр Коваленко">
        </label>
        <label class="field-label">
          Телефон (Україна) *
          <input class="field-input ua-phone" name="phone" type="tel" required maxlength="28" placeholder="+380 (67) 123-45-67">
        </label>
        <label class="field-label">
          Де з вами зручніше зв'язатись?
          <select class="field-input" name="contact_channel">
            <option value="telegram">Telegram</option>
            <option value="viber">Viber</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="phone_call">Телефонний дзвінок</option>
          </select>
        </label>
        <label class="field-label">
          Спосіб доставки
          <select class="field-input" name="delivery" id="np-delivery">
            <option value="np_branch">Нова Пошта — у відділення</option>
            <option value="np_postomat">Нова Пошта — у поштомат</option>
            <option value="np_courier">Нова Пошта — кур'єром</option>
          </select>
        </label>
        <div class="field-label">
          Місто *
          <div class="np-wrap">
            <input class="field-input" id="np-city-input" name="city" required minlength="2" maxlength="60" placeholder="Введіть місто">
            <div class="np-dropdown" id="np-city-list" hidden></div>
          </div>
        </div>
        <div class="field-label">
          <span id="np-branch-label">Оберіть відділення «Нова Пошта» *</span>
          <div class="np-wrap">
            <input class="field-input" id="np-branch-input" name="branch" required minlength="2" maxlength="140" placeholder="Спочатку оберіть місто…">
            <div class="np-dropdown" id="np-branch-list" hidden></div>
          </div>
        </div>
        <label class="field-label">
          Спосіб оплати
          <select class="field-input" name="payment">
            <option value="full_prepay">Повна передоплата на картку (без комісії пошти)</option>
            <option value="cod_prepay">Післяплата при отриманні (за мінімальною передоплатою)</option>
          </select>
        </label>
        <div class="checkout-note">
          Після оформлення заявки менеджер зв'яжеться з вами у вибраному месенджері або за телефоном для підтвердження замовлення та реквізитів оплати.
        </div>
        <button type="submit" class="btn btn-primary btn-full">Залишити замовлення</button>
      </form>
    </div>
  `;
  showOverlay($("#checkout-backdrop"));

  const form = $("#checkout-form");
  bindPhoneMask(form.querySelector(".ua-phone"));
  bindFullNameMask(form.elements.name);
  if (state.profile) {
    if (state.profile.full_name) form.elements.name.value = state.profile.full_name;
    if (state.profile.phone) form.elements.phone.value = formatUaPhone(state.profile.phone);
    if (state.profile.city) form.elements.city.value = state.profile.city;
    if (state.profile.branch) form.elements.branch.value = state.profile.branch;
  }

  let selectedCityRef = "";
  const deliverySel = $("#np-delivery");
  const cityInput = $("#np-city-input");
  const cityList = $("#np-city-list");
  const branchInput = $("#np-branch-input");
  const branchList = $("#np-branch-list");
  const branchLabel = $("#np-branch-label");

  const isNpPickup = () => deliverySel.value === "np_branch" || deliverySel.value === "np_postomat";

  const updateDeliveryUI = () => {
    branchList.hidden = true;
    if (deliverySel.value === "np_branch") {
      branchLabel.textContent = "Оберіть відділення «Нова Пошта» *";
      branchInput.placeholder = selectedCityRef ? "Введіть номер або вулицю відділення…" : "Спочатку оберіть місто…";
    } else if (deliverySel.value === "np_postomat") {
      branchLabel.textContent = "Оберіть поштомат «Нова Пошта» *";
      branchInput.placeholder = selectedCityRef ? "Введіть номер або адресу поштомату…" : "Спочатку оберіть місто…";
    } else {
      branchLabel.textContent = "Адреса доставки кур'єром *";
      branchInput.placeholder = "Вулиця, будинок, квартира";
    }
    branchInput.value = "";
  };
  deliverySel.addEventListener("change", updateDeliveryUI);

  let cityTimer = null;
  let cityReqId = 0;
  cityInput.addEventListener("input", () => {
    selectedCityRef = "";
    const reqId = ++cityReqId;
    const q = cityInput.value.trim();
    clearTimeout(cityTimer);
    if (q.length < 2) {
      cityList.hidden = true;
      return;
    }
    cityTimer = setTimeout(async () => {
      try {
        const items = await npFetchCities(q);
        if (reqId !== cityReqId || cityInput.value.trim().length < 2) return;
        if (!items.length) {
          cityList.innerHTML = `<div class="np-empty">Місто не знайдено</div>`;
        } else {
          cityList.innerHTML = items
            .map(
              (c) => `<button type="button" class="np-item" data-ref="${esc(c.ref)}" data-name="${esc(c.name)}">
                ${esc(c.name)}${c.area ? `<small>${esc(c.area)} обл.</small>` : ""}
              </button>`
            )
            .join("");
        }
        cityList.hidden = false;
      } catch {
        if (reqId !== cityReqId) return;
        cityList.innerHTML = `<div class="np-empty">Не вдалося завантажити — введіть місто вручну</div>`;
        cityList.hidden = false;
      }
    }, 220);
  });

  cityList.addEventListener("click", (e) => {
    const btn = e.target.closest(".np-item");
    if (!btn) return;
    selectedCityRef = btn.dataset.ref;
    cityInput.value = btn.dataset.name;
    cityList.hidden = true;
    branchInput.value = "";
    updateDeliveryUI();
    if (isNpPickup()) loadWarehouses("");
  });

  let whTimer = null;
  let whReqId = 0;
  async function loadWarehouses(q) {
    if (!selectedCityRef || !isNpPickup()) {
      branchList.hidden = true;
      return;
    }
    const reqId = ++whReqId;
    branchList.innerHTML = `<div class="np-empty">Завантаження відділень…</div>`;
    branchList.hidden = false;
    try {
      const items = await npFetchWarehouses(selectedCityRef, deliverySel.value, q);
      if (reqId !== whReqId || !isNpPickup()) return;
      if (!items.length) {
        branchList.innerHTML = `<div class="np-empty">Відділень не знайдено</div>`;
      } else {
        branchList.innerHTML = items
          .map((w) => `<button type="button" class="np-item" data-name="${esc(w.name)}">${esc(w.name)}</button>`)
          .join("");
      }
    } catch {
      if (reqId !== whReqId) return;
      branchList.innerHTML = `<div class="np-empty">Не вдалося завантажити — введіть адресу вручну</div>`;
      branchList.hidden = false;
    }
  }

  branchInput.addEventListener("focus", () => {
    if (selectedCityRef && isNpPickup()) loadWarehouses(branchInput.value.trim());
  });
  branchInput.addEventListener("input", () => {
    if (!selectedCityRef || !isNpPickup()) return;
    clearTimeout(whTimer);
    whTimer = setTimeout(() => loadWarehouses(branchInput.value.trim()), 220);
  });
  branchList.addEventListener("click", (e) => {
    const btn = e.target.closest(".np-item");
    if (!btn) return;
    branchInput.value = btn.dataset.name;
    branchList.hidden = true;
  });

  const hideNpDropdownsOutside = (e) => {
    if (!e.target.closest(".np-wrap")) {
      cityList.hidden = true;
      branchList.hidden = true;
    }
  };
  form.addEventListener("click", hideNpDropdownsOutside);
  form.addEventListener("focusin", hideNpDropdownsOutside);

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!state.cart.length) {
      toast("Кошик порожній");
      return;
    }
    const fd = new FormData(form);
    const fullName = String(fd.get("name") || "").trim();
    const phone = String(fd.get("phone") || "");
    const city = String(fd.get("city") || "").trim();
    const branch = String(fd.get("branch") || "").trim();
    const contactChannel = String(fd.get("contact_channel") || "telegram");

    if (!isValidFullName(fullName)) {
      toast("Введіть ім'я та прізвище отримувача (два слова)");
      form.elements.name?.focus();
      return;
    }
    if (!isValidUaPhone(phone)) {
      toast("Введіть коректний український номер (+380 XX XXX-XX-XX)");
      form.querySelector(".ua-phone")?.focus();
      return;
    }
    if (city.length < 2 || branch.length < 2) {
      toast("Вкажіть місто та відділення / адресу доставки");
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Надсилаємо заявку…";
    }

    const orderNum = Math.floor(100000 + Math.random() * 900000);
    const payload = {
      order_num: orderNum,
      name: fullName,
      phone,
      contact_channel: contactChannel,
      city,
      delivery: fd.get("delivery"),
      branch,
      payment: fd.get("payment"),
      items: state.cart,
      total: cartTotal(),
    };

    try {
      await submitOrder(payload);
    } catch (err) {
      console.error(err);
      toast("Не вдалося надіслати заявку, перевірте інтернет і спробуйте ще раз");
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Залишити замовлення";
      }
      return;
    }

    // Зберігаємо замовлення у Supabase (якщо підключено)
    if (sb) {
      try {
        await sb.from("orders").insert({
          user_id: state.user?.id || null,
          order_num: String(orderNum),
          customer_name: payload.name,
          phone: payload.phone,
          city: payload.city,
          delivery: payload.delivery,
          branch: payload.branch,
          payment: payload.payment,
          items: payload.items,
          total: payload.total,
          status: "Очікує підтвердження",
        });
        if (state.user) {
          await sb.from("profiles").upsert({
            id: state.user.id,
            full_name: payload.name,
            phone: payload.phone,
            updated_at: new Date().toISOString(),
          });
          await loadProfile();
        }
      } catch (e) {
        console.warn("Supabase order save skipped:", e);
      }
    }

    const channelName = CONTACT_CHANNEL_LABELS[contactChannel] || "месенджері";
    state.cart = [];
    saveCart();
    $("#checkout-modal").innerHTML = `
      <div class="modal-head">
        <h2>Заявку прийнято</h2>
        <button class="icon-btn" data-close-checkout aria-label="Закрити">✕</button>
      </div>
      <div class="modal-body" style="text-align:center;padding:36px 24px">
        <div style="font-size:38px;margin-bottom:10px">✓</div>
        <h3 style="margin:0 0 10px;font-size:20px">Дякуємо! Замовлення #${orderNum}</h3>
        <p style="color:var(--ink-secondary);font-size:14px;line-height:1.55;margin:0 0 22px">
          Вашу заявку отримано. Наш менеджер зв'яжеться з вами (${esc(channelName)}: <strong>${esc(phone)}</strong>) найближчим часом для підтвердження замовлення, оплати та відправки.
        </p>
        <button class="btn btn-primary" data-close-checkout>Повернутися до каталогу</button>
      </div>
    `;
  };
}

/* ---------- Акаунт та авторизація (Supabase) ---------- */
function isEmailConfirmed(user) {
  return Boolean(user && (user.email_confirmed_at || user.confirmed_at));
}

function translateAuthError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  if (msg.includes("invalid login credentials")) return "Невірний Email або пароль";
  if (msg.includes("email not confirmed")) return "Пошту ще не підтверджено. Перевірте лист на пошті";
  if (msg.includes("user already registered") || msg.includes("already been registered")) {
    return "Цей Email вже зареєстрований — увійдіть в акаунт";
  }
  if (msg.includes("rate limit") || msg.includes("for security purposes")) {
    return "Перевищено ліміт відправки листів. Зачекайте трохи та спробуйте ще раз";
  }
  if (msg.includes("token has expired") || msg.includes("otp_expired") || msg.includes("invalid otp")) {
    return "Код або посилання недійсні чи застарілі";
  }
  if (msg.includes("different from the old password")) {
    return "Новий пароль має відрізнятися від старого";
  }
  return err?.message || "Помилка авторизації";
}

function getSiteRedirectUrl() {
  return window.location.origin + window.location.pathname;
}

function updateAccountUI() {
  const dot = $("#account-dot");
  const btn = $("#account-btn");
  if (!dot || !btn) return;
  const active = isEmailConfirmed(state.user);
  dot.hidden = !active;
  btn.title = active ? `Кабінет (${state.user.email})` : "Увійти / Реєстрація";
}

async function ensureConfirmedProfile(user) {
  if (!sb || !isEmailConfirmed(user)) return;
  const metaName = user.user_metadata?.full_name || "";
  const metaPhone = user.user_metadata?.phone || "";
  try {
    const { data } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
    if (!data) {
      await sb.from("profiles").upsert({
        id: user.id,
        full_name: metaName,
        phone: metaPhone,
        updated_at: new Date().toISOString(),
      });
    }
  } catch {}
}

async function loadProfile() {
  if (!sb || !isEmailConfirmed(state.user)) {
    state.profile = null;
    return;
  }
  const fallback = {
    full_name: state.user.user_metadata?.full_name || "",
    phone: state.user.user_metadata?.phone || "",
    city: "",
    branch: "",
  };
  try {
    const { data, error } = await sb.from("profiles").select("*").eq("id", state.user.id).maybeSingle();
    if (error || !data) {
      state.profile = fallback;
      return;
    }
    state.profile = {
      ...fallback,
      ...data,
      full_name: data.full_name || fallback.full_name,
      phone: data.phone || fallback.phone,
    };
  } catch {
    state.profile = fallback;
  }
}

async function initAuth() {
  if (!sb) return;
  const hash = window.location.hash || "";
  const isRecoveryHash = hash.includes("type=recovery");
  const isSignupHash = hash.includes("type=signup") || hash.includes("access_token=");

  const { data } = await sb.auth.getSession();
  const sessUser = data?.session?.user || null;

  // Ніколи не пускаємо непідтверджений акаунт у сесію
  if (sessUser && !isEmailConfirmed(sessUser) && !isRecoveryHash) {
    await sb.auth.signOut();
    state.user = null;
    state.profile = null;
    updateAccountUI();
  } else {
    state.user = sessUser;
    updateAccountUI();
    if (isEmailConfirmed(state.user)) {
      await ensureConfirmedProfile(state.user);
      await loadProfile();
      if (isSignupHash && !isRecoveryHash) {
        history.replaceState(null, "", window.location.pathname + window.location.search);
        toast("Пошту успішно підтверджено!");
      }
    }
  }

  if (isRecoveryHash) {
    showOverlay($("#account-backdrop"));
    renderNewPasswordModal();
  }

  sb.auth.onAuthStateChange(async (event, session) => {
    const u = session?.user || null;
    if (event === "PASSWORD_RECOVERY") {
      state.user = u;
      showOverlay($("#account-backdrop"));
      renderNewPasswordModal();
      return;
    }
    if (u && !isEmailConfirmed(u)) {
      // Блокуємо вхід без підтвердження пошти
      state.user = null;
      state.profile = null;
      updateAccountUI();
      return;
    }
    state.user = u;
    updateAccountUI();
    if (state.user) {
      await ensureConfirmedProfile(state.user);
      await loadProfile();
    } else {
      state.profile = null;
    }
  });
}

function openAccountModal(defaultTab = "login") {
  const backdrop = $("#account-backdrop");
  const modal = $("#account-modal");
  showOverlay(backdrop);

  if (!sb) {
    modal.innerHTML = `
      <div class="modal-head"><h2>Акаунт</h2><button class="icon-btn" data-close-account aria-label="Закрити">✕</button></div>
      <div class="modal-body"><p>Сервіс авторизації тимчасово недоступний.</p></div>`;
    return;
  }

  if (!isEmailConfirmed(state.user)) {
    renderAuthModal(defaultTab);
  } else {
    renderCabinetModal(defaultTab === "orders" ? "orders" : "profile");
  }
}

function formatFullName(raw) {
  const cleaned = String(raw || "").replace(/[^A-Za-zА-Яа-яІіЇїЄєҐґ'\-\s]/g, "");
  const hasTrailingSpace = /\s$/.test(cleaned);
  const parts = cleaned.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const capped = parts.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  if (parts.length === 1 && hasTrailingSpace) return capped[0] + " ";
  return capped.join(" ");
}

function bindFullNameMask(input) {
  if (!input) return;
  input.addEventListener("input", () => {
    const pos = input.selectionStart;
    const formatted = formatFullName(input.value);
    if (input.value !== formatted) {
      input.value = formatted;
      if (pos != null) input.setSelectionRange(Math.min(pos, formatted.length), Math.min(pos, formatted.length));
    }
  });
}

function isValidEmail(val) {
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(String(val || "").trim());
}

function isValidFullName(val) {
  const parts = String(val || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length !== 2) return false;
  const wordRe = /^[A-Za-zА-Яа-яІіЇїЄєҐґ'-]{2,30}$/;
  return parts.every((w) => wordRe.test(w));
}

function validatePassword(pwd) {
  const s = String(pwd || "");
  if (s.length < 8) return "Пароль має містити мінімум 8 символів";
  if (!/[A-Za-zА-Яа-яІіЇїЄєҐґ]/.test(s) || !/\d/.test(s)) {
    return "Пароль має містити і букви, і цифри";
  }
  const low = s.toLowerCase();
  const weak = ["12345678", "123456789", "qwerty12", "qwerty123", "password1", "11111111", "00000000", "abc12345"];
  if (weak.includes(low) || /^(.)\1+$/.test(s)) {
    return "Занадто простий пароль, придумайте надійніший";
  }
  return null;
}

function getSignupCooldownLeft() {
  const until = Number(localStorage.getItem("monolith_signup_cd") || 0);
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

function setSignupCooldown(seconds = 60) {
  localStorage.setItem("monolith_signup_cd", String(Date.now() + seconds * 1000));
}

function renderAuthModal(mode = "login", prefillEmail = "") {
  const modal = $("#account-modal");
  const isReg = mode === "register";
  modal.innerHTML = `
    <div class="modal-head">
      <h2>${isReg ? "Реєстрація" : "Вхід в акаунт"}</h2>
      <button class="icon-btn" data-close-account aria-label="Закрити">✕</button>
    </div>
    <div class="modal-body">
      <div class="auth-tabs">
        <button type="button" class="auth-tab ${!isReg ? "active" : ""}" data-auth-tab="login">Вхід</button>
        <button type="button" class="auth-tab ${isReg ? "active" : ""}" data-auth-tab="register">Реєстрація</button>
      </div>
      <form id="auth-form" class="form-grid">
        ${
          isReg
            ? `<label class="field-label">Ім'я та прізвище *
                 <input class="field-input" name="name" required minlength="5" maxlength="60" placeholder="Олександр Коваленко">
               </label>`
            : ""
        }
        <label class="field-label">
          Email *
          <input class="field-input" name="email" type="email" required maxlength="80" value="${esc(prefillEmail)}" placeholder="you@example.com">
        </label>
        <label class="field-label">
          Пароль *
          <input class="field-input" name="password" type="password" required minlength="${isReg ? 8 : 6}" maxlength="64" placeholder="${isReg ? "Мін. 8 символів (букви + цифри)" : "Введіть пароль"}">
          ${isReg ? `<small style="font-weight:400;color:var(--ink-muted)">Мін. 8 символів, букви та цифри (спецсимволи не потрібні)</small>` : ""}
        </label>
        ${!isReg ? `<button type="button" id="forgot-pwd-btn" style="justify-self:end;border:0;background:transparent;padding:0;font-size:12.5px;font-weight:600;color:var(--ink-secondary);text-decoration:underline">Забули пароль?</button>` : ""}
        <button type="submit" class="btn btn-primary btn-full">${isReg ? "Продовжити" : "Увійти"}</button>
      </form>
    </div>
  `;

  $$("#account-modal [data-auth-tab]").forEach((b) => {
    b.onclick = () => {
      const curEmail = $("#auth-form")?.elements?.email?.value || "";
      renderAuthModal(b.dataset.authTab, curEmail);
    };
  });

  if (isReg) bindFullNameMask($("#auth-form")?.elements.name);
  const forgotBtn = $("#forgot-pwd-btn");
  if (forgotBtn) forgotBtn.onclick = () => renderResetModal($("#auth-form")?.elements?.email?.value || "");

  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const email = String(fd.get("email") || "").trim().toLowerCase();
    const password = String(fd.get("password") || "");
    const fullName = String(fd.get("name") || "").trim();

    if (!isValidEmail(email)) {
      toast("Введіть коректний Email (напр. name@gmail.com)");
      form.elements.email?.focus();
      return;
    }

    if (isReg) {
      const cd = getSignupCooldownLeft();
      if (cd > 0) {
        toast(`Зачекайте ${cd} сек перед повторною спробою`);
        return;
      }
      if (!isValidFullName(fullName)) {
        toast("Введіть ім'я та прізвище (два слова, напр. Олександр Коваленко)");
        form.elements.name?.focus();
        return;
      }
      const pwdErr = validatePassword(password);
      if (pwdErr) {
        toast(pwdErr);
        form.elements.password?.focus();
        return;
      }
    }

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;

    try {
      if (isReg) {
        setSignupCooldown(10);
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: getSiteRedirectUrl(),
            data: { full_name: fullName },
          },
        });
        if (error) throw error;

        // Якщо акаунт вже підтверджений у Supabase — identities буде порожнім масивом []
        if (data.user?.identities && data.user.identities.length === 0) {
          toast("Цей Email вже зареєстрований — увійдіть в акаунт");
          renderAuthModal("login", email);
          return;
        }

        // НІКОЛИ не записуємо у profiles і не логінимо до реального підтвердження пошти!
        if (data.session && !isEmailConfirmed(data.user)) {
          await sb.auth.signOut();
        }

        if (data.session && isEmailConfirmed(data.user)) {
          state.user = data.user;
          updateAccountUI();
          await ensureConfirmedProfile(data.user);
          await loadProfile();
          toast("Акаунт створено та підтверджено!");
          renderCabinetModal("profile");
        } else {
          toast("Лист підтвердження надіслано на пошту");
          renderVerifyEmailModal(email, fullName);
        }
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) {
          if (String(error.message || "").toLowerCase().includes("email not confirmed")) {
            toast("Підтвердіть Email, щоб активувати акаунт");
            renderVerifyEmailModal(email);
            return;
          }
          throw error;
        }
        if (!isEmailConfirmed(data.user)) {
          await sb.auth.signOut();
          toast("Спочатку підтвердіть вашу пошту");
          renderVerifyEmailModal(email);
          return;
        }
        state.user = data.user;
        updateAccountUI();
        await ensureConfirmedProfile(data.user);
        await loadProfile();
        toast("Вітаємо!");
        renderCabinetModal("profile");
      }
    } catch (err) {
      toast(translateAuthError(err));
      btn.disabled = false;
    }
  };
}

function renderVerifyEmailModal(email, fullName = "") {
  const modal = $("#account-modal");
  modal.innerHTML = `
    <div class="modal-head">
      <h2>Підтвердження пошти</h2>
      <button class="icon-btn" data-close-account aria-label="Закрити">✕</button>
    </div>
    <div class="modal-body">
      <div class="checkout-note" style="margin-bottom:16px">
        Ми надіслали лист на <strong>${esc(email)}</strong>.<br>
        Перейдіть за посиланням у листі (або введіть код із листа нижче). До підтвердження пошти акаунт у базу не записується.
      </div>
      <form id="verify-otp-form" class="form-grid" autocomplete="off">
        <label class="field-label">
          Код із листа (якщо прийшов код)
          <input class="field-input" name="code" inputmode="numeric" maxlength="8" placeholder="6-значний код">
        </label>
        <button type="submit" class="btn btn-primary btn-full">Підтвердити код</button>
      </form>
      <div style="display:grid;gap:8px;margin-top:10px">
        <button type="button" class="btn btn-ghost btn-full" id="verify-go-login">Я перейшов за посиланням → Увійти</button>
        <button type="button" class="btn btn-ghost btn-full" id="verify-resend">Надіслати лист ще раз</button>
        <button type="button" id="verify-change-email" style="border:0;background:transparent;padding:6px;font-size:12.5px;color:var(--ink-secondary);text-decoration:underline">Вказати інший Email</button>
      </div>
    </div>
  `;

  $("#verify-go-login").onclick = () => renderAuthModal("login", email);
  $("#verify-change-email").onclick = () => renderAuthModal("register", "");

  $("#verify-resend").onclick = async () => {
    const cd = getSignupCooldownLeft();
    if (cd > 0) {
      toast(`Зачекайте ${cd} сек перед повторною відправкою`);
      return;
    }
    const btn = $("#verify-resend");
    btn.disabled = true;
    setSignupCooldown(10);
    try {
      const { error } = await sb.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: getSiteRedirectUrl() },
      });
      if (error) throw error;
      toast("Лист підтвердження надіслано повторно!");
    } catch (err) {
      toast(translateAuthError(err));
    } finally {
      btn.disabled = false;
    }
  };

  $("#verify-otp-form").onsubmit = async (e) => {
    e.preventDefault();
    const token = String(new FormData(e.target).get("code") || "").replace(/\s+/g, "");
    if (token.length < 6) {
      toast("Введіть код із листа або перейдіть за посиланням у листі");
      return;
    }
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const { data, error } = await sb.auth.verifyOtp({ email, token, type: "signup" });
      if (error) throw error;
      state.user = data.user;
      if (fullName && state.user && !state.user.user_metadata?.full_name) {
        try { await sb.auth.updateUser({ data: { full_name: fullName } }); } catch {}
      }
      updateAccountUI();
      await ensureConfirmedProfile(state.user);
      await loadProfile();
      toast("Пошту підтверджено! Акаунт активовано");
      renderCabinetModal("profile");
    } catch (err) {
      toast(translateAuthError(err));
      btn.disabled = false;
    }
  };
}

function renderResetModal(prefillEmail = "") {
  const modal = $("#account-modal");
  modal.innerHTML = `
    <div class="modal-head">
      <h2>Відновлення паролю</h2>
      <button class="icon-btn" data-close-account aria-label="Закрити">✕</button>
    </div>
    <div class="modal-body">
      <p style="margin:0 0 16px;font-size:13.5px;color:var(--ink-secondary);line-height:1.5">
        Введіть ваш Email — ми надішлемо посилання для встановлення нового паролю.
      </p>
      <form id="reset-form" class="form-grid">
        <label class="field-label">
          Email *
          <input class="field-input" name="email" type="email" required maxlength="80" value="${esc(prefillEmail)}" placeholder="you@example.com">
        </label>
        <button type="submit" class="btn btn-primary btn-full">Надіслати посилання</button>
        <button type="button" class="btn btn-ghost btn-full" id="back-to-login">Назад до входу</button>
      </form>
    </div>
  `;
  $("#back-to-login").onclick = () => renderAuthModal("login", $("#reset-form")?.elements?.email?.value || prefillEmail);
  $("#reset-form").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const email = String(new FormData(form).get("email") || "").trim().toLowerCase();
    if (!isValidEmail(email)) {
      toast("Введіть коректний Email (напр. name@gmail.com)");
      form.elements.email?.focus();
      return;
    }
    const cd = getSignupCooldownLeft();
    if (cd > 0) {
      toast(`Зачекайте ${cd} сек перед повторним запитом`);
      return;
    }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    setSignupCooldown(10);
    try {
      const { error } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo: getSiteRedirectUrl(),
      });
      if (error) throw error;
      toast("Лист для скидання паролю надіслано на пошту");
      renderAuthModal("login", email);
    } catch (err) {
      toast(translateAuthError(err));
      btn.disabled = false;
    }
  };
}

function renderNewPasswordModal() {
  const modal = $("#account-modal");
  modal.innerHTML = `
    <div class="modal-head">
      <h2>Новий пароль</h2>
      <button class="icon-btn" data-close-account aria-label="Закрити">✕</button>
    </div>
    <div class="modal-body">
      <form id="new-pwd-form" class="form-grid">
        <label class="field-label">
          Придумайте новий пароль *
          <input class="field-input" name="password" type="password" required minlength="8" maxlength="64" placeholder="Мін. 8 символів (букви + цифри)">
          <small style="font-weight:400;color:var(--ink-muted)">Мін. 8 символів, букви та цифри (спецсимволи не потрібні)</small>
        </label>
        <button type="submit" class="btn btn-primary btn-full">Зберегти новий пароль</button>
      </form>
    </div>
  `;
  $("#new-pwd-form").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const pwd = String(new FormData(form).get("password") || "");
    const err = validatePassword(pwd);
    if (err) {
      toast(err);
      form.elements.password?.focus();
      return;
    }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const { error } = await sb.auth.updateUser({ password: pwd });
      if (error) throw error;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      toast("Пароль успішно оновлено!");
      await loadProfile();
      renderCabinetModal("profile");
    } catch (ex) {
      toast(translateAuthError(ex));
      btn.disabled = false;
    }
  };
}

async function renderCabinetModal(tab = "profile") {
  const modal = $("#account-modal");
  const prof = state.profile || {};
  modal.innerHTML = `
    <div class="modal-head">
      <h2>Особистий кабінет</h2>
      <button class="icon-btn" data-close-account aria-label="Закрити">✕</button>
    </div>
    <div class="modal-body">
      <div class="auth-tabs">
        <button type="button" class="auth-tab ${tab === "profile" ? "active" : ""}" data-cab-tab="profile">Профіль</button>
        <button type="button" class="auth-tab ${tab === "orders" ? "active" : ""}" data-cab-tab="orders">Мої замовлення</button>
      </div>
      <div id="cabinet-content"></div>
    </div>
  `;

  $$("#account-modal [data-cab-tab]").forEach((b) => {
    b.onclick = () => renderCabinetModal(b.dataset.cabTab);
  });

  const box = $("#cabinet-content");
  box.dataset.activeTab = tab;
  if (tab === "profile") {
    box.innerHTML = `
      <p style="margin:0 0 14px;font-size:12.5px;color:var(--ink-muted)">Email: <strong>${esc(state.user.email)}</strong></p>
      <form id="profile-form" class="form-grid">
        <label class="field-label">
          Ім'я та прізвище
          <input class="field-input" name="full_name" maxlength="60" value="${esc(prof.full_name || "")}" placeholder="Олександр Коваленко">
        </label>
        <label class="field-label">
          Телефон
          <input class="field-input ua-phone" name="phone" type="tel" maxlength="28" value="${esc(formatUaPhone(prof.phone || ""))}" placeholder="+380 (__) ___-__-__">
        </label>
        <div id="phone-confirm-box" class="order-summary" style="display:none;flex-direction:column;align-items:stretch;gap:10px">
          <div id="phone-confirm-text" style="font-size:13px"></div>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-primary" id="phone-confirm-yes" style="flex:1;padding:9px 14px">Так, підтвердити</button>
            <button type="button" class="btn btn-ghost" id="phone-confirm-no" style="flex:1;padding:9px 14px">Змінити</button>
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-full" id="profile-save-btn">Зберегти профіль</button>
        <button type="button" class="btn btn-ghost btn-full" id="logout-btn">Вийти з акаунту</button>
      </form>
    `;
    bindPhoneMask(box.querySelector(".ua-phone"));
    bindFullNameMask(box.querySelector('input[name="full_name"]'));
    const confirmBox = $("#phone-confirm-box");
    const confirmText = $("#phone-confirm-text");
    const saveBtn = $("#profile-save-btn");

    async function doSaveProfile(updated) {
      const yesBtn = $("#phone-confirm-yes");
      if (saveBtn) saveBtn.disabled = true;
      if (yesBtn) yesBtn.disabled = true;
      try {
        // Зберігаємо також у user_metadata (працює завжди, навіть якщо SQL таблиця ще не створена)
        try {
          await sb.auth.updateUser({
            data: { full_name: updated.full_name, phone: updated.phone },
          });
        } catch {}
        try {
          await sb.from("profiles").upsert(updated);
        } catch {}
        state.profile = { ...(state.profile || {}), ...updated };
        if (confirmBox) confirmBox.style.display = "none";
        if (saveBtn) saveBtn.style.display = "";
        toast("Профіль збережено");
      } finally {
        if (saveBtn) saveBtn.disabled = false;
        if (yesBtn) yesBtn.disabled = false;
      }
    }

    $("#profile-form").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const fullName = String(fd.get("full_name") || "").trim();
      const phone = String(fd.get("phone") || "").trim();

      if (fullName && !isValidFullName(fullName)) {
        toast("Введіть ім'я та прізвище (два слова)");
        box.querySelector('input[name="full_name"]')?.focus();
        return;
      }
      if (phone && !isValidUaPhone(phone)) {
        toast("Введіть коректний український номер (+380 XX XXX-XX-XX)");
        box.querySelector(".ua-phone")?.focus();
        return;
      }

      const updated = {
        id: state.user.id,
        full_name: fullName,
        phone,
        updated_at: new Date().toISOString(),
      };

      // Якщо номер вказано або змінено — просимо підтвердити
      const prevPhone = formatUaPhone(state.profile?.phone || "");
      if (phone && phone !== prevPhone) {
        confirmText.innerHTML = `Ви впевнені, що номер <strong>${esc(phone)}</strong> вказано вірно?`;
        confirmBox.style.display = "flex";
        saveBtn.style.display = "none";
        $("#phone-confirm-yes").onclick = () => doSaveProfile(updated);
        $("#phone-confirm-no").onclick = () => {
          confirmBox.style.display = "none";
          saveBtn.style.display = "";
          box.querySelector(".ua-phone")?.focus();
        };
        return;
      }

      await doSaveProfile(updated);
    };
    $("#logout-btn").onclick = async () => {
      await sb.auth.signOut();
      state.user = null;
      state.profile = null;
      updateAccountUI();
      animatedHide($("#account-backdrop"), 240, syncBodyScrollLock);
      toast("Ви вийшли з акаунту");
    };
  } else {
    box.innerHTML = `<p style="color:var(--ink-muted);font-size:13px">Завантаження замовлень…</p>`;
    try {
      const { data, error } = await sb
        .from("orders")
        .select("*")
        .eq("user_id", state.user.id)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      if (box.dataset.activeTab !== "orders") return;
      if (!data || !data.length) {
        box.innerHTML = `<p style="text-align:center;color:var(--ink-muted);padding:28px 0">У вас ще немає замовлень.</p>`;
      } else {
        box.innerHTML = data
          .map((o) => {
            const dt = new Date(o.created_at).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
            const itemsHtml = (o.items || [])
              .map((it) => `• ${esc(it.name)} × ${it.qty || 1} (${formatPrice(it.price)})`)
              .join("<br>");
            return `<div class="order-card">
              <div class="order-card-head">
                <strong>Замовлення #${esc(o.order_num)}</strong>
                <span class="order-badge">${esc(o.status || "Нове")}</span>
              </div>
              <div class="order-card-meta">${dt} · ${esc(o.city)}, ${esc(o.branch)}</div>
              <div class="order-card-items">${itemsHtml}</div>
              <div style="margin-top:8px;font-weight:800;font-size:14px">Разом: ${formatPrice(o.total)}</div>
            </div>`;
          })
          .join("");
      }
    } catch {
      if (box.dataset.activeTab !== "orders") return;
      box.innerHTML = `<p style="color:var(--ink-muted);font-size:13px">Не вдалося завантажити історію замовлень.</p>`;
    }
  }
}

/* ---------- Events ---------- */
function closeMobileMenu() {
  const mobDrawer = $("#mobile-menu-drawer");
  const mobMenuBtn = $("#mobile-menu-btn");
  if (mobDrawer) mobDrawer.hidden = true;
  if (mobMenuBtn) mobMenuBtn.setAttribute("aria-expanded", "false");
}

function closeMobileSearch({ clearInput = false } = {}) {
  const msBar = $("#mobile-search-bar");
  const msBtn = $("#mobile-search-btn");
  if (msBar) msBar.hidden = true;
  if (msBtn) msBtn.setAttribute("aria-expanded", "false");
  if (clearInput) {
    const msInput = $("#mobile-search-input");
    if (msInput) msInput.value = "";
  }
}

function closeHeaderMenus({ keepMobileSearch = false } = {}) {
  closeMegaCatalog();
  closeMegaModels();
  closeMobileMenu();
  if (!keepMobileSearch) closeMobileSearch();
}

function syncTrackArrows(barId, prevId, nextId) {
  const bar = $(barId);
  const prev = $(prevId);
  const next = $(nextId);
  if (!bar || !prev || !next) return;
  const overflows = bar.scrollWidth > bar.clientWidth + 2;
  prev.hidden = !overflows;
  next.hidden = !overflows;
  prev.style.display = overflows ? "" : "none";
  next.style.display = overflows ? "" : "none";
  prev.disabled = !overflows || bar.scrollLeft <= 2;
  next.disabled = !overflows || bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 2;
}

function syncAllTrackArrows() {
  syncTrackArrows("#category-bar", "#cat-prev", "#cat-next");
  syncTrackArrows("#mfg-bar", "#mfg-prev", "#mfg-next");
  syncTrackArrows("#subcat-bar", "#subcat-prev", "#subcat-next");
}

function syncCatalogTitle() {
  const titleEl = $("#catalog-title");
  if (!titleEl) return;
  const mainCat = state.categoryGrouped ? MAIN_11_CATEGORIES.find((c) => c.id === state.category) : null;
  titleEl.textContent = mainCat ? mainCat.title : (state.category === "all" ? "Увесь каталог" : catTitle(state.category));
}

function bindEvents() {
  $("#theme-toggle").onclick = () => {
    closeHeaderMenus();
    toggleTheme();
  };
  $("#account-btn").onclick = () => {
    closeHeaderMenus();
    openAccountModal("login");
  };
  $("#cart-open").onclick = () => {
    closeHeaderMenus();
    openCartDrawer();
  };
  $("#cart-close").onclick = closeCartDrawer;
  $("#cart-clear").onclick = () => {
    if (!state.cart.length) return;
    state.cart = [];
    saveCart();
    renderCartDrawer();
    toast("Кошик очищено");
  };
  $("#checkout-open").onclick = openCheckoutModal;

  $("#cart-backdrop").onclick = (e) => {
    if (e.target === $("#cart-backdrop")) closeCartDrawer();
  };
  $("#product-backdrop").onclick = (e) => {
    if (e.target === $("#product-backdrop")) {
      animatedHide($("#product-backdrop"), 240, syncBodyScrollLock);
    }
  };
  $("#checkout-backdrop").onclick = (e) => {
    if (e.target === $("#checkout-backdrop")) {
      animatedHide($("#checkout-backdrop"), 240, syncBodyScrollLock);
    }
  };
  $("#account-backdrop").onclick = (e) => {
    if (e.target === $("#account-backdrop")) {
      animatedHide($("#account-backdrop"), 240, syncBodyScrollLock);
    }
  };

  const hdrEl = $("#header");
  const syncHeaderScroll = () => {
    if (hdrEl) hdrEl.classList.toggle("is-scrolled", window.scrollY > 18);
  };
  window.addEventListener("scroll", syncHeaderScroll, { passive: true });
  syncHeaderScroll();

  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-close-product]")) {
      animatedHide($("#product-backdrop"), 240, syncBodyScrollLock);
    }
    if (e.target.closest("[data-close-checkout]")) {
      animatedHide($("#checkout-backdrop"), 240, syncBodyScrollLock);
    }
    if (e.target.closest("[data-close-account]")) {
      animatedHide($("#account-backdrop"), 240, syncBodyScrollLock);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const lb = $(".img-lightbox");
    if (lb) {
      lb.remove();
      return;
    }
    animatedHide($("#product-backdrop"), 240, syncBodyScrollLock);
    animatedHide($("#checkout-backdrop"), 240, syncBodyScrollLock);
    animatedHide($("#account-backdrop"), 240, syncBodyScrollLock);
    closeCartDrawer();
    closeHeaderMenus();
  });

  // Mobile search toggle
  const mobSearchBtn = $("#mobile-search-btn");
  const mobSearchBar = $("#mobile-search-bar");
  mobSearchBtn.setAttribute("aria-expanded", "false");
  mobSearchBtn.onclick = () => {
    const willOpen = mobSearchBar.hidden;
    if (willOpen) {
      closeHeaderMenus({ keepMobileSearch: true });
      mobSearchBar.hidden = false;
      mobSearchBtn.setAttribute("aria-expanded", "true");
      $("#mobile-search-input").focus();
    } else {
      closeMobileSearch();
    }
  };
  $("#mobile-search-close").onclick = () => {
    closeMobileSearch({ clearInput: true });
  };
  // Close mobile search on outside click (not touchstart, to avoid shifting in-flow layout mid-tap)
  document.addEventListener("click", (e) => {
    if (!mobSearchBar.hidden && !mobSearchBar.contains(e.target) && !mobSearchBtn.contains(e.target)) {
      closeMobileSearch();
    }
  });

  let searchTimer = null;
  const scrollToCatalog = () => {
    const cat = $("#catalog");
    if (!cat) return;
    const rect = cat.getBoundingClientRect();
    if (rect.top > 180 || rect.top < -200) {
      cat.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  const onSearch = (val) => {
    state.search = val;
    if ($("#search-input").value !== val) $("#search-input").value = val;
    if ($("#mobile-search-input").value !== val) $("#mobile-search-input").value = val;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (val.trim()) {
        closeMegaCatalog();
        closeMegaModels();
        closeMobileMenu();
        if ($("#catalog")?.hidden) setView("catalog");
      }
      applyFilters(true);
    }, 180);
  };
  const onSearchKey = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(searchTimer);
      closeHeaderMenus();
      if ($("#catalog")?.hidden) setView("catalog");
      applyFilters(true);
      scrollToCatalog();
    }
  };
  $("#search-input").addEventListener("input", (e) => onSearch(e.target.value));
  $("#mobile-search-input").addEventListener("input", (e) => onSearch(e.target.value));
  $("#search-input").addEventListener("search", (e) => onSearch(e.target.value));
  $("#mobile-search-input").addEventListener("search", (e) => onSearch(e.target.value));
  $("#search-input").addEventListener("keydown", onSearchKey);
  $("#mobile-search-input").addEventListener("keydown", onSearchKey);

  $("#sort-select").addEventListener("change", (e) => {
    state.sort = e.target.value;
    applyFilters(true);
  });

  $("#filter-available").addEventListener("change", (e) => {
    state.onlyAvailable = e.target.checked;
    applyFilters(true);
    if (!$("#mega-models")?.hidden) renderMegaModels();
    if (!$("#brand-hub")?.hidden && state.brand) renderBrandHub();
  });

  $("#category-bar").addEventListener("click", (e) => {
    const mfgBtn = e.target.closest("[data-mfg]");
    if (mfgBtn) {
      const mfg = mfgBtn.dataset.mfg;
      state.manufacturer = state.manufacturer === mfg ? "all" : mfg;
      applyFilters(true);
      return;
    }
    const btn = e.target.closest("[data-cat]");
    if (!btn) return;
    state.category = btn.dataset.cat;
    state.categoryGrouped = false;
    state.subcategory = null;
    state.manufacturer = "all";
    syncCatalogTitle();
    applyFilters(true);
  });

  $("#subcat-bar")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".subcat-card[data-subcat]");
    if (!btn) return;
    const key = btn.dataset.subcat;
    state.subcategory = state.subcategory === key ? null : key;
    applyFilters(true);
  });

  $("#subcat-prev")?.addEventListener("click", () => {
    $("#subcat-bar")?.scrollBy({ left: -340, behavior: "smooth" });
  });
  $("#subcat-next")?.addEventListener("click", () => {
    $("#subcat-bar")?.scrollBy({ left: 340, behavior: "smooth" });
  });

  $("#mfg-bar")?.addEventListener("click", (e) => {
    const mfgBtn = e.target.closest("[data-mfg]");
    if (!mfgBtn) return;
    const mfg = mfgBtn.dataset.mfg;
    state.manufacturer = state.manufacturer === mfg ? "all" : mfg;
    applyFilters(true);
  });

  $("#mfg-prev")?.addEventListener("click", () => {
    $("#mfg-bar")?.scrollBy({ left: -280, behavior: "smooth" });
  });
  $("#mfg-next")?.addEventListener("click", () => {
    $("#mfg-bar")?.scrollBy({ left: 280, behavior: "smooth" });
  });

  $("#cat-prev")?.addEventListener("click", () => {
    $("#category-bar").scrollBy({ left: -280, behavior: "smooth" });
  });
  $("#cat-next")?.addEventListener("click", () => {
    $("#category-bar").scrollBy({ left: 280, behavior: "smooth" });
  });

  $("#category-bar")?.addEventListener("scroll", () => syncTrackArrows("#category-bar", "#cat-prev", "#cat-next"), { passive: true });
  $("#mfg-bar")?.addEventListener("scroll", () => syncTrackArrows("#mfg-bar", "#mfg-prev", "#mfg-next"), { passive: true });
  $("#subcat-bar")?.addEventListener("scroll", () => syncTrackArrows("#subcat-bar", "#subcat-prev", "#subcat-next"), { passive: true });

  let arrowResizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(arrowResizeTimer);
    arrowResizeTimer = setTimeout(syncAllTrackArrows, 120);
  }, { passive: true });

  $("#product-grid").addEventListener("click", (e) => {
    const askBtn = e.target.closest("[data-ask]");
    if (askBtn) {
      e.stopPropagation();
      const prod = state.allProducts.find((p) => p.id === askBtn.dataset.ask);
      if (prod) askManagerAboutProduct(prod);
      return;
    }
    const addBtn = e.target.closest("[data-add]");
    if (addBtn) {
      e.stopPropagation();
      addToCart(addBtn.dataset.add, 1);
      return;
    }
    const card = e.target.closest(".product-card[data-id]");
    if (card) openProductModal(card.dataset.id);
  });

  $("#cart-items").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-qty]");
    if (!btn) return;
    updateCartQty(btn.dataset.id, Number(btn.dataset.qty));
  });

  $("#load-more-btn").onclick = () => {
    state.visibleCount += PAGE_SIZE;
    renderGrid();
  };

  // Автопідвантаження наступних товарів при скролі донизу (Infinite Scroll)
  const loadMoreWrap = $("#load-more-wrap");
  if (loadMoreWrap && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((en) => en.isIntersecting) && state.visibleCount < state.filtered.length) {
          state.visibleCount += PAGE_SIZE;
          renderGrid();
        }
      },
      { rootMargin: "400px 0px" }
    );
    io.observe(loadMoreWrap);
  }

  $("#reset-filters").onclick = () => {
    state.category = "all";
    state.categoryGrouped = false;
    state.subcategory = null;
    state.manufacturer = "all";
    state.brand = null;
    state.model = null;
    state.brandModelFilter = "";
    state.search = "";
    state.onlyAvailable = false;
    $("#filter-available").checked = false;
    $("#search-input").value = "";
    $("#mobile-search-input").value = "";
    const hub = $("#brand-hub");
    if (hub) hub.hidden = true;
    syncCatalogTitle();
    renderActiveModelBar();
    applyFilters(true);
  };

  const contactForm = $("#contact-form");
  if (contactForm) {
    bindPhoneMask(contactForm.querySelector(".ua-phone"));
    bindFullNameMask(contactForm.elements.name);
    contactForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(contactForm);
      const phone = String(fd.get("phone") || "");
      const email = String(fd.get("email") || "").trim();
      if (!isValidUaPhone(phone)) {
        toast("Введіть коректний український номер (+380 XX XXX-XX-XX)");
        contactForm.querySelector(".ua-phone")?.focus();
        return;
      }
      if (email && !isValidEmail(email)) {
        toast("Введіть коректний Email (напр. name@gmail.com)");
        contactForm.elements.email?.focus();
        return;
      }
      const submitBtn = contactForm.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Надсилаємо…";
      }
      try {
        await submitContact({
          name: String(fd.get("name") || "").trim(),
          phone,
          email,
          message: String(fd.get("message") || "").trim(),
        });
        contactForm.reset();
        toast("Повідомлення надіслано! Ми зв'яжемося з вами.");
      } catch (err) {
        console.error(err);
        toast("Помилка відправки, спробуйте ще раз");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Надіслати";
        }
      }
    };
  }
}

/* ---------- Brand Dropdown & Brand Hub (Розбивка по моделях) ---------- */
const BRAND_LIST = [
  { slug: "apple", name: "Apple" },
  { slug: "samsung", name: "Samsung" },
  { slug: "xiaomi", name: "Xiaomi" },
  { slug: "huawei", name: "Huawei" },
  { slug: "honor", name: "Honor" },
  { slug: "realme", name: "Realme" },
  { slug: "motorola", name: "Motorola" },
  { slug: "google", name: "Google" },
  { slug: "oppo", name: "Oppo" },
  { slug: "oneplus", name: "OnePlus" },
  { slug: "tecno", name: "Tecno" },
  { slug: "infinix", name: "Infinix" },
  { slug: "vivo", name: "Vivo" },
  { slug: "zte", name: "ZTE" },
  { slug: "lenovo", name: "Lenovo" },
  { slug: "nokia", name: "Nokia" },
  { slug: "meizu", name: "Meizu" },
  { slug: "nothing", name: "Nothing" },
];

let brandIndex = {};

function formatModelLabel(raw, brandSlug) {
  let s = raw.replace(/\s+/g, " ").trim();
  if (brandSlug === "apple") {
    return s.replace(/\s+/g, " ").trim();
  }
  return s;
}

function modelSortScore(label) {
  const l = label.toLowerCase().replace(/(\d)(pro|max|plus|mini|air|ultra)\b/g, "$1 $2");
  // Apple: чіткий порядок від найновішого iPhone до старіших, потім Duo, iPad, AirPods, Watch, MacBook
  if (l.startsWith("iphone")) {
    if (l.startsWith("iphone duo")) return 9950;
    if (l.startsWith("iphone air")) return 10174; // поруч з iPhone 17 Air
    const m = l.match(/^iphone\s+(\d+)(e|c|s)?\b/);
    if (m) {
      const gen = Number(m[1]);
      if (m[2] === "e") return 10000 + gen * 10 + 1;
      let tier = 2;
      if (l.includes("pro max")) tier = 6;
      else if (/\bpro\b/.test(l)) tier = 5;
      else if (/\bair\b/.test(l)) tier = 4;
      else if (/\bplus\b/.test(l)) tier = 3;
      else if (/\bmini\b/.test(l)) tier = 0;
      return 10000 + gen * 10 + tier;
    }
    if (l.startsWith("iphone xs max")) return 10104;
    if (l.startsWith("iphone xs")) return 10103;
    if (l.startsWith("iphone xr")) return 10102;
    if (/^iphone x\b/.test(l)) return 10101;
    if (l.startsWith("iphone se 2022")) return 10131;
    if (l.startsWith("iphone se 2020")) return 10115;
    if (l.startsWith("iphone se")) return 10095;
    return 9900;
  }
  if (l.startsWith("ipad")) {
    const mYr = l.match(/\b(20[12]\d)\b/);
    const mN = l.match(/\b(\d{1,2})\b/);
    const sub = l.includes("pro") ? 30 : l.includes("air") ? 20 : l.includes("mini") ? 10 : 0;
    const val = mYr ? (Number(mYr[1]) - 2000) * 100 : (mN ? Number(mN[1]) * 10 : 0);
    return 5000 + sub + val;
  }
  if (l.startsWith("airpods")) {
    const mN = l.match(/\d+/);
    return 4000 + (l.includes("max") ? 20 : l.includes("pro") ? 10 : 0) + (mN ? Number(mN[0]) : 0);
  }
  if (l.startsWith("apple watch")) {
    const mN = l.match(/\b(\d{1,2})\b/);
    return 3000 + (l.includes("ultra") ? 30 : l.includes("se") ? 15 : 0) + (mN ? Number(mN[1]) : 0);
  }
  if (l.startsWith("macbook")) {
    const mSz = l.match(/\b(\d{2}(?:\.\d+)?)\b/);
    return 2000 + (l.includes("pro") ? 30 : l.includes("air") ? 20 : 10) + (mSz ? Math.round(Number(mSz[1])) : 0);
  }

  // Інші бренди: прибираємо 4G/5G та 20xx перед пошуком номера покоління
  const clean = l.replace(/\b[45]g\b/g, "");
  const mYr = clean.match(/\b(20[12]\d)\b/);
  const noYr = clean.replace(/\b20[12]\d\b/g, "");
  const mNum = noYr.match(/(?:^|[^0-9])(\d{1,3})(?![0-9])/);
  const gen = mNum ? Number(mNum[1]) : (mYr ? Number(mYr[1]) - 2000 : 0);
  let tier = 2;
  if (clean.includes("ultra")) tier = 7;
  else if (clean.includes("pro max") || clean.includes("pro xl") || clean.includes("pro+")) tier = 6;
  else if (/\bpro\b/.test(clean)) tier = 5;
  else if (clean.includes("plus") || clean.includes("fold")) tier = 4;
  else if (clean.includes("edge") || clean.includes("fe") || clean.includes("fusion") || clean.includes("neo")) tier = 3;
  else if (/\bmini\b|\blite\b|\bcore\b|\bgo\b|\bplay\b/.test(clean) || /\d+a\b/.test(clean)) tier = 1;

  let primary = 1000;
  if (/^galaxy s2\d/.test(clean)) primary = 3500;
  else if (/^galaxy s1?\d/.test(clean)) primary = 3000;
  else if (/^galaxy z\b/.test(clean)) primary = 2600;
  else if (/^galaxy a\d/.test(clean)) primary = 2200;
  else if (/^galaxy m\d/.test(clean)) primary = 1800;
  else if (/^galaxy f\d/.test(clean)) primary = 1600;
  else if (/^galaxy note\b/.test(clean)) primary = 1400;
  else if (/^galaxy tab s\b/.test(clean)) primary = 1100;
  else if (/^galaxy tab\b/.test(clean)) primary = 950;
  else if (/^galaxy watch\b/.test(clean)) primary = 600;
  else if (/^galaxy (?:fit|buds|gear|j|grand|core)/.test(clean)) primary = 350;
  else if (/^xiaomi\s+\d/.test(clean)) primary = 3200;
  else if (/^redmi note\b/.test(clean)) primary = 2800;
  else if (/^poco\b/.test(clean)) primary = 2400;
  else if (/^redmi\s+(?:\d|a\d|k\d|go|s\d|y\d)/.test(clean)) primary = 2000;
  else if (/^mi\b/.test(clean) && !clean.startsWith("mi band")) primary = 1700;
  else if (/^(?:xiaomi|redmi)\s+pad\b/.test(clean)) primary = 1200;
  else if (/^(?:mi band|redmi watch|xiaomi watch|redmi smart|amazfit|haylou)/.test(clean)) primary = 600;
  else if (/^huawei\s+pura\b/.test(clean)) primary = 3000;
  else if (/^huawei\s+mate\b/.test(clean)) primary = 2700;
  else if (/^huawei\s+p\d/.test(clean)) primary = 2400;
  else if (/^huawei\s+nova\b/.test(clean)) primary = 2100;
  else if (/^huawei\s+p\s*smart/.test(clean)) primary = 1800;
  else if (/^huawei\s+y\d/.test(clean)) primary = 1400;
  else if (/^honor\s+magic/.test(clean)) primary = 3000;
  else if (/^honor\s+\d/.test(clean)) primary = 2600;
  else if (/^honor\s+x\d/.test(clean)) primary = 2000;
  else if (/^realme\s+gt/.test(clean)) primary = 3000;
  else if (/^realme\s+\d/.test(clean)) primary = 2600;
  else if (/^realme\s+note/.test(clean)) primary = 2100;
  else if (/^realme\s+c\d/.test(clean)) primary = 1600;
  else if (/^edge\b/.test(clean)) primary = 3000;
  else if (/^razr\b/.test(clean)) primary = 2600;
  else if (/^moto\s+g/.test(clean)) primary = 2100;
  else if (/^moto\s+e/.test(clean)) primary = 1600;
  else if (/^pixel\b/.test(clean)) primary = 3000;
  else if (/^oppo\s+find/.test(clean)) primary = 3000;
  else if (/^oppo\s+reno/.test(clean)) primary = 2600;
  else if (/^oppo\s+a\d/.test(clean)) primary = 1800;
  else if (/^oneplus\s+\d/.test(clean)) primary = 3000;
  else if (/^oneplus\s+ace/.test(clean)) primary = 2500;
  else if (/^oneplus\s+nord/.test(clean)) primary = 2000;
  else if (/^tecno\s+(?:phantom|camon)/.test(clean)) primary = 2600;
  else if (/^tecno\s+pova/.test(clean)) primary = 2200;
  else if (/^tecno\s+spark/.test(clean)) primary = 1800;
  else if (/^infinix\s+(?:zero|gt)/.test(clean)) primary = 2600;
  else if (/^infinix\s+note/.test(clean)) primary = 2200;
  else if (/^infinix\s+hot/.test(clean)) primary = 1800;
  else if (/^nubia\b/.test(clean)) primary = 2600;
  else if (/^zte\s+blade\s+v/.test(clean)) primary = 2100;
  else if (/^lenovo\s+(?:legion|yoga|idea)/.test(clean)) primary = 2400;

  return primary + gen * 10 + tier;
}

/* ---------- Popularity & 2026 Recency Ranking ---------- */
const POP_RE_BRAND_A = /\b(benks|spigen|uag|nillkin|blueo|mocolo|baseus|acefast|wiwu|dux\s*ducis|xundd|anker|ugreen|pitaka)\b/i;
const POP_RE_BRAND_B = /\b(epik|getman|hoco|borofone|sklo|remax|mietubl|ldnio|xo|hopestar|celebrat|fantech|fibra|armorex|amulet|kajsa|ummi|lakshmi|yoki|ridea|amaya)\b/i;
const POP_RE_SLEEK = /magsafe|kevlar|aramid|карбон|carbon|liquid\s*silicone|clear\s*case|matte|матов|ultra[\s-]?slim|armor|privacy|антишпигун|sapphire|ceramic|керам/i;
const POP_RE_NOVELTY = /design\s*\d+|pattern\s*\d+|№\s*\d+|арт\.\s*\d+|принт\w*|картинк\w*|рисун\w*|страз\w*|блискітк|мульт\w*|котик|зайчик|ведмедик|метелик|квіт\w*|owl|stars|fluffie|bubblegum|ladies|girls|kawaii|\bbling\b|\bdiamond\b|rhinestone|glitter/i;
const POP_RE_TECH = /\bgan\b|\bpd\s*\d+|\bqi2?\b|magsafe|\b(?:240|140|100|65|45|35|30)w\b|\b(?:30000|20000|10000)\s*mah\b|\banc\b|\btws\b|bluetooth\s*5\.[34]|usb[\s-]?c|type[\s-]?c|3\s*(?:in|в)\s*1|fast\s*charg|швидк\w*\s*заряд/i;
const POP_RE_POWERBANK = /power\s*bank|повербанк|павербанк|\bумб\b|\b\d{4,5}\s*mah\b|\b\d{4,5}\s*м?а[чг]/i;
const POP_RE_BATTERY = /(?:акумулятор|аккумулятор|батаре|battery)\s+(?:для|for|до)\b|\beb-[bg]\d|\bакб\b|\bli-ion\b|\bbli-/i;
const POP_DEVICE_CATS = new Set(["cases", "glass", "camera_protection", "smartwatch", "magsafe", "stylus"]);

function modelRecencyScore(tag) {
  const idx = tag.indexOf(":");
  if (idx <= 0) return 0;
  const slug = tag.slice(0, idx);
  const l = tag
    .slice(idx + 1)
    .toLowerCase()
    .trim()
    .replace(/(\d)(pro|max|plus|mini|air|ultra)\b/g, "$1 $2")
    .replace(/\b[45]g\b/g, "")
    .trim();

  if (slug === "apple") {
    if (l.startsWith("iphone")) {
      if (l.startsWith("iphone duo")) return 95;
      if (l.startsWith("iphone air")) return 97;
      const m = l.match(/^iphone\s+(\d+)(e|c|s)?\b/);
      if (m) {
        const g = Number(m[1]);
        const suf = m[2];
        if (g >= 18) return l.includes("pro") ? 100 : 98;
        if (g === 17) {
          if (suf === "e") return 94;
          return l.includes("pro") ? 98 : l.includes("air") ? 97 : 96;
        }
        if (g === 16) {
          if (suf === "e") return 91;
          return l.includes("pro") ? 94 : 92;
        }
        if (g === 15) return l.includes("pro") ? 86 : 84;
        if (g === 14) return l.includes("pro") ? 78 : 76;
        if (g === 13) return l.includes("pro") ? 68 : 65;
        if (g === 12) return l.includes("pro") ? 55 : 52;
        if (g === 11) return l.includes("pro") ? 42 : 40;
        return 8;
      }
      if (l.includes("se 2022")) return 44;
      if (l.includes("se 2020")) return 30;
      if (/^iphone\s+x[sr]?\b/.test(l)) return 26;
      return 8;
    }
    if (l.startsWith("airpods")) {
      if (l.includes("pro 3") || l.includes("airpods 5")) return 95;
      if (l.includes("airpods 4")) return 93;
      if (l.includes("pro 2")) return 84;
      if (l.includes("airpods 3") || l.includes("max")) return 68;
      return 30;
    }
    if (l.startsWith("apple watch")) {
      if (l.includes("ultra 3") || l.includes("ultra 2") || /\b(10|11|12)\b/.test(l)) return 94;
      if (l.includes("ultra")) return 88;
      if (/\b(9|8|se)\b/.test(l)) return 80;
      return 25;
    }
    if (l.startsWith("ipad")) {
      if (/\b(2025|2026|m4|m5|pro 13|air 11|ipad 11|mini [78])\b/.test(l)) return 92;
      if (/\b(2023|2024|2022)\b/.test(l)) return 78;
      return 32;
    }
    if (l.startsWith("macbook")) {
      if (l.includes("neo 13") || /\b(2024|2025|2026|m[345])\b/.test(l)) return 88;
      if (/\b(201\d|2020)\b/.test(l)) return 30;
      return 76;
    }
    return 20;
  }

  if (slug === "samsung") {
    if (/^galaxy s26\b/.test(l)) return l.includes("ultra") ? 100 : 98;
    if (/^galaxy s25\b/.test(l)) return l.includes("ultra") ? 97 : l.includes("fe") ? 94 : 96;
    if (/^galaxy s24\b/.test(l)) return l.includes("ultra") ? 92 : l.includes("fe") ? 89 : 91;
    if (/^galaxy s23\b/.test(l)) return l.includes("ultra") ? 83 : 81;
    if (/^galaxy s22\b/.test(l)) return 68;
    if (/^galaxy s21\b/.test(l)) return 54;
    if (/^galaxy s20\b/.test(l)) return 42;
    const mZ = l.match(/^galaxy z (?:fold|flip)\s*(\d+)\b/);
    if (mZ) {
      const g = Number(mZ[1]);
      return g >= 7 ? 96 : g === 6 ? 90 : g === 5 ? 80 : g === 4 ? 65 : 35;
    }
    const mA = l.match(/^galaxy a(\d{2})\b/);
    if (mA) {
      const g = Number(mA[1]);
      if (g === 57 || g === 56) return 95;
      if (g === 37 || g === 36) return 93;
      if (g === 27 || g === 26) return 91;
      if (g === 18 || g === 17 || g === 55) return 90;
      if (g === 35 || g === 16) return 87;
      if (g === 25 || g === 15) return 83;
      if (g === 7 || g === 6) return 78;
      if (g === 54 || g === 34 || g === 24 || g === 14) return 76;
      if (g === 5) return 62;
      if (g === 53 || g === 52 || g === 33 || g === 32 || g === 23 || g === 13) return 58;
      if (g === 51 || g === 50 || g === 31 || g === 30 || g === 22 || g === 21 || g === 12 || g === 11) return 30;
      return 12;
    }
    const mM = l.match(/^galaxy m(\d{2})\b/);
    if (mM) {
      const g = Number(mM[1]);
      if (g === 55 || g === 35 || g === 15 || g === 56 || g === 36 || g === 16) return 80;
      if (g === 54 || g === 34 || g === 14) return 72;
      if (g === 53 || g === 33 || g === 13) return 52;
      return 18;
    }
    if (/^galaxy tab s1[01]\b/.test(l) || l.includes("tab a11")) return 92;
    if (/^galaxy tab s9\b/.test(l) || l.includes("tab a9")) return 80;
    if (l.includes("galaxy buds 4") || l.includes("galaxy buds 3")) return 93;
    if (/galaxy watch\s*(7|8|ultra)\b/.test(l)) return 92;
    return 10;
  }

  if (slug === "xiaomi") {
    const mX = l.match(/^xiaomi\s+(\d{2})t?\b/);
    if (mX) {
      const g = Number(mX[1]);
      if (g >= 16) return l.includes("pro") || l.includes("ultra") ? 97 : 96;
      if (g === 15) return l.includes("pro") || l.includes("ultra") ? 95 : 93;
      if (g === 14) return 87;
      if (g === 13) return 74;
      return 28;
    }
    const mRn = l.match(/^redmi note\s+(\d{1,2})\b/);
    if (mRn) {
      const g = Number(mRn[1]);
      if (g >= 15) return l.includes("pro") ? 96 : 94;
      if (g === 14) return l.includes("pro") ? 92 : 90;
      if (g === 13) return l.includes("pro") ? 85 : 82;
      if (g === 12) return 68;
      if (g === 11 || g === 10) return 44;
      return 12;
    }
    const mP = l.match(/^poco\s+([xfmc])(\d{1,2})\b/);
    if (mP) {
      const ser = mP[1];
      const g = Number(mP[2]);
      if (ser === "x" || ser === "f") {
        return g >= 7 ? 93 : g === 6 ? 84 : g === 5 ? 62 : 24;
      }
      if (ser === "m" && g >= 7) return 88;
      if (ser === "c" && g >= 75) return 78;
      return 35;
    }
    if (/^redmi\s+(15c?|a[57])\b/.test(l)) return 85;
    if (/^redmi\s+(14c|13c?)\b/.test(l)) return 74;
    if (/^redmi\s+12c?\b/.test(l)) return 55;
    if (/^(xiaomi|redmi)\s+pad\s*(7|8|2|pro)\b/.test(l)) return 90;
    if (/mi\s*band\s*(9|10)\b/.test(l)) return 88;
    return 14;
  }

  if (slug === "google") {
    const m = l.match(/^pixel\s+(\d{1,2})/);
    if (m) {
      const g = Number(m[1]);
      return g >= 10 ? 96 : g === 9 ? 88 : g === 8 ? 74 : g === 7 ? 58 : 15;
    }
  }
  if (slug === "motorola") {
    const m = l.match(/^edge\s+(\d{2})\b/);
    if (m) {
      const g = Number(m[1]);
      return g >= 60 ? 92 : g === 50 ? 85 : g === 40 ? 70 : 35;
    }
    const mR = l.match(/^razr\s+(\d{2})\b/);
    if (mR) return Number(mR[1]) >= 50 ? 90 : 50;
    const mG = l.match(/^moto\s+g(\d{2})\b/);
    if (mG) {
      const g = Number(mG[1]);
      if ([85, 75, 55, 35, 15, 5, 86, 56, 36].includes(g)) return 78;
      if ([84, 54, 34, 24, 14, 4].includes(g)) return 66;
      return 32;
    }
    return 14;
  }
  if (slug === "oppo") {
    const m = l.match(/^oppo\s+reno\s*(\d{1,2})/);
    if (m) {
      const g = Number(m[1]);
      return g >= 14 ? 91 : g >= 12 ? 80 : 35;
    }
    if (/^oppo\s+find\s+x[789]/.test(l)) return 88;
    return 16;
  }
  if (slug === "oneplus") {
    const m = l.match(/^oneplus\s+(\d{1,2})/);
    if (m) {
      const g = Number(m[1]);
      return g >= 13 ? 92 : g === 12 ? 82 : g === 11 ? 68 : 24;
    }
    if (/^oneplus\s+nord\s+[45]/.test(l)) return 80;
    return 16;
  }
  if (slug === "nothing") {
    if (/phone\s*(4a|3a|3)\b/.test(l)) return 90;
    if (/phone\s*2a?\b/.test(l)) return 78;
    return 55;
  }
  if (slug === "honor") {
    if (/^honor\s+400\b/.test(l)) return 90;
    if (/^honor\s+magic\s*[678]/.test(l)) return 88;
    if (/^honor\s+200\b/.test(l)) return 82;
    if (/^honor\s+x[789][cd]/.test(l)) return 76;
    return 12;
  }
  if (slug === "huawei") {
    if (/^huawei\s+(pura\s*[78]0|mate\s*[67]0)/.test(l)) return 86;
    if (/^huawei\s+nova\s*1[234]/.test(l)) return 74;
    return 8;
  }
  if (slug === "realme") {
    if (/^realme\s+(1[45]|gt\s*[678])/.test(l)) return 88;
    if (/^realme\s+(1[23]|c(6[57]|75))/.test(l)) return 74;
    return 18;
  }
  if (slug === "tecno") {
    return /^tecno\s+(camon\s*[34]0|pova\s*[67]|spark\s*[34]0)/.test(l) ? 80 : 14;
  }
  if (slug === "infinix") {
    return /^infinix\s+(note\s*[45]0|hot\s*[56]0|gt\s*[35]0)/.test(l) ? 82 : 14;
  }
  if (slug === "vivo") {
    return /^vivo\s+(v[45]0|x[12]00)/.test(l) ? 80 : 14;
  }
  if (slug === "lenovo") {
    return /(tab\s*m11|idea\s*tab|legion\s*tab|tab\s*p12)/.test(l) ? 72 : 8;
  }
  if (slug === "zte") {
    return /(nubia\s*(v[67]0|focus)|blade\s*a5[45])/.test(l) ? 68 : 8;
  }
  return 8;
}

function buildPopularityIndex() {
  for (let i = 0; i < state.allProducts.length; i++) {
    const p = state.allProducts[i];
    p._idx = i;
    const cat = p.category_slug || "";
    const hay = `${p.brand || ""} ${p.name || ""}`;
    let score = isInStock(p) ? 1000 : 0;

    let bestM = 0;
    let bestTag = "";
    if (Array.isArray(p.m) && p.m.length) {
      for (const tag of p.m) {
        const s = modelRecencyScore(tag);
        if (s > bestM) {
          bestM = s;
          bestTag = tag;
        }
      }
    }

    if (cat === "power") {
      if (POP_RE_POWERBANK.test(hay) && !POP_RE_BATTERY.test(hay)) score += 900;
      else if (POP_RE_BATTERY.test(hay)) score += 100;
      else score += 450;
    } else if (POP_DEVICE_CATS.has(cat)) {
      score += bestTag ? bestM * 10 : 350;
    } else {
      score += 680 + (bestTag ? Math.min(bestM, 95) : 0);
      if (POP_RE_TECH.test(hay)) score += 160;
    }

    const mBrandA = hay.match(POP_RE_BRAND_A);
    const mBrandB = mBrandA ? null : hay.match(POP_RE_BRAND_B);
    if (mBrandA) score += 95;
    else if (mBrandB) score += 65;

    if (cat === "cases" || cat === "glass" || cat === "camera_protection") {
      if (POP_RE_SLEEK.test(hay)) score += 35;
      if (POP_RE_NOVELTY.test(hay)) score -= 180;
    }

    if (Array.isArray(p.images) && p.images.length >= 2) score += 50;
    const vc = Number(p.variant_count) || 0;
    if (vc >= 4) score += 65;
    else if (vc >= 2) score += 45;
    if (p.description && p.description.length >= 30) score += 30;

    p._pop = score;
    p._popModel = bestTag.toLowerCase();
    p._popPhoneBrand = bestTag ? bestTag.slice(0, bestTag.indexOf(":")).toLowerCase() : "";
    p._popMfg = (
      (mBrandA && mBrandA[1]) ||
      (mBrandB && mBrandB[1]) ||
      (p.brand || "").trim() ||
      ((p.name || "").trim().split(/\s+/)[0] || "")
    )
      .toLowerCase()
      .replace(/\s+/g, " ");
  }
}

function interleaveFeatured(sortedList, isAllView) {
  if (sortedList.length <= 6) return sortedList;
  const limit = 48;
  const maxModel = 2;
  const maxMfg = 3;
  const maxCat = isAllView ? 4 : 999;
  const maxPhoneBrand = isAllView ? 999 : 10;
  const out = [];
  const deferred = [];
  const modelCnt = new Map();
  const mfgCnt = new Map();
  const catCnt = new Map();
  const phoneCnt = new Map();

  for (const p of sortedList) {
    if (out.length >= limit) {
      deferred.push(p);
      continue;
    }
    const mk = p._popModel || "";
    const bk = p._popMfg || "";
    const ck = p.category_slug || "";
    const pk = p._popPhoneBrand || "";
    if (
      (mk && (modelCnt.get(mk) || 0) >= maxModel) ||
      (bk && (mfgCnt.get(bk) || 0) >= maxMfg) ||
      (catCnt.get(ck) || 0) >= maxCat ||
      (pk && (phoneCnt.get(pk) || 0) >= maxPhoneBrand)
    ) {
      deferred.push(p);
      continue;
    }
    out.push(p);
    if (mk) modelCnt.set(mk, (modelCnt.get(mk) || 0) + 1);
    if (bk) mfgCnt.set(bk, (mfgCnt.get(bk) || 0) + 1);
    catCnt.set(ck, (catCnt.get(ck) || 0) + 1);
    if (pk) phoneCnt.set(pk, (phoneCnt.get(pk) || 0) + 1);
  }
  return out.concat(deferred);
}

function getBrandCount(entry) {
  if (!entry) return 0;
  return state.onlyAvailable ? entry.inStockIds.size : entry.allIds.size;
}

function getModelCount(m) {
  if (!m) return 0;
  return state.onlyAvailable ? m.inStockIds.size : m.ids.size;
}

function buildBrandIndex() {
  brandIndex = {};
  const bySlug = new Map();
  for (const b of BRAND_LIST) {
    bySlug.set(b.slug, { meta: b, allIds: new Set(), inStockIds: new Set(), modelsMap: new Map() });
  }
  for (const p of state.allProducts) {
    const ok = isInStock(p);
    if (Array.isArray(p.m) && p.m.length) {
      for (const tag of p.m) {
        const idx = tag.indexOf(":");
        if (idx <= 0) continue;
        const slug = tag.slice(0, idx);
        const label = tag.slice(idx + 1);
        const bucket = bySlug.get(slug);
        if (!bucket || !label) continue;
        bucket.allIds.add(p.id);
        if (ok) bucket.inStockIds.add(p.id);
        const lk = label.toLowerCase();
        if (!bucket.modelsMap.has(lk)) bucket.modelsMap.set(lk, { label, ids: new Set(), inStockIds: new Set() });
        const entry = bucket.modelsMap.get(lk);
        entry.ids.add(p.id);
        if (ok) entry.inStockIds.add(p.id);
      }
    } else if (p.brand) {
      const bl = String(p.brand).toLowerCase();
      for (const b of BRAND_LIST) {
        if (bl === b.slug || bl.includes(b.slug)) {
          const bucket = bySlug.get(b.slug);
          bucket.allIds.add(p.id);
          if (ok) bucket.inStockIds.add(p.id);
        }
      }
    }
  }
  for (const b of BRAND_LIST) {
    const bucket = bySlug.get(b.slug);
    const models = Array.from(bucket.modelsMap.values()).sort((a, b2) => {
      const diff = modelSortScore(b2.label) - modelSortScore(a.label);
      return diff !== 0 ? diff : b2.ids.size - a.ids.size;
    });
    brandIndex[b.slug] = { meta: b, allIds: bucket.allIds, inStockIds: bucket.inStockIds, models };
  }
}

function getActiveBrandProductIds() {
  if (!state.brand || !brandIndex[state.brand]) return null;
  const entry = brandIndex[state.brand];
  if (state.model) {
    const found = entry.models.find((m) => m.label === state.model);
    if (found) return found.ids;
  }
  return entry.allIds;
}

function closeBrandDropdown() {
  const wrap = $("#hero-catalog-dropdown");
  const menu = $("#hero-catalog-menu");
  const btn = $("#hero-catalog-btn");
  if (wrap) wrap.classList.remove("open");
  if (menu) menu.hidden = true;
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function renderBrandDropdown() {
  const list = $("#dropdown-brand-list");
  if (!list) return;
  list.innerHTML = BRAND_LIST.map((b) => {
    const cnt = getBrandCount(brandIndex[b.slug]);
    return `
      <button type="button" class="dropdown-brand-item" data-brand="${esc(b.slug)}">
        <span>${esc(b.name)}</span>
        <span class="dropdown-brand-cnt">${nf.format(cnt)}</span>
      </button>`;
  }).join("");

  const wrap = $("#hero-catalog-dropdown");
  const btn = $("#hero-catalog-btn");
  const menu = $("#hero-catalog-menu");
  if (btn && menu && wrap) {
    btn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = menu.hidden;
      menu.hidden = !willOpen;
      wrap.classList.toggle("open", willOpen);
      btn.setAttribute("aria-expanded", String(willOpen));
    };
    list.onclick = (e) => {
      const item = e.target.closest(".dropdown-brand-item");
      if (!item) return;
      closeBrandDropdown();
      openBrandPage(item.dataset.brand);
    };
    const allBtn = $("#dropdown-all-catalog");
    if (allBtn) {
      allBtn.onclick = () => {
        closeBrandDropdown();
        clearBrandFilter(true);
      };
    }
    document.addEventListener("click", (e) => {
      if (!wrap.contains(e.target)) closeBrandDropdown();
    });
  }
}

function openBrandPage(brandSlug) {
  if (!brandIndex[brandSlug]) return;
  state.brand = brandSlug;
  state.model = null;
  state.brandModelFilter = "";
  state.category = "all";
  state.categoryGrouped = false;
  state.subcategory = null;
  state.manufacturer = "all";
  renderBrandHub();
  renderActiveModelBar();
  syncCatalogTitle();
  applyFilters(true);
  const hub = $("#brand-hub");
  if (hub) {
    hub.hidden = false;
    hub.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function selectBrandModel(brandSlug, modelLabel) {
  closeMegaModels({ immediate: true });
  state.brand = brandSlug;
  state.model = modelLabel || null;
  state.category = "all";
  state.categoryGrouped = false;
  state.subcategory = null;
  state.manufacturer = "all";
  state.search = "";
  const sInput = $("#search-input");
  if (sInput) sInput.value = "";
  const msInput = $("#mobile-search-input");
  if (msInput) msInput.value = "";
  renderBrandHub();
  renderActiveModelBar();
  syncCatalogTitle();
  applyFilters(true);
  const cat = $("#catalog");
  if (cat) cat.scrollIntoView({ behavior: "smooth", block: "start" });
}

function clearBrandFilter(scrollToCatalog = false) {
  state.brand = null;
  state.model = null;
  state.brandModelFilter = "";
  state.category = "all";
  state.categoryGrouped = false;
  state.subcategory = null;
  state.manufacturer = "all";
  const hub = $("#brand-hub");
  if (hub) hub.hidden = true;
  renderActiveModelBar();
  syncCatalogTitle();
  applyFilters(true);
  if (scrollToCatalog) {
    const cat = $("#catalog");
    if (cat) cat.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function renderBrandHub() {
  const hub = $("#brand-hub");
  if (!hub || !state.brand || !brandIndex[state.brand]) return;
  const entry = brandIndex[state.brand];
  const q = state.brandModelFilter.trim().toLowerCase();
  const visibleModels = entry.models.filter((m) => {
    if (q && !m.label.toLowerCase().includes(q)) return false;
    return !state.onlyAvailable || m.inStockIds.size > 0 || state.model === m.label;
  });

  hub.innerHTML = `
    <div class="brand-hub-card">
      <div class="brand-switcher">
        ${BRAND_LIST.map(
          (b) => `
          <button type="button" class="brand-switch-pill ${b.slug === state.brand ? "active" : ""}" data-switch-brand="${esc(b.slug)}">
            ${esc(b.name)}
          </button>`
        ).join("")}
      </div>

      <div class="brand-hub-head">
        <div>
          <h2 class="brand-hub-title">Аксесуари для ${esc(entry.meta.name)}</h2>
          <p class="brand-hub-sub">Оберіть вашу модель — покажемо всі сумісні чохли, скло та аксесуари</p>
        </div>
        <div class="brand-hub-actions">
          <button type="button" class="btn btn-primary" id="brand-show-all">
            Усі товари ${esc(entry.meta.name)} (${nf.format(getBrandCount(entry))})
          </button>
          <button type="button" class="btn btn-ghost" id="brand-close-hub">← Увесь каталог</button>
        </div>
      </div>

      ${
        entry.models.length > 8
          ? `<div class="brand-model-search-wrap">
              <input type="search" class="brand-model-search" id="brand-model-search" placeholder="Швидкий пошук моделі ${esc(entry.meta.name)}…" value="${esc(state.brandModelFilter)}">
            </div>`
          : ""
      }

      <div class="model-grid" id="brand-model-grid">
        ${
          visibleModels.length
            ? visibleModels
                .map(
                  (m) => `
                <button type="button" class="model-chip ${state.model === m.label ? "active" : ""}" data-model="${esc(m.label)}">
                  <span>${esc(m.label)}</span>
                  <span class="model-chip-cnt">${getModelCount(m)}</span>
                </button>`
                )
                .join("")
            : `<p style="color:var(--ink-muted);margin:8px 0">Модель не знайдено. Спробуйте інший запит.</p>`
        }
      </div>
    </div>
  `;

  $$("[data-switch-brand]", hub).forEach((btn) => {
    btn.onclick = () => openBrandPage(btn.dataset.switchBrand);
  });
  const allBtn = $("#brand-show-all", hub);
  if (allBtn) allBtn.onclick = () => selectBrandModel(state.brand, null);
  const closeBtn = $("#brand-close-hub", hub);
  if (closeBtn) closeBtn.onclick = () => clearBrandFilter(true);

  const searchInp = $("#brand-model-search", hub);
  if (searchInp) {
    searchInp.oninput = (e) => {
      state.brandModelFilter = e.target.value;
      const pos = e.target.selectionStart;
      renderBrandHub();
      const nextInp = $("#brand-model-search", hub);
      if (nextInp) {
        nextInp.focus();
        if (pos != null) nextInp.setSelectionRange(pos, pos);
      }
    };
  }

  $$("[data-model]", hub).forEach((btn) => {
    btn.onclick = () => selectBrandModel(state.brand, btn.dataset.model);
  });
}

function renderActiveModelBar() {
  const bar = $("#active-model-bar");
  if (!bar) return;
  if (!state.brand || !brandIndex[state.brand]) {
    bar.hidden = true;
    bar.innerHTML = "";
    return;
  }
  const brandName = brandIndex[state.brand].meta.name;
  const label = state.model ? `${brandName} · ${state.model}` : `Усі товари ${brandName}`;
  bar.hidden = false;
  bar.innerHTML = `
    <div class="active-model-info">
      <span class="active-model-badge">${esc(label)}</span>
      <span>Показано лише сумісні товари</span>
    </div>
    <div class="active-model-btns">
      <button type="button" class="active-model-btn" id="change-model-btn">Змінити модель</button>
      <button type="button" class="active-model-btn" id="clear-model-btn">✕ Скинути</button>
    </div>
  `;
  const chBtn = $("#change-model-btn", bar);
  if (chBtn) {
    chBtn.onclick = (e) => {
      e.stopPropagation();
      activeMegaModelBrand = state.brand;
      const ms = $("#mega-model-search");
      if (ms) ms.value = "";
      closeMegaCatalog();
      closeMobileMenu();
      closeMobileSearch();
      renderMegaModels();
      const menu = $("#mega-models");
      const btn = $("#nav-models-btn");
      if (menu && btn) {
        openMegaPanel(menu, btn);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
  }
  const clBtn = $("#clear-model-btn", bar);
  if (clBtn) clBtn.onclick = () => clearBrandFilter(false);
}

/* ---------- Subcategories with Product Images ---------- */
function subcatMatch(re) {
  return (p) => re.test(`${p.name || ""} ${p.brand || ""}`.toLowerCase());
}

const SUBCAT_HERO_IMAGES = {
  "cases:phone": "https://kmt5.com.ua/images/cHJvZHVjdHMvNzAvMzUv0KYtMDAwMDgyMDkxXzMuanBnOjQwMDo0MDA=.jpg",
  "cases:tablet": "https://kmt5.com.ua/images/cHJvZHVjdHMvMTgvMmQv0KYtMDAwMDc5ODQ2XzIuanBnOjQwMDo0MDA=.jpg",
  "cases:macbook": "https://s3.uax.in.ua/cdn/resize:1260:1260/public/products/110881/110881.jpg",
  "cases:airpods": "https://kmt5.com.ua/images/cHJvZHVjdHMvYzMvM2Qv0KYtMDAwMDgwNjYzXzMuanBnOjQwMDo0MDA=.jpg",
  "glass:phone": "https://s3.uax.in.ua/cdn/resize:1260:1260/public/products/009564/009564.jpg?v=1796643278",
  "audio:headphones": "https://kmt5.com.ua/images/cHJvZHVjdHMvMWYvODgv0KYtMDAwMDcyNzU3XzIuanBnOjQwMDo0MDA=.jpg",
  "lamps:lamps": "https://cdn.mma.ua/storage/115837/conversions/a579416d-146d-11f0-80c4-9457a5668888-big.jpg",
  "periphery:keyboards": "https://kmt5.com.ua/images/cHJvZHVjdHMvMTQvYzQv0KYtMDAwMDgyNjk5XzEuanBnOjQwMDo0MDA=.jpg",
  "charging:powerbank": "https://s3.uax.in.ua/cdn/resize:1260:1260/public/products/011138/011138.jpg?v=1796737244",
  "charging:wireless": "https://s3.uax.in.ua/cdn/resize:1260:1260/public/products/010120/010120.jpg",
};

const SUBCATEGORIES = {
  glass: [
    {
      id: "phone",
      title: "Телефон",
      cats: ["glass"],
      match: (p) => {
        const t = `${p.name || ""} ${p.brand || ""}`.toLowerCase();
        if (/камер|camera|лінз|lens|об['’]?єктив|apple\s?watch|iwatch|watch\s?(se|ultra|fe|active|\d)|amazfit|haylou|fit\s*3|smart\s?band|mi\s?band|band\s*\d|годинник|часов|ipad|планшет|galaxy\s?tab|matepad|legion\s?tab|yoga\s?tab|idea\s?tab|megapad|macbook|ноутбук|laptop/.test(t)) return false;
        return /iphone|samsung|xiaomi|redmi|poco|realme|oppo|vivo|honor|huawei|pixel|oneplus|motorola|moto\b|nokia|infinix|tecno|zte|nubia|meizu|nothing|смартфон|телефон/.test(t);
      },
    },
    {
      id: "tablet",
      title: "Для планшетів",
      cats: ["glass"],
      match: (p) => {
        const t = `${p.name || ""} ${p.brand || ""}`.toLowerCase();
        if (/камер|camera|лінз|lens|об['’]?єктив/.test(t)) return false;
        return /ipad|планшет|tab\s|galaxy tab|matepad|megapad|oneplus pad|realme pad/.test(t);
      },
    },
    {
      id: "laptop",
      title: "Для ноутбуків",
      cats: ["glass"],
      match: (p) => {
        const t = `${p.name || ""} ${p.brand || ""}`.toLowerCase();
        if (/камер|camera|лінз|lens|об['’]?єктив/.test(t)) return false;
        return /macbook|ноутбук|laptop|asus|lenovo|hp|dell/.test(t);
      },
    },
    { id: "camera", title: "Для камери", cats: ["glass", "camera_protection"], match: subcatMatch(/камер|camera|лінз|lens|об['’]?єктив/) },
    {
      id: "watch",
      title: "Для смарт-годинників",
      cats: ["glass"],
      match: subcatMatch(/apple watch|watch|iwatch|amazfit|haylou|fit\s*3|smart\s?band|mi\s?band|band\s*\d|годинник|часов/),
    },
  ],
  cases: [
    { id: "phone", title: "Телефон", match: (p) => !/ipad|планшет|macbook|ноутбук|airpods|навушник|tab\s/i.test(p.name || "") },
    { id: "tablet", title: "Для планшетів", match: subcatMatch(/ipad|планшет|tab\s|galaxy tab|matepad/) },
    { id: "macbook", title: "Для MacBook", match: subcatMatch(/macbook|макбук|ноутбук/) },
    { id: "airpods", title: "Для AirPods", match: subcatMatch(/airpods|аірподс|навушник|earbuds|buds/) },
  ],
  smartwatch: [
    { id: "apple_watch", title: "Apple Watch", match: subcatMatch(/apple watch|iwatch|watch\s?(se|ultra|\d)/) },
    { id: "mi_band", title: "Mi Band", match: subcatMatch(/mi\s?band|smart\s?band|redmi\s?band|мі бенд/) },
    { id: "universal", title: "Універсальні", match: subcatMatch(/ремінец|ремешок|strap|браслет|20\s?mm|22\s?mm|20мм|22мм|універсальн/) },
    { id: "smartwatch", title: "SmartWatch", match: subcatMatch(/смарт[\s-]?годинник|smart\s?watch|умные часы|hoco\s?y|borofone\s?b/) },
  ],
  periphery: [
    { id: "keyboards", title: "Клавіатури", match: subcatMatch(/клавіатур|клавиатур|keyboard/) },
    { id: "mice", title: "Мишки", match: subcatMatch(/мишк|миша|мыш|mouse/) },
    { id: "stands", title: "Настільні тримачі", cats: ["periphery", "holders"], match: subcatMatch(/підставк|подставк|тримач|держатель|stand|holder|настільн|настольн/) },
    { id: "stylus", title: "Стілуси", cats: ["periphery", "stylus"], match: subcatMatch(/стилус|стілус|stylus|pencil|ручк/) },
  ],
  cables: [
    { id: "cables", title: "Кабелі", match: subcatMatch(/кабел|cable|шнур|usb|type-c|lightning|micro/) },
    { id: "adapters", title: "Перехідники", match: subcatMatch(/перехідник|переходник|адаптер|adapter|otg|aux|розгалужувач/) },
    { id: "hub", title: "HUB", match: subcatMatch(/\bhub\b|хаб|докін|док-станц|dock|концентратор/) },
  ],
  bags: [
    { id: "crossbody", title: "Бананки/Крос-боді", match: subcatMatch(/бананк|крос|cross|waist|поясн|слінг|sling|через плеч/) },
    { id: "laptop", title: "Для ноутбуків", match: subcatMatch(/ноутбук|macbook|laptop|13"|14"|15"|16"/) },
    { id: "backpacks", title: "Рюкзаки", match: subcatMatch(/рюкзак|backpack/) },
    { id: "sleeves", title: "Конверти", match: subcatMatch(/конверт|sleeve|папк|кейс/) },
  ],
  lamps: [
    { id: "lamps", title: "Лампи", match: subcatMatch(/ламп|lamp|настільн/) },
    { id: "nightlights", title: "Нічники", match: subcatMatch(/нічник|ночник|night|силіконов/) },
    { id: "videolight", title: "Відеосвітло", match: subcatMatch(/відеосвітл|видеосвет|кільц|кольцев|ring|rgb|студійн/) },
    { id: "flashlights", title: "Ліхтарики", match: subcatMatch(/ліхтар|фонар|flashlight|кемпінг|аварійн/) },
  ],
  charging: [
    { id: "wall", title: "МЗП", match: subcatMatch(/мзп|мережев|сетев|блок живлен|адаптер|gan|pd\s?\d|wall/) },
    { id: "wireless", title: "БЗП", match: subcatMatch(/бзп|безпровідн|беспроводн|wireless|magsafe|qi|3\s?in\s?1|3в1/) },
    { id: "powerbank", title: "Power Bank", cats: ["charging", "power"], match: subcatMatch(/power\s?bank|повербанк|павербанк|уmb|умб|акумулятор/) },
    { id: "stations", title: "Інвертори/Зарядні станції", cats: ["charging", "power"], match: subcatMatch(/інвертор|инвертор|станці|станци|station|генератор|ups|дбж/) },
  ],
  car: [
    { id: "azp", title: "АЗП", match: subcatMatch(/азп|зарядн|автозаряд|car charger|прикурювач/) },
    { id: "fm", title: "FM Модулятори", match: subcatMatch(/fm|модулятор|трансмітер|transmitter/) },
    { id: "holders", title: "Автомобільні тримачі", cats: ["car", "holders"], match: subcatMatch(/тримач|держатель|holder|кріплен|креплен/) },
  ],
  other: [
    { id: "trending", title: "Трендові товари", match: subcatMatch(/іграшк|брелок|фігурк|тренд|масаж|подарун/) },
    { id: "cleaning", title: "Набір для чищення", match: subcatMatch(/чищен|чистк|очист|серветк|салфетк|щітк|щетк|clean/) },
    { id: "fan", title: "Акумуляторний вентилятор", match: subcatMatch(/вентилятор|fan|охолодж|зволож|увлажн/) },
    { id: "extra", title: "Додаткові аксесуари", match: () => true },
  ],
  audio: [
    { id: "headphones", title: "Навушники", match: subcatMatch(/навушник|наушник|airpods|earbuds|headphone|гарнітур|tws|buds/) },
    { id: "speakers", title: "Колонки", match: subcatMatch(/колонк|speaker|акустик|саундбар/) },
    { id: "mics", title: "Мікрофони", match: subcatMatch(/мікрофон|микрофон|петлич|lavalier|mic/) },
    { id: "cameras", title: "Камери", cats: ["audio", "cameras"], match: subcatMatch(/камер|веб|webcam|відеоспостер|camera/) },
    { id: "photo", title: "Аксесуари для фото та відео", cats: ["audio", "photo"], match: subcatMatch(/штатив|монопод|селфі|селфи|трипод|tripod|стабіліз|фото|відео/) },
  ],
};

function getActiveSubcategoryObj() {
  if (!state.subcategory || !SUBCATEGORIES[state.category]) return null;
  return SUBCATEGORIES[state.category].find((s) => s.id === state.subcategory) || null;
}

function renderSubcategories() {
  const nav = $("#subcat-nav");
  const bar = $("#subcat-bar");
  if (!nav || !bar) return;

  if (state.model) {
    nav.hidden = true;
    bar.innerHTML = "";
    return;
  }

  const defs = SUBCATEGORIES[state.category];
  if (!defs || !defs.length) {
    nav.hidden = true;
    bar.innerHTML = "";
    return;
  }

  const activeBrandIds = getActiveBrandProductIds();
  const basePool = state.allProducts.filter((p) => {
    if (state.onlyAvailable && !isInStock(p)) return false;
    if (activeBrandIds && !activeBrandIds.has(p.id)) return false;
    return true;
  });

  const cards = defs.map((sub) => {
    const allowedCats = sub.cats || [state.category];
    const matched = basePool.filter((p) => allowedCats.includes(p.category_slug) && sub.match(p));
    let best = null;
    for (const p of matched) {
      if (!Array.isArray(p.images) || !p.images[0]) continue;
      if (!best || (p._pop ?? 0) > (best._pop ?? 0)) best = p;
    }
    const fallbackImg = (Array.isArray(best?.images) && best.images[0]) || "";
    const heroUrl = !state.brand ? (SUBCAT_HERO_IMAGES[`${state.category}:${sub.id}`] || "") : "";
    return {
      ...sub,
      count: matched.length,
      image: heroUrl || fallbackImg,
      fallbackImg: heroUrl && fallbackImg && heroUrl !== fallbackImg ? fallbackImg : "",
    };
  }).filter((c) => c.count > 0);

  if (cards.length <= 1) {
    nav.hidden = true;
    bar.innerHTML = "";
    return;
  }

  nav.hidden = false;
  bar.innerHTML = cards
    .map(
      (c) => `
      <button type="button" class="subcat-card ${state.subcategory === c.id ? "active" : ""}" data-subcat="${esc(c.id)}">
        <span class="subcat-img-wrap">
          ${c.image ? imgTag(c.image, `alt="${esc(c.title)}" loading="lazy"${c.fallbackImg ? ` data-fb="${esc(c.fallbackImg)}" onerror="if(this.dataset.fb){const u=this.dataset.fb;this.dataset.fb='';this.src=u;}"` : ""}`) : '<span class="subcat-img-placeholder">○</span>'}
        </span>
        <span class="subcat-title">${esc(c.title)}</span>
        <span class="subcat-cnt">${c.count}</span>
      </button>`
    )
    .join("");
  requestAnimationFrame(() => syncTrackArrows("#subcat-bar", "#subcat-prev", "#subcat-next"));
}

/* ---------- Header Mega Catalog ---------- */
const MEGA_CAT_ICONS = {
  cases: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M10 6h2"/></svg>',
  glass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="m9 15 6-6"/></svg>',
  camera_protection: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="6" width="16" height="12" rx="3"/><circle cx="12" cy="12" r="3"/></svg>',
  magsafe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="7"/><path d="M12 19v3"/></svg>',
  charging: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 10-12h-7z"/></svg>',
  power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M10 7h4M10 15h4"/></svg>',
  cables: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 4v5a5 5 0 0 0 10 0V4"/><path d="M12 14v6"/></svg>',
  audio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>',
  car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14v-5l-2-5H7l-2 5z"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/></svg>',
  holders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="14" rx="2"/><path d="M12 16v5M8 21h8"/></svg>',
  smartwatch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9 2h6M9 22h6"/></svg>',
  lamps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V18h6v-1.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/></svg>',
  photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3"/><path d="M8 7l1.5-2h5L16 7"/></svg>',
  projectors: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="8" width="20" height="10" rx="2"/><circle cx="15" cy="13" r="3"/></svg>',
  cameras: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></svg>',
  furniture: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 12V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6"/><path d="M4 12h16v4H4zM6 16v4M18 16v4"/></svg>',
  transport: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="6" cy="16" r="3"/><circle cx="18" cy="16" r="3"/><path d="M6 16l4-7h4l4 7M10 9l-1-3"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  stylus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  trackers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/></svg>',
  gaming: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="11" rx="5"/><path d="M6 12.5h4M8 10.5v4M15.5 11.5h.01M18 13.5h.01"/></svg>',
  bags: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  memory: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 7h6v5H9z"/></svg>',
  periphery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  other: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg>',
};

function closeMegaPanel(menu, btn, { immediate = false } = {}) {
  if (!menu || !btn) return;
  menu._open = false;
  menu.classList.remove("is-visible");
  btn.classList.remove("is-open");
  btn.setAttribute("aria-expanded", "false");
  clearTimeout(menu._closeTimer);
  if (immediate) {
    menu.hidden = true;
    return;
  }
  menu._closeTimer = setTimeout(() => {
    if (!menu._open) menu.hidden = true;
  }, 270);
}

function openMegaPanel(menu, btn) {
  if (!menu || !btn) return;
  closeMobileMenu();
  closeMobileSearch();
  clearTimeout(menu._closeTimer);
  menu._open = true;
  menu.hidden = false;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (menu._open) menu.classList.add("is-visible");
    });
  });
  btn.classList.add("is-open");
  btn.setAttribute("aria-expanded", "true");
}

function closeMegaCatalog(opts) {
  closeMegaPanel($("#mega-catalog"), $("#nav-catalog-btn"), opts);
}

function toggleMegaCatalog() {
  const menu = $("#mega-catalog");
  const btn = $("#nav-catalog-btn");
  if (!menu || !btn) return;
  if (menu._open) {
    closeMegaPanel(menu, btn);
  } else {
    closeMegaModels();
    openMegaPanel(menu, btn);
  }
}

function renderMegaCatalog() {
  const catsGrid = $("#mega-cats-grid");
  if (!catsGrid) return;

  // Always compute global counts across the full catalog (ignoring active model/brand/search filters)
  const globalCounts = {};
  for (const p of state.allProducts) {
    if (state.onlyAvailable && !isInStock(p)) continue;
    globalCounts[p.category_slug] = (globalCounts[p.category_slug] || 0) + 1;
  }

  const items = MAIN_11_CATEGORIES.map((c) => {
    const cnt = c.slugs.reduce((sum, s) => sum + (globalCounts[s] || 0), 0);
    return { slug: c.id, title: c.title, count: cnt };
  }).filter((c) => c.count > 0);

  catsGrid.innerHTML = items
    .map(
      (c) => `
      <button type="button" class="mega-cat-item ${state.category === c.slug ? "active" : ""}" data-mega-cat="${esc(c.slug)}">
        <span class="mega-cat-ico" aria-hidden="true">${MEGA_CAT_ICONS[c.slug] || MEGA_CAT_ICONS.other}</span>
        <span class="mega-cat-title">${esc(c.title)}</span>
        <span class="mega-cat-cnt">${c.count}</span>
      </button>`
    )
    .join("");
}

let activeMegaModelBrand = null;

function closeMegaModels(opts) {
  closeMegaPanel($("#mega-models"), $("#nav-models-btn"), opts);
}

function toggleMegaModels() {
  const menu = $("#mega-models");
  const btn = $("#nav-models-btn");
  if (!menu || !btn) return;
  if (menu._open) {
    closeMegaPanel(menu, btn);
  } else {
    closeMegaCatalog();
    renderMegaModels();
    openMegaPanel(menu, btn);
  }
}

function renderMegaModels() {
  const brandsEl = $("#mega-models-brands");
  const listEl = $("#mega-models-list");
  if (!brandsEl || !listEl) return;

  const slugs = Object.keys(brandIndex || {}).filter((slug) =>
    brandIndex[slug]?.models?.some((m) => getModelCount(m) > 0)
  );
  if (!slugs.length) {
    brandsEl.innerHTML = "";
    listEl.innerHTML = '<div class="mega-model-item">Немає доступних моделей</div>';
    return;
  }

  if (!activeMegaModelBrand || !slugs.includes(activeMegaModelBrand)) {
    activeMegaModelBrand = slugs[0];
  }

  brandsEl.innerHTML = slugs
    .map((slug) => {
      const meta = brandIndex[slug].meta;
      const isAct = slug === activeMegaModelBrand;
      return `<button type="button" class="mega-model-brand-btn ${isAct ? "active" : ""}" data-model-brand="${esc(slug)}">${esc(meta.name)}</button>`;
    })
    .join("");

  const q = ($("#mega-model-search")?.value || "").trim().toLowerCase();
  const models = (brandIndex[activeMegaModelBrand]?.models || []).filter(
    (m) => getModelCount(m) > 0 && (!q || m.label.toLowerCase().includes(q))
  );
  listEl.innerHTML = models.length
    ? models
        .map(
          (m) => `<button type="button" class="mega-model-item" data-pick-brand="${esc(activeMegaModelBrand)}" data-pick-model="${esc(m.label)}">${esc(m.label)} <span style="opacity:0.5;font-size:11.5px;margin-left:4px">${getModelCount(m)}</span></button>`
        )
        .join("")
    : '<div class="mega-model-item" style="opacity:0.6;pointer-events:none">Нічого не знайдено</div>';
}

const MAIN_11_CATEGORIES = [
  { id: "cases", title: "Чохли", slugs: ["cases"] },
  { id: "glass", title: "Захисне скло / Плівки", slugs: ["glass", "camera_protection"] },
  { id: "cables", title: "Кабелі / Перехідники", slugs: ["cables"] },
  { id: "charging", title: "Зарядні пристрої", slugs: ["charging", "power"] },
  { id: "car", title: "Все для автомобілів", slugs: ["car"] },
  { id: "audio", title: "Аудіо/Відео", slugs: ["audio", "photo", "cameras"] },
  { id: "smartwatch", title: "Ремінці/Годинники", slugs: ["smartwatch"] },
  { id: "periphery", title: "Комп'ютери/Планшети", slugs: ["periphery", "stylus", "memory"] },
  { id: "bags", title: "Сумки/Рюкзаки", slugs: ["bags"] },
  { id: "lamps", title: "Освітлення", slugs: ["lamps"] },
  { id: "other", title: "Інше", slugs: ["other", "home", "holders", "gaming", "trackers", "projectors", "transport", "furniture", "magsafe"] },
];

function setView(view) {
  const hero = $(".hero");
  const homeCats = $("#home-categories");
  const brandHub = $("#brand-hub");
  const catalog = $("#catalog");
  const benefits = $("#benefits");
  const contacts = $("#contacts");
  const footer = $("#footer");

  if (hero) hero.hidden = view !== "home";
  if (homeCats) homeCats.hidden = true;
  if (brandHub && view !== "catalog") brandHub.hidden = true;
  if (catalog) catalog.hidden = view !== "catalog";
  if (benefits) benefits.hidden = view !== "benefits";
  if (contacts) contacts.hidden = view !== "contacts";
  if (footer) footer.hidden = view === "home";
  document.body.classList.toggle("is-home-locked", view === "home");

  $$(".nav-link-btn[data-nav-view]").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.navView === view);
  });

  if (view === "home") {
    state.category = "all";
    state.categoryGrouped = false;
    state.subcategory = null;
    state.manufacturer = "all";
    state.brand = null;
    state.model = null;
    state.brandModelFilter = "";
    state.search = "";
    const sInput = $("#search-input");
    if (sInput) sInput.value = "";
    const msInput = $("#mobile-search-input");
    if (msInput) msInput.value = "";
    renderActiveModelBar();
    applyFilters(true);
  }

  if (view === "catalog") {
    syncCatalogTitle();
    requestAnimationFrame(syncAllTrackArrows);
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderHomeCategories() {
  const grid = $("#home-cat-grid");
  if (!grid) return;

  const pool = state.allProducts.filter((p) => !state.onlyAvailable || isInStock(p));
  const cards = MAIN_11_CATEGORIES.map((c) => {
    const matched = pool.filter((p) => c.slugs.includes(p.category_slug));
    const sample = matched.find((p) => Array.isArray(p.images) && p.images[0]) || matched[0];
    return {
      ...c,
      count: matched.length,
      image: (Array.isArray(sample?.images) && sample.images[0]) || "",
    };
  }).filter((c) => c.count > 0);

  grid.innerHTML = cards
    .map(
      (c) => `
      <button type="button" class="home-cat-card" data-home-cat="${esc(c.id)}">
        <div class="home-cat-img">
          ${c.image ? imgTag(c.image, `alt="${esc(c.title)}" loading="lazy"`) : '<span class="subcat-img-placeholder">○</span>'}
        </div>
        <div class="home-cat-name">${esc(c.title)}</div>
        <div class="home-cat-meta">
          <span>${nf.format(c.count)} товарів</span>
          <span>→</span>
        </div>
      </button>`
    )
    .join("");
}

function bindMegaCatalogEvents() {
  const btn = $("#nav-catalog-btn");
  const menu = $("#mega-catalog");
  const header = $("#header");
  if (!btn || !menu || !header) return;

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeMegaModels();
    toggleMegaCatalog();
  });

  $("#nav-models-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleMegaModels();
  });

  const mobMenuBtn = $("#mobile-menu-btn");
  const mobDrawer = $("#mobile-menu-drawer");
  if (mobMenuBtn && mobDrawer) {
    mobMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const mm = $("#mega-models");
      const megaOpen = Boolean((menu && (!menu.hidden || menu._open)) || (mm && (!mm.hidden || mm._open)));
      const willOpen = mobDrawer.hidden || megaOpen;
      if (willOpen) {
        closeMegaCatalog({ immediate: true });
        closeMegaModels({ immediate: true });
        closeMobileSearch();
      }
      mobDrawer.hidden = !willOpen;
      mobMenuBtn.setAttribute("aria-expanded", String(!mobDrawer.hidden));
    });
    mobDrawer.addEventListener("click", (e) => {
      const item = e.target.closest("[data-mob-action]");
      if (!item) return;
      mobDrawer.hidden = true;
      mobMenuBtn.setAttribute("aria-expanded", "false");
      const act = item.dataset.mobAction;
      if (act === "catalog") {
        closeMegaModels();
        toggleMegaCatalog();
      } else if (act === "models") {
        toggleMegaModels();
      } else if (act === "benefits" || act === "contacts") {
        closeHeaderMenus();
        setView(act);
      }
    });
    const closeMobOnOutside = (e) => {
      if (!mobDrawer.hidden && !mobDrawer.contains(e.target) && !mobMenuBtn.contains(e.target)) {
        mobDrawer.hidden = true;
        mobMenuBtn.setAttribute("aria-expanded", "false");
      }
    };
    document.addEventListener("click", closeMobOnOutside);
    document.addEventListener("touchstart", closeMobOnOutside, { passive: true });
  }

  $("#mega-model-search")?.addEventListener("input", () => renderMegaModels());

  const hsWrap = $("#header-search");
  const hsToggle = $("#header-search-toggle");
  const hsInput = $("#search-input");
  if (hsWrap && hsToggle && hsInput) {
    hsToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !hsWrap.classList.contains("is-expanded");
      if (willOpen) closeHeaderMenus();
      hsWrap.classList.toggle("is-expanded", willOpen);
      if (willOpen) {
        setTimeout(() => hsInput.focus(), 60);
      }
    });
    hsInput.addEventListener("blur", (e) => {
      if (e.relatedTarget === hsToggle) return;
      if (!hsInput.value.trim()) {
        hsWrap.classList.remove("is-expanded");
      }
    });
  }

  $("#mega-models")?.addEventListener("mouseover", (e) => {
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches) return;
    const bBtn = e.target.closest("[data-model-brand]");
    if (!bBtn) return;
    const slug = bBtn.dataset.modelBrand;
    if (slug && slug !== activeMegaModelBrand) {
      activeMegaModelBrand = slug;
      const ms = $("#mega-model-search");
      if (ms) ms.value = "";
      renderMegaModels();
    }
  });

  $("#mega-models")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const bBtn = e.target.closest("[data-model-brand]");
    if (bBtn) {
      if (bBtn.dataset.modelBrand !== activeMegaModelBrand) {
        activeMegaModelBrand = bBtn.dataset.modelBrand;
        const ms = $("#mega-model-search");
        if (ms) ms.value = "";
        renderMegaModels();
      }
      return;
    }
    const mBtn = e.target.closest("[data-pick-model]");
    if (mBtn) {
      const ms = $("#mega-model-search");
      if (ms) ms.value = "";
      closeMegaModels({ immediate: true });
      selectBrandModel(mBtn.dataset.pickBrand, mBtn.dataset.pickModel);
      setView("catalog");
    }
  });

  $$("[data-open-models]").forEach((pill) => {
    pill.addEventListener("click", (e) => {
      e.stopPropagation();
      activeMegaModelBrand = pill.dataset.openModels;
      const ms = $("#mega-model-search");
      if (ms) ms.value = "";
      closeMegaCatalog();
      renderMegaModels();
      const menu = $("#mega-models");
      const btn = $("#nav-models-btn");
      if (menu && btn) {
        openMegaPanel(menu, btn);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  $$(".nav-link-btn[data-nav-view]").forEach((navBtn) => {
    navBtn.addEventListener("click", () => {
      closeHeaderMenus();
      setView(navBtn.dataset.navView);
    });
  });

  menu.addEventListener("click", (e) => {
    const catBtn = e.target.closest("[data-mega-cat]");
    if (catBtn) {
      state.category = catBtn.dataset.megaCat;
      state.categoryGrouped = true;
      state.subcategory = null;
      state.manufacturer = "all";
      state.brand = null;
      state.model = null;
      state.search = "";
      const sInput = $("#search-input");
      if (sInput) sInput.value = "";
      const msInput = $("#mobile-search-input");
      if (msInput) msInput.value = "";
      renderActiveModelBar();
      closeMegaCatalog({ immediate: true });
      applyFilters(true);
      setView("catalog");
      return;
    }
    const brandBtn = e.target.closest("[data-mega-brand]");
    if (brandBtn) {
      const bName = brandBtn.dataset.megaBrand;
      state.search = bName;
      state.category = "all";
      state.categoryGrouped = false;
      state.subcategory = null;
      state.manufacturer = "all";
      state.brand = null;
      state.model = null;
      renderActiveModelBar();
      const sInput = $("#search-input");
      if (sInput) sInput.value = bName;
      const msInput = $("#mobile-search-input");
      if (msInput) msInput.value = bName;
      closeMegaCatalog({ immediate: true });
      applyFilters(true);
      setView("catalog");
    }
  });

  $("#home-cat-grid")?.addEventListener("click", (e) => {
    const card = e.target.closest("[data-home-cat]");
    if (!card) return;
    state.category = card.dataset.homeCat;
    state.categoryGrouped = true;
    state.subcategory = null;
    state.manufacturer = "all";
    applyFilters(true);
    setView("catalog");
  });

  $("#home-open-all-catalog")?.addEventListener("click", () => {
    state.category = "all";
    state.categoryGrouped = false;
    state.subcategory = null;
    state.manufacturer = "all";
    applyFilters(true);
    setView("catalog");
  });

  $("#home-hits-all-btn")?.addEventListener("click", () => {
    state.category = "all";
    state.categoryGrouped = false;
    state.subcategory = null;
    state.manufacturer = "all";
    applyFilters(true);
    setView("catalog");
  });

  $("#hero-go-catalog")?.addEventListener("click", () => {
    state.category = "all";
    state.categoryGrouped = false;
    state.subcategory = null;
    state.manufacturer = "all";
    applyFilters(true);
    setView("catalog");
  });

  $("#hero-pick-model")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleMegaModels();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  $("#hero-quick-models")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-qbrand][data-qmodel]");
    if (!btn) return;
    const bSlug = btn.dataset.qbrand;
    const mName = btn.dataset.qmodel;
    selectBrandModel(bSlug, mName);
    setView("catalog");
  });

  $("#home-hits-tabs")?.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-hits-cat]");
    if (!tab) return;
    $$(".hits-tab", $("#home-hits-tabs")).forEach((b) => b.classList.toggle("active", b === tab));
    renderHomeHits(tab.dataset.hitsCat || "all");
  });

  $("#home-hits-grid")?.addEventListener("click", (e) => {
    const addBtn = e.target.closest("[data-add]");
    if (addBtn) {
      e.stopPropagation();
      addToCart(addBtn.dataset.add, 1);
      return;
    }
    const card = e.target.closest(".product-card[data-id]");
    if (card) openProductModal(card.dataset.id);
  });

  $("#catalog-back-home")?.addEventListener("click", () => {
    setView("home");
  });

  $("#logo-home")?.addEventListener("click", (e) => {
    e.preventDefault();
    closeHeaderMenus();
    setView("home");
  });

  $("#mega-brands-prev")?.addEventListener("click", () => {
    $("#mega-brands-list")?.scrollBy({ left: -260, behavior: "smooth" });
  });
  $("#mega-brands-next")?.addEventListener("click", () => {
    $("#mega-brands-list")?.scrollBy({ left: 260, behavior: "smooth" });
  });

  const navModelsBtn = $("#nav-models-btn");
  const closeMegaOnOutside = (e) => {
    if (
      !menu.hidden &&
      !menu.contains(e.target) &&
      !btn.contains(e.target) &&
      !mobMenuBtn?.contains(e.target) &&
      !mobDrawer?.contains(e.target)
    ) {
      closeMegaCatalog();
    }
    const mm = $("#mega-models");
    if (
      mm &&
      !mm.hidden &&
      !mm.contains(e.target) &&
      !navModelsBtn?.contains(e.target) &&
      !mobMenuBtn?.contains(e.target) &&
      !mobDrawer?.contains(e.target)
    ) {
      closeMegaModels();
    }
  };
  document.addEventListener("click", closeMegaOnOutside);
  document.addEventListener("touchstart", closeMegaOnOutside, { passive: true });
}

/* ---------- 3-Column Studio Hero ---------- */
let studioSlides = [];
let studioIdx = 0;

function updateStudioSlide(idx) {
  if (!studioSlides.length) return;
  studioIdx = (idx + studioSlides.length) % studioSlides.length;
  const p = studioSlides[studioIdx];
  const nextP = studioSlides[(studioIdx + 1) % studioSlides.length];

  const img = $("#studio-img");
  const title = $("#studio-title");
  const desc = $("#studio-desc");
  const caption = $("#studio-caption");
  const price = $("#studio-price");
  const brand = $("#studio-brand");
  const nextBtn = $("#studio-next-thumb");
  const nextImg = $("#studio-next-img");

  if (img) {
    img.style.opacity = "0";
    setTimeout(() => {
      img.src = p.images[0];
      img.alt = p.name || "";
      img.hidden = false;
      img.style.opacity = "1";
    }, 120);
  }
  if (caption) caption.textContent = `${p.brand || catTitle(p.category_slug)} · MONOLITH`;
  if (price) price.textContent = formatPrice(p.price);
  if (brand) brand.textContent = availMeta(p.availability).label;

  const dotsEl = $("#studio-dots");
  if (dotsEl) {
    dotsEl.innerHTML = studioSlides
      .map((_, i) => `<button type="button" class="studio-dot ${i === studioIdx ? "active" : ""}" data-studio-dot="${i}" aria-label="Слайд ${i + 1}"></button>`)
      .join("");
  }
}

let heroSliderIdx = 0;
let heroSliderTimer = null;
let heroSliderCount = 0;

function goHeroSlide(idx) {
  if (!heroSliderCount) return;
  heroSliderIdx = (idx + heroSliderCount) % heroSliderCount;
  $$(".hero-slide", $("#hero-slides")).forEach((el, i) => {
    el.classList.toggle("is-active", i === heroSliderIdx);
    el.setAttribute("aria-hidden", String(i !== heroSliderIdx));
  });
  $$(".hero-slider-dot", $("#hero-slider-dots")).forEach((dot, i) => {
    dot.classList.toggle("is-active", i === heroSliderIdx);
    dot.setAttribute("aria-selected", String(i === heroSliderIdx));
  });
}

function resetHeroSliderTimer() {
  clearInterval(heroSliderTimer);
  heroSliderTimer = setInterval(() => {
    if (!document.hidden && document.body.classList.contains("is-home-locked")) {
      goHeroSlide(heroSliderIdx + 1);
    }
  }, 5500);
}

function renderHomeHits(catKey = "all") {
  const hitsGrid = $("#home-hits-grid");
  if (!hitsGrid) return;
  const pool = state.allProducts.filter(
    (p) => isInStock(p) && p.price >= 180 && Array.isArray(p.images) && p.images[0]
  );
  const used = new Set();
  const pickOne = (pred) => {
    const found = pool.find((p) => !used.has(p.id) && pred(p));
    if (found) used.add(found.id);
    return found || null;
  };

  let items = [];
  if (catKey === "all") {
    const specs = [
      (p) => p.category_slug === "cases" && /benks|kevlar|armor/i.test(p.name) && /iphone 17|iphone 16/i.test(p.name),
      (p) => p.category_slug === "cases" && /s25 ultra|s24 ultra/i.test(p.name) && /magsafe/i.test(p.name),
      (p) => p.category_slug === "glass" && /benks|blueo|nillkin|mocolo/i.test(p.name) && /iphone 17|iphone 16/i.test(p.name),
      (p) => p.category_slug === "power" && /baseus|acefast|hoco|wiwu/i.test(p.name) && p.price >= 700,
      (p) => p.category_slug === "charging" && /gan|pd|magsafe|3in1/i.test(p.name) && p.price >= 500,
      (p) => p.category_slug === "audio" && /airpods|baseus|acefast|hoco/i.test(p.name) && p.price >= 500,
      (p) => p.category_slug === "smartwatch" && /apple watch/i.test(p.name) && p.price >= 300,
      (p) => p.category_slug === "car" && /baseus|acefast|mcdodo/i.test(p.name) && p.price >= 350,
    ];
    for (const s of specs) {
      const hit = pickOne(s) || pickOne((p) => p.price >= 350);
      if (hit) items.push(hit);
    }
  } else {
    const allowed = catKey === "charging" ? ["charging", "power"] : catKey === "glass" ? ["glass", "camera_protection"] : [catKey];
    const filtered = pool
      .filter((p) => allowed.includes(p.category_slug))
      .sort((a, b) => {
        const scoreA = (a.images.length >= 2 ? 2 : 0) + (/benks|baseus|acefast|mcdodo|wiwu|nillkin|blueo|magsafe|gan/i.test(a.name) ? 3 : 0);
        const scoreB = (b.images.length >= 2 ? 2 : 0) + (/benks|baseus|acefast|mcdodo|wiwu|nillkin|blueo|magsafe|gan/i.test(b.name) ? 3 : 0);
        return scoreB - scoreA || b.price - a.price;
      });
    // Дедуплікуємо по family_key, щоб не було 4 однакових чохла різних кольорів
    const seenFam = new Set();
    for (const p of filtered) {
      const fk = p.family_key || p.id;
      if (seenFam.has(fk)) continue;
      seenFam.add(fk);
      items.push(p);
      if (items.length >= 8) break;
    }
  }

  hitsGrid.innerHTML = items
    .map((p) => {
      const av = availMeta(p.availability);
      const img = p.images?.[0] || "";
      return `
      <article class="product-card" data-id="${esc(p.id)}">
        <div class="card-media">
          ${img ? imgTag(img, `alt="${esc(p.name)}" loading="lazy"`) : '<span class="card-fallback">◻</span>'}
        </div>
        <div class="card-body">
          <div class="card-meta">
            <span class="card-brand">${esc(p.brand || catTitle(p.category_slug, p.category))}</span>
            <span class="card-avail"><i style="background:${av.color}"></i>${av.label}</span>
          </div>
          <h3 class="card-title">${esc(p.name)}</h3>
          <div class="card-foot">
            <span class="card-price">${formatPrice(p.price)}</span>
            <button type="button" class="card-add" data-add="${esc(p.id)}" aria-label="Додати в кошик">+</button>
          </div>
        </div>
      </article>`;
    })
    .join("");
}

function renderHomeShowcase() {
  // Чистий мінімалістичний головний екран не потребує завантаження карток
}

function initStudioHero() {
  // 1) Кінематографічна 3D-левітація + пружинна інерція (lerp) для композиції з iPhone та MONOLITH
  const heroEl = $("#studio-hero");
  const artEl = $("#studio-hero-art");
  const artImg = $(".studio-art-img", artEl || document);
  const wmEl = $(".studio-minimal-stage .studio-watermark");
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (heroEl && artEl && artImg && !prefersReduced) {
    let targetX = 0, targetY = 0;
    let curX = 0, curY = 0;
    let wmX = 0, wmY = 0;
    let t0 = performance.now();

    if (window.matchMedia?.("(pointer: fine)")?.matches) {
      heroEl.addEventListener("mousemove", (e) => {
        const rect = heroEl.getBoundingClientRect();
        targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      });
      heroEl.addEventListener("mouseleave", () => {
        targetX = 0;
        targetY = 0;
      });
    }

    const animateHeroMotion = (now) => {
      if (!document.hidden && document.body.classList.contains("is-home-locked")) {
        const dt = (now - t0) / 1000;
        // Плавне згасання інерції (відчуття ваги та шовковистості)
        curX += (targetX - curX) * 0.055;
        curY += (targetY - curY) * 0.055;
        wmX += (-targetX * 10 - wmX) * 0.04;
        wmY += (-targetY * 6 - wmY) * 0.04;

        // Безшовна 3D-левітація у невагомості (фігура Ліссажу)
        const floatY = Math.sin(dt * 0.85) * 8.5;
        const floatX = Math.cos(dt * 0.52) * 3.5;
        const microRoll = Math.sin(dt * 0.64) * 0.85;
        const rotY = curX * 5.2 + Math.cos(dt * 0.48) * 1.4;
        const rotX = -curY * 3.8 + Math.sin(dt * 0.58) * 0.9;
        const moveX = curX * 13 + floatX;
        const moveY = curY * 9 + floatY;

        artImg.style.transform = `translate3d(${moveX.toFixed(2)}px, ${moveY.toFixed(2)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${microRoll.toFixed(2)}deg)`;

        // Жива тінь: стає м'якшою й ширшою, коли об'єкт піднімається вище
        const lift = (-floatY + 8.5) / 17; // 0..1
        artImg.style.setProperty("--sh-y", `${(24 + lift * 12).toFixed(1)}px`);
        artImg.style.setProperty("--sh-blur", `${(36 + lift * 16).toFixed(1)}px`);
        artImg.style.setProperty("--sh-a", `${(0.24 - lift * 0.06).toFixed(3)}`);

        if (wmEl) {
          wmEl.style.setProperty("--wx", `${wmX.toFixed(2)}px`);
          wmEl.style.setProperty("--wy", `${wmY.toFixed(2)}px`);
        }
      }
      requestAnimationFrame(animateHeroMotion);
    };
    requestAnimationFrame(animateHeroMotion);
  }

  // 2) Новорічний відлік до 2027 року (лише інформативний бейдж, без кліку)
  const cdEl = $("#holiday-countdown");
  if (cdEl) {
    const targetYear = new Date().getMonth() === 0 && new Date().getDate() <= 7
      ? new Date().getFullYear()
      : new Date().getFullYear() + 1;
    const targetMs = new Date(targetYear, 0, 1, 0, 0, 0).getTime();
    const updateCountdown = () => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        cdEl.textContent = `З Новим ${targetYear} роком! ✦`;
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const pad = (n) => String(n).padStart(2, "0");
      cdEl.textContent = `До Нового року: ${d}д ${pad(h)}:${pad(m)}:${pad(s)}`;
    };
    updateCountdown();
    setInterval(() => {
      if (!document.hidden && document.body.classList.contains("is-home-locked")) {
        updateCountdown();
      }
    }, 1000);
  }

  // 3) Багатошаровий зимовий сніг + кришталеві сніжинки (пауза поза головною та у фоновій вкладці)
  const canvas = $("#studio-snow");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0;
    const resize = () => {
      w = canvas.width = canvas.offsetWidth || window.innerWidth;
      h = canvas.height = canvas.offsetHeight || window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });
    const flakes = Array.from({ length: 76 }, (_, idx) => {
      const kind = idx % 9 === 0 ? "star" : idx % 5 === 0 ? "bokeh" : "dot";
      return {
        kind,
        x: Math.random() * w,
        y: Math.random() * h,
        r: kind === "bokeh" ? 3.2 + Math.random() * 2.8 : kind === "star" ? 3 + Math.random() * 2.5 : 1 + Math.random() * 2,
        vy: kind === "bokeh" ? 0.25 + Math.random() * 0.4 : 0.4 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        sway: 0.25 + Math.random() * 0.55,
        a: kind === "bokeh" ? 0.14 + Math.random() * 0.2 : 0.28 + Math.random() * 0.52,
      };
    });
    let frameT = 0;
    const tick = () => {
      if (!document.hidden && document.body.classList.contains("is-home-locked")) {
        frameT += 0.012;
        ctx.clearRect(0, 0, w, h);
        const isDark = document.documentElement.getAttribute("data-theme") === "dark";
        for (const f of flakes) {
          f.y += f.vy;
          f.x += Math.sin(frameT + f.phase) * f.sway;
          if (f.y > h + 8) { f.y = -8; f.x = Math.random() * w; }
          if (f.x > w + 8) f.x = -8;
          if (f.x < -8) f.x = w + 8;

          const alpha = isDark ? f.a : f.a * 0.65;
          if (f.kind === "star") {
            const tw = alpha * (0.65 + 0.35 * Math.sin(frameT * 3 + f.phase));
            ctx.strokeStyle = isDark ? `rgba(245, 224, 175, ${tw})` : `rgba(175, 138, 66, ${tw * 0.9})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(f.x - f.r, f.y);
            ctx.lineTo(f.x + f.r, f.y);
            ctx.moveTo(f.x, f.y - f.r);
            ctx.lineTo(f.x, f.y + f.r);
            const d = f.r * 0.62;
            ctx.moveTo(f.x - d, f.y - d);
            ctx.lineTo(f.x + d, f.y + d);
            ctx.moveTo(f.x + d, f.y - d);
            ctx.lineTo(f.x - d, f.y + d);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fillStyle = isDark
              ? `rgba(255, 255, 255, ${alpha})`
              : `rgba(120, 128, 148, ${alpha})`;
            ctx.fill();
          }
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

/* ---------- Init ---------- */
async function init() {
  initTheme();
  renderCartBadge();
  bindEvents();
  bindMegaCatalogEvents();
  initAuth();

  try {
    const res = await fetch("data/catalog.json?v=20261228", { cache: "no-store" });
    const data = await res.json();
    state.allProducts = data.products || [];
    state.categories = data.categories || [];
    buildPopularityIndex();
    reconcileCart();
    buildBrandIndex();
    renderBrandDropdown();
    initStudioHero();
    renderHomeShowcase();
    renderHomeCategories();

    // Прямі посилання для SEO і Google Merchant Center (?cat=... та ?p=...)
    const params = new URLSearchParams(window.location.search);
    const qCat = params.get("cat");
    const qProd = params.get("p");
    if (qCat) {
      state.category = qCat;
      state.subcategory = null;
      state.manufacturer = "all";
      setView("catalog");
      applyFilters(true);
    } else if (qProd) {
      const target = state.allProducts.find((item) => item.id === qProd || item.sku === qProd);
      if (target) {
        state.category = target.category_slug || "all";
        setView("catalog");
        applyFilters(true);
        openProductModal(target.id);
      } else {
        setView("home");
        applyFilters(true);
      }
    } else {
      setView("home");
      applyFilters(true);
    }
  } catch (err) {
    $("#catalog-subtitle").textContent = "Не вдалося завантажити каталог";
    console.error(err);
  }
}

document.addEventListener("DOMContentLoaded", init);
