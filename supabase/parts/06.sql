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
