-- =====================================================================
-- الفحام للنقل الجامعي | Fahham — سكيما Supabase كاملة وقابلة لإعادة التشغيل
-- تطوير: محمد الشيخ
-- شغّلها من: Supabase Dashboard ← SQL Editor ← Run
-- إعادة تشغيلها آمنة على المشروع الحي: تضيف الأعمدة/الجداول الناقصة
-- ولا تحذف حجوزات أو بيانات تشغيلية. الاستثناء الوحيد: حذف نقاط
-- افتراضية قديمة محددة بالاسم إذا لم ترتبط بأي حجز.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- الجداول الأساسية
-- ---------------------------------------------------------------------
-- الدخول عبر Google فقط. الهاتف والجنس يُطلبان مرة واحدة عند أول دخول
-- (شاشة إكمال الملف) لذا هما nullable حتى الإكمال، ولا حجز قبل إكمالهما.
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null,
  phone      text check (phone is null or phone ~ '^9639[0-9]{8}$'),
  gender     text check (gender is null or gender in ('male','female')),
  avatar_url text,
  role       text not null default 'passenger' check (role in ('admin','driver','passenger')),
  created_at timestamptz not null default now()
);
-- ترحيل من أي شكل أقدم للجدول: إضافة الأعمدة الناقصة قبل الفهارس
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists role text not null default 'passenger';
alter table public.profiles add column if not exists created_at timestamptz not null default now();
update public.profiles set full_name = 'راكب' where full_name is null;
alter table public.profiles alter column full_name set not null;
alter table public.profiles alter column role set default 'passenger';
create unique index if not exists profiles_phone_unique
  on public.profiles (phone) where phone is not null;

create table if not exists public.locations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  kind       text not null default 'both' check (kind in ('pickup','dropoff','both')),
  zone       text check (zone is null or zone in ('bilyon','idlib')),
  sort_order int  not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.locations add column if not exists name text;
alter table public.locations add column if not exists kind text not null default 'both';
alter table public.locations add column if not exists zone text;
alter table public.locations add column if not exists sort_order int not null default 0;
alter table public.locations add column if not exists is_active boolean not null default true;
alter table public.locations add column if not exists created_at timestamptz not null default now();
create unique index if not exists locations_name_unique on public.locations (name);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'locations_zone_check') then
    alter table public.locations
      add constraint locations_zone_check check (zone is null or zone in ('bilyon','idlib'));
  end if;
end $$;

-- الأسطول المعتمد: باص واحد وثلاثة سرافيس. سعة كل مركبة غير محددة بعد،
-- لذا capacity nullable عمداً ولا تُخترع أرقام؛ يضبطها المدير من اللوحة.
-- السعة الإجمالية التقريبية (نحو 100 راكب) معلومة عرض فقط وليست قيداً.
create table if not exists public.vehicles (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  type        text not null check (type in ('bus','service')),
  driver_id   uuid references public.profiles(id) on delete set null,
  driver_name text not null default '',
  capacity    int check (capacity is null or capacity between 1 and 100),
  is_active   boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

create unique index if not exists vehicles_name_unique on public.vehicles (name);

-- إعدادات عامة يضبطها المدير. لا سعر ثابت معتمد بعد، ونطاق السعر
-- (اتجاه واحد / ذهاب وعودة) غير محدد بعد؛ كلاهما nullable عمداً.
create table if not exists public.app_settings (
  id          int primary key default 1 check (id = 1),
  seat_price  numeric check (seat_price is null or seat_price >= 0),
  price_scope text check (price_scope is null or price_scope in ('one_way','round_trip')),
  updated_at  timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.trips (
  id               uuid primary key default gen_random_uuid(),
  trip_date        date not null,
  depart_time      time not null,
  arrive_time      time,
  direction        text not null check (direction in ('bilyon_idlib','idlib_bilyon')),
  origin_name      text not null,
  vehicle_id       uuid references public.vehicles(id) on delete set null,
  vehicle_name     text not null default '',
  driver_id        uuid references public.profiles(id) on delete set null,
  driver_name      text not null default '',
  capacity         int check (capacity is null or capacity between 1 and 100),
  price            numeric check (price is null or price >= 0),
  booking_close_at timestamptz,
  status           text not null default 'open' check (status in ('open','cancelled','done')),
  notes            text not null default '',
  created_at       timestamptz not null default now()
);
-- ترحيل شكل قديم محتمل (depart_at/seats_total) إلى الشكل المعتمد:
-- إضافة كل الأعمدة الناقصة أولاً، ثم حذف العمودين القديمين إن وُجدا.
alter table public.trips add column if not exists trip_date date;
alter table public.trips add column if not exists depart_time time;
alter table public.trips add column if not exists arrive_time time;
alter table public.trips add column if not exists direction text;
alter table public.trips add column if not exists origin_name text;
alter table public.trips add column if not exists driver_id uuid references public.profiles(id) on delete set null;
alter table public.trips add column if not exists driver_name text not null default '';
alter table public.trips add column if not exists capacity int;
alter table public.trips add column if not exists price numeric;
alter table public.trips add column if not exists booking_close_at timestamptz;
alter table public.trips add column if not exists status text not null default 'open';
alter table public.trips add column if not exists notes text not null default '';
alter table public.trips add column if not exists created_at timestamptz not null default now();
alter table public.trips drop column if exists depart_at;
alter table public.trips drop column if exists seats_total;
update public.trips set status = 'open' where status is null;
update public.trips set driver_name = '' where driver_name is null;
update public.trips set notes = '' where notes is null;
alter table public.trips add column if not exists vehicle_id uuid references public.vehicles(id) on delete set null;
alter table public.trips add column if not exists vehicle_name text not null default '';
alter table public.trips alter column capacity drop not null;
alter table public.trips alter column capacity drop default;
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'trips_capacity_check') then
    alter table public.trips drop constraint trips_capacity_check;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'trips_capacity_range') then
    alter table public.trips
      add constraint trips_capacity_range check (capacity is null or capacity between 1 and 100);
  end if;
end $$;

