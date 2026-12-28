/* الفحام للنقل الجامعي | Fahham — واجهة التطبيق (HTML/CSS/JS صرف، عربي RTL، موبايل أولاً) */
"use strict";

const S = {
  view: "trips",
  authTab: "login",
  date: U.tomorrow(),          // تاريخ رحلات الراكب (الغد افتراضياً)
  dirFilter: "all",
  driverDate: U.tomorrow(),    // ركاب السائق (الغد افتراضياً)
  adminDate: U.tomorrow(),
  gender: "all",               // all | male | female
  sort: "dropoff",             // dropoff | pickup | name | time | gender
  search: "",
  tripFilter: "all",
  tripsCache: {},
  currentList: [],             // القائمة المعروضة حالياً (للتصدير)
  currentGroups: null,
  locations: [],
  notifications: [],
  unread: 0,
  usersCache: [],
};

const $app = () => document.getElementById("app");
const esc = U.esc;

function toast(msg, isErr = false) {
  const t = document.createElement("div");
  t.className = "toast" + (isErr ? " err" : "");
  t.textContent = msg;
  document.getElementById("toast-root").appendChild(t);
  setTimeout(() => t.remove(), 3600);
}
function loading() { $app().innerHTML = `<div class="loading"><div class="spin"></div><span>جارٍ التحميل…</span></div>`; }
function fail(e) { console.error(e); toast(e.message || "حدث خطأ غير متوقع", true); }

const routeSvg = `
<svg viewBox="0 0 520 72" role="img" aria-label="خط بليون إلى إدلب">
  <defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stop-color="#F2E2A6"/><stop offset="1" stop-color="#D4AF37"/></linearGradient></defs>
  <path d="M52 44 C 180 10, 340 10, 468 44" fill="none" stroke="url(#rg)" stroke-width="3" stroke-dasharray="1 10" stroke-linecap="round" class="route-dash"/>
  <circle cx="52" cy="44" r="10" fill="rgba(242,226,166,.28)"/><circle cx="52" cy="44" r="4.5" fill="#F2E2A6"/>
  <circle cx="468" cy="44" r="10" fill="rgba(212,175,55,.30)"/><circle cx="468" cy="44" r="4.5" fill="#D4AF37"/>
  <text x="52" y="68" fill="#F2E2A6" font-size="15" font-weight="700" text-anchor="middle">بليون</text>
  <text x="468" y="68" fill="#F2E2A6" font-size="15" font-weight="700" text-anchor="middle">إدلب</text>
</svg>`;

