/* الفحّام للنقل | Fahham — واجهة التطبيق (HTML/CSS/JS صرف، عربي RTL، موبايل أولاً) */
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
function loading() { $app().innerHTML = `<div class="loading"><div class="spin"></div>جارٍ التحميل…</div>`; }
function fail(e) { console.error(e); toast(e.message || "حدث خطأ غير متوقع", true); }

const routeSvg = `
<svg viewBox="0 0 520 64" role="img" aria-label="خط بليون إلى إدلب">
  <path d="M46 42 C 170 8, 350 8, 474 42" fill="none" stroke="#FF7A45" stroke-width="3.5" stroke-dasharray="2 11" stroke-linecap="round"/>
  <circle cx="46" cy="42" r="9" fill="#D9F2E6"/><circle cx="46" cy="42" r="4" fill="#07332F"/>
  <circle cx="474" cy="42" r="9" fill="#FF7A45"/><circle cx="474" cy="42" r="4" fill="#fff"/>
  <text x="46" y="62" fill="#D9F2E6" font-size="15" font-weight="700" text-anchor="middle">بليون</text>
  <text x="474" y="62" fill="#fff" font-size="15" font-weight="700" text-anchor="middle">إدلب</text>
  <text x="260" y="24" font-size="26" text-anchor="middle">🚌</text>
</svg>`;