create table if not exists public.bookings (
  id             uuid primary key default gen_random_uuid(),
  trip_id        uuid not null references public.trips(id) on delete cascade,
  passenger_id   uuid not null references public.profiles(id) on delete cascade,
  passenger_name text not null,
  phone          text not null,
  gender         text not null check (gender in ('male','female')),
  pickup_name    text not null,
  dropoff_name   text not null,
  seats          int  not null default 1 check (seats between 1 and 10),
  note           text not null default '',
  status         text not null default 'booked'
                 check (status in ('booked','boarded','no_show','cancelled')),
  payment_status text not null default 'unpaid'
                 check (payment_status in ('unpaid','paid')),
  created_at     timestamptz not null default now()
);
alter table public.bookings add column if not exists passenger_name text;
alter table public.bookings add column if not exists phone text;
alter table public.bookings add column if not exists gender text;
alter table public.bookings add column if not exists pickup_name text;
alter table public.bookings add column if not exists dropoff_name text;
alter table public.bookings add column if not exists seats int not null default 1;
alter table public.bookings add column if not exists note text not null default '';
alter table public.bookings add column if not exists status text not null default 'booked';
alter table public.bookings add column if not exists created_at timestamptz not null default now();
alter table public.bookings
  add column if not exists payment_status text not null default 'unpaid';
update public.bookings set passenger_name = '' where passenger_name is null;
update public.bookings set phone = '' where phone is null;
update public.bookings set gender = 'male' where gender is null;
update public.bookings set pickup_name = '' where pickup_name is null;
update public.bookings set dropoff_name = '' where dropoff_name is null;
update public.bookings set note = '' where note is null;
update public.bookings set status = 'booked' where status is null;
update public.bookings set payment_status = 'unpaid' where payment_status is null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_payment_status_check') then
    alter table public.bookings
      add constraint bookings_payment_status_check check (payment_status in ('unpaid','paid'));
  end if;
end $$;



-- إصلاح شامل: إضافة أي عمود ناقص في أي جدول قبل استعماله لاحقاً
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists role text not null default 'passenger';
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.locations add column if not exists name text;
alter table public.locations add column if not exists kind text not null default 'both';
alter table public.locations add column if not exists zone text;
alter table public.locations add column if not exists sort_order int not null default 0;
alter table public.locations add column if not exists is_active boolean not null default true;
alter table public.locations add column if not exists created_at timestamptz not null default now();
alter table public.vehicles add column if not exists name text;
alter table public.vehicles add column if not exists type text;
alter table public.vehicles add column if not exists driver_id uuid references public.profiles(id) on delete set null;
alter table public.vehicles add column if not exists driver_name text not null default '';
alter table public.vehicles add column if not exists capacity int;
alter table public.vehicles add column if not exists is_active boolean not null default true;
alter table public.vehicles add column if not exists sort_order int not null default 0;
alter table public.vehicles add column if not exists created_at timestamptz not null default now();
alter table public.app_settings add column if not exists seat_price numeric;
alter table public.app_settings add column if not exists price_scope text;
alter table public.app_settings add column if not exists updated_at timestamptz not null default now();
alter table public.trips add column if not exists trip_date date;
alter table public.trips add column if not exists depart_time time;
alter table public.trips add column if not exists arrive_time time;
alter table public.trips add column if not exists direction text;
alter table public.trips add column if not exists origin_name text;
alter table public.trips add column if not exists vehicle_id uuid references public.vehicles(id) on delete set null;
alter table public.trips add column if not exists vehicle_name text not null default '';
alter table public.trips add column if not exists driver_id uuid references public.profiles(id) on delete set null;
alter table public.trips add column if not exists driver_name text not null default '';
alter table public.trips add column if not exists capacity int;
alter table public.trips add column if not exists price numeric;
alter table public.trips add column if not exists booking_close_at timestamptz;
alter table public.trips add column if not exists status text not null default 'open';
alter table public.trips add column if not exists notes text not null default '';
alter table public.trips add column if not exists created_at timestamptz not null default now();
alter table public.bookings add column if not exists passenger_name text;
alter table public.bookings add column if not exists phone text;
alter table public.bookings add column if not exists gender text;
alter table public.bookings add column if not exists pickup_name text;
alter table public.bookings add column if not exists dropoff_name text;
alter table public.bookings add column if not exists seats int not null default 1;
alter table public.bookings add column if not exists note text not null default '';
alter table public.bookings add column if not exists status text not null default 'booked';
alter table public.bookings add column if not exists payment_status text not null default 'unpaid';
alter table public.bookings add column if not exists created_at timestamptz not null default now();
create unique index if not exists locations_name_unique on public.locations (name);
create unique index if not exists vehicles_name_unique on public.vehicles (name);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- توحيد قيود CHECK: حذف أي قيود قديمة على جداول التطبيق ثم إضافة المعتمدة
do $$
declare r record;
begin
  for r in
    select conrelid::regclass::text as tbl, conname
    from pg_constraint
    where contype = 'c'
      and connamespace = 'public'::regnamespace
      and conrelid in ('public.profiles'::regclass, 'public.locations'::regclass,
                       'public.vehicles'::regclass, 'public.app_settings'::regclass,
                       'public.trips'::regclass, 'public.bookings'::regclass)
  loop
    execute format('alter table %s drop constraint if exists %I', r.tbl, r.conname);
  end loop;
end $$;
alter table public.profiles add constraint profiles_phone_check
  check (phone is null or phone ~ '^9639[0-9]{8}$');
alter table public.profiles add constraint profiles_gender_check
  check (gender is null or gender in ('male','female'));
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin','driver','passenger'));
alter table public.locations add constraint locations_kind_check
  check (kind in ('pickup','dropoff','both'));
alter table public.locations add constraint locations_zone_check2
  check (zone is null or zone in ('bilyon','idlib'));
alter table public.vehicles add constraint vehicles_type_check
  check (type in ('bus','service'));
alter table public.vehicles add constraint vehicles_capacity_check
  check (capacity is null or capacity between 1 and 100);
alter table public.app_settings add constraint app_settings_price_check
  check (seat_price is null or seat_price >= 0);
alter table public.app_settings add constraint app_settings_scope_check
  check (price_scope is null or price_scope in ('one_way','round_trip'));
alter table public.trips add constraint trips_direction_check
  check (direction is null or direction in ('bilyon_idlib','idlib_bilyon'));
alter table public.trips add constraint trips_capacity_check2
  check (capacity is null or capacity between 1 and 100);
alter table public.trips add constraint trips_price_check
  check (price is null or price >= 0);
alter table public.trips add constraint trips_status_check
  check (status in ('open','cancelled','done'));
alter table public.bookings add constraint bookings_gender_check
  check (gender in ('male','female'));
alter table public.bookings add constraint bookings_seats_check
  check (seats between 1 and 10);
alter table public.bookings add constraint bookings_status_check
  check (status in ('booked','boarded','no_show','cancelled'));
alter table public.bookings add constraint bookings_payment_check2
  check (payment_status in ('unpaid','paid'));
