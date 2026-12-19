-- FAKE demo data only. Paste after the migrations if you want a demo clinic.
-- This is the only place that may hold the demo clinic name and phone.
-- Staff below use example.com emails and cannot sign in; invite real staff from the app.

update public.settings set
  clinic_name = 'Инээмсэглэл Демо Шүдний Эмнэлэг',
  clinic_phone = '77000000',
  clinic_address = 'Улаанбаатар, Демо дүүрэг, 1-р хороо',
  clinic_site_url = 'https://example.com'
where id;

insert into public.branches (id, name, address, phone, opening_hours) values
  ('10000000-0000-4000-8000-000000000001', 'Төв салбар', 'Демо гудамж 1', '77000001',
   '{"mon":["09:00","18:00"],"tue":["09:00","18:00"],"wed":["09:00","18:00"],"thu":["09:00","18:00"],"fri":["09:00","18:00"],"sat":["10:00","15:00"]}'),
  ('10000000-0000-4000-8000-000000000002', 'Зүүн салбар', 'Демо гудамж 25', null,
   '{"mon":["10:00","19:00"],"tue":["10:00","19:00"],"wed":["10:00","19:00"],"thu":["10:00","19:00"],"fri":["10:00","19:00"]}')
on conflict (id) do nothing;

insert into public.rooms (id, branch_id, name) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '101'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '102'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', '201')
on conflict (id) do nothing;

insert into public.staff (id, email, full_name, role, branch_id, qualifications, experience_years) values
  ('30000000-0000-4000-8000-000000000001', 'demo.doctor1@example.com', 'Демо Эмч Болд', 'doctor', '10000000-0000-4000-8000-000000000001', 'Ерөнхий шүдний эмч, сувгийн эмчилгээ', 12),
  ('30000000-0000-4000-8000-000000000002', 'demo.doctor2@example.com', 'Демо Эмч Сарнай', 'doctor', '10000000-0000-4000-8000-000000000001', 'Ортодонт, гажиг засал', 8),
  ('30000000-0000-4000-8000-000000000003', 'demo.doctor3@example.com', 'Демо Эмч Тэмүүлэн', 'doctor', '10000000-0000-4000-8000-000000000002', '', null),
  ('30000000-0000-4000-8000-000000000004', 'demo.reception@example.com', 'Демо Ресепшн Номин', 'reception', '10000000-0000-4000-8000-000000000001', '', null)
on conflict (id) do nothing;

insert into public.services (id, name, minutes, price) values
  ('40000000-0000-4000-8000-000000000001', 'Үзлэг, зөвлөгөө', 15, 0),
  ('40000000-0000-4000-8000-000000000002', 'Шүдний ломбо', 45, 80000),
  ('40000000-0000-4000-8000-000000000003', 'Шүдний чулуу авах', 30, 60000),
  ('40000000-0000-4000-8000-000000000004', 'Суваг эмчилгээ', 60, 150000)
on conflict (id) do nothing;

insert into public.patients (id, full_name, phone, birth_date) values
  ('60000000-0000-4000-8000-000000000001', 'Демо Бат-Эрдэнэ', '99000001', '1990-05-12'),
  ('60000000-0000-4000-8000-000000000002', 'Демо Оюунчимэг', '99000002', '1985-11-03'),
  ('60000000-0000-4000-8000-000000000003', 'Демо Ганзориг', '88000003', null)
on conflict (id) do nothing;

-- Two appointments next Monday (Ulaanbaatar time), so the seed never lands on a Sunday or in the past.
insert into public.appointments (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source)
select v.id::uuid, '10000000-0000-4000-8000-000000000001', v.room::uuid, v.doctor::uuid, v.patient::uuid, v.service::uuid,
       (monday + v.at) at time zone 'Asia/Ulaanbaatar',
       (monday + v.at + v.len) at time zone 'Asia/Ulaanbaatar',
       v.status, 'staff'
from (select date_trunc('week', now() at time zone 'Asia/Ulaanbaatar') + interval '7 days' as monday) m,
     (values
       ('70000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
        '60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', interval '10 hours', interval '45 minutes', 'confirmed'),
       ('70000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002',
        '60000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', interval '11 hours', interval '15 minutes', 'confirmed')
     ) as v(id, room, doctor, patient, service, at, len, status)
on conflict (id) do nothing;

-- Step 3F: demo website content (the admin edits or hides these under Профайл → Вэбсайт).
insert into public.faqs (id, question, answer, sort_order) values
  ('a1000000-0000-4000-8000-000000000001', 'Өвдөх үү?',
   'Эмч эхлэхийн өмнө тайлбарлаж, шаардлагатай үед мэдээгүйжүүлнэ. Өвдвөл гараа өргөж хэлэхэд хангалттай.', 1),
  ('a1000000-0000-4000-8000-000000000002', 'Хэдэн удаа ирэх вэ?',
   'Эмчилгээнээс хамаарна. Ломбо ихэвчлэн нэг удаа, суваг эмчилгээ 2-3 удаа. Эмч эхний үзлэгээр төлөвлөгөөг хэлнэ.', 2)
on conflict (id) do nothing;

insert into public.posts (id, slug, title, excerpt, body, published_at, created_by) values
  ('a2000000-0000-4000-8000-000000000001', 'shud-ugaah-zov', 'Шүдээ зөв угаах 5 зөвлөгөө',
   'Өдөрт хоёр удаа, хоёр минут: энгийн дадал шүдийг тань удаан эрүүл байлгана.',
   E'Шүдээ өглөө, орой хоёр удаа, тус бүр хоёр минут угаана.\n\nЗөөлөн үстэй сойз сонгож, гурван сар тутам солино.\n\nШүдний завсрыг өдөрт нэг удаа утсаар цэвэрлэнэ.',
   now(), '30000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;
