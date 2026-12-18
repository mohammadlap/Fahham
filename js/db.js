/* الفحام للنقل الجامعي | Fahham — طبقة البيانات
   واجهة واحدة (window.DB) تعمل بوضعين:
   1) Supabase حقيقي عند ضبط js/config.js
   2) وضع المعاينة: بيانات تجريبية محلية (localStorage) قبل ربط الباك إند */
"use strict";

/* ---------------- أدوات مشتركة ---------------- */
const U = {
  esc: (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
  /* تطبيع رقم سوري إلى 9639xxxxxxxx */
  normPhone(raw) {
    let d = String(raw || "").replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/\D/g, "");
    if (d.startsWith("00963")) d = d.slice(2);
    else if (d.startsWith("0")) d = "963" + d.slice(1);
    else if (d.startsWith("9") && d.length === 9) d = "963" + d;
    return /^9639\d{8}$/.test(d) ? d : null;
  },
  displayPhone: (p) => (p && p.startsWith("963") ? "0" + p.slice(3) : p || ""),
  waLink: (p) => `https://wa.me/${p}`,
  telLink: (p) => `tel:+${p}`,
  /* اكتمال الملف: الهاتف والجنس يُطلبان مرة واحدة بعد أول دخول Google */
  profileComplete: (u) => !!(u && u.phone && u.gender),
  dateStr: (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); },
  today: () => U.dateStr(new Date()),
  addDays: (str, n) => { const d = new Date(str + "T12:00:00"); d.setDate(d.getDate() + n); return U.dateStr(d); },
  tomorrow: () => U.addDays(U.today(), 1),
  fmtDate(str) {
    if (!str) return "";
    const d = new Date(str + "T12:00:00");
    const days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    const rel = str === U.today() ? "اليوم · " : str === U.tomorrow() ? "غداً · " : "";
    return `${rel}${days[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  },
  fmtTime(t) {
    if (!t) return "";
    const [h, m] = t.split(":").map(Number);
    const suffix = h < 12 ? "صباحاً" : "مساءً";
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
  },
  fmtClose(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return `${U.fmtDate(U.dateStr(d))} ${U.fmtTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`)}`;
  },
  /* إغلاق الحجز/التعديل/الإلغاء: 00:00 منتصف ليل بداية يوم الرحلة */
  defaultClose(tripDate) { return `${tripDate}T00:00`; },
  isClosed: (trip) => trip.status !== "open" || (trip.booking_close_at && new Date(trip.booking_close_at) < new Date()),
  dirLabel: (dir) => (dir === "idlib_bilyon" ? "إدلب ← بليون" : "بليون ← إدلب"),
  genderLabel: (g) => (g === "female" ? "أنثى" : "ذكر"),
  roleLabel: (r) => ({ admin: "مدير", driver: "سائق", passenger: "راكب" }[r] || r),
  statusLabel: (s) => ({ booked: "محجوز", boarded: "ركب ✓", no_show: "لم يحضر", cancelled: "ملغي" }[s] || s),
  paymentLabel: (s) => (s === "paid" ? "مدفوع نقداً ✓" : "غير مدفوع"),
  priceScopeLabel: (s) => ({ one_way: "للاتجاه الواحد", round_trip: "للذهاب والعودة" }[s] || ""),
  fmtPrice: (v) => (v == null || v === "" ? null : `${Number(v).toLocaleString("ar-SY")} ل.س`),
  vehicleTypeLabel: (t) => (t === "bus" ? "باص" : "سرفيس"),
  /* السعر المعروض: سعر الرحلة إن ضبطه المدير، وإلا السعر العام */
  tripPrice: (t) => (t && t.price != null ? t.price : (t ? t.display_price : null)),
  uid: () => "id-" + Math.random().toString(36).slice(2, 10),
};
window.U = U;

const CFG = window.FAHHAM_CONFIG || {};
const SUPABASE_READY = CFG.SUPABASE_URL && !CFG.SUPABASE_URL.includes("YOUR-") &&
  CFG.SUPABASE_ANON_KEY && !CFG.SUPABASE_ANON_KEY.includes("YOUR_") && window.supabase;

/* =====================================================================
   وضع المعاينة (بيانات تجريبية محلية)
   ===================================================================== */
const DEMO_KEY = "fahham_demo_v2";
const DEMO_USER_KEY = "fahham_demo_user";