/* ============================ أيقونات SVG نظيفة ============================ */
const ICON_PATHS = {
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none"/>',
  bus: '<rect x="3" y="4" width="18" height="13" rx="2.5"/><path d="M3 11h18M7 21l1.5-4M17 21l-1.5-4"/><circle cx="7.5" cy="14.5" r="1" fill="currentColor" stroke="none"/><circle cx="16.5" cy="14.5" r="1" fill="currentColor" stroke="none"/>',
  ticket: '<path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1a2.5 2.5 0 0 0 0-5z"/><path d="M13 6v2M13 11v2M13 16v2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.4-3.2 4.2-4.8 7.5-4.8s6.1 1.6 7.5 4.8"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c1.2-3 3.6-4.5 6.5-4.5s5.3 1.5 6.5 4.5"/><path d="M16 5.6a3.5 3.5 0 0 1 0 5.8M18.6 15.9c1.3.7 2.3 1.9 2.9 3.6"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-8M21 20H3"/>',
  pin: '<path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z"/><circle cx="12" cy="10" r="2.8"/>',
  phone: '<path d="M5 4h4l1.5 5L8 11a13 13 0 0 0 5 5l2-2.5 5 1.5v4a2 2 0 0 1-2.2 2A17.5 17.5 0 0 1 3 6.2 2 2 0 0 1 5 4z"/>',
  message: '<path d="M21 12a8 8 0 0 1-8 8H4l2.3-2.9A8 8 0 1 1 21 12z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01" stroke-width="2.6"/>',
  check: '<path d="M4.5 12.5l5 5L19.5 6.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16.7 16.7"/>',
  pencil: '<path d="M16.5 4.5l3 3L8 19l-4 1 1-4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  logout: '<path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  eye: '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M4 4l16 16"/><path d="M9.9 6.2A9.6 9.6 0 0 1 12 6c6 0 9.5 7 9.5 7a17.6 17.6 0 0 1-3 3.7M6 8.5A16.9 16.9 0 0 0 2.5 13s3.5 7 9.5 7c1.5 0 2.9-.4 4.1-1"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  seat: '<path d="M6 4v9a2 2 0 0 0 2 2h9"/><path d="M6 13h11a2 2 0 0 1 2 2v1H8"/><path d="M8 20v-4M17 20v-4"/>',
  route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M6 16.5V12a3 3 0 0 1 3-3h6a3 3 0 0 0 3-3"/>',
  shield: '<path d="M12 3l7 2.5V11c0 4.8-3 8.4-7 10-4-1.6-7-5.2-7-10V5.5z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5"/><path d="M4.5 20h15"/>',
  file: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>',
  alert: '<path d="M12 4L2.8 20h18.4z"/><path d="M12 10v4.5M12 17.3h.01" stroke-width="2.4"/>',
  spark: '<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/><path d="M19 16.5l.8 2.2 2.2.8-2.2.8L19 22.5l-.8-2.2-2.2-.8 2.2-.8z"/>',
  grad: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5V16c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-4.5M21.5 9.5V15"/>',
  settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  whatsapp: '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path d="M8.8 8.2c.2-.5.5-.5.8-.5h.6c.2 0 .4 0 .6.5l.7 1.7c.1.2 0 .4-.1.6l-.5.6c.6 1.1 1.6 2 2.7 2.5l.6-.5c.2-.1.4-.2.6-.1l1.7.8c.5.2.5.4.5.6v.6c0 .3-.2.6-.6.8-2.9 1-7.9-3.4-7-6.9.1-.3.2-.6.4-.7z"/>',
  facebook: '<path d="M14.5 21v-7h2.6l.4-3h-3V9.1c0-.9.3-1.5 1.6-1.5h1.5V4.9c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4V11H8.8v3h2.6v7z"/>',
  headset: '<path d="M4 13a8 8 0 0 1 16 0"/><rect x="3" y="13" width="4" height="6" rx="1.8"/><rect x="17" y="13" width="4" height="6" rx="1.8"/><path d="M19 19a3 3 0 0 1-3 3h-3"/>',
  tag: '<path d="M3.5 12.5v-9h9L21 12l-8.5 8.5z"/><circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none"/>',
  bell: '<path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>',
  chev: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  van: '<path d="M3 16V7a2 2 0 0 1 2-2h9v11"/><path d="M14 9h3.5L21 13v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/><path d="M3 16h2.2M8.8 17.5h6.4M18.8 17.5H21"/>',
};
function ic(name, size = 18) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ""}</svg>`;
}
const googleSvg = `<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>`;
const devCredit = `<span class="dev-credit">برمجة وتطوير محمد الشيخ <a class="insta-link" href="https://www.instagram.com/mh_m.d6" target="_blank" rel="noopener" aria-label="حساب محمد الشيخ على إنستغرام" title="إنستغرام محمد الشيخ">${ic("instagram", 17)}<span dir="ltr">mh_m.d6</span></a></span>`;


/* ============================ الهيكل العام ============================ */
function demoBar() {
  if (!DB.demo) return "";
  const role = DB.user ? DB.user.role : null;
  return `<div class="demo-bar">
    <span>وضع المعاينة — النقاط والمواعيد حقيقية، والسعات تجريبية للمعاينة فقط</span>
    ${role ? `<div class="role-switch" role="tablist" aria-label="تبديل الدور للتجربة">
      ${[["passenger", "راكب"], ["driver", "سائق"], ["admin", "مدير"]].map(([r, l]) =>
        `<button class="${role === r ? "on" : ""}" onclick="App.demoSwitch('${r}')">${l}</button>`).join("")}
    </div>` : ""}
  </div>`;
}

function hero(title, sub) {
  const u = DB.user;
  return `<header class="hero">
    <div class="hero-top">
      <div class="brand"><img src="./assets/logo-gold.png" alt="">
        <div><div class="name">الفحام للنقل الجامعي</div><div class="tag">FAHHAM · بليون ⇄ إدلب</div></div>
      </div>
      <div class="hero-actions">
      <button class="hero-icon-btn bell-btn" title="الإشعارات" aria-label="الإشعارات" onclick="App.go('notifications')">${ic("bell", 19)}${S.unread ? `<span class="bell-badge">${S.unread > 9 ? "9+" : S.unread}</span>` : ""}</button>
      <button class="hero-icon-btn" title="تسجيل الخروج" aria-label="تسجيل الخروج" onclick="App.signOut()">${ic("logout", 19)}</button>
      <button class="avatar-btn" title="حسابي" aria-label="حسابي" onclick="App.go('profile')">${u.avatar_url ? `<img src="${esc(u.avatar_url)}" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover">` : esc((u.full_name || "؟").trim()[0])}</button>
      </div>
    </div>
    <div class="route-line">${routeSvg}</div>
    <h1>${esc(title)}</h1><p>${esc(sub)}</p>
  </header>`;
}

const NAV = {
  passenger: [["trips", "bus", "الرحلات"], ["my", "ticket", "حجوزاتي"], ["profile", "user", "حسابي"]],
  driver: [["driver", "users", "الركاب"], ["trips", "bus", "الرحلات"], ["my", "ticket", "حجوزاتي"], ["profile", "user", "حسابي"]],
  admin: [["admin", "chart", "اللوحة"], ["vehicles", "van", "المركبات"], ["adminTrips", "bus", "الرحلات"], ["adminBookings", "ticket", "الحجوزات"], ["locations", "pin", "النقاط"], ["users", "users", "المستخدمون"]],
};
function bottomNav() {
  const items = NAV[DB.user.role] || NAV.passenger;
  return `<nav class="bottom-nav" aria-label="التنقل الرئيسي">${items.map(([v, icon, l]) =>
    `<button class="${S.view === v ? "on" : ""}" onclick="App.go('${v}')" aria-current="${S.view === v ? "page" : "false"}"><span class="nav-ic">${ic(icon, 22)}</span><span class="nav-lb">${l}</span></button>`).join("")}
  </nav>`;
}

async function render() {
  if (DB.recovery) return renderRecovery();
  if (!DB.user) return renderAuth();
  if (!U.profileComplete(DB.user)) return renderCompleteProfile();
  const views = {
    trips: viewTrips, my: viewMy, driver: viewDriver, profile: viewProfile, devContact: viewDevContact, notifications: viewNotifications,
    admin: viewAdmin, vehicles: viewVehicles, adminTrips: viewAdminTrips, adminBookings: viewAdminBookings,
    locations: viewLocations, users: viewUsers,
  };
  /* لا ننتظر الشبكة قبل رسم الصفحة: الرحلات الثابتة والإشعارات بالخلفية */
  if (!S._fixedDone) { S._fixedDone = true; DB.ensureFixedTrips().then(() => DB.clearCache()).catch((e) => console.warn("ensureFixedTrips", e)); }
  refreshNotifications().catch((e) => console.warn("notifications", e));
  try { await (views[S.view] || viewTrips)(); }
  catch (e) { fail(e); $app().innerHTML = `${demoBar()}<main><div class="card empty"><span class="big">${ic("alert", 40)}</span>${esc(e.message)}</div></main>${bottomNav()}`; }
}
let _seenNotificationIds = null;
async function refreshNotifications() {
  if (!DB.user) { S.notifications = []; S.unread = 0; return; }
  const list = await DB.listNotifications();
  const fresh = list.filter((n) => !n.read && n.created_by !== DB.user.id);
  if (_seenNotificationIds && "Notification" in window && Notification.permission === "granted") {
    fresh.filter((n) => !_seenNotificationIds.has(n.id)).slice(0, 3).forEach((n) => {
      try { new Notification(n.title, { body: n.body, icon: "./assets/icon-192.png" }); } catch {}
    });
  }
  _seenNotificationIds = new Set(list.map((n) => n.id));
  S.notifications = list;
  S.unread = fresh.length;
}
function shell(title, sub, mainHtml) {
  $app().innerHTML = `${demoBar()}${hero(title, sub)}<main>${mainHtml}
    <p class="small muted" style="text-align:center;margin:0">الفحام للنقل الجامعي | Fahham · الإصدار 2.2.4 · ${devCredit}</p>
  </main>${bottomNav()}`;
  window.scrollTo(0, 0);
}

/* سعر المقعد فقط كما اعتُمد: يحدده المدير، وإن لم يُضبط يظهر ذلك دون اختراع رقم */
function priceHtml(t, seats = 1) {
  const price = U.tripPrice(t);
  if (price == null) return `<span class="badge warn">${ic("tag",15)} السعر يحدده المدير</span>`;
  const scope = U.priceScopeLabel(t.price_scope);
  const total = seats > 1 ? ` · الإجمالي ${U.fmtPrice(price * seats)}` : "";
  return `<span class="price">${ic("tag",15)} ${U.fmtPrice(price)}${scope ? " " + scope : ""}${total}${DB.demo ? " (تجريبي للمعاينة)" : ""}</span>`;
}

/* ============================ الدخول والتسجيل ============================ */
function authHero() {
  return `<div class="auth-hero">
    <div class="auth-glow" aria-hidden="true"></div>
    <div class="brand"><img src="./assets/logo-gold.png" alt="">
      <div><div class="name">الفحام للنقل الجامعي</div><div class="tag">FAHHAM · نقل الطلاب</div></div></div>
    <div class="route-line">${routeSvg}</div>
    <h1>مقعدك في سرفيس الغد،<br>محجوز من اليوم</h1>
    <div class="auth-points">
      <span>${ic("calendar", 15)} الحجز لليوم التالي</span>
      <span>${ic("clock", 15)} حتى منتصف الليل</span>
    </div>
  </div>`;
}

function passField(id, label, autocomplete, placeholder = "••••••••") {
  return `<div class="field"><label for="${id}">${label}</label>
    <div class="pass-wrap">
      <span class="field-ic">${ic("lock", 17)}</span>
      <input class="input has-ic" id="${id}" type="password" required dir="ltr"
             autocomplete="${autocomplete}" placeholder="${placeholder}" minlength="6">
      <button type="button" class="pass-eye" aria-label="إظهار أو إخفاء كلمة السر"
              onclick="App.togglePass('${id}', this)">${ic("eye", 19)}</button>
    </div></div>`;
}
function emailField(id, label = "البريد الإلكتروني") {
  return `<div class="field"><label for="${id}">${label}</label>
    <div class="pass-wrap"><span class="field-ic">${ic("mail", 17)}</span>
      <input class="input has-ic" id="${id}" type="email" required dir="ltr"
             autocomplete="email" inputmode="email" placeholder="name@example.com">
    </div></div>`;
}

function renderAuth() {
  const tab = S.authTab || "login";
  const tabs = [["login", "تسجيل الدخول"], ["register", "حساب جديد"], ["forgot", "استعادة كلمة السر"]];
  let form = "";
  if (tab === "login") {
    form = `<form onsubmit="return App.submitLogin(event)" novalidate>
      ${emailField("a-email")}
      ${passField("a-pass", "كلمة السر", "current-password")}
      <div class="auth-row">
        <span class="small muted">ليس لديك حساب؟ <a href="#" onclick="App.authTab('register');return false">أنشئ حساباً</a></span>
        <a class="small" href="#" onclick="App.authTab('forgot');return false">نسيت كلمة السر؟</a>
      </div>
      <button class="btn primary block lg" id="a-btn">تسجيل الدخول</button>
    </form>`;
  } else if (tab === "register") {
    form = `<form onsubmit="return App.submitRegister(event)" novalidate>
      <div class="field"><label for="r-name">الاسم الكامل</label>
        <div class="pass-wrap"><span class="field-ic">${ic("user", 17)}</span>
          <input class="input has-ic" id="r-name" required autocomplete="name" placeholder="مثال: أحمد الخطيب">
        </div><span class="hint">كما سيظهر للسائق في قائمة الركاب.</span></div>
      ${emailField("r-email")}
      ${passField("r-pass", "كلمة السر", "new-password", "6 أحرف على الأقل")}
      ${passField("r-pass2", "تأكيد كلمة السر", "new-password", "أعد كتابة كلمة السر")}
      <button class="btn primary block lg" id="a-btn">إنشاء الحساب</button>
      <p class="small muted" style="text-align:center;margin:.7rem 0 0">لديك حساب أصلاً؟
        <a href="#" onclick="App.authTab('login');return false">سجّل الدخول</a></p>
    </form>`;
  } else {
    form = `<form onsubmit="return App.submitForgot(event)" novalidate>
      <p class="small muted" style="margin-top:0">أدخل بريد حسابك وسنرسل إليه رابطاً لتعيين كلمة سر جديدة.</p>
      ${emailField("f-email")}
      <button class="btn primary block lg" id="a-btn">إرسال رابط الاستعادة</button>
      <p class="small muted" style="text-align:center;margin:.7rem 0 0">
        <a href="#" onclick="App.authTab('login');return false">عودة إلى تسجيل الدخول</a></p>
    </form>`;
  }
  $app().innerHTML = `${demoBar()}
  <div class="auth-wrap">
    ${authHero()}
    <div class="card auth-card">
      <div class="auth-tabs" role="tablist" aria-label="طرق الدخول">
        ${tabs.map(([v, l]) => `<button role="tab" aria-selected="${tab === v}"
          class="${tab === v ? "on" : ""}" onclick="App.authTab('${v}')">${l}</button>`).join("")}
      </div>
      <div id="auth-msg" aria-live="polite"></div>
      ${form}
      <div class="auth-divider"><span>أو</span></div>
      <button class="btn google block lg" id="google-btn" onclick="App.googleLogin()">
        ${googleSvg} المتابعة عبر Google
      </button>
      <p class="small muted" style="text-align:center;margin:.9rem 0 0">
        بالمتابعة أنت توافق على <a href="./privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a>.
        عند أول دخول سنطلب رقم هاتفك مرة واحدة حتى يصل إليك السائق.</p>
    </div>
    ${DB.demo ? `<div class="card demo-card">
      <div class="section-title"><h2>دخول تجريبي سريع</h2><span class="badge warn">معاينة</span></div>
      <p class="muted small">جرّب التطبيق بكل الأدوار، أو أنشئ حساب بريد تجريبياً من الأعلى.
      النقاط والمواعيد حقيقية، أما السعات فتجريبية للمعاينة فقط.</p>
      <div class="demo-entry">
        <button onclick="App.demoSwitch('passenger')">${ic("grad", 24)}<span>طالب</span></button>
        <button onclick="App.demoSwitch('driver')">${ic("bus", 24)}<span>سائق</span></button>
        <button onclick="App.demoSwitch('admin')">${ic("settings", 24)}<span>مدير</span></button>
      </div>
      <button class="btn ghost block sm" style="margin-top:.6rem" onclick="App.demoSwitch('new')">
        ${ic("spark", 16)} تجربة أول دخول (شاشة إكمال الملف)</button>
    </div>` : ""}
    <p class="muted small" style="text-align:center">الفحام للنقل الجامعي | Fahham · الإصدار 2.2.4 · ${devCredit}</p>
  </div>`;
  window.scrollTo(0, 0);
}

/* شاشة تعيين كلمة سر جديدة بعد الوصول من رابط الاستعادة */
function renderRecovery() {
  $app().innerHTML = `${demoBar()}
  <div class="auth-wrap">
    ${authHero()}
    <form class="card auth-card" onsubmit="return App.submitRecovery(event)" novalidate>
      <h2 class="auth-title">كلمة سر جديدة</h2>
      <p class="small muted">وصلت من رابط الاستعادة. عيّن كلمة سر جديدة لحسابك.</p>
      <div id="auth-msg" aria-live="polite"></div>
      ${passField("n-pass", "كلمة السر الجديدة", "new-password", "6 أحرف على الأقل")}
      ${passField("n-pass2", "تأكيد كلمة السر الجديدة", "new-password", "أعد كتابة كلمة السر")}
      <button class="btn primary block lg" id="a-btn">حفظ كلمة السر والدخول</button>
    </form>
  </div>`;
  window.scrollTo(0, 0);
}

/* شاشة إكمال الملف — تظهر مرة واحدة بعد أول دخول (Google أو بريد) */
function renderCompleteProfile() {
  const u = DB.user;
  $app().innerHTML = `${demoBar()}
  <div class="auth-wrap">
    ${authHero()}
    <form class="card auth-card" onsubmit="return App.submitComplete(event)">
      <h2 class="auth-title">أهلاً ${esc(u.full_name)}</h2>
      <p class="small muted">خطوة أخيرة واحدة: رقم هاتفك وجنسك، حتى يعرفك السائق ويرتّب الركاب. لن نطلبها مجدداً.</p>
      <div id="auth-msg" aria-live="polite"></div>
      <div class="field"><label for="c-name">الاسم الكامل</label>
        <div class="pass-wrap"><span class="field-ic">${ic("user", 17)}</span>
          <input class="input has-ic" id="c-name" required value="${esc(u.full_name)}" autocomplete="name">
        </div><span class="hint">عدّله إن أردت اسماً أوضح للسائق.</span></div>
      <div class="field"><label for="c-phone">رقم الهاتف (واتساب)</label>
        <div class="pass-wrap"><span class="field-ic">${ic("phone", 17)}</span>
          <input class="input has-ic" id="c-phone" required dir="ltr" inputmode="tel" autocomplete="tel"
                 placeholder="09xxxxxxxx" pattern="[0-9+ ]{9,15}">
        </div><span class="hint">يظهر للسائق والمدير فقط للاتصال بك عند الحاجة.</span></div>
      <div class="field"><label>الجنس</label>
        <div class="seg" id="c-gender">
          <button type="button" class="on" data-g="male" onclick="App.pickGender(this)">ذكر</button>
          <button type="button" data-g="female" onclick="App.pickGender(this)">أنثى</button>
        </div><span class="hint">لازم لفرز الركاب ذكوراً وإناثاً عند السائق.</span></div>
      <button class="btn primary block lg" id="c-btn">حفظ والبدء بالحجز ${ic("bus", 19)}</button>
    </form>
    <button class="btn ghost block" onclick="App.signOut()">${ic("logout", 17)} تسجيل الخروج</button>
    <p class="small muted" style="text-align:center">
      <a href="./privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a></p>
  </div>`;
  window.scrollTo(0, 0);
}

/* ============================ رحلات الراكب ============================ */
function tripCard(t, { admin = false } = {}) {
  const booked = t.booked_seats || 0;
  const capKnown = t.capacity != null;
  const left = capKnown ? t.capacity - booked : null;
  const closed = U.isClosed(t);
  const bookableDate = t.is_extra
    ? [U.today(), U.tomorrow()].includes(t.trip_date)
    : t.trip_date === U.tomorrow();
  const pct = capKnown && t.capacity ? Math.min(100, Math.round((booked / t.capacity) * 100)) : 0;
  const canBook = !closed && bookableDate && capKnown && left > 0;
  const reason = t.status === "cancelled" ? "الرحلة ملغاة"
    : t.status === "done" ? "انتهت الرحلة"
    : !bookableDate ? "الحجز لليوم التالي فقط"
    : closed ? (t.is_extra ? "انطلق وقت الرحلة" : "أُغلق الحجز عند منتصف الليل")
    : !capKnown ? "السعة لم تُحدد بعد — الحجز غير مفتوح"
    : left <= 0 ? "اكتملت المقاعد" : "الحجز مفتوح";
  return `<article class="card trip">
    <div class="trip-head">
      <div>
        <div class="trip-dir">${ic("bus",17)} ${U.dirLabel(t.direction)} ${t.is_extra ? `<span class="badge coral">إضافية</span>` : ""}</div>
        <div class="trip-meta">
          <span>${ic("van",15)} <b>${esc(t.vehicle_name || "مركبة غير مسندة")}</b></span>
          <span>${ic("user",15)} ${esc(t.driver_name || "السائق لم يُحدد بعد")}</span>
          <span>${ic("pin",15)} ${esc(t.origin_name)}</span>
        </div>
      </div>
      <div style="text-align:left">
        <div class="trip-time num">${U.fmtTime(t.depart_time)}</div>
        <div class="small muted">${U.fmtDate(t.trip_date)}</div>
        ${t.arrive_time ? `<div class="small muted">وصول متوقع ${U.fmtTime(t.arrive_time)}</div>` : ""}
      </div>
    </div>
    ${capKnown ? `<div class="seats-bar ${left <= 0 ? "full" : ""}"><i style="width:${pct}%"></i></div>` : ""}
    <div class="trip-meta">
      ${capKnown
        ? `<span>${ic("seat",15)} محجوز <b>${booked}</b> · متاح <b>${left}</b> من ${t.capacity} مقعداً${DB.demo ? " (سعة تجريبية للمعاينة)" : ""}</span>`
        : `<span class="badge warn">${ic("seat",15)} السعة لم تُحدد بعد · محجوز ${booked}</span>`}
      ${priceHtml(t)}
      <span>${ic("clock",15)} التعديل/الإلغاء حتى ${U.fmtClose(t.booking_close_at)}</span>
      ${t.status === "cancelled" ? `<span class="badge off">ملغاة</span>` : t.status === "done" ? `<span class="badge off">انتهت</span>` : ""}
    </div>
    ${t.notes ? `<p class="small muted" style="margin:.5rem 0 0">${ic("file",14)} ${esc(t.notes)}</p>` : ""}
    <div class="trip-foot">
      <span class="small muted">${canBook ? `<span class="dot dot-green"></span>` : ic("lock", 14)} ${reason}</span>
      ${admin
        ? `<span style="display:flex;gap:.45rem">
             <button class="btn ghost sm" onclick="App.notifyTrip('${t.id}')">${ic("bell",14)} إشعار</button>
             <button class="btn ghost sm" onclick="App.editTrip('${t.id}')">${ic("pencil",14)} تعديل</button>
             ${t.status === "open" ? `<button class="btn danger sm" onclick="App.cancelTrip('${t.id}')">إلغاء الرحلة</button>` : ""}
           </span>`
        : `<button class="btn coral sm" ${canBook ? "" : "disabled"} onclick="App.openBooking('${t.id}')">احجز مقعداً</button>`}
    </div>
  </article>`;
}

async function viewTrips() {
  /* الثابتة لغداً، والإضافية التي أعلنها السائق لليوم/غداً */
  const [todayTrips, tomorrowTrips, mine] = await Promise.all([
    DB.listTrips(U.today()), DB.listTrips(U.tomorrow()), DB.myBookings()]);
  const trips = [...todayTrips.filter((t) => t.is_extra && !U.isClosed(t)), ...tomorrowTrips]
    .sort((a, b) => (a.trip_date + a.depart_time).localeCompare(b.trip_date + b.depart_time));
  trips.forEach((t) => (S.tripsCache[t.id] = t));
  const myTripIds = new Set(mine.filter((b) => b.status !== "cancelled").map((b) => b.trip_id));
  const shown = trips.filter((t) => S.dirFilter === "all" || t.direction === S.dirFilter);
  shell("الرحلات", `أهلاً ${DB.user.full_name} — احجز مقعدك`, `
    <div class="toolbar">
      <div class="chips">
        ${[["all", "كل الاتجاهات"], ["bilyon_idlib", "بليون ← إدلب"], ["idlib_bilyon", "إدلب ← بليون"]]
          .map(([v, l]) => `<button class="chip ${S.dirFilter === v ? "on" : ""}" onclick="App.setDir('${v}')">${l}</button>`).join("")}
      </div>
    </div>
    <div class="section-title"><h2>اليوم وغداً</h2><span class="badge ok">${shown.length} رحلة</span></div>
    ${shown.length ? shown.map((t) => tripCard(t) +
      (myTripIds.has(t.id) ? `<p class="small" style="margin:-.5rem .4rem 0;color:var(--navy-700);font-weight:800">${ic("ticket",16)} لديك حجز على هذه الرحلة — من «حجوزاتي»</p>` : "")).join("")
      : `<div class="card empty"><span class="big">${ic("bus", 42)}</span>لا رحلات متاحة الآن.</div>`}
  `);
}

/* ورقة الحجز / تعديل الحجز */
async function bookingSheet(t, booking = null) {
  S.locations = await DB.listLocations(true);
  const pickupZone = t.direction === "idlib_bilyon" ? "idlib" : "bilyon";
  const dropoffZone = t.direction === "idlib_bilyon" ? "bilyon" : "idlib";
  const pickups = S.locations.filter((l) => l.zone === pickupZone && l.kind !== "dropoff");
  const dropoffs = S.locations.filter((l) => l.zone === dropoffZone && l.kind !== "pickup");
  const booked = t.booked_seats || 0;
  const left = t.capacity == null ? null : t.capacity - booked + (booking ? booking.seats : 0);
  const gender = booking ? booking.gender : DB.user.gender;
  openSheet(`
    <h2>${booking ? "تعديل الحجز" : "حجز مقعد"}</h2>
    <p class="sub">راجع تفاصيل الرحلة والسعر ونقطتي الصعود والنزول قبل التأكيد.</p>
    <div class="card" style="padding:.85rem 1rem;margin-bottom:1rem;background:var(--mint-2)">
      <div class="trip-meta" style="margin:0">
        <span>${ic("bus",17)} <b>${U.dirLabel(t.direction)}</b></span>
        <span>${ic("van",15)} ${esc(t.vehicle_name || "مركبة غير مسندة")}</span>
        <span>${ic("user",15)} ${esc(t.driver_name || "السائق لم يُحدد بعد")}</span>
        <span>${ic("calendar",15)} ${U.fmtDate(t.trip_date)}</span>
        <span>${ic("clock",15)} انطلاق ${U.fmtTime(t.depart_time)}${t.arrive_time ? ` · وصول متوقع ${U.fmtTime(t.arrive_time)}` : ""}</span>
        ${t.capacity == null
          ? `<span class="badge warn">السعة لم تُحدد بعد</span>`
          : `<span>${ic("seat",15)} محجوز ${booked} · متاح ${left} من ${t.capacity}${DB.demo ? " (سعة تجريبية للمعاينة)" : ""}</span>`}
        ${priceHtml(t, booking ? booking.seats : 1)}
        <span>${ic("clock",15)} التعديل/الإلغاء حتى ${U.fmtClose(t.booking_close_at)}</span>
      </div>
    </div>
    <form onsubmit="return App.submitBooking(event,'${t.id}','${booking ? booking.id : ""}')">
      <div class="grid2">
        <div class="field"><label for="b-pickup">نقطة الصعود (${pickupZone === "bilyon" ? "بليون" : "إدلب"})</label>
          <select class="input" id="b-pickup" required>${pickups.map((l) =>
            `<option ${booking && l.name === booking.pickup_name ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></div>
        <div class="field"><label for="b-dropoff">نقطة النزول (${dropoffZone === "bilyon" ? "بليون" : "إدلب"})</label>
          <select class="input" id="b-dropoff" required>${dropoffs.map((l) =>
            `<option ${booking && l.name === booking.dropoff_name ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></div>
      </div>
      <div class="grid2">
        <div class="field"><label>الجنس</label>
          <div class="seg" id="b-gender">
            <button type="button" class="${gender === "male" ? "on" : ""}" data-g="male" onclick="App.pickGender(this)">ذكر</button>
            <button type="button" class="${gender === "female" ? "on" : ""}" data-g="female" onclick="App.pickGender(this)">أنثى</button>
          </div><span class="hint">لفرز الركاب ذكوراً وإناثاً عند السائق.</span></div>
        <div class="field"><label for="b-seats">عدد المقاعد</label>
          <select class="input" id="b-seats">${[1, 2, 3, 4]
            .filter((n) => left == null || n <= left || (booking && n === booking.seats))
            .map((n) => `<option value="${n}" ${booking && n === booking.seats ? "selected" : ""}>${n}</option>`).join("")}</select>
          <span class="hint">${left == null ? "السعة لم تُحدد بعد" : `المتاح ${left} مقعداً`}</span></div>
      </div>
      <div class="field"><label for="b-note">ملاحظة للسائق (اختيارية)</label>
        <input class="input" id="b-note" value="${esc(booking ? booking.note || "" : "")}" placeholder="مثال: معي حقيبة، أو سأنتظر عند النقطة"></div>
      <button class="btn coral block" id="b-btn">${booking ? "حفظ تعديل الحجز" : "تأكيد الحجز"}</button>
      <p class="small muted" style="text-align:center;margin:.6rem 0 0">
        يمكنك تعديل الحجز أو إلغاؤه من «حجوزاتي» حتى ${U.fmtClose(t.booking_close_at)}.</p>
    </form>`);
}
async function openBooking(tripId) {
  const t = S.tripsCache[tripId];
  if (t) await bookingSheet(t);
}
async function openEditBooking(bookingId) {
  const mine = await DB.myBookings();
  const b = mine.find((x) => x.id === bookingId);
  if (!b || !b.trip) return toast("الحجز غير موجود", true);
  const trips = await DB.listTrips(b.trip.trip_date);
  const t = trips.find((x) => x.id === b.trip_id) || b.trip;
  S.tripsCache[t.id] = t;
  await bookingSheet(t, b);
}

/* ============================ حجوزاتي ============================ */
async function viewMy() {
  const mine = await enrichPrices(await DB.myBookings());
  const active = mine.filter((b) => b.status !== "cancelled");
  const past = mine.filter((b) => b.status === "cancelled");
  const card = (b) => {
    const t = b.trip || {};
    const canEdit = b.status === "booked" &&
      (t.is_extra ? [U.today(), U.tomorrow()].includes(t.trip_date) : t.trip_date === U.tomorrow()) &&
      t.booking_close_at && new Date(t.booking_close_at) > new Date();
    return `<article class="card trip">
      <div class="trip-head"><div>
        <div class="trip-dir">${ic("ticket",16)} ${U.dirLabel(t.direction)}</div>
        <div class="trip-meta"><span>${ic("calendar",15)} ${U.fmtDate(t.trip_date)}</span><span>${ic("clock",15)} ${U.fmtTime(t.depart_time)}</span>
        ${t.arrive_time ? `<span>وصول متوقع ${U.fmtTime(t.arrive_time)}</span>` : ""}
        <span class="badge ${b.status === "cancelled" ? "off" : "ok"}">${U.statusLabel(b.status)}</span></div>
      </div></div>
      <div class="trip-meta">
        <span>${ic("van",15)} ${esc(t.vehicle_name || "مركبة غير مسندة")}</span>
        <span>${ic("user",15)} ${esc(t.driver_name || "السائق لم يُحدد بعد")}</span>
        <span><span class="dot dot-green"></span> تصعد من: <b>${esc(b.pickup_name)}</b></span>
        <span><span class="dot dot-red"></span> تنزل عند: <b>${esc(b.dropoff_name)}</b></span>
        <span>${ic("seat",15)} ${b.seats} مقعد</span><span>${U.genderLabel(b.gender)}</span>
        ${priceHtml(t, b.seats)}
      </div>
      ${b.note ? `<p class="small muted">${ic("file",14)} ${esc(b.note)}</p>` : ""}
      ${canEdit ? `<div class="trip-foot"><span class="small muted">التعديل/الإلغاء متاح حتى ${U.fmtClose(t.booking_close_at)}</span>
        <span style="display:flex;gap:.45rem">
          <button class="btn ghost sm" onclick="App.editBooking('${b.id}')">${ic("pencil",14)} تعديل الحجز</button>
          <button class="btn danger sm" onclick="App.cancelBooking('${b.id}')">إلغاء الحجز</button>
        </span></div>` : ""}
    </article>`;
  };
  shell("حجوزاتي", "مقاعدك المحجوزة في مكان واحد", `
    ${active.length ? active.map(card).join("")
      : `<div class="card empty"><span class="big">${ic("ticket", 42)}</span>لا حجوزات نشطة بعد.<br>
         <button class="btn coral sm" style="margin-top:.7rem" onclick="App.go('trips')">احجز رحلة الغد</button></div>`}
    ${past.length ? `<div class="section-title"><h2>ملغاة</h2></div>${past.map(card).join("")}` : ""}
  `);
}

/* ============================ قائمة الركاب (سائق/مدير) ============================ */
function processList(bookings) {
  let list = bookings.slice();
  if (S.tripFilter !== "all") list = list.filter((b) => b.trip_id === S.tripFilter);
  if (S.gender !== "all") list = list.filter((b) => b.gender === S.gender);
  if (S.search) {
    const q = S.search.trim();
    list = list.filter((b) => b.passenger_name.includes(q) || b.phone.includes(q.replace(/\D/g, "")) ||
      U.displayPhone(b.phone).includes(q));
  }
  const by = {
    dropoff: (a, b) => a.dropoff_name.localeCompare(b.dropoff_name, "ar") || a.passenger_name.localeCompare(b.passenger_name, "ar"),
    pickup: (a, b) => a.pickup_name.localeCompare(b.pickup_name, "ar") || a.passenger_name.localeCompare(b.passenger_name, "ar"),
    name: (a, b) => a.passenger_name.localeCompare(b.passenger_name, "ar"),
    time: (a, b) => String(a.created_at).localeCompare(String(b.created_at)),
    gender: (a, b) => a.gender.localeCompare(b.gender) || a.dropoff_name.localeCompare(b.dropoff_name, "ar"),
  };
  list.sort(by[S.sort] || by.dropoff);
  let groups = null;
  const groupKey = { dropoff: "dropoff_name", pickup: "pickup_name", gender: "gender" }[S.sort];
  if (groupKey) {
    groups = [];
    for (const b of list) {
      const title = S.sort === "gender" ? (b.gender === "female" ? "إناث" : "ذكور") : b[groupKey];
      let g = groups.find((x) => x.title === title);
      if (!g) { g = { title, items: [] }; groups.push(g); }
      g.items.push(b);
    }
  }
  S.currentList = list; S.currentGroups = groups;
  return { list, groups };
}

function passengerCard(b, { driverActions = false } = {}) {
  const t = b.trip || {};
  return `<article class="card passenger">
    <div class="p-avatar ${b.gender}">${esc(b.passenger_name.trim()[0] || "؟")}</div>
    <div class="p-body">
      <div class="p-name">${esc(b.passenger_name)}
        <span class="badge ${b.gender}">${U.genderLabel(b.gender)}</span>
        ${b.seats > 1 ? `<span class="badge coral">${b.seats} مقاعد</span>` : ""}
        ${b.status !== "booked" ? `<span class="badge ${b.status === "boarded" ? "ok" : "warn"}">${U.statusLabel(b.status)}</span>` : ""}
      </div>
      <div class="p-meta">
        <span><span class="dot dot-green"></span> ${esc(b.pickup_name)}</span><span><span class="dot dot-red"></span> ${esc(b.dropoff_name)}</span>
        <span>${ic("bus",17)} ${U.dirLabel(t.direction)} ${U.fmtTime(t.depart_time)}</span>
        <span>${ic("van",15)} ${esc(t.vehicle_name || "—")}</span>
        ${priceHtml(t, b.seats)}
        <span class="num">${ic("phone",14)} ${U.displayPhone(b.phone)}</span>
      </div>
      ${b.note ? `<div class="small muted">${ic("file",14)} ${esc(b.note)}</div>` : ""}
      <div class="p-actions">
        <a class="icon-btn" href="${U.telLink(b.phone)}">${ic("phone",15)} اتصال</a>
        <a class="icon-btn wa" href="${U.waLink(b.phone)}" target="_blank" rel="noopener">${ic("whatsapp",15)} واتساب</a>
        ${driverActions ? `
          <button class="icon-btn ${b.status === "boarded" ? "boarded" : ""}"
            onclick="App.setStatus('${b.id}','${b.status === "boarded" ? "booked" : "boarded"}')">${ic("check",15)} ركب</button>
          <button class="icon-btn ${b.status === "no_show" ? "noshow" : ""}"
            onclick="App.setStatus('${b.id}','${b.status === "no_show" ? "booked" : "no_show"}')">${ic("x",15)} لم يحضر</button>` : ""}
      </div>
    </div>
  </article>`;
}

function listToolbar(bookings, dateKey) {
  const trips = [...new Map(bookings.map((b) => [b.trip_id, b.trip])).values()].filter(Boolean);
  const seatsOf = (arr) => arr.reduce((s, b) => s + b.seats, 0);
  const all = bookings.filter((b) => S.tripFilter === "all" || b.trip_id === S.tripFilter);
  return `
  <div class="stats">
    <div class="stat"><div class="v">${seatsOf(all)}</div><div class="l">كل المقاعد</div></div>
    <div class="stat male"><div class="v">${seatsOf(all.filter((b) => b.gender === "male"))}</div><div class="l">ذكور</div></div>
    <div class="stat female"><div class="v">${seatsOf(all.filter((b) => b.gender === "female"))}</div><div class="l">إناث</div></div>
  </div>
  <div class="card toolbar">
    <div class="toolbar-row">
      <label class="small" style="font-weight:800">${ic("calendar",16)}</label>
      <input class="input date-input" type="date" value="${S[dateKey]}" onchange="App.setDate('${dateKey}', this.value)">
      <button class="btn ghost sm" onclick="App.setDate('${dateKey}','${U.tomorrow()}')">غداً</button>
      ${trips.length > 1 ? `<select class="input" onchange="App.setTripFilter(this.value)">
        <option value="all" ${S.tripFilter === "all" ? "selected" : ""}>كل الرحلات</option>
        ${trips.map((t) => `<option value="${t.id}" ${S.tripFilter === t.id ? "selected" : ""}>${esc(t.vehicle_name || "مركبة")} · ${U.dirLabel(t.direction)} ${U.fmtTime(t.depart_time)}</option>`).join("")}
      </select>` : ""}
    </div>
    <div class="chips">
      ${[["all", "الكل"], ["male", "ذكور"], ["female", "إناث"]].map(([v, l]) =>
        `<button class="chip ${S.gender === v ? "on" : ""}" onclick="App.setGender('${v}')">${l}<span class="count">${v === "all" ? seatsOf(all) : seatsOf(all.filter((b) => b.gender === v))}</span></button>`).join("")}
    </div>
    <div class="sort-label">${ic("pin",15)} فرز الحاجزين حسب:</div>
    <div class="chips sort-chips">
      ${[["dropoff", "مكان النزول في إدلب"], ["pickup", "مكان الصعود"], ["gender", "ذكور / إناث"], ["name", "الاسم"], ["time", "وقت الحجز"]]
        .map(([v, l]) => `<button class="chip ${S.sort === v ? "on" : ""}" onclick="App.setSort('${v}')">${l}</button>`).join("")}
    </div>
    <div class="toolbar-row">
      <input class="input" type="search" placeholder="بحث بالاسم أو الهاتف…" value="${esc(S.search)}"
             oninput="App.setSearch(this.value)">
    </div>
    <div class="toolbar-row">
      <button class="btn ghost sm" style="flex:1" onclick="App.exportExcel()">${ic("download",15)} تصدير Excel</button>
      <button class="btn ghost sm" style="flex:1" onclick="App.exportPdf()">${ic("file",15)} تصدير PDF</button>
    </div>
  </div>`;
}

function renderList(bookings, opts) {
  const { list, groups } = processList(bookings);
  if (!list.length) return `<div class="card empty"><span class="big">${ic("users", 42)}</span>لا ركاب مطابقين لهذا التاريخ/الفلتر.</div>`;
  if (groups) return groups.map((g) => `
    <div class="group-head">${ic("pin",15)} ${esc(g.title)}<span class="count">${g.items.reduce((s, b) => s + b.seats, 0)}</span></div>
    ${g.items.map((b) => passengerCard(b, opts)).join("")}`).join("");
  return list.map((b) => passengerCard(b, opts)).join("");
}

async function enrichPrices(bookings) {
  const settings = await DB.getSettings().catch(() => ({ seat_price: null, price_scope: null }));
  bookings.forEach((b) => { if (b.trip) { b.trip.display_price = settings.seat_price; b.trip.price_scope = settings.price_scope; } });
  return bookings;
}
async function viewDriver() {
  const [bookings, vehicles] = await Promise.all([
    enrichPrices(await DB.bookingsForDate(S.driverDate, { driverOnly: true })),
    DB.listVehicles().catch(() => [])]);
  const myVehicles = vehicles.filter((v) => v.driver_id === DB.user.id);
  const vehicleNames = [...new Set(bookings.map((b) => b.trip && b.trip.vehicle_name).filter(Boolean))];
  shell("ركاب الغد", `${DB.user.full_name}${vehicleNames.length ? " · " + vehicleNames.join("، ") : ""} — قائمتك مفروزة جاهزة قبل الانطلاق`, `
    ${myVehicles.map((v) => `<form class="card" onsubmit="return App.submitMyCapacity(event,'${v.id}')">
      <div class="section-title"><h2>${ic("bus",16)} ${esc(v.name)} — سعة مركبتك</h2>
      <span class="badge ok">${v.capacity ?? "—"} مقعداً</span></div>
      <div class="field"><label>السعة (مقعد)</label>
        <input class="input" type="number" id="my-cap-${v.id}" min="1" max="100" value="${v.capacity ?? ""}" required></div>
      <button class="btn block">حفظ السعة</button></form>`).join("")}
    <button class="btn coral block" onclick="App.driverTripForm()">${ic("bell",17)} رحلة إضافية بأي وقت + إرسال إشعار للمستخدمين</button>
    ${listToolbar(bookings, "driverDate")}
    <div class="section-title"><h2>${U.fmtDate(S.driverDate)}</h2>
      <span class="badge ok">${S.currentList.length} حجزاً</span></div>
    ${renderList(bookings, { driverActions: true })}
  `);
}

/* ============================ المدير ============================ */
async function viewAdmin() {
  const tmr = U.tomorrow();
  const [trips, bookings, settings] = await Promise.all([
    DB.listTrips(tmr), DB.bookingsForDate(tmr), DB.getSettings()]);
  trips.forEach((t) => (S.tripsCache[t.id] = t));
  const seats = bookings.reduce((sum, b) => sum + b.seats, 0);
  const capKnown = trips.filter((t) => t.capacity != null);
  const totalCap = capKnown.reduce((sum, t) => sum + t.capacity, 0);
  const latest = bookings.slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 5);
  const byDropoff = {};
  bookings.forEach((b) => { byDropoff[b.dropoff_name] = (byDropoff[b.dropoff_name] || 0) + b.seats; });
  shell("لوحة المدير", "رحلات الغد وحجوزات الطلاب والسائقين", `
    <div class="stats">
      <div class="stat"><div class="v">${trips.length}</div><div class="l">رحلات الغد</div></div>
      <div class="stat coral"><div class="v">${seats}</div><div class="l">مقعد محجوز</div></div>
      <div class="stat"><div class="v">${capKnown.length ? Math.max(0, totalCap - seats) : "—"}</div><div class="l">مقعد متبقٍّ</div></div>
      <div class="stat male"><div class="v">${bookings.filter((b) => b.gender === "male").reduce((sum, b) => sum + b.seats, 0)}</div><div class="l">ذكور</div></div>
      <div class="stat female"><div class="v">${bookings.filter((b) => b.gender === "female").reduce((sum, b) => sum + b.seats, 0)}</div><div class="l">إناث</div></div>
      <div class="stat"><div class="v">${bookings.length}</div><div class="l">حجز للغد</div></div>
    </div>
    <div class="card">
      <div class="section-title"><h2>${ic("bus",16)} رحلات الغد الثابتة والإضافية</h2>
        <button class="btn ghost sm" onclick="App.go('adminTrips')">كل الرحلات</button></div>
      ${trips.length ? trips.map((t) => `<div class="row-item">
        <span class="veh-ic">${ic("bus",20)}</span>
        <span class="grow"><b>${U.dirLabel(t.direction)} · ${U.fmtTime(t.depart_time)}</b>${t.is_extra ? ` <span class="badge coral">إضافية</span>` : ""}<br>
        <span class="small muted">${esc(t.vehicle_name || "مركبة غير مسندة")} · ${esc(t.driver_name || "السائق لم يُحدد بعد")} ·
        ${t.capacity == null ? "السعة لم تُحدد بعد" : `محجوز ${t.booked_seats || 0} من ${t.capacity}`}</span></span>
        <button class="btn ghost sm" onclick="App.notifyTrip('${t.id}')">${ic("bell",14)} إشعار</button>
      </div>`).join("") : `<p class="muted">لا رحلات غداً بعد.</p>`}
    </div>
    <div class="card">
      <div class="section-title"><h2>${ic("ticket",16)} آخر حجوزات الغد</h2>
        <button class="btn ghost sm" onclick="App.go('adminBookings')">كل الحجوزات</button></div>
      ${latest.length ? latest.map((b) => `<div class="row-item">
        <div class="p-avatar ${b.gender}" style="width:42px;height:42px">${esc((b.passenger_name || "؟")[0])}</div>
        <span class="grow"><b>${esc(b.passenger_name)}</b> · ${b.seats} مقعد<br>
        <span class="small muted">${esc(b.pickup_name)} ← ${esc(b.dropoff_name)} ·
        ${b.trip ? U.dirLabel(b.trip.direction) + " " + U.fmtTime(b.trip.depart_time) : ""}</span></span>
        ${b.phone ? `<a class="icon-btn wa" href="${U.waLink(b.phone)}" target="_blank" rel="noopener" aria-label="واتساب">${ic("whatsapp",16)}</a>` : ""}
      </div>`).join("") : `<p class="muted">لا حجوزات للغد بعد.</p>`}
      ${Object.keys(byDropoff).length ? `<div class="section-title" style="margin-top:.8rem"><h2>${ic("pin",15)} حسب مكان النزول</h2></div>
      ${Object.entries(byDropoff).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
        <div class="row-item"><span class="grow">${esc(k)}</span><span class="badge ok">${v} مقعداً</span></div>`).join("")}` : ""}
    </div>
    <form class="card" onsubmit="return App.saveSettings(event)">
      <div class="section-title"><h2>${ic("tag",16)} سعر المقعد</h2>
        ${settings.seat_price == null ? `<span class="badge warn">لم يُحدد بعد</span>` : ""}</div>
      <div class="grid2" style="margin-top:.7rem">
        <div class="field"><label for="set-price">السعر العام للمقعد (ل.س)</label>
          <input class="input" type="number" id="set-price" min="0" step="500"
                 value="${settings.seat_price ?? ""}" placeholder="غير محدد بعد"></div>
        <div class="field"><label for="set-scope">نطاق السعر</label>
          <select class="input" id="set-scope">
            <option value="" ${!settings.price_scope ? "selected" : ""}>غير محدد بعد</option>
            <option value="one_way" ${settings.price_scope === "one_way" ? "selected" : ""}>للاتجاه الواحد</option>
            <option value="round_trip" ${settings.price_scope === "round_trip" ? "selected" : ""}>للذهاب والعودة معاً</option>
          </select></div>
      </div>
      <button class="btn block">حفظ السعر</button>
    </form>
    <div class="grid2">
      <button class="btn ghost" onclick="App.editTrip()">${ic("plus",15)} رحلة إضافية</button>
      <button class="btn ghost" onclick="App.go('users')">${ic("users",16)} المستخدمون</button>
    </div>
  `);
}