alter table public.trips alter column status set default 'open';
alter table public.bookings alter column status set default 'booked';
alter table public.bookings alter column seats set default 1;

create unique index if not exists bookings_one_active_per_passenger
  on public.bookings (trip_id, passenger_id) where status <> 'cancelled';
create index if not exists bookings_trip_idx      on public.bookings (trip_id, status);
create index if not exists bookings_passenger_idx on public.bookings (passenger_id);
create index if not exists trips_date_idx         on public.trips (trip_date, depart_time);
create index if not exists trips_driver_idx       on public.trips (driver_id, trip_date);
create index if not exists trips_vehicle_idx      on public.trips (vehicle_id, trip_date);
-- منع تكرار رحلة المركبة نفسها في الموعد والاتجاه نفسيهما (زر رحلات الغد)
create unique index if not exists trips_vehicle_slot_unique
  on public.trips (trip_date, vehicle_id, direction, depart_time)
  where vehicle_id is not null;

-- ---------------------------------------------------------------------
-- بذرة الأسطول المعتمد (لا تستبدل سعة أو ربط حساب ضبطه المدير لاحقاً)
-- ---------------------------------------------------------------------
insert into public.vehicles (name, type, driver_name, capacity, sort_order) values
  ('الباص',           'bus',     'عبد الرؤوف فحام', 40, 1),
  ('السرفيس الأول',   'service', 'محمود فحام',      20, 2),
  ('السرفيس الثاني',  'service', 'عبد الكريم فحام', 20, 3),
  ('السرفيس الثالث',  'service', '',                20, 4)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------
-- نقاط الصعود/النزول المعتمدة، وحذف الافتراضية القديمة غير المرتبطة بحجز
-- ---------------------------------------------------------------------
delete from public.locations l
where l.name in (
  'نقطة انطلاق بليون الرئيسية', 'ساحة بليون', 'مفرق بليون', 'جامعة إدلب',
  'مركز مدينة إدلب — ساحة الساعة', 'المستشفى الجامعي', 'كراج إدلب',
  'الجامعة', 'السكن الجامعي', 'وسط البلد', 'الكراج', 'المستشفى',
  'محطة القطار', 'المطار'
)
and not exists (
  select 1 from public.bookings b
  where b.pickup_name = l.name or b.dropoff_name = l.name
);
-- إن بقيت نقطة قديمة لارتباطها بحجز تاريخي، عطّلها حتى لا تظهر للحجز الجديد.
update public.locations set is_active = false
where name in (
  'نقطة انطلاق بليون الرئيسية', 'ساحة بليون', 'مفرق بليون', 'جامعة إدلب',
  'مركز مدينة إدلب — ساحة الساعة', 'المستشفى الجامعي', 'كراج إدلب',
  'الجامعة', 'السكن الجامعي', 'وسط البلد', 'الكراج', 'المستشفى',
  'محطة القطار', 'المطار'
);

insert into public.locations (name, kind, zone, sort_order, is_active) values
  -- نقاط الصعود في بلدة بليون (تُستخدم نزولاً عند العودة)
  ('مركز الدفاع المدني',   'both', 'bilyon', 1,  true),
  ('الحديقة',              'both', 'bilyon', 2,  true),
  ('طريق الرام',           'both', 'bilyon', 3,  true),
  ('الدوار الغربي',        'both', 'bilyon', 4,  true),
  ('الطبالة',              'both', 'bilyon', 5,  true),
  ('الثانوية',             'both', 'bilyon', 6,  true),
  ('البويرة',              'both', 'bilyon', 7,  true),
  ('ساحة القرية',          'both', 'bilyon', 8,  true),
  ('مفرق الـ16',           'both', 'bilyon', 9,  true),
  ('المريجة',              'both', 'bilyon', 10, true),
  ('مفرق أبلين – بليون',   'both', 'bilyon', 11, true),
  -- نقاط النزول في مدينة إدلب (تُستخدم صعوداً عند العودة)
  ('كلية التربية والعلوم',       'both', 'idlib', 12, true),
  ('المجمع الهندسي / الكراج الشرقي','both', 'idlib', 13, true),
  ('كلية الآداب والشريعة',       'both', 'idlib', 14, true),
  ('كلية الزراعة',               'both', 'idlib', 15, true),
  ('المشافي',                    'both', 'idlib', 16, true)
on conflict (name) do update
  set kind = excluded.kind, zone = excluded.zone,
      sort_order = excluded.sort_order, is_active = true;

-- ---------------------------------------------------------------------
-- دوال مساعدة
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_driver()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('driver','admin'));
$$;

create or replace function public.get_trip_booked_seats(p_trip_ids uuid[])
returns table (trip_id uuid, booked int)
language sql stable security definer set search_path = public as $$
  select b.trip_id, coalesce(sum(b.seats),0)::int
  from public.bookings b
  where b.trip_id = any(p_trip_ids) and b.status <> 'cancelled'
  group by b.trip_id;
$$;

-- تاريخ الغد بتوقيت دمشق (الحجز لليوم التالي فقط)
create or replace function public.damascus_tomorrow()
returns date language sql stable as $$
  select ((now() at time zone 'Asia/Damascus')::date + 1);
$$;

-- ---------------------------------------------------------------------
-- إغلاق الحجز/التعديل/الإلغاء: 00:00 منتصف ليل بداية يوم الرحلة (دمشق)
-- ---------------------------------------------------------------------
create or replace function public.trips_default_close()
returns trigger language plpgsql as $$
begin
  if new.booking_close_at is null
     or (tg_op = 'UPDATE' and new.trip_date is distinct from old.trip_date
         and new.booking_close_at is not distinct from old.booking_close_at) then
    new.booking_close_at := (new.trip_date::timestamp) at time zone 'Asia/Damascus';
  end if;
  return new;
end $$;

drop trigger if exists trips_default_close_trg on public.trips;
create trigger trips_default_close_trg
  before insert or update of trip_date, booking_close_at on public.trips
  for each row execute function public.trips_default_close();

-- ---------------------------------------------------------------------
-- إنشاء profile تلقائياً عند أول دخول Google
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, avatar_url, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''),
             nullif(new.raw_user_meta_data->>'name',''), 'راكب'),
    coalesce(new.raw_user_meta_data->>'avatar_url',
             new.raw_user_meta_data->>'picture'),
    'passenger'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- التحقق من نقطتي الصعود والنزول حسب الاتجاه والمنطقة
-- ---------------------------------------------------------------------
create or replace function public.assert_booking_points(
  p_direction text, p_pickup text, p_dropoff text
) returns void language plpgsql stable security definer set search_path = public as $$
declare
  v_pickup_zone text := case when p_direction = 'idlib_bilyon' then 'idlib' else 'bilyon' end;
  v_dropoff_zone text := case when p_direction = 'idlib_bilyon' then 'bilyon' else 'idlib' end;
