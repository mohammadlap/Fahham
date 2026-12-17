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
    <span>🧪 وضع المعاينة — الأسطول والنقاط والمواعيد حقيقية، والسعات والسعر تجريبيان للمعاينة فقط</span>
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
        <div><div class="name">الفحام للنقل الجامعي</div><div class="tag">Fahham · نقل الطلاب بليون ⇄ إدلب</div></div>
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
  admin: [["admin", "📊", "اللوحة"], ["vehicles", "🚍", "المركبات"], ["adminTrips", "🚌", "الرحلات"], ["adminBookings", "🎫", "الحجوزات"], ["locations", "📍", "النقاط"], ["users", "👥", "المستخدمون"]],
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
    admin: viewAdmin, vehicles: viewVehicles, adminTrips: viewAdminTrips, adminBookings: viewAdminBookings,
    locations: viewLocations, users: viewUsers,
  };
  loading();
  try { await (views[S.view] || viewTrips)(); }
  catch (e) { fail(e); $app().innerHTML = `${demoBar()}<main><div class="card empty"><span class="big">⚠️</span>${esc(e.message)}</div></main>${bottomNav()}`; }
}
function shell(title, sub, mainHtml) {
  $app().innerHTML = `${demoBar()}${hero(title, sub)}<main>${mainHtml}
    <p class="small muted" style="text-align:center;margin:0">الفحام للنقل الجامعي | Fahham · تطوير: محمد الشيخ</p>
  </main>${bottomNav()}`;
  window.scrollTo(0, 0);
}

/* سعر الرحلة المعروض مع نطاقه إن ضبطه المدير؛ لا ادعاء نطاق قبل ضبطه */
function priceHtml(t, seats = 1) {
  const price = U.tripPrice(t);
  if (price == null) return `<span class="badge warn">💵 السعر يحدده المدير</span>`;
  const scope = U.priceScopeLabel(t.price_scope);
  const total = seats > 1 ? ` · الإجمالي ${U.fmtPrice(price * seats)}` : "";
  return `<span class="price">💵 ${U.fmtPrice(price)}${scope ? " " + scope : ""}${total}${DB.demo ? " (تجريبي للمعاينة)" : ""}</span>`;
}
function cashSummary(bookings) {
  let collected = 0, remaining = 0, paidCount = 0, unpaidCount = 0, unpriced = 0;
  for (const b of bookings) {
    const price = U.tripPrice(b.trip || {});
    if (b.payment_status === "paid") paidCount++; else unpaidCount++;
    if (price == null) { unpriced++; continue; }
    if (b.payment_status === "paid") collected += price * b.seats;
    else remaining += price * b.seats;
  }
  return { collected, remaining, paidCount, unpaidCount, unpriced };
}
function cashHtml(bookings) {
  const c = cashSummary(bookings);
  return `<div class="card" style="padding:.8rem 1rem">
    <div class="section-title"><h2 style="font-size:1rem">💵 الدفع النقدي (كاش)</h2>
      <span class="badge ${c.unpaidCount ? "warn" : "ok"}">${c.paidCount} مدفوع · ${c.unpaidCount} غير مدفوع</span></div>
    <div class="trip-meta">
      <span>المحصّل: <b>${U.fmtPrice(c.collected) || "0 ل.س"}</b></span>
      <span>المتبقي: <b>${U.fmtPrice(c.remaining) || "0 ل.س"}</b></span>
      ${c.unpriced ? `<span class="badge warn">السعر غير مضبوط لـ ${c.unpriced} حجزاً</span>` : ""}
      ${DB.demo ? `<span class="badge warn">أرقام تجريبية للمعاينة</span>` : ""}
    </div></div>`;
}