/* ============================ الهيكل العام ============================ */
function demoBar() {
  if (!DB.demo) return "";
  const role = DB.user ? DB.user.role : null;
  return `<div class="demo-bar">
    <span>🧪 وضع المعاينة — بيانات تجريبية قبل ربط Supabase</span>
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
      <div class="brand"><img src="./assets/icons/icon-192.png" alt="">
        <div><div class="name">الفحّام للنقل</div><div class="tag">Fahham · حجز سرفيس الطلاب بليون ⇄ إدلب</div></div>
      </div>
      <button class="avatar-btn" title="حسابي" onclick="App.go('profile')">${u.avatar_url ? `<img src="${esc(u.avatar_url)}" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover">` : esc((u.full_name || "؟").trim()[0])}</button>
    </div>
    <div class="route-line">${routeSvg}</div>
    <h1>${esc(title)}</h1><p>${esc(sub)}</p>
  </header>`;
}

const NAV = {
  passenger: [["trips", "🚌", "الرحلات"], ["my", "🎫", "حجوزاتي"], ["profile", "👤", "حسابي"]],
  driver: [["driver", "🧑‍🤝‍🧑", "الركاب"], ["trips", "🚌", "الرحلات"], ["my", "🎫", "حجوزاتي"], ["profile", "👤", "حسابي"]],
  admin: [["admin", "📊", "اللوحة"], ["adminTrips", "🚌", "الرحلات"], ["adminBookings", "🎫", "الحجوزات"], ["locations", "📍", "الأماكن"], ["users", "👥", "المستخدمون"]],
};
function bottomNav() {
  const items = NAV[DB.user.role] || NAV.passenger;
  return `<nav class="bottom-nav">${items.map(([v, ic, l]) =>
    `<button class="${S.view === v ? "on" : ""}" onclick="App.go('${v}')"><span class="ic">${ic}</span>${l}</button>`).join("")}
  </nav>`;
}

async function render() {
  if (!DB.user) return renderAuth();
  if (!U.profileComplete(DB.user)) return renderCompleteProfile();
  const views = {
    trips: viewTrips, my: viewMy, driver: viewDriver, profile: viewProfile,
    admin: viewAdmin, adminTrips: viewAdminTrips, adminBookings: viewAdminBookings,
    locations: viewLocations, users: viewUsers,
  };
  loading();
  try { await (views[S.view] || viewTrips)(); }
  catch (e) { fail(e); $app().innerHTML = `${demoBar()}<main><div class="card empty"><span class="big">⚠️</span>${esc(e.message)}</div></main>${bottomNav()}`; }
}
function shell(title, sub, mainHtml) {
  $app().innerHTML = `${demoBar()}${hero(title, sub)}<main>${mainHtml}</main>${bottomNav()}`;
  window.scrollTo(0, 0);
}

/* ============================ الدخول والتسجيل ============================ */
function renderAuth() {
  $app().innerHTML = `${demoBar()}
  <div class="auth-wrap">
    <div class="auth-hero">
      <div class="brand"><img src="./assets/icons/icon-192.png" alt="">
        <div><div class="name">الفحّام للنقل</div><div class="tag">Fahham · حجز سرفيس الطلاب بليون ⇄ إدلب</div></div></div>
      <div class="route-line">${routeSvg}</div>
      <h1>مقعدك في سرفيس الغد، محجوز من اليوم</h1>
      <p>احجز قبل بيوم من بليون إلى إدلب وبالعكس، وسيعرف السائق مكان نزولك مسبقاً.</p>
    </div>

    ${DB.demo ? `<div class="card">
      <div class="section-title"><h2>دخول تجريبي سريع</h2><span class="badge warn">معاينة</span></div>
      <p class="muted small">جرّب التطبيق بكل الأدوار ببيانات تجريبية، قبل ربط قاعدة البيانات.</p>
      <div class="demo-entry">
        <button onclick="App.demoSwitch('passenger')"><span>🎓</span>طالب</button>
        <button onclick="App.demoSwitch('driver')"><span>🧑‍✈️</span>سائق</button>
        <button onclick="App.demoSwitch('admin')"><span>🛠️</span>مدير</button>
      </div>
      <button class="btn ghost block sm" style="margin-top:.6rem" onclick="App.demoSwitch('new')">
        ✨ تجربة أول دخول (شاشة إكمال الملف)</button>
    </div>` : ""}

    <div class="card" style="text-align:center">
      <h2 style="margin-bottom:.4rem">تسجيل الدخول</h2>
      <p class="muted small" style="margin-top:0">بحساب Google فقط — بدون كلمات مرور جديدة.
        عند أول دخول سنطلب رقم هاتفك مرة واحدة حتى يصل إليك السائق.</p>
      <div id="auth-msg"></div>
      <button class="btn block" id="google-btn" onclick="App.googleLogin()"
        style="background:#fff;color:#1f1f1f;border:1.5px solid var(--line);box-shadow:var(--shadow-sm);font-size:1.05rem;padding:.95rem">
        <svg width="21" height="21" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
        المتابعة عبر Google
      </button>
      <p class="small muted" style="margin:.9rem 0 0">
        بالمتابعة أنت توافق على <a href="./privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a>.</p>
    </div>
    <p class="muted small" style="text-align:center">حجز سرفيس الطلاب بليون ⇄ إدلب — حجز قبل يوم، إغلاق الحجز 9 مساءً</p>
  </div>`;
}

/* شاشة إكمال الملف — تظهر مرة واحدة بعد أول دخول Google */
function renderCompleteProfile() {
  const u = DB.user;
  $app().innerHTML = `${demoBar()}
  <div class="auth-wrap">
    <div class="auth-hero">
      <div class="brand"><img src="./assets/icons/icon-192.png" alt="">
        <div><div class="name">الفحّام للنقل</div><div class="tag">Fahham · حجز سرفيس الطلاب بليون ⇄ إدلب</div></div></div>
      <div class="route-line">${routeSvg}</div>
      <h1>أهلاً ${esc(u.full_name)} 👋</h1>
      <p>خطوة أخيرة واحدة: رقم هاتفك وجنسك، حتى يعرفك السائق ويرتّب الركاب. لن نطلبها مجدداً.</p>
    </div>
    <form class="card" onsubmit="return App.submitComplete(event)">
      <div id="auth-msg"></div>
      <div class="field"><label for="c-name">الاسم الكامل</label>
        <input class="input" id="c-name" required value="${esc(u.full_name)}" autocomplete="name">
        <span class="hint">جاء من حساب Google — عدّله إن أردت اسماً أوضح للسائق.</span></div>
      <div class="field"><label for="c-phone">رقم الهاتف (واتساب)</label>
        <input class="input" id="c-phone" required dir="ltr" inputmode="tel" autocomplete="tel"
               placeholder="09xxxxxxxx" pattern="[0-9+ ]{9,15}">
        <span class="hint">يظهر للسائق والمدير فقط للاتصال بك عند الحاجة — ليس وسيلة دخول.</span></div>
      <div class="field"><label>الجنس</label>
        <div class="seg" id="c-gender">
          <button type="button" class="on" data-g="male" onclick="App.pickGender(this)">ذكر</button>
          <button type="button" data-g="female" onclick="App.pickGender(this)">أنثى</button>
        </div><span class="hint">لازم لفرز الركاب ذكوراً وإناثاً عند السائق.</span></div>
      <button class="btn coral block" id="c-btn">حفظ والبدء بالحجز 🚌</button>
    </form>
    <button class="btn ghost block" onclick="App.signOut()">تسجيل الخروج</button>
    <p class="small muted" style="text-align:center">
      <a href="./privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a></p>
  </div>`;
}

/* ============================ رحلات الراكب ============================ */
function tripCard(t, { admin = false } = {}) {
  const left = t.capacity - (t.booked_seats || 0);
  const closed = U.isClosed(t);
  const pct = Math.min(100, Math.round(((t.booked_seats || 0) / t.capacity) * 100));
  return `<article class="card trip">
    <div class="trip-head">
      <div>
        <div class="trip-dir">🚌 ${U.dirLabel(t.direction)}</div>
        <div class="trip-meta">
          <span>📍 الانطلاق: ${esc(t.origin_name)}</span>
          ${t.driver_name ? `<span>🧑‍✈️ ${esc(t.driver_name)}</span>` : ""}
        </div>
      </div>
      <div style="text-align:left">
        <div class="trip-time num">${U.fmtTime(t.depart_time)}</div>
        <div class="small muted">${U.fmtDate(t.trip_date)}</div>
      </div>
    </div>
    <div class="seats-bar ${left <= 0 ? "full" : ""}"><i style="width:${pct}%"></i></div>
    <div class="trip-meta">
      <span>${left > 0 ? `💺 متبقٍّ <b>${left}</b> من ${t.capacity} مقعداً` : "💺 اكتملت المقاعد"}</span>
      ${t.price ? `<span class="price">💵 ${Number(t.price).toLocaleString("ar-SY")} ل.س</span>` : ""}
      <span>⏰ إغلاق الحجز: ${U.fmtClose(t.booking_close_at)}</span>
      ${t.status === "cancelled" ? `<span class="badge off">ملغاة</span>` : t.status === "done" ? `<span class="badge off">انتهت</span>` : ""}
    </div>
    ${t.notes ? `<p class="small muted" style="margin:.5rem 0 0">📝 ${esc(t.notes)}</p>` : ""}
    <div class="trip-foot">
      <span class="small muted">${closed ? "🔒 الحجز مغلق" : "🟢 الحجز مفتوح"}</span>
      ${admin
        ? `<span style="display:flex;gap:.45rem">
             <button class="btn ghost sm" onclick="App.editTrip('${t.id}')">✏️ تعديل</button>
             ${t.status === "open" ? `<button class="btn danger sm" onclick="App.cancelTrip('${t.id}')">إلغاء الرحلة</button>` : ""}
           </span>`
        : `<button class="btn coral sm" ${closed || left <= 0 ? "disabled" : ""} onclick="App.openBooking('${t.id}')">احجز مقعداً</button>`}
    </div>
  </article>`;
}

async function viewTrips() {
  const [trips, mine] = await Promise.all([DB.listTrips(S.date), DB.myBookings()]);
  trips.forEach((t) => (S.tripsCache[t.id] = t));
  const myTripIds = new Set(mine.filter((b) => b.status !== "cancelled").map((b) => b.trip_id));
  const shown = trips.filter((t) => S.dirFilter === "all" || t.direction === S.dirFilter);
  shell("رحلات الغد", `أهلاً ${DB.user.full_name} — احجز مقعدك قبل إغلاق الحجز`, `
    <div class="toolbar">
      <div class="toolbar-row">
        <label class="small" style="font-weight:800" for="date-in">📅 التاريخ</label>
        <input class="input date-input" type="date" id="date-in" value="${S.date}"
               onchange="App.setDate('date', this.value)">
        <button class="btn ghost sm" onclick="App.setDate('date','${U.tomorrow()}')">غداً</button>
      </div>
      <div class="chips">
        ${[["all", "كل الاتجاهات"], ["bilyon_idlib", "بليون ← إدلب"], ["idlib_bilyon", "إدلب ← بليون"]]
          .map(([v, l]) => `<button class="chip ${S.dirFilter === v ? "on" : ""}" onclick="App.setDir('${v}')">${l}</button>`).join("")}
      </div>
    </div>
    <div class="section-title"><h2>${U.fmtDate(S.date)}</h2><span class="badge ok">${shown.length} رحلة</span></div>
    ${shown.length ? shown.map((t) => tripCard(t) +
      (myTripIds.has(t.id) ? `<p class="small" style="margin:-.5rem .4rem 0;color:var(--emerald-2);font-weight:800">🎫 لديك حجز على هذه الرحلة — تجده في «حجوزاتي»</p>` : "")).join("")
      : `<div class="card empty"><span class="big">🚌</span>لا توجد رحلات في هذا التاريخ بعد.<br>جرّب تاريخاً آخر أو عد لاحقاً.</div>`}
  `);
}

/* ورقة الحجز */
async function openBooking(tripId) {
  const t = S.tripsCache[tripId];
  if (!t) return;
  S.locations = await DB.listLocations(true);
  /* ترتيب ذكي: أماكن مدينة الوصول أولاً في قائمة النزول، ومدينة الانطلاق أولاً في الركوب */
  const destCity = t.direction === "idlib_bilyon" ? "بليون" : "إدلب";
  const originCity = t.direction === "idlib_bilyon" ? "إدلب" : "بليون";
  const cityFirst = (city) => (a, b) =>
    (b.name.includes(city) ? 1 : 0) - (a.name.includes(city) ? 1 : 0) || a.sort_order - b.sort_order;
  const pickups = S.locations.filter((l) => l.kind !== "dropoff").sort(cityFirst(originCity));
  const dropoffs = S.locations.filter((l) => l.kind !== "pickup").sort(cityFirst(destCity));
  const left = t.capacity - (t.booked_seats || 0);
  openSheet(`
    <h2>حجز مقعد 🚌</h2>
    <p class="sub">${U.dirLabel(t.direction)} · ${U.fmtDate(t.trip_date)} · الانطلاق ${U.fmtTime(t.depart_time)} من ${esc(t.origin_name)}${t.price ? ` · ${Number(t.price).toLocaleString("ar-SY")} ل.س` : ""}</p>
    <form onsubmit="return App.submitBooking(event,'${t.id}')">
      <div class="grid2">
        <div class="field"><label for="b-pickup">مكان الانطلاق (أين تركب؟)</label>
          <select class="input" id="b-pickup" required>${pickups.map((l) =>
            `<option ${l.name === t.origin_name ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></div>
        <div class="field"><label for="b-dropoff">مكان النزول (أين تنزل؟)</label>
          <select class="input" id="b-dropoff" required>${dropoffs.map((l) =>
            `<option>${esc(l.name)}</option>`).join("")}</select></div>
      </div>
      <div class="grid2">
        <div class="field"><label>الجنس</label>
          <div class="seg" id="b-gender">
            <button type="button" class="${DB.user.gender === "male" ? "on" : ""}" data-g="male" onclick="App.pickGender(this)">ذكر</button>
            <button type="button" class="${DB.user.gender === "female" ? "on" : ""}" data-g="female" onclick="App.pickGender(this)">أنثى</button>
          </div><span class="hint">مُعبَّأ من حسابك — عدّله إن حجزت لغيرك.</span></div>
        <div class="field"><label for="b-seats">عدد المقاعد</label>
          <select class="input" id="b-seats">${[1, 2, 3, 4].filter((n) => n <= left)
            .map((n) => `<option value="${n}">${n}</option>`).join("")}</select>
          <span class="hint">المتبقي ${left} مقعداً</span></div>
      </div>
      <div class="field"><label for="b-note">ملاحظة للسائق (اختيارية)</label>
        <input class="input" id="b-note" placeholder="مثال: معي حقيبة، أو سأنتظر عند المفرق"></div>
      <button class="btn coral block" id="b-btn">تأكيد الحجز 🎫</button>
      <p class="small muted" style="text-align:center;margin:.6rem 0 0">يمكنك الإلغاء من «حجوزاتي» قبل إغلاق الحجز (${U.fmtClose(t.booking_close_at)}).</p>
    </form>`);
}

/* ============================ حجوزاتي ============================ */
async function viewMy() {
  const mine = await DB.myBookings();
  const active = mine.filter((b) => b.status !== "cancelled");
  const past = mine.filter((b) => b.status === "cancelled");
  const card = (b) => {
    const t = b.trip || {};
    const canCancel = b.status === "booked" && t.booking_close_at && new Date(t.booking_close_at) > new Date();
    return `<article class="card trip">
      <div class="trip-head"><div>
        <div class="trip-dir">🎫 ${U.dirLabel(t.direction)}</div>
        <div class="trip-meta"><span>📅 ${U.fmtDate(t.trip_date)}</span><span>🕐 ${U.fmtTime(t.depart_time)}</span>
        <span class="badge ${b.status === "cancelled" ? "off" : "ok"}">${U.statusLabel(b.status)}</span></div>
      </div></div>
      <div class="trip-meta">
        <span>🟢 تركب من: <b>${esc(b.pickup_name)}</b></span>
        <span>🔴 تنزل عند: <b>${esc(b.dropoff_name)}</b></span>
        <span>💺 ${b.seats} مقعد</span><span>${U.genderLabel(b.gender)}</span>
        ${t.price ? `<span class="price">💵 ${Number(t.price * b.seats).toLocaleString("ar-SY")} ل.س</span>` : ""}
      </div>
      ${b.note ? `<p class="small muted">📝 ${esc(b.note)}</p>` : ""}
      ${canCancel ? `<div class="trip-foot"><span class="small muted">الإلغاء متاح حتى ${U.fmtClose(t.booking_close_at)}</span>
        <button class="btn danger sm" onclick="App.cancelBooking('${b.id}')">إلغاء الحجز</button></div>` : ""}
    </article>`;
  };
  shell("حجوزاتي", "كل مقاعدك المحجوزة في مكان واحد", `
    ${active.length ? active.map(card).join("")
      : `<div class="card empty"><span class="big">🎫</span>لا حجوزات نشطة بعد.<br>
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
        <span>🟢 ${esc(b.pickup_name)}</span><span>🔴 ${esc(b.dropoff_name)}</span>
        <span>🚌 ${U.dirLabel(t.direction)} ${U.fmtTime(t.depart_time)}</span>
        <span class="num">📱 ${U.displayPhone(b.phone)}</span>
      </div>
      ${b.note ? `<div class="small muted">📝 ${esc(b.note)}</div>` : ""}
      <div class="p-actions">
        <a class="icon-btn" href="${U.telLink(b.phone)}">📞 اتصال</a>
        <a class="icon-btn wa" href="${U.waLink(b.phone)}" target="_blank" rel="noopener">💬 واتساب</a>
        ${driverActions ? `
          <button class="icon-btn ${b.status === "boarded" ? "boarded" : ""}"
            onclick="App.setStatus('${b.id}','${b.status === "boarded" ? "booked" : "boarded"}')">✓ ركب</button>
          <button class="icon-btn ${b.status === "no_show" ? "noshow" : ""}"
            onclick="App.setStatus('${b.id}','${b.status === "no_show" ? "booked" : "no_show"}')">✕ لم يحضر</button>` : ""}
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
      <label class="small" style="font-weight:800">📅</label>
      <input class="input date-input" type="date" value="${S[dateKey]}" onchange="App.setDate('${dateKey}', this.value)">
      <button class="btn ghost sm" onclick="App.setDate('${dateKey}','${U.tomorrow()}')">غداً</button>
      ${trips.length > 1 ? `<select class="input" onchange="App.setTripFilter(this.value)">
        <option value="all" ${S.tripFilter === "all" ? "selected" : ""}>كل الرحلات</option>
        ${trips.map((t) => `<option value="${t.id}" ${S.tripFilter === t.id ? "selected" : ""}>${U.dirLabel(t.direction)} ${U.fmtTime(t.depart_time)}</option>`).join("")}
      </select>` : ""}
    </div>
    <div class="chips">
      ${[["all", "الكل"], ["male", "ذكور"], ["female", "إناث"]].map(([v, l]) =>
        `<button class="chip ${S.gender === v ? "on" : ""}" onclick="App.setGender('${v}')">${l}<span class="count">${v === "all" ? seatsOf(all) : seatsOf(all.filter((b) => b.gender === v))}</span></button>`).join("")}
    </div>
    <div class="toolbar-row">
      <input class="input" type="search" placeholder="🔎 بحث بالاسم أو الهاتف…" value="${esc(S.search)}"
             oninput="App.setSearch(this.value)">
      <select class="input" style="max-width:185px" onchange="App.setSort(this.value)" aria-label="الفرز">
        ${[["dropoff", "فرز: مكان النزول"], ["pickup", "فرز: مكان الانطلاق"], ["gender", "فرز: ذكور/إناث"], ["name", "فرز: الاسم"], ["time", "فرز: وقت الحجز"]]
          .map(([v, l]) => `<option value="${v}" ${S.sort === v ? "selected" : ""}>${l}</option>`).join("")}
      </select>
    </div>
    <div class="toolbar-row">
      <button class="btn ghost sm" style="flex:1" onclick="App.exportExcel()">📗 تصدير Excel</button>
      <button class="btn ghost sm" style="flex:1" onclick="App.exportPdf()">📕 تصدير PDF</button>
    </div>
  </div>`;
}

function renderList(bookings, opts) {
  const { list, groups } = processList(bookings);
  if (!list.length) return `<div class="card empty"><span class="big">🧑‍🤝‍🧑</span>لا ركاب مطابقين لهذا التاريخ/الفلتر.</div>`;
  if (groups) return groups.map((g) => `
    <div class="group-head">📍 ${esc(g.title)}<span class="count">${g.items.reduce((s, b) => s + b.seats, 0)}</span></div>
    ${g.items.map((b) => passengerCard(b, opts)).join("")}`).join("");
  return list.map((b) => passengerCard(b, opts)).join("");
}

async function viewDriver() {
  const bookings = await DB.bookingsForDate(S.driverDate, { driverOnly: true });
  shell("ركاب الغد", `${DB.user.full_name} — قائمتك مفروزة جاهزة قبل الانطلاق`, `
    ${listToolbar(bookings, "driverDate")}
    <div class="section-title"><h2>${U.fmtDate(S.driverDate)}</h2>
      <span class="badge ok">${S.currentList.length} حجزاً</span></div>
    ${renderList(bookings, { driverActions: true })}
  `);
}

/* ============================ المدير ============================ */
async function viewAdmin() {
  const [trips, bookings, users] = await Promise.all([
    DB.listTrips(S.adminDate), DB.bookingsForDate(S.adminDate), DB.listUsers()]);
  const seats = bookings.reduce((s, b) => s + b.seats, 0);
  const byDropoff = {};
  bookings.forEach((b) => { byDropoff[b.dropoff_name] = (byDropoff[b.dropoff_name] || 0) + b.seats; });
  shell("لوحة المدير", "نظرة سريعة على خط بليون ⇄ إدلب", `
    <div class="toolbar-row">
      <label class="small" style="font-weight:800">📅 تاريخ الإحصاء</label>
      <input class="input date-input" type="date" value="${S.adminDate}" onchange="App.setDate('adminDate', this.value)">
      <button class="btn ghost sm" onclick="App.setDate('adminDate','${U.tomorrow()}')">غداً</button>
    </div>
    <div class="stats">
      <div class="stat"><div class="v">${trips.length}</div><div class="l">رحلات ${S.adminDate === U.tomorrow() ? "الغد" : ""}</div></div>
      <div class="stat coral"><div class="v">${seats}</div><div class="l">مقعد محجوز</div></div>
      <div class="stat"><div class="v">${users.length}</div><div class="l">مستخدم</div></div>
      <div class="stat male"><div class="v">${bookings.filter((b) => b.gender === "male").reduce((s, b) => s + b.seats, 0)}</div><div class="l">ذكور</div></div>
      <div class="stat female"><div class="v">${bookings.filter((b) => b.gender === "female").reduce((s, b) => s + b.seats, 0)}</div><div class="l">إناث</div></div>
      <div class="stat"><div class="v">${users.filter((u) => u.role === "driver").length}</div><div class="l">سائق</div></div>
    </div>
    <div class="card">
      <div class="section-title"><h2>📍 الركاب حسب مكان النزول</h2></div>
      ${Object.entries(byDropoff).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
        <div class="row-item"><span class="grow">${esc(k)}</span><span class="badge ok">${v} مقعداً</span></div>`).join("")
        || `<p class="muted">لا حجوزات في هذا التاريخ.</p>`}
    </div>
    <div class="grid2">
      <button class="btn coral" onclick="App.editTrip()">＋ رحلة جديدة</button>
      <button class="btn ghost" onclick="App.go('adminBookings')">🎫 كل الحجوزات والتصدير</button>
    </div>
  `);
}

async function viewAdminTrips() {
  const trips = await DB.listTrips(S.adminDate);
  trips.forEach((t) => (S.tripsCache[t.id] = t));
  shell("إدارة الرحلات", "إنشاء وتعديل وإلغاء رحلات الخط", `
    <div class="toolbar-row">
      <input class="input date-input" type="date" value="${S.adminDate}" onchange="App.setDate('adminDate', this.value)">
      <button class="btn ghost sm" onclick="App.setDate('adminDate','${U.tomorrow()}')">غداً</button>
      <button class="btn coral sm" style="margin-inline-start:auto" onclick="App.editTrip()">＋ رحلة جديدة</button>
    </div>
    ${trips.length ? trips.map((t) => tripCard(t, { admin: true })).join("")
      : `<div class="card empty"><span class="big">🚌</span>لا رحلات في هذا التاريخ — أنشئ أول رحلة.</div>`}
  `);
}

async function viewAdminBookings() {
  const bookings = await DB.bookingsForDate(S.adminDate);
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
  const kindLabel = { pickup: "انطلاق", dropoff: "نزول", both: "انطلاق ونزول" };
  shell("أماكن الانطلاق والنزول", "القائمة التي يختار منها الطلاب عند الحجز", `
    <button class="btn coral block" onclick="App.editLocation()">＋ مكان جديد</button>
    <div class="card">
      ${locs.map((l) => `<div class="row-item">
        <span style="font-size:1.3rem">${l.kind === "dropoff" ? "🔴" : l.kind === "pickup" ? "🟢" : "📍"}</span>
        <span class="grow"><b>${esc(l.name)}</b><br>
          <span class="small muted">${kindLabel[l.kind]} · ترتيب ${l.sort_order}${l.is_active ? "" : " · موقوف"}</span></span>
        <label class="switch" title="تفعيل/إيقاف"><input type="checkbox" ${l.is_active ? "checked" : ""}
          onchange="App.toggleLocation('${l.id}', this.checked)"><i></i></label>
        <button class="btn ghost sm" onclick="App.editLocation('${l.id}')">✏️</button>
      </div>`).join("") || `<p class="muted">لا أماكن بعد.</p>`}
    </div>
    <p class="small muted">الأماكن الافتراضية عند الإطلاق: نقطة انطلاق بليون الرئيسية، ساحة بليون، جامعة إدلب، مركز مدينة إدلب — عدّلها كما يناسب الخط فعلياً.</p>
  `);
}

async function viewUsers() {
  const users = await DB.listUsers();
  shell("المستخدمون والأدوار", "رقِّ أي حساب إلى سائق أو مدير", `
    <div class="card">
      ${users.map((u) => `<div class="row-item">
        <div class="p-avatar ${u.gender}" style="width:44px;height:44px">${esc((u.full_name || "؟")[0])}</div>
        <span class="grow"><b>${esc(u.full_name)}</b>
          ${u.gender ? `<span class="badge ${u.gender}">${U.genderLabel(u.gender)}</span>` : `<span class="badge warn">ملف غير مكتمل</span>`}<br>
          <span class="small muted num">${u.phone ? U.displayPhone(u.phone) : "بدون هاتف بعد"}</span></span>
        ${u.phone ? `<a class="icon-btn" href="${U.telLink(u.phone)}">📞</a>` : ""}
        <select class="input" style="width:118px;padding:.5rem" onchange="App.setRole('${u.id}', this.value)"
                ${u.id === DB.user.id ? "disabled title='لا تغيّر دورك'" : ""}>
          ${[["passenger", "راكب"], ["driver", "سائق"], ["admin", "مدير"]]
            .map(([v, l]) => `<option value="${v}" ${u.role === v ? "selected" : ""}>${l}</option>`).join("")}
        </select>
      </div>`).join("")}
    </div>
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
        <span class="num">📱 ${U.displayPhone(u.phone)}</span></p>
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
    ${DB.demo ? `<button class="btn ghost block" onclick="App.resetDemo()">🧪 إعادة تعيين البيانات التجريبية</button>` : ""}
    <button class="btn danger block" onclick="App.signOut()">تسجيل الخروج</button>
    <p class="small muted" style="text-align:center">الفحّام للنقل | Fahham · الإصدار 1.0.0</p>
  `);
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
  const [locs, users] = await Promise.all([DB.listLocations(true), DB.listUsers().catch(() => [])]);
  const drivers = users.filter((u) => u.role === "driver" || u.role === "admin");
  const t = trip || { trip_date: U.tomorrow(), depart_time: "07:00", direction: "bilyon_idlib",
    origin_name: locs[0]?.name || "", driver_id: drivers[0]?.id || "", capacity: 14, price: "",
    booking_close_at: "", status: "open", notes: "" };
  const closeLocal = t.booking_close_at
    ? new Date(new Date(t.booking_close_at).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
    : U.defaultClose(t.trip_date);
  openSheet(`
    <h2>${trip ? "تعديل رحلة" : "رحلة جديدة"} 🚌</h2>
    <p class="sub">إغلاق الحجز الافتراضي 9 مساء اليوم السابق — عدّله عند الحاجة.</p>
    <form onsubmit="return App.submitTrip(event,'${trip ? trip.id : ""}')">
      <div class="grid2">
        <div class="field"><label>التاريخ</label>
          <input class="input" type="date" id="t-date" required value="${t.trip_date}"
                 onchange="document.getElementById('t-close').value = U.defaultClose(this.value)"></div>
        <div class="field"><label>وقت الانطلاق</label>
          <input class="input" type="time" id="t-time" required value="${String(t.depart_time).slice(0, 5)}"></div>
      </div>
      <div class="field"><label>الاتجاه</label>
        <div class="seg" id="t-dir">
          <button type="button" class="${t.direction === "bilyon_idlib" ? "on" : ""}" data-g="bilyon_idlib" onclick="App.pickGender(this)">بليون ← إدلب</button>
          <button type="button" class="${t.direction === "idlib_bilyon" ? "on" : ""}" data-g="idlib_bilyon" onclick="App.pickGender(this)">إدلب ← بليون</button>
        </div></div>
      <div class="grid2">
        <div class="field"><label>نقطة الانطلاق</label>
          <select class="input" id="t-origin">${locs.map((l) =>
            `<option ${l.name === t.origin_name ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></div>
        <div class="field"><label>السائق المسند</label>
          <select class="input" id="t-driver">
            <option value="">— بدون سائق بعد —</option>
            ${drivers.map((d) => `<option value="${d.id}" data-name="${esc(d.full_name)}" ${d.id === t.driver_id ? "selected" : ""}>${esc(d.full_name)}</option>`).join("")}
          </select></div>
      </div>
      <div class="grid2">
        <div class="field"><label>السعة (مقعد)</label>
          <input class="input" type="number" id="t-cap" min="1" max="60" required value="${t.capacity}"></div>
        <div class="field"><label>السعر (ل.س) — اختياري</label>
          <input class="input" type="number" id="t-price" min="0" step="500" value="${t.price || ""}" placeholder="15000"></div>
      </div>
      <div class="field"><label>إغلاق الحجز</label>
        <input class="input" type="datetime-local" id="t-close" required value="${closeLocal}"></div>
      <div class="field"><label>ملاحظات</label>
        <input class="input" id="t-notes" value="${esc(t.notes || "")}" placeholder="مثال: الانطلاق في الموعد تماماً"></div>
      <button class="btn coral block">${trip ? "حفظ التعديلات" : "إنشاء الرحلة"}</button>
    </form>`);
}

function locationForm(loc) {
  const l = loc || { name: "", kind: "both", sort_order: (S.locations.length + 1), is_active: true };
  openSheet(`
    <h2>${loc ? "تعديل مكان" : "مكان جديد"} 📍</h2>
    <p class="sub">يظهر للطلاب في قائمتي الانطلاق/النزول حسب نوعه.</p>
    <form onsubmit="return App.submitLocation(event,'${loc ? loc.id : ""}')">
      <div class="field"><label>اسم المكان</label>
        <input class="input" id="l-name" required value="${esc(l.name)}" placeholder="مثال: جامعة إدلب — البوابة الرئيسية"></div>
      <div class="grid2">
        <div class="field"><label>النوع</label>
          <select class="input" id="l-kind">
            ${[["both", "انطلاق ونزول"], ["pickup", "انطلاق فقط"], ["dropoff", "نزول فقط"]]
              .map(([v, t]) => `<option value="${v}" ${l.kind === v ? "selected" : ""}>${t}</option>`).join("")}
          </select></div>
        <div class="field"><label>الترتيب</label>
          <input class="input" type="number" id="l-sort" value="${l.sort_order}" min="0"></div>
      </div>
      <button class="btn coral block">${loc ? "حفظ" : "إضافة المكان"}</button>
      ${loc ? `<button type="button" class="btn danger block" style="margin-top:.6rem"
                onclick="App.deleteLocation('${loc.id}')">حذف المكان</button>` : ""}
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
  async googleLogin() {
    const btn = document.getElementById("google-btn");
    btn.disabled = true; btn.textContent = "جارٍ التحويل إلى Google…";
    try { await DB.signInWithGoogle(); }
    catch (e) {
      document.getElementById("auth-msg").innerHTML =
        `<div class="form-error">${esc(e.message)}</div>`;
      btn.disabled = false; btn.textContent = "المتابعة عبر Google";
    }
  },
  async submitComplete(ev) {
    ev.preventDefault();
    const phone = U.normPhone(document.getElementById("c-phone").value);
    const msg = document.getElementById("auth-msg");
    if (!phone) {
      msg.innerHTML = `<div class="form-error">رقم الهاتف غير صحيح — أدخل رقماً سورياً مثل 09xxxxxxxx</div>`;
      return false;
    }
    const btn = document.getElementById("c-btn");
    btn.disabled = true; btn.textContent = "لحظة…";
    try {
      await DB.completeProfile({
        full_name: document.getElementById("c-name").value.trim(),
        phone, gender: segValue("c-gender") || "male",
      });
      toast("اكتمل ملفك 🎉 يمكنك الحجز الآن");
      S.view = "trips"; render();
    } catch (e) {
      msg.innerHTML = `<div class="form-error">${esc(e.message)}</div>`;
      btn.disabled = false; btn.textContent = "حفظ والبدء بالحجز 🚌";
    }
    return false;
  },
  async signOut() { await DB.signOut(); S.view = "trips"; render(); },
  resetDemo() {
    localStorage.removeItem("fahham_demo_v1");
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
      const bookings = await DB.bookingsForDate(isDriver ? S.driverDate : S.adminDate, { driverOnly: isDriver });
      const main = document.querySelector("main");
      const keep = main.querySelectorAll(":scope > .stats, :scope > .card.toolbar, :scope > .section-title");
      [...main.children].forEach((el) => { if (![...keep].includes(el)) el.remove(); });
      main.insertAdjacentHTML("beforeend", renderList(bookings, { driverActions: true }));
      const badge = main.querySelector(".section-title .badge");
      if (badge) badge.textContent = `${S.currentList.length} حجزاً`;
    }, 250);
  },

  openBooking, closeSheet,
  async submitBooking(ev, tripId) {
    ev.preventDefault();
    const btn = document.getElementById("b-btn");
    btn.disabled = true; btn.textContent = "جارٍ تأكيد الحجز…";
    try {
      await DB.book(S.tripsCache[tripId], {
        pickup_name: document.getElementById("b-pickup").value,
        dropoff_name: document.getElementById("b-dropoff").value,
        gender: segValue("b-gender") || DB.user.gender,
        seats: Number(document.getElementById("b-seats").value),
        note: document.getElementById("b-note").value.trim(),
      });
      closeSheet();
      toast("تم حجز مقعدك بنجاح 🎫 نراك غداً!");
      S.view = "my"; render();
    } catch (e) { fail(e); btn.disabled = false; btn.textContent = "تأكيد الحجز 🎫"; }
    return false;
  },
  async cancelBooking(id) {
    if (!confirm("إلغاء هذا الحجز؟")) return;
    try { await DB.cancelBooking(id); toast("أُلغي الحجز"); render(); } catch (e) { fail(e); }
  },
  async setStatus(id, status) {
    try { await DB.setBookingStatus(id, status); render(); } catch (e) { fail(e); }
  },

  exportExcel() {
    if (!S.currentList.length) return toast("لا ركاب لتصديرهم", true);
    const date = S.view === "driver" ? S.driverDate : S.adminDate;
    const kind = Exporter.excel(S.currentList, date);
    toast(kind === "xlsx" ? "تم تصدير ملف Excel 📗" : "تم التصدير CSV (مكتبة Excel غير متاحة)");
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
    const trip = {
      ...(id ? { id } : {}),
      trip_date: document.getElementById("t-date").value,
      depart_time: document.getElementById("t-time").value,
      direction: segValue("t-dir") || "bilyon_idlib",
      origin_name: document.getElementById("t-origin").value,
      driver_id: driverSel.value || null,
      driver_name: driverSel.selectedOptions[0]?.dataset.name || "",
      capacity: Number(document.getElementById("t-cap").value),
      price: document.getElementById("t-price").value ? Number(document.getElementById("t-price").value) : null,
      booking_close_at: new Date(document.getElementById("t-close").value).toISOString(),
      notes: document.getElementById("t-notes").value.trim(),
      status: id ? (S.tripsCache[id]?.status || "open") : "open",
    };
    try {
      await DB.saveTrip(trip); closeSheet();
      toast(id ? "حُفظت تعديلات الرحلة ✓" : "أُنشئت الرحلة 🚌");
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
        kind: document.getElementById("l-kind").value,
        sort_order: Number(document.getElementById("l-sort").value),
        is_active: id ? S.locations.find((l) => l.id === id).is_active : true,
      });
      closeSheet(); toast("حُفظ المكان 📍"); render();
    } catch (e) { fail(e); }
    return false;
  },
  async toggleLocation(id, on) {
    try { await DB.saveLocation({ id, is_active: on }); toast(on ? "فُعّل المكان" : "أُوقف المكان"); }
    catch (e) { fail(e); render(); }
  },
  async deleteLocation(id) {
    if (!confirm("حذف هذا المكان نهائياً؟")) return;
    try { await DB.deleteLocation(id); closeSheet(); toast("حُذف المكان"); render(); } catch (e) { fail(e); }
  },
  async setRole(id, role) {
    try { await DB.setRole(id, role); toast(`أصبح دوره: ${U.roleLabel(role)} ✓`); } catch (e) { fail(e); render(); }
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
  try {
    await DB.init();
    if (DB.user) S.view = { passenger: "trips", driver: "driver", admin: "admin" }[DB.user.role] || "trips";
  } catch (e) { console.error(e); }
  render();
})();