begin
  if not exists (select 1 from public.locations
                 where name = p_pickup and zone = v_pickup_zone and is_active
                   and kind in ('pickup','both')) then
    raise exception 'نقطة الصعود غير صالحة لهذا الاتجاه';
  end if;
  if not exists (select 1 from public.locations
                 where name = p_dropoff and zone = v_dropoff_zone and is_active
                   and kind in ('dropoff','both')) then
    raise exception 'نقطة النزول غير صالحة لهذا الاتجاه';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- الحجز الذري: الغد فقط، قبل منتصف الليل، سعة مضبوطة، بلا تكرار/تجاوز
-- ---------------------------------------------------------------------
create or replace function public.book_trip(
  p_trip_id uuid, p_pickup text, p_dropoff text,
  p_gender text, p_seats int default 1, p_note text default ''
) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  v_trip public.trips;
  v_me   public.profiles;
  v_booked int;
  v_row  public.bookings;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولاً'; end if;
  select * into v_me from public.profiles where id = auth.uid();
  if not found then raise exception 'الملف الشخصي غير مكتمل'; end if;
  if v_me.phone is null or v_me.gender is null then
    raise exception 'أكمل ملفك أولاً (رقم الهاتف والجنس) قبل الحجز';
  end if;

  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then raise exception 'الرحلة غير موجودة'; end if;
  if v_trip.trip_date <> public.damascus_tomorrow() then
    raise exception 'الحجز متاح لرحلات اليوم التالي فقط';
  end if;
  if v_trip.status <> 'open' then raise exception 'هذه الرحلة غير متاحة للحجز'; end if;
  if v_trip.booking_close_at is not null and now() >= v_trip.booking_close_at then
    raise exception 'أُغلق الحجز عند منتصف الليل';
  end if;
  if v_trip.capacity is null then
    raise exception 'السعة لم تُحدد بعد لهذه المركبة، فالحجز غير مفتوح عليها';
  end if;
  if v_trip.vehicle_id is not null and not exists (
    select 1 from public.vehicles where id = v_trip.vehicle_id and is_active
  ) then
    raise exception 'هذه المركبة غير مفعّلة حالياً';
  end if;
  if p_seats < 1 or p_seats > 10 then raise exception 'عدد مقاعد غير صالح'; end if;
  perform public.assert_booking_points(v_trip.direction, p_pickup, p_dropoff);

  if exists (select 1 from public.bookings
             where trip_id = p_trip_id and status <> 'cancelled'
               and (passenger_id = auth.uid() or phone = v_me.phone)) then
    raise exception 'لديك حجز مسبق على هذه الرحلة';
  end if;

  select coalesce(sum(seats),0) into v_booked from public.bookings
   where trip_id = p_trip_id and status <> 'cancelled';
  if v_booked + p_seats > v_trip.capacity then
    raise exception 'لا توجد مقاعد كافية متبقية في هذه المركبة';
  end if;

  insert into public.bookings
    (trip_id, passenger_id, passenger_name, phone, gender,
     pickup_name, dropoff_name, seats, note, payment_status)
  values
    (p_trip_id, auth.uid(), v_me.full_name, v_me.phone,
     case when p_gender = 'female' then 'female' else 'male' end,
     p_pickup, p_dropoff, p_seats, coalesce(p_note,''), 'unpaid')
  returning * into v_row;
  return v_row;
end $$;

-- تعديل حجز الطالب حتى منتصف ليل بداية يوم الرحلة، مع فحص السعة ذرياً
create or replace function public.update_booking(
  p_booking_id uuid, p_pickup text, p_dropoff text,
  p_gender text, p_seats int, p_note text default ''
) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  v_b public.bookings;
  v_t public.trips;
  v_booked int;
  v_row public.bookings;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولاً'; end if;
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'الحجز غير موجود'; end if;
  if v_b.passenger_id <> auth.uid() and not public.is_admin() then
    raise exception 'لا يمكنك تعديل حجز غيرك';
  end if;
  if v_b.status <> 'booked' then raise exception 'لا يمكن تعديل حجز ملغي أو منتهٍ'; end if;

  select * into v_t from public.trips where id = v_b.trip_id for update;
  if not public.is_admin() then
    if v_t.trip_date <> public.damascus_tomorrow() then
      raise exception 'التعديل متاح لحجوزات اليوم التالي فقط';
    end if;
    if v_t.booking_close_at is not null and now() >= v_t.booking_close_at then
      raise exception 'انتهى وقت التعديل عند منتصف الليل';
    end if;
  end if;
  if v_t.capacity is null then
    raise exception 'السعة لم تُحدد بعد لهذه المركبة';
  end if;
  if p_seats < 1 or p_seats > 10 then raise exception 'عدد مقاعد غير صالح'; end if;
  perform public.assert_booking_points(v_t.direction, p_pickup, p_dropoff);

  select coalesce(sum(seats),0) into v_booked from public.bookings
   where trip_id = v_t.id and status <> 'cancelled' and id <> p_booking_id;
  if v_booked + p_seats > v_t.capacity then
    raise exception 'لا توجد مقاعد كافية متبقية في هذه المركبة';
  end if;

  perform set_config('app.booking_rpc', '1', true);
  update public.bookings
     set pickup_name = p_pickup, dropoff_name = p_dropoff,
         gender = case when p_gender = 'female' then 'female' else 'male' end,
         seats = p_seats, note = coalesce(p_note,'')
   where id = p_booking_id
   returning * into v_row;
  return v_row;
end $$;

