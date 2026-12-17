-- =====================================================================
-- الفحّام للنقل | Fahham — سكيما Supabase كاملة وقابلة لإعادة التشغيل
-- شغّلها مرة واحدة من: Supabase Dashboard ← SQL Editor ← Run
-- إعادة تشغيلها آمنة (لا تحذف بيانات).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- الجداول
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
-- فريدية الهاتف عند وجوده فقط
create unique index if not exists profiles_phone_unique
  on public.profiles (phone) where phone is not null;

create table if not exists public.locations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  kind       text not null default 'both' check (kind in ('pickup','dropoff','both')),
  sort_order int  not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.trips (
  id               uuid primary key default gen_random_uuid(),
  trip_date        date not null,
  depart_time      time not null,
  direction        text not null check (direction in ('bilyon_idlib','idlib_bilyon')),
  origin_name      text not null,
  driver_id        uuid references public.profiles(id) on delete set null,
  driver_name      text not null default '',   -- نسخة عرض حتى لا نكشف هواتف السائقين
  capacity         int  not null default 14 check (capacity between 1 and 60),
  price            numeric check (price is null or price >= 0),
  booking_close_at timestamptz,                -- يُملأ تلقائياً: 21:00 مساء اليوم السابق
  status           text not null default 'open' check (status in ('open','cancelled','done')),
  notes            text not null default '',
  created_at       timestamptz not null default now()
);

create table if not exists public.bookings (
  id             uuid primary key default gen_random_uuid(),
  trip_id        uuid not null references public.trips(id) on delete cascade,
  passenger_id   uuid not null references public.profiles(id) on delete cascade,
  -- Snapshot لبيانات الراكب وقت الحجز (تظهر للسائق حتى لو تغيّر الملف لاحقاً)
  passenger_name text not null,
  phone          text not null,
  gender         text not null check (gender in ('male','female')),
  pickup_name    text not null,
  dropoff_name   text not null,
  seats          int  not null default 1 check (seats between 1 and 10),
  note           text not null default '',
  status         text not null default 'booked'
                 check (status in ('booked','boarded','no_show','cancelled')),
  created_at     timestamptz not null default now()
);

-- منع حجز مكرر نشط لنفس الراكب على نفس الرحلة
create unique index if not exists bookings_one_active_per_passenger
  on public.bookings (trip_id, passenger_id) where status <> 'cancelled';
create index if not exists bookings_trip_idx      on public.bookings (trip_id, status);
create index if not exists bookings_passenger_idx on public.bookings (passenger_id);
create index if not exists trips_date_idx         on public.trips (trip_date, depart_time);
create index if not exists trips_driver_idx       on public.trips (driver_id, trip_date);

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

-- عدد المقاعد المحجوزة لكل رحلة (بدون كشف بيانات الركاب)
create or replace function public.get_trip_booked_seats(p_trip_ids uuid[])
returns table (trip_id uuid, booked int)
language sql stable security definer set search_path = public as $$
  select b.trip_id, coalesce(sum(b.seats),0)::int
  from public.bookings b
  where b.trip_id = any(p_trip_ids) and b.status <> 'cancelled'
  group by b.trip_id;
$$;

-- ---------------------------------------------------------------------
-- إغلاق الحجز الافتراضي: 21:00 بتوقيت دمشق مساء اليوم السابق
-- ---------------------------------------------------------------------
create or replace function public.trips_default_close()
returns trigger language plpgsql as $$
begin
  if new.booking_close_at is null then
    new.booking_close_at := ((new.trip_date - 1)::timestamp + time '21:00')
                            at time zone 'Asia/Damascus';
  end if;
  return new;
end $$;

drop trigger if exists trips_default_close_trg on public.trips;
create trigger trips_default_close_trg
  before insert or update of trip_date, booking_close_at on public.trips
  for each row execute function public.trips_default_close();

