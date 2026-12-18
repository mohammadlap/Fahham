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