async function viewVehicles() {
  const [vehicles, users] = await Promise.all([DB.listVehicles(), DB.listUsers()]);
  const drivers = users.filter((u) => u.role === "driver" || u.role === "admin");
  S.vehiclesCache = vehicles;
  shell("المركبات والسائقون", "اضبط السعة واربط حساب كل سائق بمركبته", `
    ${vehicles.map((v) => `<form class="card" onsubmit="return App.submitVehicle(event,'${v.id}')">
      <div class="section-title">
        <h2>${ic(v.type === "bus" ? "bus" : "van", 22)} ${esc(v.name)}</h2>
        <span class="badge ${v.capacity == null ? "warn" : "ok"}">${v.capacity == null ? "السعة لم تُحدد بعد" : `السعة ${v.capacity}${DB.demo ? " تجريبية" : ""}`}</span>
      </div>
      <div class="grid2">
        <div class="field"><label>اسم السائق الثابت</label>
          <input class="input" id="v-driver-name-${v.id}" value="${esc(v.driver_name || "")}"
                 placeholder="لم يُحدد بعد"></div>
        <div class="field"><label>حساب السائق المربوط</label>
          <select class="input" id="v-driver-${v.id}">
            <option value="">— غير مربوط بعد —</option>
            ${drivers.map((d) => `<option value="${d.id}" data-name="${esc(d.full_name)}" ${d.id === v.driver_id ? "selected" : ""}>${esc(d.full_name)} (${U.roleLabel(d.role)})</option>`).join("")}
          </select></div>
      </div>
      <div class="grid2">
        <div class="field"><label>السعة (مقعد)</label>
          <input class="input" type="number" id="v-cap-${v.id}" min="1" max="100"
                 value="${v.capacity ?? ""}" placeholder="لم تُحدد بعد">
          <span class="hint">اتركها فارغة إن لم تُعرف بعد — لن يُخترع رقم.</span></div>
        <div class="field"><label>الحالة</label>
          <select class="input" id="v-active-${v.id}">
            <option value="1" ${v.is_active ? "selected" : ""}>نشطة</option>
            <option value="0" ${!v.is_active ? "selected" : ""}>موقوفة</option>
          </select></div>
      </div>
      <button class="btn block">حفظ ${esc(v.name)}</button>
    </form>`).join("")}
  `);
}