function seedDemo() {
  /* وضع المعاينة فقط: الأسطول والنقاط والمواعيد حقيقية معتمدة، أما السعات
     والسعر فأرقام تجريبية للمعاينة حصراً وتُوسم كذلك في الواجهة، لأن
     سعة كل مركبة والسعر التشغيليين لم يُحددا بعد. */
  const tmr = U.tomorrow();
  const close = (date) => new Date(`${date}T00:00:00`).toISOString();
  const users = [
    { id: "u-admin", full_name: "محمد الشيخ", phone: "963991000001", gender: "male", role: "admin" },
    { id: "u-driver-bus", full_name: "عبد الرؤوف فحام", phone: "963991000002", gender: "male", role: "driver" },
    { id: "u-driver-1", full_name: "محمود فحام", phone: "963991000004", gender: "male", role: "driver" },
    { id: "u-driver-2", full_name: "عبد الكريم فحام", phone: "963991000005", gender: "male", role: "driver" },
    { id: "u-passenger", full_name: "ليلى حسن", phone: "963991000003", gender: "female", role: "passenger" },
    { id: "u-new", full_name: "طالب جديد", phone: null, gender: null, role: "passenger" },
  ];
  const bilyonPoints = ["مركز الدفاع المدني","الحديقة","طريق الرام","الدوار الغربي","الطبالة","الثانوية","البويرة","ساحة القرية","مفرق الـ16","المريجة","مفرق أبلين – بليون"];
  const idlibPoints = ["كلية التربية والعلوم","المجمع الهندسي / الكراج الشرقي","كلية الآداب والشريعة","كلية الزراعة","المشافي"];
  const locations = [
    ...bilyonPoints.map((name, i) => ({ id: "lb" + (i + 1), name, kind: "both", zone: "bilyon", sort_order: i + 1, is_active: true })),
    ...idlibPoints.map((name, i) => ({ id: "li" + (i + 1), name, kind: "both", zone: "idlib", sort_order: 12 + i, is_active: true })),
  ];
  const vehicles = [
    { id: "v-bus", name: "الباص", type: "bus", driver_id: "u-driver-bus", driver_name: "عبد الرؤوف فحام", capacity: 40, is_active: true, sort_order: 1 },
    { id: "v-s1", name: "السرفيس الأول", type: "service", driver_id: "u-driver-1", driver_name: "محمود فحام", capacity: 20, is_active: true, sort_order: 2 },
    { id: "v-s2", name: "السرفيس الثاني", type: "service", driver_id: "u-driver-2", driver_name: "عبد الكريم فحام", capacity: 20, is_active: true, sort_order: 3 },
    { id: "v-s3", name: "السرفيس الثالث", type: "service", driver_id: null, driver_name: "", capacity: 20, is_active: true, sort_order: 4 },
  ];
  const settings = { id: 1, seat_price: 10000, price_scope: null };
  const trips = [];
  vehicles.forEach((v, i) => {
    trips.push({ id: "t-out-" + i, trip_date: tmr, depart_time: "07:00", arrive_time: "08:00",
      direction: "bilyon_idlib", origin_name: "بلدة بليون", vehicle_id: v.id, vehicle_name: v.name,
      driver_id: v.driver_id, driver_name: v.driver_name, capacity: v.capacity, price: null,
      display_price: settings.seat_price, price_scope: null, booking_close_at: close(tmr), status: "open", notes: "", is_extra: false });
    trips.push({ id: "t-ret-" + i, trip_date: tmr, depart_time: "15:00", arrive_time: null,
      direction: "idlib_bilyon", origin_name: "مدينة إدلب", vehicle_id: v.id, vehicle_name: v.name,
      driver_id: v.driver_id, driver_name: v.driver_name, capacity: v.capacity, price: null,
      display_price: settings.seat_price, price_scope: null, booking_close_at: close(tmr), status: "open", notes: "", is_extra: false });
  });
  const people = [
    ["ليلى حسن", "female", "963991000003", "u-passenger"], ["أحمد الخطيب", "male", "963944112233"],
    ["سارة العلي", "female", "963955223344"], ["يوسف ناصر", "male", "963966334455"],
    ["مريم الشامي", "female", "963977445566"], ["عمر فاروق", "male", "963988556677"],
    ["هبة الرحمن", "female", "963999667788"], ["كريم حداد", "male", "963933778899"],
    ["رنا سليمان", "female", "963922889900"], ["طارق زياد", "male", "963911990011"],
    ["دانا الحمصي", "female", "963900112244"], ["باسل قاسم", "male", "963944556677"],
  ];
  people.slice(1).forEach(([name, gender, phone], i) =>
    users.push({ id: "u-p" + i, full_name: name, phone, gender, role: "passenger" }));
  const bookings = people.map(([name, gender, phone, pid], i) => ({
    id: "b" + i, trip_id: i < 8 ? "t-out-0" : "t-out-1", passenger_id: pid || "u-p" + (i - 1),
    passenger_name: name, phone, gender,
    pickup_name: bilyonPoints[i % bilyonPoints.length],
    dropoff_name: idlibPoints[i % idlibPoints.length],
    seats: i === 5 ? 2 : 1, note: i === 2 ? "معي حقيبة كبيرة" : "",
    status: "booked", payment_status: i % 3 === 0 ? "paid" : "unpaid",
    created_at: new Date(Date.now() - (12 - i) * 36e5).toISOString(),
  }));
  people.slice(0, 5).forEach(([name, gender, phone, pid], i) => bookings.push({
    id: "br" + i, trip_id: "t-ret-0", passenger_id: pid || "u-p" + (i - 1),
    passenger_name: name, phone, gender,
    pickup_name: idlibPoints[i % idlibPoints.length],
    dropoff_name: bilyonPoints[(i * 2) % bilyonPoints.length],
    seats: 1, note: "", status: "booked", payment_status: i % 2 ? "paid" : "unpaid",
    created_at: new Date(Date.now() - (6 - i) * 36e5).toISOString(),
  }));
  const notifications = [{ id: "n-demo", trip_id: "t-ret-0", title: "رحلة إضافية غداً 15:00",
    body: "إدلب ← بليون · الباص · السائق عبد الرؤوف فحام — اضغط للحجز.",
    created_by: "u-driver-bus", created_at: new Date().toISOString(), read: false }];
  return { users, locations, vehicles, settings, trips, bookings, notifications };
}

const Demo = {
  data: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem(DEMO_KEY)); } catch { this.data = null; }
    /* إعادة البذر إذا تغيّر اليوم حتى تبقى «رحلات الغد» صحيحة دائماً */
    if (!this.data || !this.data.trips.some((t) => t.trip_date === U.tomorrow())) {
      this.data = seedDemo(); this.save();
    }
    if (!this.data.notifications) { this.data.notifications = seedDemo().notifications; }
    this.data.trips.forEach((t) => { if (t.is_extra == null) t.is_extra = false; });
    return this.data;
  },
  save() { localStorage.setItem(DEMO_KEY, JSON.stringify(this.data)); },
  me() {
    const id = localStorage.getItem(DEMO_USER_KEY);
    return this.data.users.find((u) => u.id === id) || null;
  },
  withTrip(b) { return { ...b, trip: this.data.trips.find((t) => t.id === b.trip_id) || null }; },
  bookedSeats(tripId) {
    return this.data.bookings.filter((b) => b.trip_id === tripId && b.status !== "cancelled")
      .reduce((s, b) => s + b.seats, 0);
  },
};

