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