-- ---------------------------------------------------------------------
-- إنشاء profile تلقائياً عند أول دخول Google (الاسم والصورة من Google)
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
-- الحجز الذري: يتحقق من الإغلاق والسعة والتكرار داخل معاملة واحدة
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

  -- قفل صف الرحلة: يمنع تجاوز السعة عند حجزين متزامنين على آخر مقعد
  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then raise exception 'الرحلة غير موجودة'; end if;
  if v_trip.status <> 'open' then raise exception 'هذه الرحلة غير متاحة للحجز'; end if;
  if v_trip.booking_close_at is not null and now() > v_trip.booking_close_at then
    raise exception 'أُغلق الحجز لهذه الرحلة';
  end if;
  if p_seats < 1 or p_seats > 10 then raise exception 'عدد مقاعد غير صالح'; end if;

  if exists (select 1 from public.bookings
             where trip_id = p_trip_id and status <> 'cancelled'
               and (passenger_id = auth.uid() or phone = v_me.phone)) then
    raise exception 'لديك حجز مسبق على هذه الرحلة';
  end if;

  select coalesce(sum(seats),0) into v_booked from public.bookings
   where trip_id = p_trip_id and status <> 'cancelled';
  if v_booked + p_seats > v_trip.capacity then
    raise exception 'لا توجد مقاعد كافية متبقية في هذه الرحلة';
  end if;

  insert into public.bookings
    (trip_id, passenger_id, passenger_name, phone, gender,
     pickup_name, dropoff_name, seats, note)
  values
    (p_trip_id, auth.uid(), v_me.full_name, v_me.phone,
     case when p_gender = 'female' then 'female' else 'male' end,
     p_pickup, p_dropoff, p_seats, coalesce(p_note,''))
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
     and now() > v_t.booking_close_at then
    raise exception 'لا يمكن الإلغاء بعد إغلاق الحجز';
  end if;
  update public.bookings set status = 'cancelled' where id = p_booking_id;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles  enable row level security;
alter table public.locations enable row level security;
alter table public.trips     enable row level security;
alter table public.bookings  enable row level security;

-- profiles: صاحب الحساب يرى/يعدّل ملفه (دون تغيير دوره)، المدير يرى ويعدّل الكل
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

-- locations: قراءة عامة، كتابة للمدير فقط
drop policy if exists locations_read on public.locations;
create policy locations_read on public.locations for select using (true);
drop policy if exists locations_admin on public.locations;
create policy locations_admin on public.locations for all
  using (public.is_admin()) with check (public.is_admin());

-- trips: قراءة عامة، كتابة للمدير فقط
drop policy if exists trips_read on public.trips;
create policy trips_read on public.trips for select using (true);
drop policy if exists trips_admin on public.trips;
create policy trips_admin on public.trips for all
  using (public.is_admin()) with check (public.is_admin());

-- bookings:
--  الراكب: حجوزاته فقط. السائق: ركاب رحلاته المسندة + تحديث حالة الركوب.
--  المدير: كل شيء. الإنشاء يتم حصراً عبر دالة book_trip.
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

-- ---------------------------------------------------------------------
-- بذرة أماكن افتراضية (يعدّلها المدير من اللوحة حسب الخط الفعلي)
-- ---------------------------------------------------------------------
insert into public.locations (name, kind, sort_order) values
  ('نقطة انطلاق بليون الرئيسية', 'both',    1),
  ('ساحة بليون',                 'both',    2),
  ('مفرق بليون',                 'pickup',  3),
  ('جامعة إدلب',                 'both',    4),
  ('مركز مدينة إدلب — ساحة الساعة','both',   5),
  ('المستشفى الجامعي',           'dropoff', 6),
  ('كراج إدلب',                  'both',    7)
on conflict (name) do nothing;

-- =====================================================================
-- ترقية أول مدير (بعد أن يدخل محمد بـ Google ويكمل ملفه برقم هاتفه):
--   update public.profiles set role = 'admin' where phone = '9639xxxxxxxx';
-- استبدل الرقم برقمك بصيغة 9639... ثم شغّل السطر وحده.
-- =====================================================================