/* =====================================================================
   واجهة DB الموحدة
   ===================================================================== */
const DB = {
  demo: !SUPABASE_READY,
  sb: null,
  user: null, // profile الحالي


  /* ---------- عودة OAuth إلى تطبيق أندرويد ---------- */
  isNativeApp() {
    return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function"
      && window.Capacitor.isNativePlatform());
  },
  bindNativeDeepLinks() {
    if (this._deepLinkBound || !this.isNativeApp()) return;
    this._deepLinkBound = true;
    const AppPlugin = window.Capacitor?.Plugins?.App;
    if (AppPlugin && typeof AppPlugin.addListener === "function") {
      AppPlugin.addListener("appUrlOpen", async (event) => {
        if (event?.url && String(event.url).startsWith("com.fahham.transport://login-callback")) {
          await this.handleAuthCallback(event.url);
        }
      });
    }
  },
  async handleAuthCallback(url) {
    try {
      const u = new URL(url);
      const code = u.searchParams.get("code");
      const hash = new URLSearchParams((u.hash || "").replace(/^#/, ""));
      const access = hash.get("access_token"), refresh = hash.get("refresh_token");
      let session = null;
      if (code) {
        const { data, error } = await this.sb.auth.exchangeCodeForSession(code);
        if (error) throw error;
        session = data.session;
      } else if (access && refresh) {
        const { data, error } = await this.sb.auth.setSession({ access_token: access, refresh_token: refresh });
        if (error) throw error;
        session = data.session;
      }
      const BrowserPlugin = window.Capacitor?.Plugins?.Browser;
      if (BrowserPlugin?.close) { try { await BrowserPlugin.close(); } catch (_) {} }
      if (session) {
        this.user = await this.ensureProfile(session.user);
        if (this.onAuthChange) this.onAuthChange("signed-in");
      }
    } catch (e) {
      if (this.onAuthChange) this.onAuthChange("auth-error", e);
    }
  },

  async init() {
    if (this.demo) { Demo.load(); this.user = Demo.me(); return this.user; }
    this.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
    });
    this.bindNativeDeepLinks();
    /* مستمع حيّ لتغيّر الجلسة: الخروج/الدخول/استعادة كلمة السر ينعكس فوراً على الواجهة */
    this.sb.auth.onAuthStateChange(async (event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        this.recovery = true;
        if (this.onAuthChange) this.onAuthChange("recovery");
        return;
      }
      if (event === "SIGNED_OUT") {
        this.user = null;
        if (this.onAuthChange) this.onAuthChange("signed-out");
        return;
      }
      if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") && session && !this.user) {
        this.user = await this.ensureProfile(session.user);
        if (this.onAuthChange) this.onAuthChange("signed-in");
      }
    });
    const { data } = await this.sb.auth.getSession();
    if (data.session) this.user = await this.ensureProfile(data.session.user);
    return this.user;
  },

  /* جلب الملف أو إنشاؤه من بيانات الحساب (Google أو بريد) إن تأخر التريغر */
  async ensureProfile(authUser) {
    let profile = await this.fetchProfile(authUser.id);
    if (!profile) {
      const m = authUser.user_metadata || {};
      const { data: created } = await this.sb.from("profiles").insert({
        id: authUser.id,
        full_name: m.full_name || m.name || (authUser.email ? authUser.email.split("@")[0] : "راكب"),
        avatar_url: m.avatar_url || m.picture || null,
      }).select().single();
      profile = created || null;
    }
    return profile;
  },

  async fetchProfile(id) {
    const { data, error } = await this.sb.from("profiles").select("*").eq("id", id).single();
    if (error) return null;
    return data;
  },

  /* ---------- المصادقة ---------- */
  onAuthChange: null,   // تضبطه الواجهة لإعادة الرسم عند تغيّر الجلسة
  recovery: false,      // true عند الوصول من رابط استعادة كلمة السر

  /* الدخول عبر Google (Supabase Auth OAuth + PKCE) */
  async signInWithGoogle() {
    if (this.demo) throw new Error("دخول Google الحقيقي يبدأ بعد ربط Supabase — جرّب الدخول التجريبي الآن.");
    const native = this.isNativeApp();
    if (native) this.bindNativeDeepLinks();
    const { data, error } = await this.sb.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: native ? "com.fahham.transport://login-callback"
                           : location.origin + location.pathname,
        skipBrowserRedirect: native,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) throw new Error(authErrorAr(error));
    if (native) {
      if (!data?.url) throw new Error("لم يتم استلام رابط تسجيل الدخول من Google.");
      const BrowserPlugin = window.Capacitor?.Plugins?.Browser;
      if (BrowserPlugin?.open) await BrowserPlugin.open({ url: data.url, presentationStyle: "popover" });
      else location.href = data.url;
    }
  },

  /* إنشاء حساب بالبريد وكلمة السر. يرجع {needsConfirm:true} إن كان تأكيد البريد مفعّلاً */
  async signUpWithEmail({ full_name, email, password }) {
    if (this.demo) {
      const accounts = demoAccounts();
      if (accounts.some((a) => a.email === email)) throw new Error("هذا البريد مسجّل مسبقاً — سجّل الدخول بدلاً من ذلك.");
      const user = { id: U.uid(), full_name, phone: null, gender: null, role: "passenger" };
      Demo.data.users.push(user); Demo.save();
      accounts.push({ email, password, userId: user.id }); saveDemoAccounts(accounts);
      localStorage.setItem(DEMO_USER_KEY, user.id);
      this.user = user;
      return { needsConfirm: false, user };
    }
    const { data, error } = await this.sb.auth.signUp({
      email, password,
      options: {
        data: { full_name },
        emailRedirectTo: location.origin + location.pathname,
      },
    });
    if (error) throw new Error(authErrorAr(error));
    /* بريد مسجّل مسبقاً: Supabase يرجع مستخدماً بلا هويات دون خطأ (حماية من التعداد) */
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error("هذا البريد مسجّل مسبقاً — سجّل الدخول بدلاً من ذلك، أو استعد كلمة السر.");
    }
    if (!data.session) return { needsConfirm: true, user: null };
    this.user = await this.ensureProfile(data.session.user);
    return { needsConfirm: false, user: this.user };
  },

  /* تسجيل الدخول بالبريد وكلمة السر */
  async signInWithEmail({ email, password }) {
    if (this.demo) {
      const account = demoAccounts().find((a) => a.email === email);
      if (!account || account.password !== password) {
        throw new Error("البريد أو كلمة السر غير صحيحة. إن لم يكن لديك حساب أنشئ حساباً جديداً.");
      }
      const user = Demo.data.users.find((u) => u.id === account.userId);
      localStorage.setItem(DEMO_USER_KEY, user.id);
      this.user = user;
      return user;
    }
    const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(authErrorAr(error));
    this.user = await this.ensureProfile(data.session.user);
    return this.user;
  },

  /* إرسال رابط استعادة كلمة السر إلى البريد */
  async resetPassword(email) {
    if (this.demo) {
      if (!demoAccounts().some((a) => a.email === email)) {
        throw new Error("لا حساب بهذا البريد في وضع المعاينة — أنشئ حساباً أولاً.");
      }
      return; // محاكاة: في الحقيقي يصل رابط إلى البريد
    }
    const { error } = await this.sb.auth.resetPasswordForEmail(email, {
      redirectTo: location.origin + location.pathname,
    });
    if (error) throw new Error(authErrorAr(error));
  },

  /* تعيين كلمة سر جديدة بعد الوصول من رابط الاستعادة */
  async updatePassword(password) {
    if (this.demo) return;
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw new Error(authErrorAr(error));
    this.recovery = false;
    const { data } = await this.sb.auth.getSession();
    if (data.session) this.user = await this.ensureProfile(data.session.user);
  },

  /* إكمال الملف مرة واحدة: الهاتف (للسائق) + الجنس (للفرز) + الاسم قابل للتعديل */
  async completeProfile({ full_name, phone, gender }) {
    if (this.demo) {
      const taken = Demo.data.users.some((u) => u.id !== this.user.id && u.phone === phone);
      if (taken) throw new Error("هذا الرقم مستخدم في حساب آخر.");
      Object.assign(Demo.data.users.find((u) => u.id === this.user.id), { full_name, phone, gender });
      Object.assign(this.user, { full_name, phone, gender });
      Demo.save(); return this.user;
    }
    const { data, error } = await this.sb.from("profiles")
      .update({ full_name, phone, gender }).eq("id", this.user.id).select().single();
    if (error) {
      if (/duplicate|unique/i.test(error.message)) throw new Error("هذا الرقم مستخدم في حساب آخر.");
      throw new Error(error.message);
    }
    this.user = data;
    return this.user;
  },

  /* تسجيل خروج موثوق: مهما حدث في الشبكة تُمسح الحالة المحلية وتعود شاشة الدخول.
     (الخلل القديم: فشل طلب الخروج كان يوقف التنفيذ قبل إعادة الرسم فتبقى الواجهة عالقة) */
  async signOut() {
    try {
      if (this.demo) localStorage.removeItem(DEMO_USER_KEY);
      else if (this.sb) await this.sb.auth.signOut({ scope: "local" });
    } catch (e) {
      console.warn("signOut request failed, clearing local session anyway", e);
    } finally {
      this.user = null;
      this.recovery = false;
      /* مسح أي بقايا جلسة Supabase محلياً حتى لا يُعاد الدخول تلقائياً عند الفتح */
      try {
        Object.keys(localStorage)
          .filter((k) => k.startsWith("sb-") && k.includes("-auth-token"))
          .forEach((k) => localStorage.removeItem(k));
      } catch {}
    }
  },
  demoEnter(role) {
    const u = role === "new"
      ? Demo.data.users.find((x) => x.id === "u-new")
      : Demo.data.users.find((x) => x.role === role && x.id !== "u-new");
    localStorage.setItem(DEMO_USER_KEY, u.id);
    this.user = u;
    return u;
  },

  /* ---------- الأماكن ---------- */
  async listLocations(onlyActive = false) {
    if (this.demo) return Demo.data.locations.filter((l) => !onlyActive || l.is_active)
      .slice().sort((a, b) => (a.zone || "").localeCompare(b.zone || "") || a.sort_order - b.sort_order);
    let q = this.sb.from("locations").select("*").order("sort_order");
    if (onlyActive) q = q.eq("is_active", true);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data;
  },
  async saveLocation(loc) {
    if (this.demo) {
      if (loc.id) Object.assign(Demo.data.locations.find((l) => l.id === loc.id), loc);
      else Demo.data.locations.push({ ...loc, id: U.uid() });
      Demo.save(); return;
    }
    const { error } = loc.id
      ? await this.sb.from("locations").update(loc).eq("id", loc.id)
      : await this.sb.from("locations").insert(loc);
    if (error) throw new Error(error.message);
  },
  async deleteLocation(id) {
    if (this.demo) { Demo.data.locations = Demo.data.locations.filter((l) => l.id !== id); Demo.save(); return; }
    const { error } = await this.sb.from("locations").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  /* ---------- المركبات والإعدادات ---------- */
  async listVehicles() {
    if (this.demo) return Demo.data.vehicles.slice().sort((a, b) => a.sort_order - b.sort_order);
    const { data, error } = await this.sb.from("vehicles").select("*").order("sort_order");
    if (error) throw new Error(error.message);
    return data;
  },
  async saveVehicle(vehicle) {
    if (this.demo) {
      const v = Demo.data.vehicles.find((x) => x.id === vehicle.id);
      if (v) Object.assign(v, vehicle);
      /* انعكاس فوري على رحلات الغد التجريبية غير المحجوزة التعديل */
      Demo.data.trips.filter((t) => t.vehicle_id === vehicle.id).forEach((t) => {
        if ("capacity" in vehicle) t.capacity = vehicle.capacity;
        if ("driver_id" in vehicle) t.driver_id = vehicle.driver_id;
        if ("driver_name" in vehicle) t.driver_name = vehicle.driver_name;
        if ("name" in vehicle) t.vehicle_name = vehicle.name;
      });
      Demo.save(); return;
    }
    const { error } = await this.sb.from("vehicles").update(vehicle).eq("id", vehicle.id);
    if (error) throw new Error(error.message);
  },
  async getSettings() {
    if (this.demo) return { ...Demo.data.settings };
    const { data, error } = await this.sb.from("app_settings").select("*").eq("id", 1).single();
    if (error) return { id: 1, seat_price: null, price_scope: null };
    return data;
  },
  async saveSettings(patch) {
    if (this.demo) {
      Object.assign(Demo.data.settings, patch);
      Demo.data.trips.forEach((t) => { t.display_price = Demo.data.settings.seat_price; t.price_scope = Demo.data.settings.price_scope; });
      Demo.save(); return { ...Demo.data.settings };
    }
    const { data, error } = await this.sb.from("app_settings")
      .update({ ...patch, updated_at: new Date().toISOString() }).eq("id", 1).select().single();
    if (error) throw new Error(error.message);
    return data;
  },
  /* الرحلتان الثابتتان لغداً لكل مركبة نشطة: تُستدعى تلقائياً عند فتح
     التطبيق، دون تكرار، مع مزامنة السعة/السائق الحاليين. */
  async ensureFixedTrips() {
    if (this.demo) {
      const tmr = U.tomorrow();
      let created = 0;
      for (const v of Demo.data.vehicles.filter((x) => x.is_active)) {
        for (const slot of [
          { depart_time: "07:00", arrive_time: "08:00", direction: "bilyon_idlib", origin_name: "بلدة بليون" },
          { depart_time: "15:00", arrive_time: null, direction: "idlib_bilyon", origin_name: "مدينة إدلب" },
        ]) {
          const ex = Demo.data.trips.find((t) => t.trip_date === tmr && t.vehicle_id === v.id &&
            t.direction === slot.direction && t.depart_time === slot.depart_time && !t.is_extra);
          if (ex) { Object.assign(ex, { vehicle_name: v.name, driver_id: v.driver_id,
            driver_name: v.driver_name, capacity: v.capacity }); }
          else {
            Demo.data.trips.push({ id: U.uid(), trip_date: tmr, ...slot, vehicle_id: v.id,
              vehicle_name: v.name, driver_id: v.driver_id, driver_name: v.driver_name,
              capacity: v.capacity, price: null,
              booking_close_at: new Date(`${tmr}T00:00:00`).toISOString(),
              status: "open", notes: "", is_extra: false });
            created++;
          }
        }
      }
      Demo.save(); return created;
    }
    const { data, error } = await this.sb.rpc("ensure_fixed_trips");
    if (error) throw new Error(error.message);
    return data;
  },
  async generateTomorrowTrips() { return this.ensureFixedTrips(); },
  async _generateTomorrowTripsOld() {
    if (this.demo) {
      const tmr = U.tomorrow();
      const settings = Demo.data.settings;
      let created = 0;
      for (const v of Demo.data.vehicles.filter((x) => x.is_active)) {
        for (const slot of [
          { depart_time: "07:00", arrive_time: "08:00", direction: "bilyon_idlib", origin_name: "بلدة بليون" },
          { depart_time: "15:00", arrive_time: null, direction: "idlib_bilyon", origin_name: "مدينة إدلب" },
        ]) {
          const exists = Demo.data.trips.some((t) => t.trip_date === tmr && t.vehicle_id === v.id &&
            t.direction === slot.direction && t.depart_time === slot.depart_time);
          if (!exists) {
            Demo.data.trips.push({ id: U.uid(), trip_date: tmr, ...slot, vehicle_id: v.id,
              vehicle_name: v.name, driver_id: v.driver_id, driver_name: v.driver_name,
              capacity: v.capacity, price: settings.seat_price, display_price: settings.seat_price,
              price_scope: settings.price_scope,
              booking_close_at: new Date(`${tmr}T00:00:00`).toISOString(), status: "open", notes: "" });
            created++;
          }
        }
      }
      Demo.save(); return created;
    }
    const { data, error } = await this.sb.rpc("generate_tomorrow_trips");
    if (error) throw new Error(error.message);
    return data;
  },

  /* ---------- الرحلات ---------- */
  async listTrips(date) {
    if (this.demo) return Demo.data.trips.filter((t) => !date || t.trip_date === date)
      .slice().sort(byTrip).map((t) => ({ ...t, booked_seats: Demo.bookedSeats(t.id) }));
    let q = this.sb.from("trips").select("*").order("trip_date").order("depart_time");
    if (date) q = q.eq("trip_date", date);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const [seats, settings] = await Promise.all([
      this.tripSeats(data.map((t) => t.id)), this.getSettings()]);
    return data.map((t) => ({ ...t, booked_seats: seats[t.id] || 0,
      display_price: settings.seat_price, price_scope: settings.price_scope }));
  },
  async tripSeats(ids) {
    if (!ids.length) return {};
    const { data, error } = await this.sb.rpc("get_trip_booked_seats", { p_trip_ids: ids });
    if (error) return {};
    return Object.fromEntries(data.map((r) => [r.trip_id, r.booked]));
  },
  async saveTrip(tripIn) {
    const trip = { ...tripIn };
    delete trip.booked_seats; delete trip.display_price; delete trip.price_scope;
    if (this.demo) {
      if (trip.id) Object.assign(Demo.data.trips.find((t) => t.id === trip.id), trip);
      else Demo.data.trips.push({ ...trip, id: U.uid() });
      Demo.save(); return;
    }
    const { error } = trip.id
      ? await this.sb.from("trips").update(trip).eq("id", trip.id)
      : await this.sb.from("trips").insert(trip);
    if (error) throw new Error(error.message);
  },

  /* ---------- الحجوزات ---------- */
  async myBookings() {
    if (this.demo) return Demo.data.bookings.filter((b) => b.passenger_id === this.user.id)
      .map((b) => Demo.withTrip(b)).sort((a, b) => byTrip(a.trip, b.trip));
    const { data, error } = await this.sb.from("bookings").select("*, trip:trips(*)")
      .eq("passenger_id", this.user.id).order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data;
  },
  async book(trip, { pickup_name, dropoff_name, gender, seats, note }) {
    if (!U.profileComplete(this.user)) throw new Error("أكمل ملفك أولاً (رقم الهاتف والجنس) قبل الحجز.");
    if (this.demo) {
      if (trip.is_extra ? ![U.today(), U.tomorrow()].includes(trip.trip_date)
          : trip.trip_date !== U.tomorrow()) throw new Error("هذه الرحلة لم تعد متاحة للحجز.");
      if (trip.capacity == null) throw new Error("السعة لم تُحدد بعد لهذه المركبة، فالحجز غير مفتوح عليها.");
      if (U.isClosed(trip)) throw new Error(trip.is_extra ? "انطلق وقت هذه الرحلة." : "أُغلق الحجز عند منتصف الليل.");
      const dup = Demo.data.bookings.some((b) => b.trip_id === trip.id && b.status !== "cancelled" &&
        (b.passenger_id === this.user.id || b.phone === this.user.phone));
      if (dup) throw new Error("لديك حجز مسبق على هذه الرحلة.");
      if (Demo.bookedSeats(trip.id) + seats > trip.capacity) throw new Error("لا توجد مقاعد كافية متبقية في هذه الرحلة.");
      Demo.data.bookings.push({
        id: U.uid(), trip_id: trip.id, passenger_id: this.user.id,
        passenger_name: this.user.full_name, phone: this.user.phone, gender,
        pickup_name, dropoff_name, seats, note: note || "", status: "booked",
        created_at: new Date().toISOString(),
      });
      Demo.save(); return;
    }
    const { error } = await this.sb.rpc("book_trip", {
      p_trip_id: trip.id, p_pickup: pickup_name, p_dropoff: dropoff_name,
      p_gender: gender, p_seats: seats, p_note: note || "",
    });
    if (error) throw new Error(error.message);
  },
  async cancelBooking(id) {
    if (this.demo) {
      const b = Demo.data.bookings.find((x) => x.id === id);
      const trip = Demo.data.trips.find((t) => t.id === b.trip_id);
      if (trip && this.user.role !== "admin" && U.isClosed(trip)) throw new Error("انتهى وقت الإلغاء عند منتصف الليل.");
      b.status = "cancelled"; Demo.save(); return;
    }
    const { error } = await this.sb.rpc("cancel_booking", { p_booking_id: id });
    if (error) throw new Error(error.message);
  },
  async updateBooking(id, { pickup_name, dropoff_name, gender, seats, note }) {
    if (this.demo) {
      const b = Demo.data.bookings.find((x) => x.id === id);
      if (!b) throw new Error("الحجز غير موجود.");
      const trip = Demo.data.trips.find((t) => t.id === b.trip_id);
      if (this.user.role !== "admin") {
        if (!trip || (trip.is_extra ? ![U.today(), U.tomorrow()].includes(trip.trip_date)
            : trip.trip_date !== U.tomorrow())) throw new Error("هذه الرحلة لم تعد متاحة للتعديل.");
        if (U.isClosed(trip)) throw new Error(trip.is_extra ? "انطلق وقت هذه الرحلة." : "انتهى وقت التعديل عند منتصف الليل.");
      }
      if (trip.capacity == null) throw new Error("السعة لم تُحدد بعد لهذه المركبة.");
      const others = Demo.data.bookings.filter((x) => x.trip_id === trip.id && x.id !== id && x.status !== "cancelled")
        .reduce((sum, x) => sum + x.seats, 0);
      if (others + seats > trip.capacity) throw new Error("لا توجد مقاعد كافية متبقية في هذه المركبة.");
      Object.assign(b, { pickup_name, dropoff_name, gender, seats, note: note || "" });
      Demo.save(); return;
    }
    const { error } = await this.sb.rpc("update_booking", {
      p_booking_id: id, p_pickup: pickup_name, p_dropoff: dropoff_name,
      p_gender: gender, p_seats: seats, p_note: note || "",
    });
    if (error) throw new Error(error.message);
  },
  async setPaymentStatus(id, payment_status) {
    if (this.demo) { Demo.data.bookings.find((b) => b.id === id).payment_status = payment_status; Demo.save(); return; }
    const { error } = await this.sb.from("bookings").update({ payment_status }).eq("id", id);
    if (error) throw new Error(error.message);
  },
  /* حجوزات تاريخ معيّن: للسائق (رحلاته فقط) أو للمدير (الكل) */
  async bookingsForDate(date, { driverOnly = false } = {}) {
    if (this.demo) {
      const trips = Demo.data.trips.filter((t) => t.trip_date === date && (!driverOnly || t.driver_id === this.user.id));
      const ids = new Set(trips.map((t) => t.id));
      return Demo.data.bookings.filter((b) => ids.has(b.trip_id) && b.status !== "cancelled")
        .map((b) => Demo.withTrip(b));
    }
    let q = this.sb.from("bookings").select("*, trip:trips!inner(*)")
      .eq("trips.trip_date", date).neq("status", "cancelled");
    if (driverOnly) q = q.eq("trips.driver_id", this.user.id);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data;
  },
  async setBookingStatus(id, status) {
    if (this.demo) { Demo.data.bookings.find((b) => b.id === id).status = status; Demo.save(); return; }
    const { error } = await this.sb.from("bookings").update({ status }).eq("id", id);
    if (error) throw new Error(error.message);
  },


  /* ---------- رحلة إضافية من السائق + إشعارات داخل التطبيق ---------- */
  async driverCreateTrip({ trip_date, depart_time, direction, note }) {
    if (this.demo) {
      const v = Demo.data.vehicles.find((x) => x.driver_id === this.user.id && x.is_active);
      if (!v) throw new Error("حسابك غير مربوط بمركبة بعد — اطلب من المدير ربطك بمركبتك");
      if (![U.today(), U.tomorrow()].includes(trip_date)) throw new Error("الرحلة الإضافية لليوم أو غداً فقط");
      const depart = new Date(`${trip_date}T${depart_time}:00`);
      if (depart <= new Date()) throw new Error("اختر وقتاً قادماً لم يمر بعد");
      if (Demo.data.trips.some((t) => t.trip_date === trip_date && t.vehicle_id === v.id &&
          t.direction === direction && t.depart_time === depart_time))
        throw new Error("لديك رحلة أصلاً في هذا الوقت والاتجاه");
      const trip = { id: U.uid(), trip_date, depart_time, arrive_time: null, direction,
        origin_name: direction === "idlib_bilyon" ? "مدينة إدلب" : "بلدة بليون",
        vehicle_id: v.id, vehicle_name: v.name, driver_id: this.user.id,
        driver_name: v.driver_name || this.user.full_name, capacity: v.capacity, price: null,
        booking_close_at: depart.toISOString(), status: "open", notes: note || "", is_extra: true };
      Demo.data.trips.push(trip);
      Demo.data.notifications.unshift({ id: U.uid(), trip_id: trip.id,
        title: `رحلة إضافية ${trip_date === U.today() ? "اليوم" : "غداً"} ${depart_time}`,
        body: `${U.dirLabel(direction)} · ${v.name} · السائق ${trip.driver_name} — اضغط للحجز.`,
        created_by: this.user.id, created_at: new Date().toISOString(), read: false });
      Demo.save(); return trip.id;
    }
    const { data, error } = await this.sb.rpc("driver_create_trip", {
      p_trip_date: trip_date, p_depart_time: depart_time, p_direction: direction, p_note: note || "",
    });
    if (error) throw new Error(error.message);
    return data;
  },
  async notifyTrip(tripId) {
    if (this.demo) {
      const t = Demo.data.trips.find((x) => x.id === tripId);
      if (!t) throw new Error("الرحلة غير موجودة");
      Demo.data.notifications.unshift({ id: U.uid(), trip_id: t.id,
        title: `رحلة ${t.is_extra ? "إضافية " : ""}${t.trip_date === U.today() ? "اليوم" : "غداً"} ${String(t.depart_time).slice(0,5)}`,
        body: `${U.dirLabel(t.direction)} · ${t.vehicle_name || "مركبة الفحام"} — اضغط للحجز.`,
        created_by: this.user.id, created_at: new Date().toISOString(), read: false });
      Demo.save(); return;
    }
    const { error } = await this.sb.rpc("notify_trip", { p_trip_id: tripId });
    if (error) throw new Error(error.message);
  },
  async listNotifications() {
    if (this.demo) return Demo.data.notifications.slice()
      .sort((a,b) => String(b.created_at).localeCompare(String(a.created_at)));
    const [{ data, error }, reads] = await Promise.all([
      this.sb.from("notifications").select("*").order("created_at", { ascending: false }).limit(50),
      this.sb.from("notification_reads").select("notification_id").eq("user_id", this.user.id),
    ]);
    if (error) throw new Error(error.message);
    const readIds = new Set((reads.data || []).map((r) => r.notification_id));
    return data.map((n) => ({ ...n, read: readIds.has(n.id) }));
  },
  async markNotificationRead(id) {
    if (this.demo) {
      const n = Demo.data.notifications.find((x) => x.id === id);
      if (n) n.read = true;
      Demo.save(); return;
    }
    const { error } = await this.sb.from("notification_reads")
      .upsert({ user_id: this.user.id, notification_id: id });
    if (error) throw new Error(error.message);
  },
  async markAllNotificationsRead(ids) {
    if (this.demo) { Demo.data.notifications.forEach((n) => { n.read = true; }); Demo.save(); return; }
    if (!ids.length) return;
    const { error } = await this.sb.from("notification_reads")
      .upsert(ids.map((id) => ({ user_id: this.user.id, notification_id: id })));
    if (error) throw new Error(error.message);
  },

  /* ---------- المستخدمون (المدير) ---------- */
  async listUsers() {
    if (this.demo) return Demo.data.users.slice();
    const { data, error } = await this.sb.from("profiles").select("*").order("created_at");
    if (error) throw new Error(error.message);
    return data;
  },
  async setRole(id, role) {
    if (this.demo) {
      Demo.data.users.find((u) => u.id === id).role = role; Demo.save();
      if (this.user.id === id) this.user.role = role;
      return;
    }
    const { error } = await this.sb.from("profiles").update({ role }).eq("id", id);
    if (error) throw new Error(error.message);
  },
  async adminUpdateUser(id, { full_name, phone, gender, role }) {
    if (this.demo) {
      const u = Demo.data.users.find((x) => x.id === id);
      if (!u) throw new Error("المستخدم غير موجود");
      if (phone && Demo.data.users.some((x) => x.id !== id && x.phone === phone))
        throw new Error("هذا الرقم مستخدم في حساب آخر");
      Object.assign(u, { full_name, phone, gender, role });
      Demo.data.vehicles.filter((v) => v.driver_id === id).forEach((v) => { v.driver_name = full_name; });
      Demo.save(); return;
    }
    const { error } = await this.sb.rpc("admin_update_user", {
      p_user_id: id, p_full_name: full_name, p_phone: phone, p_gender: gender, p_role: role,
    });
    if (error) throw new Error(error.message);
  },
  async adminSetUserPassword(id, password) {
    if (this.demo) {
      const accounts = demoAccounts();
      const a = accounts.find((x) => x.userId === id);
      if (a) a.password = password;
      saveDemoAccounts(accounts); return;
    }
    const { error } = await this.sb.rpc("admin_set_user_password", {
      p_user_id: id, p_password: password,
    });
    if (error) throw new Error(error.message);
  },
  async adminDeleteUser(id) {
    if (this.demo) {
      Demo.data.users = Demo.data.users.filter((x) => x.id !== id);
      Demo.data.bookings.forEach((b) => { if (b.passenger_id === id) b.passenger_id = null; });
      Demo.data.vehicles.forEach((v) => { if (v.driver_id === id) v.driver_id = null; });
      Demo.data.trips.forEach((t) => { if (t.driver_id === id) t.driver_id = null; });
      saveDemoAccounts(demoAccounts().filter((a) => a.userId !== id));
      Demo.save(); return;
    }
    const { error } = await this.sb.rpc("admin_delete_user", { p_user_id: id });
    if (error) throw new Error(error.message);
  },
  async updateMyProfile(patch) {
    if (this.demo) { Object.assign(Demo.data.users.find((u) => u.id === this.user.id), patch); Object.assign(this.user, patch); Demo.save(); return; }
    const { error } = await this.sb.from("profiles").update(patch).eq("id", this.user.id);
    if (error) throw new Error(error.message);
    Object.assign(this.user, patch);
  },
};