/* ============================ الدخول والتسجيل ============================ */
function renderAuth() {
  $app().innerHTML = `${demoBar()}
  <div class="auth-wrap">
    <div class="auth-hero">
      <div class="brand"><img src="./assets/icons/icon-192.png" alt="">
        <div><div class="name">الفحام للنقل الجامعي</div><div class="tag">Fahham · نقل الطلاب بليون ⇄ إدلب</div></div></div>
      <div class="route-line">${routeSvg}</div>
      <h1>مقعدك في سرفيس الغد، محجوز من اليوم</h1>
      <p>باص وثلاثة سرافيس تنطلق من بليون إلى إدلب 7:00 صباحاً (وصول متوقع 8:00)،
      والعودة الثابتة 3:00 عصراً. الحجز لليوم التالي فقط حتى منتصف الليل، والدفع نقداً للسائق.</p>
    </div>

    ${DB.demo ? `<div class="card">
      <div class="section-title"><h2>دخول تجريبي سريع</h2><span class="badge warn">معاينة</span></div>
      <p class="muted small">جرّب التطبيق بكل الأدوار. الأسطول والنقاط والمواعيد حقيقية،
      أما السعات والسعر فتجريبيان للمعاينة فقط لأنهما لم يُحددا تشغيلياً بعد.</p>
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
    <p class="muted small" style="text-align:center">الحجز لليوم التالي فقط · التعديل والإلغاء حتى منتصف الليل · الدفع نقداً</p>
    <p class="muted small" style="text-align:center">الفحام للنقل الجامعي | Fahham · تطوير: محمد الشيخ</p>
  </div>`;
}

/* شاشة إكمال الملف — تظهر مرة واحدة بعد أول دخول Google */
function renderCompleteProfile() {
  const u = DB.user;
  $app().innerHTML = `${demoBar()}
  <div class="auth-wrap">
    <div class="auth-hero">
      <div class="brand"><img src="./assets/icons/icon-192.png" alt="">
        <div><div class="name">الفحام للنقل الجامعي</div><div class="tag">Fahham · نقل الطلاب بليون ⇄ إدلب</div></div></div>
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
  const booked = t.booked_seats || 0;
  const capKnown = t.capacity != null;
  const left = capKnown ? t.capacity - booked : null;
  const closed = U.isClosed(t);
  const notTomorrow = t.trip_date !== U.tomorrow();
  const pct = capKnown && t.capacity ? Math.min(100, Math.round((booked / t.capacity) * 100)) : 0;
  const canBook = !closed && !notTomorrow && capKnown && left > 0;
  const reason = t.status === "cancelled" ? "الرحلة ملغاة"
    : t.status === "done" ? "انتهت الرحلة"
    : notTomorrow ? "الحجز لليوم التالي فقط"
    : closed ? "أُغلق الحجز عند منتصف الليل"
    : !capKnown ? "السعة لم تُحدد بعد — الحجز غير مفتوح"
    : left <= 0 ? "اكتملت المقاعد" : "الحجز مفتوح";
  return `<article class="card trip">
    <div class="trip-head">
      <div>
        <div class="trip-dir">🚌 ${U.dirLabel(t.direction)}</div>
        <div class="trip-meta">
          <span>🚍 <b>${esc(t.vehicle_name || "مركبة غير مسندة")}</b></span>
          <span>🧑‍✈️ ${esc(t.driver_name || "السائق لم يُحدد بعد")}</span>
          <span>📍 ${esc(t.origin_name)}</span>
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
        ? `<span>💺 محجوز <b>${booked}</b> · متاح <b>${left}</b> من ${t.capacity} مقعداً${DB.demo ? " (سعة تجريبية للمعاينة)" : ""}</span>`
        : `<span class="badge warn">💺 السعة لم تُحدد بعد · محجوز ${booked}</span>`}
      ${priceHtml(t)}
      <span>💵 الدفع نقداً للسائق</span>
      <span>⏰ التعديل/الإلغاء حتى ${U.fmtClose(t.booking_close_at)}</span>
      ${t.status === "cancelled" ? `<span class="badge off">ملغاة</span>` : t.status === "done" ? `<span class="badge off">انتهت</span>` : ""}
    </div>
    ${t.notes ? `<p class="small muted" style="margin:.5rem 0 0">📝 ${esc(t.notes)}</p>` : ""}
    <div class="trip-foot">
      <span class="small muted">${canBook ? "🟢" : "🔒"} ${reason}</span>
      ${admin
        ? `<span style="display:flex;gap:.45rem">
             <button class="btn ghost sm" onclick="App.editTrip('${t.id}')">✏️ تعديل</button>
             ${t.status === "open" ? `<button class="btn danger sm" onclick="App.cancelTrip('${t.id}')">إلغاء الرحلة</button>` : ""}
           </span>`
        : `<button class="btn coral sm" ${canBook ? "" : "disabled"} onclick="App.openBooking('${t.id}')">احجز مقعداً</button>`}
    </div>
  </article>`;
}