async function viewAdminTrips() {
  const trips = await DB.listTrips(S.adminDate);
  trips.forEach((t) => (S.tripsCache[t.id] = t));
  shell("إدارة الرحلات", "الثابتة 7:00 و15:00 تُنشأ تلقائياً — هنا الإضافية فقط", `
    <div class="toolbar-row">
      <input class="input date-input" type="date" value="${S.adminDate}" onchange="App.setDate('adminDate', this.value)">
      <button class="btn ghost sm" onclick="App.setDate('adminDate','${U.tomorrow()}')">غداً</button>
      <button class="btn coral sm" style="margin-inline-start:auto" onclick="App.editTrip()">${ic("plus",15)} رحلة إضافية</button>
    </div>
    ${trips.length ? trips.map((t) => tripCard(t, { admin: true })).join("")
      : `<div class="card empty"><span class="big">${ic("bus", 42)}</span>لا رحلات في هذا التاريخ.</div>`}
  `);
}

async function viewAdminBookings() {
  const bookings = await enrichPrices(await DB.bookingsForDate(S.adminDate));
  shell("كل الحجوزات", "فلترة وفرز وتصدير Excel / PDF", `
    ${listToolbar(bookings, "adminDate")}
    <div class="section-title"><h2>${U.fmtDate(S.adminDate)}</h2>
      <span class="badge ok">${S.currentList.length} حجزاً</span></div>
    ${renderList(bookings, { driverActions: true })}
  `);
}