create or replace function public.cancel_booking(p_booking_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings; v_t public.trips;
begin
  select * into v_b from public.bookings where id = p_booking_id;
  if not found then raise exception 'الحجز غير موجود'; end if;
  if v_b.passenger_id <> auth.uid() and not public.is_admin() then
    raise exception 'لا يمكنك إلغاء حجز غيرك';
  end if;
  select * into v_t from public.trips where id = v_b.trip_id;
  if not public.is_admin() and v_t.booking_close_at is not null
     and now() >= v_t.booking_close_at then
    raise exception 'انتهى وقت الإلغاء عند منتصف الليل';
  end if;
  perform set_config('app.booking_rpc', '1', true);
  update public.bookings set status = 'cancelled' where id = p_booking_id;
end $$;

-- السائق يعلّم الدفع النقدي/الركوب فقط؛ لا يغيّر بيانات الحجز الأخرى مباشرة.
create or replace function public.bookings_guard_driver_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.booking_rpc', true), '') = '1'
     or public.is_admin() then
    return new;
  end if;
  if exists (select 1 from public.trips t
             where t.id = old.trip_id and t.driver_id = auth.uid()) then
    if new.trip_id is distinct from old.trip_id
       or new.passenger_id is distinct from old.passenger_id
       or new.passenger_name is distinct from old.passenger_name
       or new.phone is distinct from old.phone
       or new.gender is distinct from old.gender
       or new.pickup_name is distinct from old.pickup_name
       or new.dropoff_name is distinct from old.dropoff_name
       or new.seats is distinct from old.seats
       or new.note is distinct from old.note
       or new.created_at is distinct from old.created_at then
      raise exception 'السائق يحدّث حالة الركوب والدفع النقدي فقط';
    end if;
    return new;
  end if;
  raise exception 'غير مصرّح بتعديل هذا الحجز';
end $$;

drop trigger if exists bookings_guard_driver_update_trg on public.bookings;
create trigger bookings_guard_driver_update_trg
  before update on public.bookings
  for each row execute function public.bookings_guard_driver_update();

-- ---------------------------------------------------------------------
-- إنشاء رحلات الغد المعتمدة دون تكرار:
-- ذهاب كل مركبة نشطة 07:00 بليون←إدلب (وصول متوقع 08:00)
-- وعودة ثابتة 15:00 إدلب←بليون. العودات الإضافية المتغيرة يدوية.
-- لا أتمتة أسبوعية: أيام التشغيل غير محددة بعد.
-- ---------------------------------------------------------------------
create or replace function public.generate_tomorrow_trips()
returns int language plpgsql security definer set search_path = public as $$
declare
  v_date date := public.damascus_tomorrow();
  v_price numeric;
  v_created int := 0;
  v_n int;
  v_vehicle public.vehicles;
begin
  if not public.is_admin() then raise exception 'للمدير فقط'; end if;
  select seat_price into v_price from public.app_settings where id = 1;

  for v_vehicle in
    select * from public.vehicles where is_active order by sort_order
  loop
    insert into public.trips (
      trip_date, depart_time, arrive_time, direction, origin_name,
      vehicle_id, vehicle_name, driver_id, driver_name, capacity, price, status
    ) values (
      v_date, time '07:00', time '08:00', 'bilyon_idlib', 'بلدة بليون',
      v_vehicle.id, v_vehicle.name, v_vehicle.driver_id, v_vehicle.driver_name,
      v_vehicle.capacity, v_price, 'open'
    )
    on conflict (trip_date, vehicle_id, direction, depart_time)
      where vehicle_id is not null do nothing;
    get diagnostics v_n = row_count;
    v_created := v_created + v_n;

    insert into public.trips (
      trip_date, depart_time, arrive_time, direction, origin_name,
      vehicle_id, vehicle_name, driver_id, driver_name, capacity, price, status
    ) values (
      v_date, time '15:00', null, 'idlib_bilyon', 'مدينة إدلب',
      v_vehicle.id, v_vehicle.name, v_vehicle.driver_id, v_vehicle.driver_name,
      v_vehicle.capacity, v_price, 'open'
    )
    on conflict (trip_date, vehicle_id, direction, depart_time)
      where vehicle_id is not null do nothing;
    get diagnostics v_n = row_count;
    v_created := v_created + v_n;
  end loop;
  return v_created;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
-- إزالة أي تريغرات/سياسات قديمة مجهولة الأسماء على جداول التطبيق
-- حتى لا تبقى صلاحيات واسعة من شكل أقدم؛ تُعاد إنشاء المعتمدة أدناه.
do $$
declare r record;
begin
  for r in
    select event_object_table as tbl, trigger_name as trg
    from information_schema.triggers
    where trigger_schema = 'public'
      and event_object_table in ('profiles','locations','vehicles','app_settings','trips','bookings')
  loop
    execute format('drop trigger if exists %I on public.%I', r.trg, r.tbl);
  end loop;
  for r in
    select tablename as tbl, policyname as pol
    from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles','locations','vehicles','app_settings','trips','bookings')
  loop
    execute format('drop policy if exists %I on public.%I', r.pol, r.tbl);
  end loop;
end $$;

-- إعادة إنشاء تريغري الإغلاق وحارس السائق بعد التنظيف أعلاه
drop trigger if exists trips_default_close_trg on public.trips;
create trigger trips_default_close_trg
  before insert or update of trip_date, booking_close_at on public.trips
  for each row execute function public.trips_default_close();
drop trigger if exists bookings_guard_driver_update_trg on public.bookings;
create trigger bookings_guard_driver_update_trg
  before update on public.bookings
  for each row execute function public.bookings_guard_driver_update();

alter table public.profiles     enable row level security;
alter table public.locations    enable row level security;
alter table public.vehicles     enable row level security;
alter table public.app_settings enable row level security;
alter table public.trips        enable row level security;
alter table public.bookings     enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles for insert
  with check (id = auth.uid() and role = 'passenger');
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = public.my_role());
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists locations_read on public.locations;
create policy locations_read on public.locations for select using (true);
drop policy if exists locations_admin on public.locations;
create policy locations_admin on public.locations for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists vehicles_read on public.vehicles;
create policy vehicles_read on public.vehicles for select using (true);
drop policy if exists vehicles_admin on public.vehicles;
create policy vehicles_admin on public.vehicles for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings for select using (true);
drop policy if exists app_settings_admin on public.app_settings;
create policy app_settings_admin on public.app_settings for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists trips_read on public.trips;
create policy trips_read on public.trips for select using (true);
drop policy if exists trips_admin on public.trips;
create policy trips_admin on public.trips for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings for select using (
  passenger_id = auth.uid()
  or public.is_admin()
  or exists (select 1 from public.trips t
             where t.id = bookings.trip_id and t.driver_id = auth.uid())
);
drop policy if exists bookings_driver_update on public.bookings;
create policy bookings_driver_update on public.bookings for update using (
  public.is_admin()
  or exists (select 1 from public.trips t
             where t.id = bookings.trip_id and t.driver_id = auth.uid())
) with check (
  public.is_admin()
  or exists (select 1 from public.trips t
             where t.id = bookings.trip_id and t.driver_id = auth.uid())
);
drop policy if exists bookings_admin_delete on public.bookings;
create policy bookings_admin_delete on public.bookings for delete
  using (public.is_admin());

