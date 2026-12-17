-- تصحيح نهائي لأسماء المركبات والسائقين والنقاط وفق البيانات المعتمدة فقط
update public.vehicles set name = '__tmp_' || sort_order::text where sort_order in (1,2,3,4);
update public.vehicles set name='الباص', type='bus', driver_name='عبد الرؤوف فحام' where sort_order=1;
update public.vehicles set name='السرفيس الأول', type='service', driver_name='محمود فحام' where sort_order=2;
update public.vehicles set name='السرفيس الثاني', type='service', driver_name='عبد الكريم فحام' where sort_order=3;
update public.vehicles set name='السرفيس الثالث', type='service', driver_name='' where sort_order=4;

delete from public.locations where name not in (
  'مركز الدفاع المدني','الحديقة','طريق الرام','الدوار الغربي','الطبالة','الثانوية',
  'البويرة','ساحة القرية','مفرق الـ16','المريجة','مفرق أبلين – بليون',
  'كلية التربية والعلوم','المجمع الهندسي / الكراج الشرقي','كلية الآداب والشريعة',
  'كلية الزراعة','المشافي'
);
insert into public.locations (name, kind, zone, sort_order, is_active) values
  ('مركز الدفاع المدني','both','bilyon',1,true),
  ('الحديقة','both','bilyon',2,true),
  ('طريق الرام','both','bilyon',3,true),
  ('الدوار الغربي','both','bilyon',4,true),
  ('الطبالة','both','bilyon',5,true),
  ('الثانوية','both','bilyon',6,true),
  ('البويرة','both','bilyon',7,true),
  ('ساحة القرية','both','bilyon',8,true),
  ('مفرق الـ16','both','bilyon',9,true),
  ('المريجة','both','bilyon',10,true),
  ('مفرق أبلين – بليون','both','bilyon',11,true),
  ('كلية التربية والعلوم','both','idlib',1,true),
  ('المجمع الهندسي / الكراج الشرقي','both','idlib',2,true),
  ('كلية الآداب والشريعة','both','idlib',3,true),
  ('كلية الزراعة','both','idlib',4,true),
  ('المشافي','both','idlib',5,true)
on conflict (name) do update
  set kind=excluded.kind, zone=excluded.zone,
      sort_order=excluded.sort_order, is_active=true;

select 'vehicle' as kind, sort_order::text as ord, name, driver_name,
       coalesce(capacity::text,'NULL') as extra
from public.vehicles
union all
select 'location', sort_order::text, name, zone, is_active::text
from public.locations
order by kind, ord::int;