async function viewLocations() {
  const locs = await DB.listLocations();
  S.locations = locs;
  const row = (l) => `<div class="row-item">
        <span class="dot ${l.zone === "idlib" ? "dot-red" : "dot-green"}"></span>
        <span class="grow"><b>${esc(l.name)}</b><br>
          <span class="small muted">${l.zone === "bilyon" ? "بليون" : l.zone === "idlib" ? "إدلب" : "منطقة غير مضبوطة"} · ترتيب ${l.sort_order}${l.is_active ? "" : " · موقوف"}</span></span>
        <label class="switch" title="تفعيل/إيقاف"><input type="checkbox" ${l.is_active ? "checked" : ""}
          onchange="App.toggleLocation('${l.id}', this.checked)"><i></i></label>
        <button class="btn ghost sm" onclick="App.editLocation('${l.id}')">${ic("pencil", 15)}</button>
      </div>`;
  shell("نقاط الصعود والنزول", "نقاط بليون المعتمدة ونقاط إدلب المعتمدة", `
    <button class="btn coral block" onclick="App.editLocation()">${ic("plus",15)} نقطة جديدة</button>
    <div class="card">
      <div class="section-title"><h2><span class="dot dot-green"></span> نقاط بليون (${locs.filter((l) => l.zone === "bilyon").length})</h2></div>
      ${locs.filter((l) => l.zone === "bilyon").map(row).join("") || `<p class="muted">لا نقاط.</p>`}
    </div>
    <div class="card">
      <div class="section-title"><h2><span class="dot dot-red"></span> نقاط إدلب (${locs.filter((l) => l.zone === "idlib").length})</h2></div>
      ${locs.filter((l) => l.zone === "idlib").map(row).join("") || `<p class="muted">لا نقاط.</p>`}
    </div>
    ${locs.some((l) => !l.zone) ? `<div class="card">
      <div class="section-title"><h2>نقاط قديمة موقوفة</h2></div>
      ${locs.filter((l) => !l.zone).map(row).join("")}</div>` : ""}
    <p class="small muted">ذهاباً: الصعود من نقاط بليون والنزول عند نقاط إدلب. عودةً: العكس.</p>
  `);
}

async function viewUsers() {
  const [users, vehicles] = await Promise.all([DB.listUsers(), DB.listVehicles().catch(() => [])]);
  S.usersCache = users;
  const vehicleOf = (u) => vehicles.find((v) => v.driver_id === u.id);
  shell("المستخدمون", "تعديل البيانات وكلمة المرور والحذف والواتساب", `
    <div class="card">
      ${users.map((u) => `<div class="row-item user-row">
        <div class="p-avatar ${u.gender || ""}" style="width:44px;height:44px">${esc((u.full_name || "؟")[0])}</div>
        <span class="grow"><b>${esc(u.full_name)}</b>
          <span class="badge ok">${U.roleLabel(u.role)}</span>
          ${u.gender ? `<span class="badge ${u.gender}">${U.genderLabel(u.gender)}</span>` : `<span class="badge warn">ملف غير مكتمل</span>`}<br>
          <span class="small muted num">${u.phone ? U.displayPhone(u.phone) : "بدون هاتف بعد"}</span>
          ${vehicleOf(u) ? `<br><span class="small muted">${ic("van",15)} سائق ${esc(vehicleOf(u).name)}</span>` : ""}</span>
        <span class="user-actions">
          ${u.phone ? `<a class="icon-btn wa" href="${U.waLink(u.phone)}" target="_blank" rel="noopener" title="واتساب" aria-label="واتساب ${esc(u.full_name)}">${ic("whatsapp",17)}</a>` : ""}
          <button class="icon-btn" onclick="App.editUser('${u.id}')" title="تعديل البيانات وكلمة المرور" aria-label="تعديل ${esc(u.full_name)}">${ic("pencil",16)}</button>
          ${u.id !== DB.user.id ? `<button class="icon-btn noshow" onclick="App.deleteUser('${u.id}')" title="حذف المستخدم" aria-label="حذف ${esc(u.full_name)}">${ic("trash",16)}</button>` : ""}
        </span>
      </div>`).join("")}
    </div>
  `);
}

