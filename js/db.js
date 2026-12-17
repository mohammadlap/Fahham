/* الفحّام للنقل | Fahham — طبقة البيانات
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
  /* إغلاق الحجز الافتراضي: 21:00 مساء اليوم السابق للرحلة */
  defaultClose(tripDate) { return `${U.addDays(tripDate, -1)}T21:00`; },
  isClosed: (trip) => trip.status !== "open" || (trip.booking_close_at && new Date(trip.booking_close_at) < new Date()),
  dirLabel: (dir) => (dir === "idlib_bilyon" ? "إدلب ← بليون" : "بليون ← إدلب"),
  genderLabel: (g) => (g === "female" ? "أنثى" : "ذكر"),
  roleLabel: (r) => ({ admin: "مدير", driver: "سائق", passenger: "راكب" }[r] || r),
  statusLabel: (s) => ({ booked: "محجوز", boarded: "ركب ✓", no_show: "لم يحضر", cancelled: "ملغي" }[s] || s),
  uid: () => "id-" + Math.random().toString(36).slice(2, 10),
};
window.U = U;

const CFG = window.FAHHAM_CONFIG || {};
const SUPABASE_READY = CFG.SUPABASE_URL && !CFG.SUPABASE_URL.includes("YOUR-") &&
  CFG.SUPABASE_ANON_KEY && !CFG.SUPABASE_ANON_KEY.includes("YOUR_") && window.supabase;

/* =====================================================================
   وضع المعاينة (بيانات تجريبية محلية)
   ===================================================================== */
const DEMO_KEY = "fahham_demo_v1";
const DEMO_USER_KEY = "fahham_demo_user";

function seedDemo() {
  const tmr = U.tomorrow(), after = U.addDays(tmr, 1), today = U.today();
  const close = (date) => new Date(`${U.addDays(date, -1)}T21:00:00`).toISOString();
  const users = [
    { id: "u-admin", full_name: "محمد الشيخ", phone: "963991000001", gender: "male", role: "admin" },
    { id: "u-driver", full_name: "سامر الحلبي", phone: "963991000002", gender: "male", role: "driver" },
    { id: "u-driver2", full_name: "خالد العمر", phone: "963991000004", gender: "male", role: "driver" },
    { id: "u-passenger", full_name: "ليلى حسن", phone: "963991000003", gender: "female", role: "passenger" },
    { id: "u-new", full_name: "طالب جديد", phone: null, gender: null, role: "passenger" },
  ];
  const locations = [
    { id: "l1", name: "نقطة انطلاق بليون الرئيسية", kind: "both", sort_order: 1, is_active: true },
    { id: "l2", name: "ساحة بليون", kind: "both", sort_order: 2, is_active: true },
    { id: "l3", name: "مفرق بليون", kind: "pickup", sort_order: 3, is_active: true },
    { id: "l4", name: "جامعة إدلب", kind: "both", sort_order: 4, is_active: true },
    { id: "l5", name: "مركز مدينة إدلب — ساحة الساعة", kind: "both", sort_order: 5, is_active: true },
    { id: "l6", name: "المستشفى الجامعي", kind: "dropoff", sort_order: 6, is_active: true },
    { id: "l7", name: "كراج إدلب", kind: "both", sort_order: 7, is_active: true },
  ];
  const trips = [
    { id: "t1", trip_date: tmr, depart_time: "07:00", direction: "bilyon_idlib", origin_name: "نقطة انطلاق بليون الرئيسية", driver_id: "u-driver", driver_name: "سامر الحلبي", capacity: 14, price: 15000, booking_close_at: close(tmr), status: "open", notes: "الانطلاق في الموعد تماماً" },
    { id: "t2", trip_date: tmr, depart_time: "08:30", direction: "bilyon_idlib", origin_name: "ساحة بليون", driver_id: "u-driver2", driver_name: "خالد العمر", capacity: 14, price: 15000, booking_close_at: close(tmr), status: "open", notes: "" },
    { id: "t3", trip_date: tmr, depart_time: "14:30", direction: "idlib_bilyon", origin_name: "جامعة إدلب", driver_id: "u-driver", driver_name: "سامر الحلبي", capacity: 14, price: 15000, booking_close_at: close(tmr), status: "open", notes: "رحلة العودة بعد المحاضرات" },
    { id: "t4", trip_date: after, depart_time: "07:00", direction: "bilyon_idlib", origin_name: "نقطة انطلاق بليون الرئيسية", driver_id: "u-driver", driver_name: "سامر الحلبي", capacity: 14, price: 15000, booking_close_at: close(after), status: "open", notes: "" },
    { id: "t0", trip_date: today, depart_time: "07:00", direction: "bilyon_idlib", origin_name: "نقطة انطلاق بليون الرئيسية", driver_id: "u-driver", driver_name: "سامر الحلبي", capacity: 14, price: 15000, booking_close_at: close(today), status: "done", notes: "" },
  ];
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
  const dropoffs = ["جامعة إدلب", "جامعة إدلب", "جامعة إدلب", "مركز مدينة إدلب — ساحة الساعة", "جامعة إدلب", "المستشفى الجامعي", "جامعة إدلب", "كراج إدلب", "جامعة إدلب", "مركز مدينة إدلب — ساحة الساعة", "جامعة إدلب", "المستشفى الجامعي"];
  const pickups = ["نقطة انطلاق بليون الرئيسية", "ساحة بليون", "نقطة انطلاق بليون الرئيسية", "مفرق بليون"];
  const bookings = people.map(([name, gender, phone, pid], i) => ({
    id: "b" + i, trip_id: "t1", passenger_id: pid || "u-p" + (i - 1),
    passenger_name: name, phone, gender,
    pickup_name: pickups[i % pickups.length], dropoff_name: dropoffs[i],
    seats: i === 5 ? 2 : 1, note: i === 2 ? "معي حقيبة كبيرة" : "",
    status: "booked", created_at: new Date(Date.now() - (12 - i) * 36e5).toISOString(),
  }));
  people.slice(0, 5).forEach(([name, gender, phone, pid], i) => bookings.push({
    id: "br" + i, trip_id: "t3", passenger_id: pid || "u-p" + (i - 1),
    passenger_name: name, phone, gender, pickup_name: "جامعة إدلب",
    dropoff_name: i % 2 ? "ساحة بليون" : "نقطة انطلاق بليون الرئيسية",
    seats: 1, note: "", status: "booked",
    created_at: new Date(Date.now() - (6 - i) * 36e5).toISOString(),
  }));
  return { users, locations, trips, bookings };
}

