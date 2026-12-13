-- =====================================================================
-- مخطط قاعدة بيانات MediReminder (Supabase / PostgreSQL)
-- نفّذ هذا الملف كاملاً في: Supabase ← SQL Editor ← New query ← Run
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- 1) المستخدمون (Users) ----------
-- صف لكل حساب، ويرتبط بجدول المصادقة auth.users الذي يخزّن كلمات المرور مشفرة (bcrypt)
create table if not exists public.users (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  name        text not null default '',
  phone       text not null default '',
  avatar      text not null default '',
  role        text not null default 'user' check (role in ('user','admin')),
  is_active   boolean not null default true,
  settings    jsonb not null default '{}'::jsonb,   -- اللغة والمنطقة الزمنية والإشعارات
  created_at  timestamptz not null default now()
);

-- ---------- 2) الأدوية (Medications) ----------
create table if not exists public.medications (
  id          uuid primary key,
  user_id     uuid not null references public.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  dose        text not null check (char_length(dose) between 1 and 60),
  form        text not null default 'tablet' check (form in ('tablet','capsule','syrup','injection')),
  status      text not null default 'ongoing' check (status in ('ongoing','progress','paused','stopped','completed')),
  color       text not null default 'blue',
  start_date  date not null,
  end_date    date,
  notes       text not null default '' check (char_length(notes) <= 500),
  pauses      jsonb not null default '[]'::jsonb,   -- فترات الإيقاف المؤقت
  created_at  timestamptz not null default now(),
  unique (id, user_id)      -- يسمح بربط الجداول الفرعية بالمالك نفسه (انظر المفاتيح المركبة بالأسفل)
);
create index if not exists medications_user_idx on public.medications(user_id);

-- ---------- 3) مواعيد الجرعات (Medication_Schedules) ----------
create table if not exists public.medication_schedules (
  id             uuid primary key default gen_random_uuid(),
  medication_id  uuid not null,
  user_id        uuid not null references public.users(id) on delete cascade,
  time_of_day    text not null check (time_of_day ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  unique (medication_id, time_of_day)
);
create index if not exists schedules_user_idx on public.medication_schedules(user_id);

-- ---------- 4) سجل الجرعات (Dose_Records) ----------
-- مصدر الحقيقة لنسب الالتزام: كل جرعة تؤخذ أو تفوت أو تُتخطى تُسجل هنا
create table if not exists public.dose_records (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users(id) on delete cascade,
  medication_id  uuid not null,
  dose_date      date not null,
  dose_time      text not null check (dose_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  status         text check (status in ('taken','missed','skipped')),  -- null = مؤجلة
  note           text not null default '' check (char_length(note) <= 300),
  taken_at       timestamptz,
  snooze_until   timestamptz,
  source         text not null default 'user' check (source in ('user','auto')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, medication_id, dose_date, dose_time)
);
create index if not exists dose_records_user_date_idx on public.dose_records(user_id, dose_date);

-- ---------- 5) سجل الإشعارات (Reminder_History) ----------
create table if not exists public.reminder_history (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users(id) on delete cascade,
  medication_id  uuid not null,
  dose_date      date not null,
  dose_time      text not null,
  kind           text not null,                       -- due | missed | snooze:<time> | end
  channel        text not null default 'push',
  status         text not null default 'pending' check (status in ('pending','sent','failed','no_subscription')),
  error          text not null default '',
  sent_at        timestamptz not null default now(),
  response       text,                                -- taken | missed | skipped | snoozed
  responded_at   timestamptz,
  unique (user_id, medication_id, dose_date, dose_time, kind)   -- يمنع تكرار الإشعار نفسه
);
create index if not exists reminder_user_idx on public.reminder_history(user_id, sent_at desc);

-- ---------- 6) نتائج التعرف على الأدوية (OCR_Results) ----------
-- لا نحفظ الصورة نفسها، بل النص المستخرج ونتيجة التحليل وما أكده المستخدم
create table if not exists public.ocr_results (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.users(id) on delete cascade,
  raw_text        text not null default '',
  parsed          jsonb not null default '{}'::jsonb,
  confidence      numeric not null default 0,
  quality         text not null default 'low' check (quality in ('good','fair','low')),
  language        text not null default 'ara+eng',
  confirmed       boolean not null default false,
  confirmed_data  jsonb,
  medication_id   uuid,
  created_at      timestamptz not null default now()
);

