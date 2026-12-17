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