const Demo = {
  data: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem(DEMO_KEY)); } catch { this.data = null; }
    /* إعادة البذر إذا تغيّر اليوم حتى تبقى «رحلات الغد» صحيحة دائماً */
    if (!this.data || !this.data.trips.some((t) => t.trip_date === U.tomorrow())) {
      this.data = seedDemo(); this.save();
    }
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

  async init() {
    if (this.demo) { Demo.load(); this.user = Demo.me(); return this.user; }
    this.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true },
    });
    const { data } = await this.sb.auth.getSession();
    if (data.session) {
      this.user = await this.fetchProfile(data.session.user.id);
      if (!this.user) {
        /* احتياط: إن تأخر تريغر إنشاء الملف، أنشئه من بيانات Google */
        const m = data.session.user.user_metadata || {};
        const { data: created } = await this.sb.from("profiles").insert({
          id: data.session.user.id,
          full_name: m.full_name || m.name || "راكب",
          avatar_url: m.avatar_url || m.picture || null,
        }).select().single();
        this.user = created || null;
      }
    }
    return this.user;
  },

  async fetchProfile(id) {
    const { data, error } = await this.sb.from("profiles").select("*").eq("id", id).single();
    if (error) return null;
    return data;
  },

  /* ---------- المصادقة ---------- */
  /* الدخول عبر Google فقط (Supabase Auth OAuth + PKCE) */
  async signInWithGoogle() {
    if (this.demo) throw new Error("دخول Google الحقيقي يبدأ بعد ربط Supabase — جرّب الدخول التجريبي الآن.");
    const { error } = await this.sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: location.origin + location.pathname },
    });
    if (error) throw new Error(error.message);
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
  async signOut() {
    if (this.demo) localStorage.removeItem(DEMO_USER_KEY);
    else await this.sb.auth.signOut();
    this.user = null;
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
      .slice().sort((a, b) => a.sort_order - b.sort_order);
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

  /* ---------- الرحلات ---------- */
  async listTrips(date) {
    if (this.demo) return Demo.data.trips.filter((t) => !date || t.trip_date === date)
      .slice().sort(byTrip).map((t) => ({ ...t, booked_seats: Demo.bookedSeats(t.id) }));
    let q = this.sb.from("trips").select("*").order("trip_date").order("depart_time");
    if (date) q = q.eq("trip_date", date);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const seats = await this.tripSeats(data.map((t) => t.id));
    return data.map((t) => ({ ...t, booked_seats: seats[t.id] || 0 }));
  },
  async tripSeats(ids) {
    if (!ids.length) return {};
    const { data, error } = await this.sb.rpc("get_trip_booked_seats", { p_trip_ids: ids });
    if (error) return {};
    return Object.fromEntries(data.map((r) => [r.trip_id, r.booked]));
  },
  async saveTrip(trip) {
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
      if (U.isClosed(trip)) throw new Error("أُغلق الحجز لهذه الرحلة.");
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
      if (trip && U.isClosed(trip)) throw new Error("لا يمكن الإلغاء بعد إغلاق الحجز.");
      b.status = "cancelled"; Demo.save(); return;
    }
    const { error } = await this.sb.rpc("cancel_booking", { p_booking_id: id });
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
  async updateMyProfile(patch) {
    if (this.demo) { Object.assign(Demo.data.users.find((u) => u.id === this.user.id), patch); Object.assign(this.user, patch); Demo.save(); return; }
    const { error } = await this.sb.from("profiles").update(patch).eq("id", this.user.id);
    if (error) throw new Error(error.message);
    Object.assign(this.user, patch);
  },
};

function byTrip(a, b) {
  if (!a || !b) return 0;
  return (a.trip_date + a.depart_time).localeCompare(b.trip_date + b.depart_time);
}
window.DB = DB;
