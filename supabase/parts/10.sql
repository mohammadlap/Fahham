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