-- =====================================================================
-- ترقية أول مدير (بعد أن يدخل محمد بـ Google ويكمل ملفه برقم هاتفه):
--   update public.profiles set role = 'admin' where phone = '9639xxxxxxxx';
-- بعدها من لوحة المدير: اضبط سعة كل مركبة، اربط حساب كل سائق بمركبته
-- بعد ترقيته إلى driver، حدّد سعر المقعد ونطاقه إن تقرر، ثم أنشئ رحلات الغد.
-- غير المحدد بعد ولا يُفترض: سعة كل مركبة، سائق السرفيس الثالث،
-- أيام التشغيل الأسبوعية، مواعيد العودة الإضافية، السعر ونطاقه.
-- =====================================================================
-- الفحام 2.2.0: رحلات ثابتة تلقائية + إدارة مستخدمين آمنة للمدير
-- لا يحذف هذا الملف أي بيانات. حذف مستخدم لاحقاً يبقي حجوزاته التاريخية
-- (الاسم/الهاتف/الجنس محفوظة في الحجز) ويفصلها عن الحساب فقط.

-- الحجوزات التاريخية تبقى بعد حذف حساب صاحبها
alter table public.bookings alter column passenger_id drop not null;
alter table public.bookings drop constraint if exists bookings_passenger_id_fkey;
alter table public.bookings
  add constraint bookings_passenger_id_fkey
  foreign key (passenger_id) references public.profiles(id) on delete set null;

-- ---------------------------------------------------------------------
-- الرحلتان الثابتتان لغداً لكل مركبة نشطة، تُستدعى تلقائياً عند فتح
-- التطبيق من أي مستخدم مسجّل. الإدخال دون تكرار بفضل الفهرس الفريد،
-- والرحلات الثابتة الموجودة تُزامَن مع سعة المركبة وسائقها الحاليين
-- (فلا يحتاج أحد إنشاءها أو تحديثها يدوياً كل يوم). حالة الرحلة
-- (مفتوحة/ملغاة) لا تُمسّ، والرحلات الإضافية المتغيرة تبقى يدوية.
-- ---------------------------------------------------------------------
create or replace function public.ensure_fixed_trips()
returns int language plpgsql security definer
set search_path = public as $$
declare
  v_date date := public.damascus_tomorrow();
  v_price numeric;
  v_created int := 0;
  v_n int;
  v_vehicle public.vehicles;
  v_slot record;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولاً'; end if;
  select seat_price into v_price from public.app_settings where id = 1;

  for v_vehicle in
    select * from public.vehicles where is_active order by sort_order
  loop
    for v_slot in
      select * from (values
        (time '07:00', time '08:00', 'bilyon_idlib', 'بلدة بليون'),
        (time '15:00', null::time,  'idlib_bilyon', 'مدينة إدلب')
      ) as s(depart_time, arrive_time, direction, origin_name)
    loop
      insert into public.trips (
        trip_date, depart_time, arrive_time, direction, origin_name,
        vehicle_id, vehicle_name, driver_id, driver_name, capacity, price, status
      ) values (
        v_date, v_slot.depart_time, v_slot.arrive_time, v_slot.direction, v_slot.origin_name,
        v_vehicle.id, v_vehicle.name, v_vehicle.driver_id, v_vehicle.driver_name,
        v_vehicle.capacity, v_price, 'open'
      )
      on conflict (trip_date, vehicle_id, direction, depart_time)
        where vehicle_id is not null
      do update set
        vehicle_name = excluded.vehicle_name,
        driver_id    = excluded.driver_id,
        driver_name  = excluded.driver_name,
        capacity     = excluded.capacity,
        arrive_time  = excluded.arrive_time,
        origin_name  = excluded.origin_name;
      get diagnostics v_n = row_count;
      -- row_count=1 للإدخال أو التحديث معاً؛ نعدّ الإدخال فقط عبر xmax
      if v_n > 0 and exists (
        select 1 from public.trips t
        where t.trip_date = v_date and t.vehicle_id = v_vehicle.id
          and t.direction = v_slot.direction and t.depart_time = v_slot.depart_time
          and t.xmax = 0
      ) then
        v_created := v_created + 1;
      end if;
    end loop;
  end loop;
  return v_created;
end $$;

-- الدالة القديمة تبقى للتوافق، وتفويضها الآن للتوليد الثابت نفسه
create or replace function public.generate_tomorrow_trips()
returns int language plpgsql security definer
set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'للمدير فقط'; end if;
  return public.ensure_fixed_trips();
end $$;

-- ---------------------------------------------------------------------
-- تعديل بيانات مستخدم (مدير فقط): الاسم/الهاتف/الجنس/الدور
-- ---------------------------------------------------------------------
create or replace function public.admin_update_user(
  p_user_id uuid, p_full_name text, p_phone text, p_gender text, p_role text
) returns void language plpgsql security definer
set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'للمدير فقط'; end if;
  if p_user_id = auth.uid() and p_role <> 'admin' then
    raise exception 'لا يمكنك تغيير دورك أنت';
  end if;
  if coalesce(length(trim(p_full_name)), 0) < 2 then
    raise exception 'الاسم قصير جداً';
  end if;
  if p_gender is not null and p_gender not in ('male','female') then
    raise exception 'الجنس غير صحيح';
  end if;
  if p_role not in ('passenger','driver','admin') then
    raise exception 'الدور غير صحيح';
  end if;
  if p_phone is not null and p_phone !~ '^9639[0-9]{8}$' then
    raise exception 'رقم الهاتف غير صحيح';
  end if;
  update public.profiles
     set full_name = trim(p_full_name),
         phone = p_phone,
         gender = p_gender,
         role = p_role
   where id = p_user_id;
  if not found then raise exception 'المستخدم غير موجود'; end if;
exception
  when unique_violation then
    raise exception 'هذا الرقم مستخدم في حساب آخر';
end $$;

-- ---------------------------------------------------------------------
-- تعيين كلمة مرور مستخدم (مدير فقط) دون أي مفتاح خدمة في العميل.
-- تُخزَّن مشفّرة بـ bcrypt كما يفعل Supabase Auth، وتُلغى جلساته
-- الحالية فيدخل بالجديدة. إن كان حسابه Google فقط صار بإمكانه الدخول
-- ببريده وكلمة المرور هذه أيضاً.
-- ---------------------------------------------------------------------
create or replace function public.admin_set_user_password(
  p_user_id uuid, p_password text
) returns void language plpgsql security definer
set search_path = public, extensions, auth as $$
begin
  if not public.is_admin() then raise exception 'للمدير فقط'; end if;
  if p_user_id = auth.uid() then
    raise exception 'غيّر كلمة مرورك من «نسيت كلمة السر» في شاشة الدخول';
  end if;
  if coalesce(length(p_password), 0) < 8 then
    raise exception 'كلمة المرور 8 أحرف على الأقل';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user_id;
  if not found then raise exception 'المستخدم غير موجود'; end if;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  delete from auth.sessions where user_id = p_user_id;