function userForm(u) {
  openSheet(`
    <h2>${ic("user",20)} تعديل مستخدم</h2>
    <p class="sub">${esc(u.full_name)} — البيانات والدور وكلمة المرور.</p>
    <form onsubmit="return App.submitUser(event,'${u.id}')">
      <div class="field"><label>الاسم الكامل</label>
        <input class="input" id="u-name" required value="${esc(u.full_name)}"></div>
      <div class="field"><label>رقم الهاتف</label>
        <input class="input" id="u-phone" dir="ltr" inputmode="tel" value="${u.phone ? U.displayPhone(u.phone) : ""}" placeholder="09xxxxxxxx"></div>
      <div class="grid2">
        <div class="field"><label>الجنس</label>
          <div class="seg" id="u-gender">
            <button type="button" class="${u.gender === "male" ? "on" : ""}" data-g="male" onclick="App.pickGender(this)">ذكر</button>
            <button type="button" class="${u.gender === "female" ? "on" : ""}" data-g="female" onclick="App.pickGender(this)">أنثى</button>
          </div></div>
        <div class="field"><label>الدور</label>
          <select class="input" id="u-role" ${u.id === DB.user.id ? "disabled" : ""}>
            ${[["passenger","راكب"],["driver","سائق"],["admin","مدير"]]
              .map(([v,l]) => `<option value="${v}" ${u.role === v ? "selected" : ""}>${l}</option>`).join("")}
          </select></div>
      </div>
      <button class="btn block">حفظ البيانات</button>
    </form>
    ${u.id !== DB.user.id ? `
    <form onsubmit="return App.submitUserPassword(event,'${u.id}')" style="margin-top:1.1rem">
      <div class="field"><label>كلمة مرور جديدة للمستخدم</label>
        <input class="input" id="u-pass" type="password" dir="ltr" minlength="8" required
               autocomplete="new-password" placeholder="8 أحرف على الأقل">
        <span class="hint">تتغيّر فوراً وتُلغى جلساته الحالية، فيدخل بها مع بريده.</span></div>
      <button class="btn ghost block">${ic("lock",16)} تعيين كلمة المرور</button>
    </form>` : ""}
  `);
}

/* ============================ حسابي ============================ */
function viewProfile() {
  const u = DB.user;
  shell("حسابي", "بياناتك كما تظهر للسائق عند الحجز", `
    <div class="card" style="text-align:center">
      <div class="p-avatar ${u.gender}" style="width:76px;height:76px;font-size:2rem;margin:0 auto .6rem;border-radius:24px">${esc((u.full_name || "؟")[0])}</div>
      <h2>${esc(u.full_name)}</h2>
      <p class="muted" style="margin:.3rem 0">
        <span class="badge ok">${U.roleLabel(u.role)}</span>
        <span class="badge ${u.gender}">${U.genderLabel(u.gender)}</span>
        <span class="num">${ic("phone",14)} ${U.displayPhone(u.phone)}</span></p>
    </div>
    <form class="card" onsubmit="return App.saveProfile(event)">
      <div class="field"><label for="p-name">الاسم الكامل</label>
        <input class="input" id="p-name" value="${esc(u.full_name)}" required></div>
      <div class="field"><label for="p-phone">رقم الهاتف (يظهر للسائق)</label>
        <input class="input" id="p-phone" dir="ltr" inputmode="tel" required
               value="${U.displayPhone(u.phone)}"></div>
      <div class="field"><label>الجنس</label>
        <div class="seg" id="p-gender">
          <button type="button" class="${u.gender === "male" ? "on" : ""}" data-g="male" onclick="App.pickGender(this)">ذكر</button>
          <button type="button" class="${u.gender === "female" ? "on" : ""}" data-g="female" onclick="App.pickGender(this)">أنثى</button>
        </div></div>
      <button class="btn block">حفظ التعديلات</button>
    </form>
    ${DB.demo ? `<button class="btn ghost block" onclick="App.resetDemo()">إعادة تعيين البيانات التجريبية</button>` : ""}
    <div class="card menu-card">
      <h3 style="margin:0 0 .4rem">التواصل والدعم</h3>
      <button class="menu-row" onclick="App.go('devContact')">
        <span class="menu-ic">${ic("headset", 20)}</span>
        <span class="menu-txt">التواصل مع المطور<small>واتساب · فيسبوك · إنستغرام</small></span>
        ${ic("chev", 18)}
      </button>
    </div>
    <button class="btn danger block lg" onclick="App.signOut()">${ic("logout", 18)} تسجيل الخروج</button>
  `);
}


/* ============================ التواصل مع المطور ============================ */
function viewDevContact() {
  const rows = [
    ["whatsapp", "واتساب", "+963 944 349 692", "https://wa.me/963944349692", "#25D366"],
    ["facebook", "فيسبوك", "محمد الشيخ", "https://www.facebook.com/profile.php?id=100069691036714&mibextid=ZbWKwL", "#1877F2"],
    ["instagram", "إنستغرام", "mh_m.d6", "https://www.instagram.com/mh_m.d6", "#E1306C"],
  ];
  shell("التواصل مع المطور", "برمجة وتطوير محمد الشيخ — اختر وسيلة التواصل", `
    <div class="card" style="text-align:center">
      <img src="./assets/logo.png" alt="" style="width:84px;height:84px;object-fit:contain">
      <h2>محمد الشيخ</h2>
      <p class="muted" style="margin:.3rem 0">مطوّر تطبيق الفحام للنقل الجامعي</p>
    </div>
    <div class="card menu-card">
      ${rows.map(([icon, label, sub, href, color]) => `
      <a class="menu-row" href="${href}" target="_blank" rel="noopener">
        <span class="menu-ic" style="color:${color}">${ic(icon, 22)}</span>
        <span class="menu-txt">${label}<small dir="auto">${sub}</small></span>
        ${ic("chev", 18)}
      </a>`).join("")}
    </div>
    <button class="btn ghost block" onclick="App.go('profile')">عودة إلى حسابي</button>
  `);
}


/* ============================ الإشعارات ============================ */
function viewNotifications() {
  const list = S.notifications;
  const canAsk = "Notification" in window && Notification.permission === "default";
  shell("الإشعارات", "رحلات أعلنها السائقون — اضغط للحجز", `
    ${canAsk ? `<button class="btn ghost block" onclick="App.askBrowserNotifications()">${ic("bell",16)} تفعيل إشعارات المتصفح عند فتح التطبيق</button>` : ""}
    ${list.length ? list.map((n) => `
      <button class="card notif ${n.read || n.created_by === DB.user.id ? "" : "unread"}" onclick="App.openNotification('${n.id}')">
        <span class="menu-ic">${ic("bell",20)}</span>
        <span class="menu-txt"><b>${esc(n.title)}</b><small>${esc(n.body)}</small>
        <small>${new Date(n.created_at).toLocaleString("ar-SY", { dateStyle: "medium", timeStyle: "short" })}</small></span>
        ${n.read || n.created_by === DB.user.id ? "" : `<span class="dot dot-red"></span>`}
      </button>`).join("")
      : `<div class="card empty"><span class="big">${ic("bell",42)}</span>لا إشعارات بعد.</div>`}
    ${S.unread ? `<button class="btn ghost block" onclick="App.markAllRead()">تعليم الكل كمقروء</button>` : ""}
  `);
}

