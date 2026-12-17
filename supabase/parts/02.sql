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

