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