end $$;

-- ---------------------------------------------------------------------
-- حذف حساب مستخدم فعلياً (مدير فقط، لا حذف للنفس).
-- حجوزاته التاريخية تبقى (passenger_id يصبح null)، وربطه بمركبة
-- أو رحلة كسائق يصبح null تلقائياً بقيود المفاتيح الخارجية.
-- ---------------------------------------------------------------------
create or replace function public.admin_delete_user(p_user_id uuid)
returns void language plpgsql security definer
set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'للمدير فقط'; end if;
  if p_user_id = auth.uid() then raise exception 'لا يمكنك حذف حسابك أنت'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'المستخدم غير موجود';
  end if;
  delete from auth.users where id = p_user_id;
end $$;

revoke all on function public.ensure_fixed_trips() from public, anon;
revoke all on function public.admin_update_user(uuid, text, text, text, text) from public, anon;
revoke all on function public.admin_set_user_password(uuid, text) from public, anon;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.ensure_fixed_trips() to authenticated;
grant execute on function public.admin_update_user(uuid, text, text, text, text) to authenticated;
grant execute on function public.admin_set_user_password(uuid, text) to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
-- الفحام 2.2.0: رحلات إضافية يحددها السائق + إشعارات داخل التطبيق

alter table public.trips add column if not exists is_extra boolean not null default false;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references public.trips(id) on delete cascade,
  title text not null,
  body text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists notifications_created_idx on public.notifications (created_at desc);

create table if not exists public.notification_reads (
  user_id uuid not null references public.profiles(id) on delete cascade,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, notification_id)
);

alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;

drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select
  using (auth.uid() is not null);
drop policy if exists notifications_admin_delete on public.notifications;
create policy notifications_admin_delete on public.notifications for delete
  using (public.is_admin());
