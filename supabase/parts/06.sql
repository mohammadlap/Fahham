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