function driverTripForm() {
  const now = new Date(Date.now() + 60 * 60000);
  const hhmm = `${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;
  openSheet(`
    <h2>${ic("bell",20)} رحلة إضافية وإشعار</h2>
    <p class="sub">حدّد وقت رحلة مركبتك واتجاهها، وسيصل إشعار لكل المستخدمين داخل التطبيق.</p>
    <form onsubmit="return App.submitDriverTrip(event)">
      <div class="field"><label>اليوم</label>
        <div class="seg" id="d-date">
          <button type="button" class="on" data-g="${U.today()}" onclick="App.pickGender(this)">اليوم</button>
          <button type="button" data-g="${U.tomorrow()}" onclick="App.pickGender(this)">غداً</button>
        </div></div>
      <div class="field"><label>الاتجاه</label>
        <div class="seg" id="d-dir">
          <button type="button" data-g="bilyon_idlib" onclick="App.pickGender(this)">بليون ← إدلب</button>
          <button type="button" class="on" data-g="idlib_bilyon" onclick="App.pickGender(this)">إدلب ← بليون</button>
        </div></div>
      <div class="field"><label>وقت الانطلاق</label>
        <input class="input" type="time" id="d-time" required value="${hhmm}"></div>
      <div class="field"><label>ملاحظة (اختيارية)</label>
        <input class="input" id="d-note" placeholder="مثال: عودة بعد انتهاء المحاضرات"></div>
      <button class="btn coral block" id="d-btn">${ic("bell",17)} إنشاء الرحلة وإرسال إشعار للمستخدمين</button>
    </form>`);
}

/* ============================ أوراق سفلية (نماذج) ============================ */
function openSheet(html) {
  document.getElementById("sheet-root").innerHTML = `
    <div class="sheet-backdrop" onclick="if(event.target===this)App.closeSheet()">
      <div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</div>
    </div>`;
}
function closeSheet() { document.getElementById("sheet-root").innerHTML = ""; }

async function tripForm(trip) {
  const [locs, users, vehicles, settings] = await Promise.all([
    DB.listLocations(true), DB.listUsers().catch(() => []), DB.listVehicles(), DB.getSettings()]);
  const drivers = users.filter((u) => u.role === "driver" || u.role === "admin");
  const t = trip || { trip_date: U.tomorrow(), depart_time: "15:00", arrive_time: "",
    direction: "idlib_bilyon", origin_name: "مدينة إدلب", vehicle_id: vehicles[0]?.id || "",
    driver_id: vehicles[0]?.driver_id || "", driver_name: vehicles[0]?.driver_name || "",
    capacity: vehicles[0]?.capacity ?? "", price: "", booking_close_at: "", status: "open", notes: "" };
  const closeLocal = t.booking_close_at
    ? new Date(new Date(t.booking_close_at).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
    : U.defaultClose(t.trip_date);
  openSheet(`
    <h2>${trip ? "تعديل رحلة" : "رحلة إضافية / عودة متغيرة"}</h2>
    <p class="sub">الثابتة 7:00 و15:00 تُنشأ تلقائياً. هنا رحلة إضافية أو تعديل رحلة.</p>
    <form onsubmit="return App.submitTrip(event,'${trip ? trip.id : ""}')">
      <div class="grid2">
        <div class="field"><label>التاريخ</label>
          <input class="input" type="date" id="t-date" required value="${t.trip_date}"
                 onchange="document.getElementById('t-close').value = U.defaultClose(this.value)"></div>
        <div class="field"><label>المركبة</label>
          <select class="input" id="t-vehicle" onchange="App.tripVehicleChanged(this)">
            <option value="">— بدون مركبة —</option>
            ${vehicles.map((v) => `<option value="${v.id}" data-name="${esc(v.name)}"
              data-driver-id="${v.driver_id || ""}" data-driver-name="${esc(v.driver_name || "")}"
              data-capacity="${v.capacity ?? ""}" ${v.id === t.vehicle_id ? "selected" : ""}>
              ${esc(v.name)} · ${esc(v.driver_name || "السائق لم يُحدد بعد")}</option>`).join("")}
          </select></div>
      </div>
      <div class="field"><label>الاتجاه</label>
        <div class="seg" id="t-dir">
          <button type="button" class="${t.direction === "bilyon_idlib" ? "on" : ""}" data-g="bilyon_idlib" onclick="App.pickGender(this)">بليون ← إدلب</button>
          <button type="button" class="${t.direction === "idlib_bilyon" ? "on" : ""}" data-g="idlib_bilyon" onclick="App.pickGender(this)">إدلب ← بليون</button>
        </div></div>
      <div class="grid2">
        <div class="field"><label>وقت الانطلاق</label>
          <input class="input" type="time" id="t-time" required value="${String(t.depart_time).slice(0, 5)}"></div>
        <div class="field"><label>الوصول المتوقع (اختياري)</label>
          <input class="input" type="time" id="t-arrive" value="${t.arrive_time ? String(t.arrive_time).slice(0, 5) : ""}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>منطقة الانطلاق</label>
          <select class="input" id="t-origin">
            ${["بلدة بليون", "مدينة إدلب", ...locs.map((l) => l.name)].map((name) =>
              `<option ${name === t.origin_name ? "selected" : ""}>${esc(name)}</option>`).join("")}
          </select></div>
        <div class="field"><label>السائق المسند</label>
          <select class="input" id="t-driver">
            <option value="" data-name="${esc(t.driver_name || "")}">— ${esc(t.driver_name || "بدون سائق بعد")} (غير مربوط) —</option>
            ${drivers.map((d) => `<option value="${d.id}" data-name="${esc(d.full_name)}" ${d.id === t.driver_id ? "selected" : ""}>${esc(d.full_name)}</option>`).join("")}
          </select></div>
      </div>
      <div class="grid2">
        <div class="field"><label>السعة (مقعد)</label>
          <input class="input" type="number" id="t-cap" min="1" max="100" value="${t.capacity ?? ""}" placeholder="لم تُحدد بعد">
          <span class="hint">فارغة = السعة لم تُحدد بعد والحجز مغلق.</span></div>
        <div class="field"><label>سعر خاص بالرحلة (ل.س)</label>
          <input class="input" type="number" id="t-price" min="0" step="500" value="${t.price ?? ""}"
                 placeholder="${settings.seat_price == null ? "السعر العام غير محدد بعد" : "العام: " + settings.seat_price}">
          <span class="hint">فارغ = يستخدم السعر العام من اللوحة.</span></div>
      </div>
      <div class="field"><label>إغلاق الحجز/التعديل/الإلغاء</label>
        <input class="input" type="datetime-local" id="t-close" required value="${closeLocal}"></div>
      <div class="field"><label>ملاحظات</label>
        <input class="input" id="t-notes" value="${esc(t.notes || "")}" placeholder="مثال: عودة إضافية بعد انتهاء المحاضرات"></div>
      <button class="btn coral block">${trip ? "حفظ التعديلات" : "إنشاء الرحلة"}</button>
    </form>`);
}

function locationForm(loc) {
  const l = loc || { name: "", kind: "both", zone: "bilyon", sort_order: (S.locations.length + 1), is_active: true };
  openSheet(`
    <h2>${loc ? "تعديل نقطة" : "نقطة جديدة"}</h2>
    <p class="sub">نقاط بليون للصعود ذهاباً والنزول عودةً، ونقاط إدلب عكسها.</p>
    <form onsubmit="return App.submitLocation(event,'${loc ? loc.id : ""}')">
      <div class="field"><label>اسم النقطة</label>
        <input class="input" id="l-name" required value="${esc(l.name)}" placeholder="مثال: ساحة القرية"></div>
      <div class="grid2">
        <div class="field"><label>المنطقة</label>
          <select class="input" id="l-zone">
            <option value="bilyon" ${l.zone === "bilyon" ? "selected" : ""}>بليون</option>
            <option value="idlib" ${l.zone === "idlib" ? "selected" : ""}>إدلب</option>
          </select></div>
        <div class="field"><label>الترتيب</label>
          <input class="input" type="number" id="l-sort" value="${l.sort_order}" min="0"></div>
      </div>
      <button class="btn coral block">${loc ? "حفظ" : "إضافة النقطة"}</button>
      ${loc ? `<button type="button" class="btn danger block" style="margin-top:.6rem"
                onclick="App.deleteLocation('${loc.id}')">حذف النقطة</button>` : ""}
    </form>`);
}

/* ============================ الأفعال ============================ */
const segValue = (id) => document.querySelector(`#${id} button.on`)?.dataset.g;

const App = {
  go(view) { S.view = view; S.tripFilter = "all"; render(); },
  pickGender(btn) {
    btn.parentElement.querySelectorAll("button").forEach((b) => b.classList.remove("on"));
    btn.classList.add("on");
  },
  async demoSwitch(role) {
    DB.demoEnter(role);
    S.view = { passenger: "trips", driver: "driver", admin: "admin", new: "trips" }[role];
    S.gender = "all"; S.search = ""; S.tripFilter = "all";
    render();
  },
  authTab(tab) { S.authTab = tab; renderAuth(); },
  togglePass(id, btn) {
    const input = document.getElementById(id);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.innerHTML = ic(show ? "eyeOff" : "eye", 19);
    btn.setAttribute("aria-label", show ? "إخفاء كلمة السر" : "إظهار كلمة السر");
    input.focus();
  },
  authMsg(html, ok = false) {
    const el = document.getElementById("auth-msg");
    if (el) el.innerHTML = html ? `<div class="${ok ? "form-ok" : "form-error"}">${html}</div>` : "";
  },
  async googleLogin() {
    const btn = document.getElementById("google-btn");
    const original = btn.innerHTML;
    btn.disabled = true; btn.textContent = "جارٍ التحويل إلى Google…";
    try { await DB.signInWithGoogle(); }
    catch (e) {
      App.authMsg(esc(e.message));
      btn.disabled = false; btn.innerHTML = original;
    }
  },
  async submitLogin(ev) {
    ev.preventDefault();
    const email = document.getElementById("a-email").value.trim().toLowerCase();
    const password = document.getElementById("a-pass").value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { App.authMsg("أدخل بريداً إلكترونياً صحيحاً."); return false; }
    if (!password) { App.authMsg("أدخل كلمة السر."); return false; }
    const btn = document.getElementById("a-btn");
    btn.disabled = true; btn.textContent = "جارٍ تسجيل الدخول…";
    try {
      await DB.signInWithEmail({ email, password });
      toast("أهلاً بعودتك");
      S.view = { passenger: "trips", driver: "driver", admin: "admin" }[DB.user.role] || "trips";
      render();
    } catch (e) {
      App.authMsg(esc(e.message));
      btn.disabled = false; btn.textContent = "تسجيل الدخول";
    }
    return false;
  },
  async submitRegister(ev) {
    ev.preventDefault();
    const full_name = document.getElementById("r-name").value.trim();
    const email = document.getElementById("r-email").value.trim().toLowerCase();
    const password = document.getElementById("r-pass").value;
    const confirm = document.getElementById("r-pass2").value;
    if (full_name.length < 2) { App.authMsg("أدخل اسمك الكامل كما سيظهر للسائق."); return false; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { App.authMsg("أدخل بريداً إلكترونياً صحيحاً."); return false; }
    if (password.length < 6) { App.authMsg("كلمة السر قصيرة — اختر 6 أحرف على الأقل، ويفضّل أكثر."); return false; }
    if (password !== confirm) { App.authMsg("كلمتا السر غير متطابقتين — أعد كتابتهما."); return false; }
    const btn = document.getElementById("a-btn");
    btn.disabled = true; btn.textContent = "جارٍ إنشاء الحساب…";
    try {
      const { needsConfirm } = await DB.signUpWithEmail({ full_name, email, password });
      if (needsConfirm) {
        S.authTab = "login";
        renderAuth();
        App.authMsg(`أُنشئ حسابك. أرسلنا رسالة تأكيد إلى <b dir="ltr">${esc(email)}</b> — افتحها واضغط رابط التأكيد، ثم سجّل الدخول هنا. إن لم تجدها ابحث في البريد غير المرغوب.`, true);
        return false;
      }
      toast("أُنشئ حسابك — أكمل ملفك بخطوة واحدة");
      S.view = "trips";
      render();
    } catch (e) {
      App.authMsg(esc(e.message));
      btn.disabled = false; btn.textContent = "إنشاء الحساب";
    }
    return false;
  },
  async submitForgot(ev) {
    ev.preventDefault();
    const email = document.getElementById("f-email").value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { App.authMsg("أدخل بريداً إلكترونياً صحيحاً."); return false; }
    const btn = document.getElementById("a-btn");
    btn.disabled = true; btn.textContent = "جارٍ الإرسال…";
    try {
      await DB.resetPassword(email);
      App.authMsg(DB.demo
        ? "في وضع المعاينة لا تُرسل رسائل فعلية — في التطبيق الحقيقي يصلك رابط الاستعادة إلى بريدك."
        : `إن كان هذا البريد مسجّلاً لدينا، ستصلك رسالة فيها رابط تعيين كلمة سر جديدة. افتح الرابط من نفس الجهاز ثم عيّن كلمة السر.`, true);
    } catch (e) { App.authMsg(esc(e.message)); }
    btn.disabled = false; btn.textContent = "إرسال رابط الاستعادة";
    return false;
  },
  async submitRecovery(ev) {
    ev.preventDefault();
    const password = document.getElementById("n-pass").value;
    const confirm = document.getElementById("n-pass2").value;
    if (password.length < 6) { App.authMsg("كلمة السر قصيرة — اختر 6 أحرف على الأقل."); return false; }
    if (password !== confirm) { App.authMsg("كلمتا السر غير متطابقتين."); return false; }
    const btn = document.getElementById("a-btn");
    btn.disabled = true; btn.textContent = "جارٍ الحفظ…";
    try {
      await DB.updatePassword(password);
      toast("حُفظت كلمة السر الجديدة");
      S.view = "trips";
      render();
    } catch (e) {
      App.authMsg(esc(e.message));
      btn.disabled = false; btn.textContent = "حفظ كلمة السر والدخول";
    }
    return false;
  },
  async submitComplete(ev) {
    ev.preventDefault();
    const phone = U.normPhone(document.getElementById("c-phone").value);
    if (!phone) {
      App.authMsg("رقم الهاتف غير صحيح — أدخل رقماً سورياً مثل 09xxxxxxxx");
      return false;
    }
    const btn = document.getElementById("c-btn");
    btn.disabled = true; btn.textContent = "لحظة…";
    try {
      await DB.completeProfile({
        full_name: document.getElementById("c-name").value.trim(),
        phone, gender: segValue("c-gender") || "male",
      });
      toast("اكتمل ملفك — يمكنك الحجز الآن");
      S.view = { passenger: "trips", driver: "driver", admin: "admin" }[DB.user.role] || "trips";
      render();
    } catch (e) {
      App.authMsg(esc(e.message));
      btn.disabled = false; btn.innerHTML = `حفظ والبدء بالحجز ${ic("bus", 19)}`;
    }
    return false;
  },
  /* خروج موثوق: تُصفَّر حالة الواجهة كلها وتظهر شاشة الدخول فوراً مهما حدث */
  async signOut() {
    closeSheet();
    try { await DB.signOut(); } catch (e) { console.warn(e); }
    DB.user = null;
    S.view = "trips"; S.authTab = "login"; S.search = ""; S.gender = "all";
    S.tripFilter = "all"; S.dirFilter = "all"; S.currentList = []; S.currentGroups = null;
    render();
    toast("سجّلت الخروج — يمكنك الدخول مجدداً بأي حساب");
  },
  resetDemo() {
    localStorage.removeItem("fahham_demo_v2");
    location.reload();
  },

  setDate(key, value) { if (value) { S[key] = value; S.tripFilter = "all"; render(); } },
  setDir(v) { S.dirFilter = v; render(); },
  setGender(v) { S.gender = v; render(); },
  setSort(v) { S.sort = v; render(); },
  setTripFilter(v) { S.tripFilter = v; render(); },
  setSearch(v) {
    S.search = v;
    /* إعادة رسم القائمة فقط حتى لا يفقد حقل البحث التركيز */
    clearTimeout(App._searchT);
    App._searchT = setTimeout(async () => {
      const isDriver = S.view === "driver";
      const bookings = await enrichPrices(await DB.bookingsForDate(isDriver ? S.driverDate : S.adminDate, { driverOnly: isDriver }));
      const main = document.querySelector("main");
      const keep = main.querySelectorAll(":scope > .stats, :scope > .card.toolbar, :scope > .section-title");
      [...main.children].forEach((el) => { if (![...keep].includes(el)) el.remove(); });
      main.insertAdjacentHTML("beforeend", renderList(bookings, { driverActions: true }));
      const badge = main.querySelector(".section-title .badge");
      if (badge) badge.textContent = `${S.currentList.length} حجزاً`;
    }, 250);
  },

  openBooking, closeSheet,
  editBooking: openEditBooking,
  async submitBooking(ev, tripId, bookingId = "") {
    ev.preventDefault();
    const btn = document.getElementById("b-btn");
    btn.disabled = true; btn.textContent = bookingId ? "جارٍ حفظ التعديل…" : "جارٍ تأكيد الحجز…";
    try {
      const payload = {
        pickup_name: document.getElementById("b-pickup").value,
        dropoff_name: document.getElementById("b-dropoff").value,
        gender: segValue("b-gender") || DB.user.gender,
        seats: Number(document.getElementById("b-seats").value),
        note: document.getElementById("b-note").value.trim(),
      };
      if (bookingId) await DB.updateBooking(bookingId, payload);
      else await DB.book(S.tripsCache[tripId], payload);
      closeSheet();
      toast(bookingId ? "حُفظ تعديل حجزك" : "تم حجز مقعدك بنجاح");
      S.view = "my"; render();
    } catch (e) { fail(e); btn.disabled = false; btn.textContent = bookingId ? "حفظ تعديل الحجز" : "تأكيد الحجز"; }
    return false;
  },
  async cancelBooking(id) {
    if (!confirm("إلغاء هذا الحجز؟")) return;
    try { await DB.cancelBooking(id); toast("أُلغي الحجز"); render(); } catch (e) { fail(e); }
  },
  async setStatus(id, status) {
    try { await DB.setBookingStatus(id, status); render(); } catch (e) { fail(e); }
  },

  driverTripForm() { driverTripForm(); },
  async submitDriverTrip(ev) {
    ev.preventDefault();
    const btn = document.getElementById("d-btn");
    btn.disabled = true; btn.textContent = "جارٍ الإنشاء والإرسال…";
    try {
      await DB.driverCreateTrip({
        trip_date: segValue("d-date") || U.today(),
        depart_time: document.getElementById("d-time").value,
        direction: segValue("d-dir") || "idlib_bilyon",
        note: document.getElementById("d-note").value.trim(),
      });
      closeSheet();
      toast("أُنشئت الرحلة وأُرسل الإشعار للمستخدمين");
      S.driverDate = segValue("d-date") || U.today();
      render();
    } catch (e) { fail(e); btn.disabled = false; btn.textContent = "إنشاء الرحلة وإرسال إشعار للمستخدمين"; }
    return false;
  },
  async notifyTrip(id) {
    if (!confirm("إرسال إشعار لكل المستخدمين عن هذه الرحلة؟")) return;
    try { await DB.notifyTrip(id); toast("أُرسل الإشعار للمستخدمين"); render(); }
    catch (e) { fail(e); }
  },
  async openNotification(id) {
    const n = S.notifications.find((x) => x.id === id);
    try { await DB.markNotificationRead(id); } catch (e) { console.warn(e); }
    S.view = "trips";
    await render();
    if (n && n.trip_id && S.tripsCache[n.trip_id]) {
      const t = S.tripsCache[n.trip_id];
      if (!U.isClosed(t) && t.capacity != null) await bookingSheet(t);
    }
  },
  async markAllRead() {
    try {
      await DB.markAllNotificationsRead(S.notifications.filter((n) => !n.read).map((n) => n.id));
      render();
    } catch (e) { fail(e); }
  },
  async askBrowserNotifications() {
    try {
      const r = await Notification.requestPermission();
      toast(r === "granted" ? "فُعّلت إشعارات المتصفح" : "لم تُفعّل إشعارات المتصفح", r !== "granted");
      render();
    } catch (e) { fail(e); }
  },
  editUser(id) { const u = S.usersCache.find((x) => x.id === id); if (u) userForm(u); },
  async submitUser(ev, id) {
    ev.preventDefault();
    const rawPhone = document.getElementById("u-phone").value.trim();
    const phone = rawPhone ? U.normPhone(rawPhone) : null;
    if (rawPhone && !phone) { toast("رقم الهاتف غير صحيح", true); return false; }
    const roleEl = document.getElementById("u-role");
    try {
      await DB.adminUpdateUser(id, {
        full_name: document.getElementById("u-name").value.trim(),
        phone, gender: segValue("u-gender") || null,
        role: roleEl.disabled ? DB.user.role : roleEl.value,
      });
      closeSheet(); toast("حُفظت بيانات المستخدم"); render();
    } catch (e) { fail(e); }
    return false;
  },
  async submitUserPassword(ev, id) {
    ev.preventDefault();
    const password = document.getElementById("u-pass").value;
    if (password.length < 8) { toast("كلمة المرور 8 أحرف على الأقل", true); return false; }
    try {
      await DB.adminSetUserPassword(id, password);
      closeSheet(); toast("عُيّنت كلمة المرور الجديدة للمستخدم");
    } catch (e) { fail(e); }
    return false;
  },
  async deleteUser(id) {
    const u = S.usersCache.find((x) => x.id === id);
    if (!confirm(`حذف حساب ${u ? u.full_name : "المستخدم"} نهائياً؟\nستبقى حجوزاته السابقة في القوائم دون حساب.`)) return;
    try { await DB.adminDeleteUser(id); toast("حُذف حساب المستخدم"); render(); }
    catch (e) { fail(e); }
  },
  async saveSettings(ev) {
    ev.preventDefault();
    try {
      const raw = document.getElementById("set-price").value;
      await DB.saveSettings({
        seat_price: raw === "" ? null : Number(raw),
        price_scope: document.getElementById("set-scope").value || null,
      });
      toast("حُفظ سعر المقعد"); render();
    } catch (e) { fail(e); }
    return false;
  },
  async submitVehicle(ev, id) {
    ev.preventDefault();
    try {
      const driverSel = document.getElementById(`v-driver-${id}`);
      const capRaw = document.getElementById(`v-cap-${id}`).value;
      const typedName = document.getElementById(`v-driver-name-${id}`).value.trim();
      await DB.saveVehicle({
        id,
        driver_id: driverSel.value || null,
        driver_name: driverSel.value
          ? (driverSel.selectedOptions[0]?.dataset.name || typedName)
          : typedName,
        capacity: capRaw === "" ? null : Number(capRaw),
        is_active: document.getElementById(`v-active-${id}`).value === "1",
      });
      toast("حُفظت بيانات المركبة"); render();
    } catch (e) { fail(e); }
    return false;
  },
  async submitMyCapacity(ev, id) {
    ev.preventDefault();
    try {
      const cap = Number(document.getElementById(`my-cap-${id}`).value);
      if (!cap || cap < 1 || cap > 100) throw new Error("السعة لازم تكون بين 1 و100 مقعد.");
      await DB.saveVehicle({ id, capacity: cap });
      toast("حُفظت سعة مركبتك"); render();
    } catch (e) { fail(e); }
    return false;
  },
  tripVehicleChanged(sel) {
    const o = sel.selectedOptions[0];
    if (!o || !o.value) return;
    const cap = document.getElementById("t-cap");
    if (cap) cap.value = o.dataset.capacity || "";
    const driver = document.getElementById("t-driver");
    if (driver && o.dataset.driverId) driver.value = o.dataset.driverId;
  },

  exportExcel() {
    if (!S.currentList.length) return toast("لا ركاب لتصديرهم", true);
    const date = S.view === "driver" ? S.driverDate : S.adminDate;
    const kind = Exporter.excel(S.currentList, date);
    toast(kind === "xlsx" ? "تم تصدير ملف Excel" : "تم التصدير CSV (مكتبة Excel غير متاحة)");
  },
  exportPdf() {
    if (!S.currentList.length) return toast("لا ركاب لتصديرهم", true);
    const date = S.view === "driver" ? S.driverDate : S.adminDate;
    Exporter.printReport({
      title: `قائمة ركاب ${U.fmtDate(date)}`,
      subtitle: `${DB.user.full_name} · ${U.roleLabel(DB.user.role)}`,
      bookings: S.currentList, groups: S.currentGroups,
    });
  },

  /* المدير: رحلات وأماكن ومستخدمون */
  async editTrip(id) { try { await tripForm(id ? S.tripsCache[id] : null); } catch (e) { fail(e); } },
  async submitTrip(ev, id) {
    ev.preventDefault();
    const driverSel = document.getElementById("t-driver");
    const vehicleSel = document.getElementById("t-vehicle");
    const trip = {
      ...(id ? { id } : {}),
      trip_date: document.getElementById("t-date").value,
      depart_time: document.getElementById("t-time").value,
      arrive_time: document.getElementById("t-arrive").value || null,
      vehicle_id: vehicleSel.value || null,
      vehicle_name: vehicleSel.selectedOptions[0]?.dataset.name || "",
      direction: segValue("t-dir") || "bilyon_idlib",
      origin_name: document.getElementById("t-origin").value,
      driver_id: driverSel.value || null,
      driver_name: driverSel.selectedOptions[0]?.dataset.name || "",
      capacity: document.getElementById("t-cap").value === "" ? null : Number(document.getElementById("t-cap").value),
      price: document.getElementById("t-price").value ? Number(document.getElementById("t-price").value) : null,
      booking_close_at: new Date(document.getElementById("t-close").value).toISOString(),
      notes: document.getElementById("t-notes").value.trim(),
      status: id ? (S.tripsCache[id]?.status || "open") : "open",
      is_extra: id ? !!S.tripsCache[id]?.is_extra : true,
    };
    try {
      await DB.saveTrip(trip); closeSheet();
      toast(id ? "حُفظت تعديلات الرحلة ✓" : "أُنشئت الرحلة الإضافية");
      S.adminDate = trip.trip_date; S.view = "adminTrips"; render();
    } catch (e) { fail(e); }
    return false;
  },
  async cancelTrip(id) {
    if (!confirm("إلغاء هذه الرحلة؟ سيظهر للركاب أنها ملغاة.")) return;
    try {
      const t = { ...S.tripsCache[id], status: "cancelled" };
      delete t.booked_seats;
      await DB.saveTrip(t); toast("أُلغيت الرحلة"); render();
    } catch (e) { fail(e); }
  },
  editLocation(id) { locationForm(id ? S.locations.find((l) => l.id === id) : null); },
  async submitLocation(ev, id) {
    ev.preventDefault();
    try {
      await DB.saveLocation({
        ...(id ? { id } : {}),
        name: document.getElementById("l-name").value.trim(),
        kind: "both",
        zone: document.getElementById("l-zone").value,
        sort_order: Number(document.getElementById("l-sort").value),
        is_active: id ? S.locations.find((l) => l.id === id).is_active : true,
      });
      closeSheet(); toast("حُفظت النقطة"); render();
    } catch (e) { fail(e); }
    return false;
  },
  async toggleLocation(id, on) {
    try { await DB.saveLocation({ id, is_active: on }); toast(on ? "فُعّلت النقطة" : "أُوقفت النقطة"); }
    catch (e) { fail(e); render(); }
  },
  async deleteLocation(id) {
    if (!confirm("حذف هذه النقطة نهائياً؟")) return;
    try { await DB.deleteLocation(id); closeSheet(); toast("حُذفت النقطة"); render(); } catch (e) { fail(e); }
  },
  async saveProfile(ev) {
    ev.preventDefault();
    try {
      const phone = U.normPhone(document.getElementById("p-phone").value);
      if (!phone) return toast("رقم الهاتف غير صحيح", true);
      await DB.completeProfile({
        full_name: document.getElementById("p-name").value.trim(),
        phone, gender: segValue("p-gender") || DB.user.gender,
      });
      toast("حُفظت بياناتك ✓"); render();
    } catch (e) { fail(e); }
    return false;
  },
};
window.App = App;

/* ============================ الإقلاع ============================ */
(async function init() {
  loading();
  /* أي تغيّر في الجلسة (خروج/دخول/استعادة) يعيد الرسم فوراً */
  DB.onAuthChange = () => render();
  try {
    await DB.init();
    if (DB.user) S.view = { passenger: "trips", driver: "driver", admin: "admin" }[DB.user.role] || "trips";
  } catch (e) { console.error(e); }
  render();
  /* جلب مسبق لبيانات الصفحات حتى يكون الانتقال فورياً */
  if (DB.user && !DB.demo) {
    [() => DB.listTrips(U.tomorrow()), () => DB.listLocations(true), () => DB.listVehicles(),
     () => DB.getSettings(), () => DB.myBookings(), () => DB.listNotifications(),
     ...(DB.user.role === "admin" ? [() => DB.listUsers(), () => DB.bookingsForDate(U.tomorrow())] : []),
     ...(DB.user.role === "driver" ? [() => DB.bookingsForDate(U.tomorrow(), { driverOnly: true })] : []),
    ].forEach((f) => f().catch(() => {}));
  }
  /* تحديث عدّاد الإشعارات دورياً أثناء فتح التطبيق */
  setInterval(async () => {
    if (!DB.user || document.hidden) return;
    const before = S.unread;
    await refreshNotifications().catch(() => {});
    if (S.unread !== before && S.view !== "notifications") render();
  }, 60000);
})();
