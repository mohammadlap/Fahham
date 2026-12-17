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
  ('الباص',           'bus',     'عبد الرؤوف فحام', null, 1),
  ('السرفيس الأول',   'service', 'محمود فحام',      null, 2),
  ('السرفيس الثاني',  'service', 'عبد الكريم فحام', null, 3),
  ('السرفيس الثالث',  'service', '',                null, 4)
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