async function viewTrips() {
  /* الحجز لرحلات اليوم التالي فقط — لا منتقي تاريخ للطالب */
  S.date = U.tomorrow();
  const [trips, mine] = await Promise.all([DB.listTrips(S.date), DB.myBookings()]);
  trips.forEach((t) => (S.tripsCache[t.id] = t));
  const myTripIds = new Set(mine.filter((b) => b.status !== "cancelled").map((b) => b.trip_id));
  const shown = trips.filter((t) => S.dirFilter === "all" || t.direction === S.dirFilter);
  shell("رحلات الغد", `أهلاً ${DB.user.full_name} — احجز مقعدك قبل منتصف الليل`, `
    <div class="card" style="padding:.85rem 1rem">
      <div class="trip-meta" style="margin:0">
        <span>🚍 الأسطول: باص وثلاثة سرافيس (سعة إجمالية تقريبية 100 راكب)</span>
        <span>🕖 الذهاب 7:00 صباحاً · وصول متوقع 8:00</span>
        <span>🕒 العودة الثابتة 3:00 عصراً</span>
        <span>💵 الدفع نقداً للسائق</span>
      </div>
    </div>
    <div class="toolbar">
      <div class="chips">
        ${[["all", "كل الاتجاهات"], ["bilyon_idlib", "بليون ← إدلب 7:00"], ["idlib_bilyon", "إدلب ← بليون (عودة)"]]
          .map(([v, l]) => `<button class="chip ${S.dirFilter === v ? "on" : ""}" onclick="App.setDir('${v}')">${l}</button>`).join("")}
      </div>
    </div>
    <div class="section-title"><h2>${U.fmtDate(S.date)}</h2><span class="badge ok">${shown.length} رحلة</span></div>
    ${shown.length ? shown.map((t) => tripCard(t) +
      (myTripIds.has(t.id) ? `<p class="small" style="margin:-.5rem .4rem 0;color:var(--emerald-2);font-weight:800">🎫 لديك حجز على هذه الرحلة — عدّله أو ألغه من «حجوزاتي» قبل منتصف الليل</p>` : "")).join("")
      : `<div class="card empty"><span class="big">🚌</span>لم تُنشأ رحلات الغد بعد.<br>عد لاحقاً، أو تواصل مع إدارة الفحام للنقل الجامعي.</div>`}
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
    <h2>${booking ? "تعديل الحجز" : "حجز مقعد"} 🚌</h2>
    <p class="sub">راجع تفاصيل الرحلة والسعر ونقطتي الصعود والنزول قبل التأكيد.</p>
    <div class="card" style="padding:.85rem 1rem;margin-bottom:1rem;background:var(--mint-2)">
      <div class="trip-meta" style="margin:0">
        <span>🚌 <b>${U.dirLabel(t.direction)}</b></span>
        <span>🚍 ${esc(t.vehicle_name || "مركبة غير مسندة")}</span>
        <span>🧑‍✈️ ${esc(t.driver_name || "السائق لم يُحدد بعد")}</span>
        <span>📅 ${U.fmtDate(t.trip_date)}</span>
        <span>🕐 انطلاق ${U.fmtTime(t.depart_time)}${t.arrive_time ? ` · وصول متوقع ${U.fmtTime(t.arrive_time)}` : ""}</span>
        ${t.capacity == null
          ? `<span class="badge warn">السعة لم تُحدد بعد</span>`
          : `<span>💺 محجوز ${booked} · متاح ${left} من ${t.capacity}${DB.demo ? " (سعة تجريبية للمعاينة)" : ""}</span>`}
        ${priceHtml(t, booking ? booking.seats : 1)}
        <span>💵 الدفع نقداً (كاش) للسائق</span>
        <span>⏰ التعديل/الإلغاء حتى ${U.fmtClose(t.booking_close_at)}</span>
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
      <button class="btn coral block" id="b-btn">${booking ? "حفظ تعديل الحجز" : "تأكيد الحجز 🎫"}</button>
      <p class="small muted" style="text-align:center;margin:.6rem 0 0">
        الدفع نقداً للسائق. يمكنك تعديل الحجز أو إلغاؤه من «حجوزاتي» حتى منتصف الليل (${U.fmtClose(t.booking_close_at)}).</p>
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
  const mine = await DB.myBookings();
  const settings = await DB.getSettings().catch(() => ({ seat_price: null, price_scope: null }));
  mine.forEach((b) => { if (b.trip) { b.trip.display_price = settings.seat_price; b.trip.price_scope = settings.price_scope; } });
  const active = mine.filter((b) => b.status !== "cancelled");
  const past = mine.filter((b) => b.status === "cancelled");
  const card = (b) => {
    const t = b.trip || {};
    const canEdit = b.status === "booked" && t.trip_date === U.tomorrow() &&
      t.booking_close_at && new Date(t.booking_close_at) > new Date();
    return `<article class="card trip">
      <div class="trip-head"><div>
        <div class="trip-dir">🎫 ${U.dirLabel(t.direction)}</div>
        <div class="trip-meta"><span>📅 ${U.fmtDate(t.trip_date)}</span><span>🕐 ${U.fmtTime(t.depart_time)}</span>
        ${t.arrive_time ? `<span>وصول متوقع ${U.fmtTime(t.arrive_time)}</span>` : ""}
        <span class="badge ${b.status === "cancelled" ? "off" : "ok"}">${U.statusLabel(b.status)}</span>
        <span class="badge ${b.payment_status === "paid" ? "ok" : "warn"}">${U.paymentLabel(b.payment_status)}</span></div>
      </div></div>
      <div class="trip-meta">
        <span>🚍 ${esc(t.vehicle_name || "مركبة غير مسندة")}</span>
        <span>🧑‍✈️ ${esc(t.driver_name || "السائق لم يُحدد بعد")}</span>
        <span>🟢 تصعد من: <b>${esc(b.pickup_name)}</b></span>
        <span>🔴 تنزل عند: <b>${esc(b.dropoff_name)}</b></span>
        <span>💺 ${b.seats} مقعد</span><span>${U.genderLabel(b.gender)}</span>
        ${priceHtml(t, b.seats)}
        <span>💵 الدفع نقداً للسائق</span>
      </div>
      ${b.note ? `<p class="small muted">📝 ${esc(b.note)}</p>` : ""}
      ${canEdit ? `<div class="trip-foot"><span class="small muted">التعديل/الإلغاء متاح حتى ${U.fmtClose(t.booking_close_at)}</span>
        <span style="display:flex;gap:.45rem">
          <button class="btn ghost sm" onclick="App.editBooking('${b.id}')">✏️ تعديل الحجز</button>
          <button class="btn danger sm" onclick="App.cancelBooking('${b.id}')">إلغاء الحجز</button>
        </span></div>` : ""}
    </article>`;
  };
  shell("حجوزاتي", "مقاعدك وحالة الدفع النقدي في مكان واحد", `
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
        <span class="badge ${b.payment_status === "paid" ? "ok" : "warn"}">${U.paymentLabel(b.payment_status)}</span>
      </div>
      <div class="p-meta">
        <span>🟢 ${esc(b.pickup_name)}</span><span>🔴 ${esc(b.dropoff_name)}</span>
        <span>🚌 ${U.dirLabel(t.direction)} ${U.fmtTime(t.depart_time)}</span>
        <span>🚍 ${esc(t.vehicle_name || "—")}</span>
        ${priceHtml(t, b.seats)}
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
            onclick="App.setStatus('${b.id}','${b.status === "no_show" ? "booked" : "no_show"}')">✕ لم يحضر</button>
          <button class="icon-btn ${b.payment_status === "paid" ? "boarded" : ""}"
            onclick="App.setPayment('${b.id}','${b.payment_status === "paid" ? "unpaid" : "paid"}')">💵 ${b.payment_status === "paid" ? "مدفوع ✓" : "تعليم مدفوع"}</button>` : ""}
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
        ${trips.map((t) => `<option value="${t.id}" ${S.tripFilter === t.id ? "selected" : ""}>${esc(t.vehicle_name || "مركبة")} · ${U.dirLabel(t.direction)} ${U.fmtTime(t.depart_time)}</option>`).join("")}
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
    ${cashHtml(all)}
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

async function enrichPrices(bookings) {
  const settings = await DB.getSettings().catch(() => ({ seat_price: null, price_scope: null }));
  bookings.forEach((b) => { if (b.trip) { b.trip.display_price = settings.seat_price; b.trip.price_scope = settings.price_scope; } });
  return bookings;
}
async function viewDriver() {
  const bookings = await enrichPrices(await DB.bookingsForDate(S.driverDate, { driverOnly: true }));
  const vehicleNames = [...new Set(bookings.map((b) => b.trip && b.trip.vehicle_name).filter(Boolean))];
  shell("ركاب الغد", `${DB.user.full_name}${vehicleNames.length ? " · " + vehicleNames.join("، ") : ""} — قائمتك مفروزة جاهزة قبل الانطلاق`, `
    ${listToolbar(bookings, "driverDate")}
    <div class="section-title"><h2>${U.fmtDate(S.driverDate)}</h2>
      <span class="badge ok">${S.currentList.length} حجزاً</span></div>
    ${renderList(bookings, { driverActions: true })}
  `);
}

/* ============================ المدير ============================ */
function setupChecklist({ vehicles, users, settings, trips }) {
  const items = [];
  vehicles.filter((v) => v.is_active && v.capacity == null)
    .forEach((v) => items.push(`سعة ${v.name} لم تُضبط بعد — الحجز عليها مغلق حتى ضبطها`));
  vehicles.filter((v) => v.is_active && !v.driver_name)
    .forEach((v) => items.push(`سائق ${v.name} لم يُحدد بعد`));
  vehicles.filter((v) => v.is_active && v.driver_name && !v.driver_id)
    .forEach((v) => items.push(`حساب ${v.driver_name} (${v.name}) غير مربوط بعد — يدخل بـ Google ثم رقِّه إلى سائق واربطه من «المركبات»`));
  if (settings.seat_price == null) items.push("سعر المقعد لم يحدده المدير بعد");
  if (settings.seat_price != null && !settings.price_scope)
    items.push("نطاق السعر غير محدد بعد (اتجاه واحد أم ذهاب وعودة؟)");
  const tomorrowTrips = trips.filter((t) => t.trip_date === U.tomorrow());
  if (!tomorrowTrips.length) items.push("رحلات الغد لم تُنشأ بعد — استخدم زر «إنشاء رحلات الغد»");
  items.push("غير محدد بعد ولا يُفترض: أيام التشغيل الأسبوعية ومواعيد العودة الإضافية الدقيقة");
  return items;
}

async function viewAdmin() {
  const [trips, bookingsRaw, users, vehicles, settings] = await Promise.all([
    DB.listTrips(S.adminDate), DB.bookingsForDate(S.adminDate), DB.listUsers(),
    DB.listVehicles(), DB.getSettings()]);
  const bookings = await enrichPrices(bookingsRaw);
  const tomorrowTrips = S.adminDate === U.tomorrow() ? trips : await DB.listTrips(U.tomorrow());
  const seats = bookings.reduce((sum, b) => sum + b.seats, 0);
  const capKnown = trips.filter((t) => t.capacity != null);
  const totalCap = capKnown.reduce((sum, t) => sum + t.capacity, 0);
  const byDropoff = {};
  bookings.forEach((b) => { byDropoff[b.dropoff_name] = (byDropoff[b.dropoff_name] || 0) + b.seats; });
  const byVehicle = {};
  bookings.forEach((b) => {
    const k = (b.trip && b.trip.vehicle_name) || "مركبة غير مسندة";
    byVehicle[k] = (byVehicle[k] || 0) + b.seats;
  });
  const checklist = setupChecklist({ vehicles, users, settings, trips: tomorrowTrips });
  shell("لوحة المدير", "الفحام للنقل الجامعي — الأسطول والرحلات والدفع النقدي", `
    <div class="toolbar-row">
      <label class="small" style="font-weight:800">📅 تاريخ الإحصاء</label>
      <input class="input date-input" type="date" value="${S.adminDate}" onchange="App.setDate('adminDate', this.value)">
      <button class="btn ghost sm" onclick="App.setDate('adminDate','${U.tomorrow()}')">غداً</button>
    </div>
    <button class="btn coral block" onclick="App.generateTomorrow()">🚌 إنشاء رحلات الغد (ذهاب 7:00 + عودة ثابتة 15:00 لكل مركبة)</button>
    <div class="stats">
      <div class="stat"><div class="v">${trips.length}</div><div class="l">رحلات ${S.adminDate === U.tomorrow() ? "الغد" : "التاريخ"}</div></div>
      <div class="stat coral"><div class="v">${seats}</div><div class="l">مقعد محجوز</div></div>
      <div class="stat"><div class="v">${capKnown.length ? Math.max(0, totalCap - seats) : "—"}</div><div class="l">مقعد متاح${capKnown.length < trips.length ? " (سعات ناقصة)" : ""}</div></div>
      <div class="stat male"><div class="v">${bookings.filter((b) => b.gender === "male").reduce((sum, b) => sum + b.seats, 0)}</div><div class="l">ذكور</div></div>
      <div class="stat female"><div class="v">${bookings.filter((b) => b.gender === "female").reduce((sum, b) => sum + b.seats, 0)}</div><div class="l">إناث</div></div>
      <div class="stat"><div class="v">${vehicles.filter((v) => v.is_active).length}</div><div class="l">مركبة نشطة</div></div>
    </div>
    ${cashHtml(bookings)}
    <div class="card">
      <div class="section-title"><h2>⚙️ نواقص الإعداد</h2><span class="badge warn">${checklist.length}</span></div>
      ${checklist.map((x) => `<div class="row-item"><span>⚠️</span><span class="grow">${esc(x)}</span></div>`).join("")}
    </div>
    <form class="card" onsubmit="return App.saveSettings(event)">
      <div class="section-title"><h2>💵 سعر المقعد (الدفع نقداً)</h2>
        ${settings.seat_price == null ? `<span class="badge warn">لم يُحدد بعد</span>` : ""}</div>
      <p class="small muted">لا سعر ثابت معتمد؛ أنت تحدده هنا ويظهر للطالب قبل تأكيد الحجز.
      اتركه فارغاً إن لم يُقرر بعد، واترك النطاق «غير محدد» إن لم يُحسم.</p>
      <div class="grid2">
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
    <div class="card">
      <div class="section-title"><h2>🚍 الأسطول</h2><span class="badge ok">سعة إجمالية تقريبية 100 راكب</span></div>
      ${vehicles.map((v) => `<div class="row-item">
        <span style="font-size:1.35rem">${v.type === "bus" ? "🚌" : "🚐"}</span>
        <span class="grow"><b>${esc(v.name)}</b> · ${esc(v.driver_name || "السائق لم يُحدد بعد")}<br>
        <span class="small muted">${v.capacity == null ? "السعة لم تُحدد بعد" : `السعة ${v.capacity} مقعداً${DB.demo ? " (تجريبية للمعاينة)" : ""}`}
        · ${v.driver_id ? "حساب السائق مربوط ✓" : "حساب السائق غير مربوط"}${v.is_active ? "" : " · موقوفة"}</span></span>
        <button class="btn ghost sm" onclick="App.go('vehicles')">إدارة</button>
      </div>`).join("")}
    </div>
    <div class="card">
      <div class="section-title"><h2>🎫 ركاب كل مركبة (${U.fmtDate(S.adminDate)})</h2></div>
      ${Object.entries(byVehicle).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
        <div class="row-item"><span class="grow">${esc(k)}</span><span class="badge ok">${v} مقعداً</span></div>`).join("")
        || `<p class="muted">لا حجوزات في هذا التاريخ.</p>`}
      <div class="section-title" style="margin-top:1rem"><h2>📍 حسب مكان النزول</h2></div>
      ${Object.entries(byDropoff).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
        <div class="row-item"><span class="grow">${esc(k)}</span><span class="badge ok">${v} مقعداً</span></div>`).join("")
        || `<p class="muted">لا حجوزات في هذا التاريخ.</p>`}
    </div>
    <div class="grid2">
      <button class="btn ghost" onclick="App.editTrip()">＋ رحلة إضافية / عودة متغيرة</button>
      <button class="btn ghost" onclick="App.go('adminBookings')">🎫 كل الحجوزات والتصدير</button>
    </div>
  `);
}

async function viewVehicles() {
  const [vehicles, users] = await Promise.all([DB.listVehicles(), DB.listUsers()]);
  const drivers = users.filter((u) => u.role === "driver" || u.role === "admin");
  S.vehiclesCache = vehicles;
  shell("المركبات والسائقون", "باص وثلاثة سرافيس — سعة إجمالية تقريبية 100 راكب", `
    <p class="small muted" style="margin:0">سعة كل مركبة على حدة غير محددة بعد؛ اضبطها هنا.
    قبل ضبطها يظهر للطالب «السعة لم تُحدد بعد» ولا يُفتح الحجز على رحلاتها.
    اربط حساب كل سائق بعد دخوله بـ Google وترقيته إلى «سائق» من المستخدمين.</p>
    ${vehicles.map((v) => `<form class="card" onsubmit="return App.submitVehicle(event,'${v.id}')">
      <div class="section-title">
        <h2>${v.type === "bus" ? "🚌" : "🚐"} ${esc(v.name)}</h2>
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
  shell("إدارة الرحلات", "ذهاب 7:00 وعودة ثابتة 15:00، وعودات إضافية متغيرة يدوياً", `
    <button class="btn coral block" onclick="App.generateTomorrow()">🚌 إنشاء رحلات الغد لكل المركبات</button>
    <div class="toolbar-row">
      <input class="input date-input" type="date" value="${S.adminDate}" onchange="App.setDate('adminDate', this.value)">
      <button class="btn ghost sm" onclick="App.setDate('adminDate','${U.tomorrow()}')">غداً</button>
      <button class="btn coral sm" style="margin-inline-start:auto" onclick="App.editTrip()">＋ رحلة إضافية</button>
    </div>
    ${trips.length ? trips.map((t) => tripCard(t, { admin: true })).join("")
      : `<div class="card empty"><span class="big">🚌</span>لا رحلات في هذا التاريخ — أنشئ أول رحلة.</div>`}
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
        <span style="font-size:1.3rem">${l.zone === "idlib" ? "🔴" : "🟢"}</span>
        <span class="grow"><b>${esc(l.name)}</b><br>
          <span class="small muted">${l.zone === "bilyon" ? "بليون" : l.zone === "idlib" ? "إدلب" : "منطقة غير مضبوطة"} · ترتيب ${l.sort_order}${l.is_active ? "" : " · موقوف"}</span></span>
        <label class="switch" title="تفعيل/إيقاف"><input type="checkbox" ${l.is_active ? "checked" : ""}
          onchange="App.toggleLocation('${l.id}', this.checked)"><i></i></label>
        <button class="btn ghost sm" onclick="App.editLocation('${l.id}')">✏️</button>
      </div>`;
  shell("نقاط الصعود والنزول", "نقاط بليون المعتمدة ونقاط إدلب المعتمدة", `
    <button class="btn coral block" onclick="App.editLocation()">＋ نقطة جديدة</button>
    <div class="card">
      <div class="section-title"><h2>🟢 نقاط بليون (${locs.filter((l) => l.zone === "bilyon").length})</h2></div>
      ${locs.filter((l) => l.zone === "bilyon").map(row).join("") || `<p class="muted">لا نقاط.</p>`}
    </div>
    <div class="card">
      <div class="section-title"><h2>🔴 نقاط إدلب (${locs.filter((l) => l.zone === "idlib").length})</h2></div>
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
  const vehicleOf = (u) => vehicles.find((v) => v.driver_id === u.id);
  shell("المستخدمون والأدوار", "رقِّ أي حساب إلى سائق أو مدير", `
    <div class="card">
      ${users.map((u) => `<div class="row-item">
        <div class="p-avatar ${u.gender}" style="width:44px;height:44px">${esc((u.full_name || "؟")[0])}</div>
        <span class="grow"><b>${esc(u.full_name)}</b>
          ${u.gender ? `<span class="badge ${u.gender}">${U.genderLabel(u.gender)}</span>` : `<span class="badge warn">ملف غير مكتمل</span>`}<br>
          <span class="small muted num">${u.phone ? U.displayPhone(u.phone) : "بدون هاتف بعد"}</span>
          ${vehicleOf(u) ? `<br><span class="small muted">🚍 سائق ${esc(vehicleOf(u).name)}</span>` : ""}</span>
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
    <p class="small muted" style="text-align:center">الفحام للنقل الجامعي | Fahham · الإصدار 1.1.0 · تطوير: محمد الشيخ</p>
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
    <h2>${trip ? "تعديل رحلة" : "رحلة إضافية / عودة متغيرة"} 🚌</h2>
    <p class="sub">الذهاب المعتمد 7:00 (وصول متوقع 8:00) والعودة الثابتة 15:00 تُنشآن بزر «إنشاء رحلات الغد».
    هنا تضيف العودات الإضافية المتغيرة أو تعدّل رحلة. الإغلاق الافتراضي منتصف ليل بداية يوم الرحلة.</p>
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
    <h2>${loc ? "تعديل نقطة" : "نقطة جديدة"} 📍</h2>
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
      toast(bookingId ? "حُفظ تعديل حجزك ✓" : "تم حجز مقعدك بنجاح 🎫 الدفع نقداً للسائق");
      S.view = "my"; render();
    } catch (e) { fail(e); btn.disabled = false; btn.textContent = bookingId ? "حفظ تعديل الحجز" : "تأكيد الحجز 🎫"; }
    return false;
  },
  async cancelBooking(id) {
    if (!confirm("إلغاء هذا الحجز؟")) return;
    try { await DB.cancelBooking(id); toast("أُلغي الحجز"); render(); } catch (e) { fail(e); }
  },
  async setStatus(id, status) {
    try { await DB.setBookingStatus(id, status); render(); } catch (e) { fail(e); }
  },
  async setPayment(id, paymentStatus) {
    try {
      await DB.setPaymentStatus(id, paymentStatus);
      toast(paymentStatus === "paid" ? "عُلّم مدفوعاً نقداً 💵" : "أُعيد إلى غير مدفوع");
      render();
    } catch (e) { fail(e); }
  },
  async generateTomorrow() {
    try {
      const created = await DB.generateTomorrowTrips();
      toast(created ? `أُنشئت ${created} رحلة لغداً 🚌` : "رحلات الغد موجودة أصلاً — لا تكرار");
      S.adminDate = U.tomorrow();
      if (S.view === "admin") render(); else { S.view = "adminTrips"; render(); }
    } catch (e) { fail(e); }
  },
  async saveSettings(ev) {
    ev.preventDefault();
    try {
      const raw = document.getElementById("set-price").value;
      await DB.saveSettings({
        seat_price: raw === "" ? null : Number(raw),
        price_scope: document.getElementById("set-scope").value || null,
      });
      toast("حُفظ سعر المقعد 💵"); render();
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
      toast("حُفظت بيانات المركبة 🚍"); render();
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
    };
    try {
      await DB.saveTrip(trip); closeSheet();
      toast(id ? "حُفظت تعديلات الرحلة ✓" : "أُنشئت الرحلة الإضافية 🚌");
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
      closeSheet(); toast("حُفظت النقطة 📍"); render();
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