/* حسابات البريد التجريبية في وضع المعاينة فقط */
const DEMO_ACCOUNTS_KEY = "fahham_demo_accounts";
function demoAccounts() {
  try { return JSON.parse(localStorage.getItem(DEMO_ACCOUNTS_KEY)) || []; } catch { return []; }
}
function saveDemoAccounts(list) { localStorage.setItem(DEMO_ACCOUNTS_KEY, JSON.stringify(list)); }

/* ترجمة أخطاء المصادقة الشائعة إلى عربية واضحة */
function authErrorAr(error) {
  const m = String(error && error.message || error || "");
  if (/invalid login credentials/i.test(m)) return "البريد أو كلمة السر غير صحيحة. تحقق منهما، أو أنشئ حساباً إن كنت جديداً.";
  if (/email not confirmed/i.test(m)) return "لم يُؤكَّد بريدك بعد — افتح رسالة التأكيد في بريدك واضغط الرابط، ثم سجّل الدخول.";
  if (/user already registered|already been registered/i.test(m)) return "هذا البريد مسجّل مسبقاً — سجّل الدخول بدلاً من ذلك.";
  if (/password should be at least|weak password/i.test(m)) return "كلمة السر قصيرة — اختر 6 أحرف على الأقل، ويفضّل أكثر.";
  if (/unable to validate email|invalid email/i.test(m)) return "صيغة البريد غير صحيحة — تحقق من كتابته.";
  if (/rate limit|too many/i.test(m)) return "محاولات كثيرة في وقت قصير — انتظر دقيقة ثم أعد المحاولة.";
  if (/signups not allowed|provider is not enabled|email.*disabled/i.test(m)) return "الدخول بالبريد غير مفعّل بعد من الإدارة — جرّب الدخول عبر Google.";
  if (/network|fetch/i.test(m)) return "تعذّر الاتصال بالخادم — تحقق من الإنترنت وأعد المحاولة.";
  return m || "حدث خطأ غير متوقع في تسجيل الدخول.";
}