-- ---------- مفاتيح مركبة: تمنع ربط سجل مستخدم بدواء مستخدم آخر ----------
-- المفتاح (medication_id, user_id) يضمن أن مالك السجل هو مالك الدواء نفسه.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'schedules_med_owner_fk') then
    alter table public.medication_schedules add constraint schedules_med_owner_fk foreign key (medication_id, user_id) references public.medications(id, user_id) on delete cascade;
    alter table public.dose_records         add constraint doses_med_owner_fk     foreign key (medication_id, user_id) references public.medications(id, user_id) on delete cascade;
    alter table public.reminder_history     add constraint reminders_med_owner_fk foreign key (medication_id, user_id) references public.medications(id, user_id) on delete cascade;
    -- عند حذف الدواء نفرّغ medication_id فقط ونبقي user_id (يتطلب PostgreSQL 15+ وهو متوفر في Supabase)
    alter table public.ocr_results          add constraint ocr_med_owner_fk       foreign key (medication_id, user_id) references public.medications(id, user_id) on delete set null (medication_id);
  end if;
end $$;

-- ---------- جداول مساندة ----------
-- اشتراكات إشعارات Web Push لكل جهاز
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  tz          text not null default '',
  created_at  timestamptz not null default now()
);
-- دليل الأدوية الذي يديره المسؤول ويساعد في التعرف الآلي
create table if not exists public.drug_catalog (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  name_ar     text not null default '',
  forms       text[] not null default '{}',
  strengths   text[] not null default '{}',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
-- إعدادات النظام (يقرؤها الخادم فقط)
create table if not exists public.system_settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

-- =====================================================================
-- أمان مستوى الصف (Row Level Security)
-- كل مستخدم يرى ويعدل صفوفه فقط. لا توجد سياسة للمسؤول على البيانات الطبية،
-- فلا يستطيع أحد قراءتها من الواجهة مباشرة، والخادم وحده (service key) يجمّع الإحصاءات.
-- =====================================================================
alter table public.users                enable row level security;
alter table public.medications          enable row level security;
alter table public.medication_schedules enable row level security;
alter table public.dose_records         enable row level security;
alter table public.reminder_history     enable row level security;
alter table public.ocr_results          enable row level security;
alter table public.push_subscriptions   enable row level security;
alter table public.drug_catalog         enable row level security;
alter table public.system_settings      enable row level security;

-- المستخدم يقرأ صفه ويعدّل حقولاً محددة فقط (لا يستطيع تغيير role أو is_active)
drop policy if exists users_select_own on public.users;
create policy users_select_own on public.users for select to authenticated using (id = auth.uid());
drop policy if exists users_update_own on public.users;
create policy users_update_own on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.users from authenticated, anon;
grant update (name, phone, avatar, settings) on public.users to authenticated;

drop policy if exists meds_own on public.medications;
create policy meds_own      on public.medications          for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists schedules_own on public.medication_schedules;
create policy schedules_own on public.medication_schedules for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists doses_own on public.dose_records;
create policy doses_own     on public.dose_records         for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists ocr_own on public.ocr_results;
create policy ocr_own       on public.ocr_results          for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists push_own on public.push_subscriptions;
create policy push_own      on public.push_subscriptions   for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists reminders_own_read on public.reminder_history;
create policy reminders_own_read on public.reminder_history for select to authenticated using (user_id = auth.uid());
-- دليل الأدوية: قراءة للجميع بعد الدخول، والكتابة للخادم فقط
drop policy if exists catalog_read on public.drug_catalog;
create policy catalog_read on public.drug_catalog for select to authenticated using (active);

-- ---------- إنشاء صف المستخدم تلقائياً عند التسجيل ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email, name, phone)
  values (new.id, new.email,
          coalesce(left(new.raw_user_meta_data->>'name', 80), ''),
          coalesce(left(new.raw_user_meta_data->>'phone', 30), ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------- قيم ابتدائية ----------
insert into public.system_settings (key, value) values
  ('grace_minutes', '60'), ('push_enabled', 'true'), ('registration_open', 'true'),
  ('ocr_min_confidence', '55'), ('announcement', '""')
on conflict (key) do nothing;

insert into public.drug_catalog (name, name_ar, forms, strengths) values
  ('Paracetamol','باراسيتامول','{tablet,syrup}','{500 mg,1000 mg}'),
  ('Ibuprofen','إيبوبروفين','{tablet,syrup}','{200 mg,400 mg,600 mg}'),
  ('Amoxicillin','أموكسيسيلين','{capsule,syrup}','{250 mg,500 mg}'),
  ('Metformin','ميتفورمين','{tablet}','{500 mg,850 mg,1000 mg}'),
  ('Omeprazole','أوميبرازول','{capsule}','{20 mg,40 mg}'),
  ('Vitamin D','فيتامين د','{tablet,capsule}','{1000 IU,5000 IU}')
on conflict (name) do nothing;

-- ---------- لجعل مستخدم مسؤولاً (بعد أن ينشئ حسابه من التطبيق) ----------
-- update public.users set role = 'admin' where email = 'admin@example.com';