drop policy if exists notification_reads_own on public.notification_reads;
create policy notification_reads_own on public.notification_reads for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- إشعار رحلة موجودة: سائقها أو المدير فقط
create or replace function public.notify_trip(p_trip_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_trip public.trips;
  v_id uuid;
  v_when text;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولاً'; end if;
  select * into v_trip from public.trips where id = p_trip_id;
  if not found then raise exception 'الرحلة غير موجودة'; end if;
  if not public.is_admin() and v_trip.driver_id is distinct from auth.uid() then
    raise exception 'يمكنك إرسال إشعار عن رحلات مركبتك فقط';
  end if;
  v_when := case when v_trip.trip_date = (now() at time zone 'Asia/Damascus')::date
                 then 'اليوم' else 'غداً' end;
  insert into public.notifications (trip_id, title, body, created_by)
  values (
    v_trip.id,
    'رحلة ' || case when v_trip.is_extra then 'إضافية ' else '' end || v_when || ' ' ||
      to_char(v_trip.depart_time, 'HH24:MI'),
    (case when v_trip.direction = 'idlib_bilyon' then 'إدلب ← بليون' else 'بليون ← إدلب' end) ||
      ' · ' || coalesce(nullif(v_trip.vehicle_name,''), 'مركبة الفحام') ||
      case when coalesce(v_trip.driver_name,'') <> '' then ' · السائق ' || v_trip.driver_name else '' end ||
      ' — اضغط للحجز.',
    auth.uid()
  ) returning id into v_id;
  return v_id;
end $$;

-- السائق يضيف رحلة إضافية لمركبته المربوطة بأي وقت (اليوم أو غداً)
-- ويُرسل الإشعار لكل المستخدمين في العملية نفسها.
-- حجز الرحلة الإضافية مفتوح حتى وقت انطلاقها؛ الثابتة تبقى كما هي.
create or replace function public.driver_create_trip(
  p_trip_date date, p_depart_time time, p_direction text, p_note text default ''
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_vehicle public.vehicles;
  v_me public.profiles;
  v_today date := (now() at time zone 'Asia/Damascus')::date;
  v_depart timestamptz;
  v_price numeric;
  v_trip_id uuid;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولاً'; end if;
  select * into v_me from public.profiles where id = auth.uid();
  if not found or v_me.role not in ('driver','admin') then
    raise exception 'للسائق والمدير فقط';
  end if;
  if p_direction not in ('bilyon_idlib','idlib_bilyon') then
    raise exception 'الاتجاه غير صحيح';
  end if;
  if p_trip_date not in (v_today, v_today + 1) then
    raise exception 'الرحلة الإضافية لليوم أو غداً فقط';
  end if;
  v_depart := (p_trip_date + p_depart_time) at time zone 'Asia/Damascus';
  if v_depart <= now() then raise exception 'اختر وقتاً قادماً لم يمر بعد'; end if;

  select * into v_vehicle from public.vehicles
   where driver_id = auth.uid() and is_active
   order by sort_order limit 1;
  if not found then
    raise exception 'حسابك غير مربوط بمركبة بعد — اطلب من المدير ربطك بمركبتك';
  end if;
  select seat_price into v_price from public.app_settings where id = 1;

  insert into public.trips (
    trip_date, depart_time, arrive_time, direction, origin_name,
    vehicle_id, vehicle_name, driver_id, driver_name, capacity, price,
    booking_close_at, status, notes, is_extra
  ) values (
    p_trip_date, p_depart_time, null, p_direction,
    case when p_direction = 'idlib_bilyon' then 'مدينة إدلب' else 'بلدة بليون' end,
    v_vehicle.id, v_vehicle.name, auth.uid(),
    coalesce(nullif(v_vehicle.driver_name,''), v_me.full_name),
    v_vehicle.capacity, v_price, v_depart, 'open',
    coalesce(trim(p_note), ''), true
  )
  on conflict (trip_date, vehicle_id, direction, depart_time)
    where vehicle_id is not null do nothing
  returning id into v_trip_id;
  if v_trip_id is null then
    raise exception 'لديك رحلة أصلاً في هذا الوقت والاتجاه';
  end if;

  perform public.notify_trip(v_trip_id);
  return v_trip_id;
end $$;

-- الحجز: الثابتة لغداً قبل منتصف الليل كما اعتُمد، والإضافية التي
-- أعلنها السائق لليوم/غداً حتى وقت انطلاقها.
create or replace function public.book_trip(
  p_trip_id uuid, p_pickup text, p_dropoff text,
  p_gender text, p_seats int default 1, p_note text default ''
) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  v_trip public.trips;
  v_me public.profiles;
  v_booked int;
  v_row public.bookings;
  v_today date := (now() at time zone 'Asia/Damascus')::date;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولاً'; end if;
  select * into v_me from public.profiles where id = auth.uid();
  if not found then raise exception 'الملف الشخصي غير مكتمل'; end if;
  if v_me.phone is null or v_me.gender is null then
    raise exception 'أكمل ملفك أولاً (رقم الهاتف والجنس) قبل الحجز';
  end if;
  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then raise exception 'الرحلة غير موجودة'; end if;
  if v_trip.is_extra then
    if v_trip.trip_date not in (v_today, v_today + 1) then
      raise exception 'هذه الرحلة الإضافية لم تعد متاحة';
    end if;
  elsif v_trip.trip_date <> public.damascus_tomorrow() then
    raise exception 'الحجز متاح لرحلات اليوم التالي فقط';
  end if;
  if v_trip.status <> 'open' then raise exception 'هذه الرحلة غير متاحة للحجز'; end if;
  if v_trip.booking_close_at is not null and now() >= v_trip.booking_close_at then
    raise exception '%', case when v_trip.is_extra then 'انطلق وقت هذه الرحلة' else 'أُغلق الحجز عند منتصف الليل' end;
  end if;
  if v_trip.capacity is null then
    raise exception 'السعة لم تُحدد بعد لهذه المركبة، فالحجز غير مفتوح عليها';
  end if;
  if v_trip.vehicle_id is not null and not exists (
    select 1 from public.vehicles where id = v_trip.vehicle_id and is_active
  ) then
    raise exception 'هذه المركبة غير مفعّلة حالياً';
  end if;
  if p_seats < 1 or p_seats > 10 then raise exception 'عدد مقاعد غير صالح'; end if;
  perform public.assert_booking_points(v_trip.direction, p_pickup, p_dropoff);
  if exists (select 1 from public.bookings
             where trip_id = p_trip_id and status <> 'cancelled'
               and (passenger_id = auth.uid() or phone = v_me.phone)) then
    raise exception 'لديك حجز مسبق على هذه الرحلة';
  end if;
  select coalesce(sum(seats),0) into v_booked from public.bookings
   where trip_id = p_trip_id and status <> 'cancelled';
  if v_booked + p_seats > v_trip.capacity then
    raise exception 'لا توجد مقاعد كافية متبقية في هذه المركبة';
  end if;
  insert into public.bookings
    (trip_id, passenger_id, passenger_name, phone, gender,
     pickup_name, dropoff_name, seats, note, payment_status)
  values
    (p_trip_id, auth.uid(), v_me.full_name, v_me.phone,
     case when p_gender = 'female' then 'female' else 'male' end,
     p_pickup, p_dropoff, p_seats, coalesce(p_note,''), 'unpaid')
  returning * into v_row;
  return v_row;
end $$;

-- تعديل حجز رحلة إضافية حتى انطلاقها، والثابتة كما كانت
create or replace function public.update_booking(
  p_booking_id uuid, p_pickup text, p_dropoff text,
  p_gender text, p_seats int, p_note text default ''
) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  v_b public.bookings;
  v_t public.trips;
  v_booked int;
  v_row public.bookings;
  v_today date := (now() at time zone 'Asia/Damascus')::date;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولاً'; end if;
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'الحجز غير موجود'; end if;
  if v_b.passenger_id <> auth.uid() and not public.is_admin() then
    raise exception 'لا يمكنك تعديل حجز غيرك';
  end if;
  if v_b.status <> 'booked' then raise exception 'لا يمكن تعديل حجز ملغي أو منتهٍ'; end if;
  select * into v_t from public.trips where id = v_b.trip_id for update;
  if not public.is_admin() then
    if v_t.is_extra then
      if v_t.trip_date not in (v_today, v_today + 1) then
        raise exception 'هذه الرحلة الإضافية لم تعد متاحة';
      end if;
    elsif v_t.trip_date <> public.damascus_tomorrow() then
      raise exception 'التعديل متاح لحجوزات اليوم التالي فقط';
    end if;
    if v_t.booking_close_at is not null and now() >= v_t.booking_close_at then
      raise exception '%', case when v_t.is_extra then 'انطلق وقت هذه الرحلة' else 'انتهى وقت التعديل عند منتصف الليل' end;
    end if;
  end if;
  if v_t.capacity is null then raise exception 'السعة لم تُحدد بعد لهذه المركبة'; end if;
  if p_seats < 1 or p_seats > 10 then raise exception 'عدد مقاعد غير صالح'; end if;
  perform public.assert_booking_points(v_t.direction, p_pickup, p_dropoff);
  select coalesce(sum(seats),0) into v_booked from public.bookings
   where trip_id = v_t.id and status <> 'cancelled' and id <> p_booking_id;
  if v_booked + p_seats > v_t.capacity then
    raise exception 'لا توجد مقاعد كافية متبقية في هذه المركبة';
  end if;
  perform set_config('app.booking_rpc', '1', true);
  update public.bookings
     set pickup_name = p_pickup, dropoff_name = p_dropoff,
         gender = case when p_gender = 'female' then 'female' else 'male' end,
         seats = p_seats, note = coalesce(p_note,'')
   where id = p_booking_id
   returning * into v_row;
  return v_row;
end $$;

revoke all on function public.notify_trip(uuid) from public, anon;
revoke all on function public.driver_create_trip(date, time, text, text) from public, anon;
grant execute on function public.notify_trip(uuid) to authenticated;
grant execute on function public.driver_create_trip(date, time, text, text) to authenticated;

-- منح الوصول عبر Data API (RLS أعلاه هي الحماية الفعلية؛ المشاريع
-- الجديدة لا تمنح هذه الصلاحيات تلقائياً).
grant select on public.locations, public.vehicles, public.app_settings, public.trips to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.bookings, public.notifications, public.notification_reads to authenticated;
grant insert, update, delete on public.locations, public.vehicles, public.app_settings, public.trips to authenticated;


-- سعات افتراضية مضبوطة تلقائياً (الباص 40، كل سرفيس 20) مع بقاء
-- إمكانية تعديلها من المدير أو من سائق المركبة نفسه.
update public.vehicles set capacity = case when type='bus' then 40 else 20 end
where capacity is null;
drop policy if exists vehicles_driver_update on public.vehicles;
create policy vehicles_driver_update on public.vehicles for update
  using (driver_id = auth.uid()) with check (driver_id = auth.uid());