function byTrip(a, b) {
  if (!a || !b) return 0;
  return (a.trip_date + a.depart_time).localeCompare(b.trip_date + b.depart_time);
}
window.DB = DB;

/* ---------- ذاكرة مؤقتة: انتقال فوري بين الصفحات ---------- */
DB._cache = new Map();
DB.clearCache = function () { DB._cache.clear(); };
(function () {
  const TTL = { listLocations: 120000, listVehicles: 60000, getSettings: 60000,
    listTrips: 20000, myBookings: 20000, bookingsForDate: 20000,
    listUsers: 30000, listNotifications: 15000 };
  for (const [name, ttl] of Object.entries(TTL)) {
    const orig = DB[name].bind(DB);
    DB[name] = async (...args) => {
      if (DB.demo) return orig(...args);
      const key = name + JSON.stringify(args);
      const hit = DB._cache.get(key);
      if (hit && Date.now() - hit.at < ttl) return hit.data;
      const data = await orig(...args);
      DB._cache.set(key, { at: Date.now(), data });
      return data;
    };
  }
  const MUT = ["saveLocation","deleteLocation","saveVehicle","saveSettings","saveTrip","book",
    "cancelBooking","updateBooking","setBookingStatus","driverCreateTrip","notifyTrip",
    "markNotificationRead","markAllNotificationsRead","setRole","adminUpdateUser",
    "adminDeleteUser","updateMyProfile","completeProfile"];
  for (const name of MUT) {
    if (typeof DB[name] !== "function") continue;
    const orig = DB[name].bind(DB);
    DB[name] = async (...args) => { const r = await orig(...args); DB.clearCache(); return r; };
  }
})();
