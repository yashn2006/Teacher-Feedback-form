-- SIES Teacher Evaluation System: database schema for Supabase (PostgreSQL 15+).
--
-- How to run: Supabase dashboard > SQL Editor > paste this whole file > Run.
-- It is safe to run on an empty project. It does not drop anything.
--
-- Design notes
-- 1. Only the Express server talks to this database, using the Postgres connection
--    string. Row Level Security is switched on for every table with NO policies, so
--    the public Supabase API (anon key) cannot read or write anything.
-- 2. Feedback is anonymous. `submissions` records WHO has submitted (to stop a second
--    submission). `responses` and `response_ratings` hold the answers and have no link
--    to the student, and `responses` keeps only the date, not the time.
-- 3. Rows that have feedback attached cannot be deleted (ON DELETE RESTRICT), so
--    history is never lost by accident.

create table if not exists classes (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,
  level           text not null check (level in ('FY', 'SY', 'TY', 'PG-I', 'PG-II')),
  course          text not null,
  division        text not null default 'A',
  semesters       text[] not null default '{}',
  active          boolean not null default true,
  min_attendance  numeric(5, 2) not null default 75 check (min_attendance between 0 and 100),
  created_at      timestamptz not null default now()
);

-- Safe additive columns for existing deployments (does not delete or overwrite existing rows).
alter table public.classes
  add column if not exists active boolean not null default true,
  add column if not exists min_attendance numeric(5, 2) not null default 75;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'public.classes'::regclass
       and conname = 'classes_min_attendance_check'
  ) then
    alter table public.classes
      add constraint classes_min_attendance_check
      check (min_attendance between 0 and 100);
  end if;
end
$$;

create table if not exists teachers (
  id             uuid primary key default gen_random_uuid(),
  employee_code  text not null unique,
  name           text not null,
  department     text not null,
  designation    text not null,
  email          text not null,
  active         boolean not null default true,
  created_at     timestamptz not null default now()
);

create table if not exists subjects (
  id             uuid primary key default gen_random_uuid(),
  code           text not null,
  name           text not null,
  class_id       uuid not null references classes (id) on delete cascade,
  semester       text not null,
  credits        integer not null default 3 check (credits between 0 and 20),
  subject_type   text not null default 'Core',
  elective_group text,
  created_at     timestamptz not null default now(),
  unique (class_id, code)
);
alter table public.subjects
  add column if not exists subject_type text not null default 'Core',
  add column if not exists elective_group text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.subjects'::regclass
      and conname = 'subjects_subject_type_check'
  ) then
    alter table public.subjects
      add constraint subjects_subject_type_check
      check (subject_type in ('Core', 'OE', 'Elective'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.subjects'::regclass
      and conname = 'subjects_elective_group_check'
  ) then
    alter table public.subjects
      add constraint subjects_elective_group_check
      check (
        elective_group is null
        or (elective_group = btrim(elective_group) and char_length(elective_group) between 1 and 50)
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.subjects'::regclass
      and conname = 'subjects_group_by_type_check'
  ) then
    alter table public.subjects
      add constraint subjects_group_by_type_check
      check (
        (subject_type = 'Core' and elective_group is null)
        or (subject_type = 'Elective' and elective_group is not null)
        or (subject_type = 'OE')
      );
  end if;
end
$$;

create index if not exists subjects_class_sem_group_idx
  on public.subjects (class_id, semester, upper(elective_group))
  where elective_group is not null;

-- Who teaches which subject in which academic year.
-- A subject may have more than one teacher; each teacher is rated separately.
create table if not exists assignments (
  id             uuid primary key default gen_random_uuid(),
  subject_id     uuid not null references subjects (id) on delete cascade,
  teacher_id     uuid not null references teachers (id) on delete restrict,
  academic_year  text not null check (academic_year ~ '^\d{4}-\d{2}$'),
  batch           text check (
                    batch is null or (
                      batch = upper(btrim(batch))
                      and char_length(batch) between 1 and 10
                    )
                  ),
  teaching_mode  text not null default 'Lecture + Practical'
                  check (teaching_mode in ('Lecture', 'Practical', 'Lecture + Practical')),
  created_at     timestamptz not null default now()
);
alter table assignments add column if not exists batch text check (
  batch is null or (batch = upper(btrim(batch)) and char_length(batch) between 1 and 10)
);
alter table assignments add column if not exists teaching_mode text not null default 'Lecture + Practical'
  check (teaching_mode in ('Lecture', 'Practical', 'Lecture + Practical'));
alter table assignments drop constraint if exists assignments_subject_id_teacher_id_academic_year_key;
create index if not exists assignments_subject_idx on assignments (subject_id);
create unique index if not exists assignments_subject_teacher_year_batch_key
  on assignments (subject_id, teacher_id, academic_year, coalesce(batch, ''));

create table if not exists students (
  id                    uuid primary key default gen_random_uuid(),
  roll_number           text not null unique constraint students_roll_number_check check (
    roll_number = upper(roll_number)
    and char_length(roll_number) between 3 and 20
    and roll_number ~ '^[A-Za-z0-9._/-]+$'
  ),
  name                  text not null,
  class_id              uuid not null references classes (id) on delete restrict,
  semester              text not null,
  batch                 text check (
                          batch is null or (
                            batch = upper(btrim(batch))
                            and char_length(batch) between 1 and 10
                          )
                        ),
  attendance_percent    numeric(5, 2) not null check (attendance_percent between 0 and 100),
  attended_classes      integer not null default 0 check (attended_classes >= 0),
  total_classes         integer not null default 0 check (total_classes >= 0),
  must_change_password  boolean not null default true,
  password_hash         text not null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
alter table students add column if not exists batch text check (
  batch is null or (batch = upper(btrim(batch)) and char_length(batch) between 1 and 10)
);
alter table public.students add column if not exists academic_year text;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.students'::regclass
      and conname = 'students_academic_year_check'
  ) then
    alter table public.students
      add constraint students_academic_year_check
      check (academic_year is null or academic_year ~ '^\d{4}-\d{2}$');
  end if;
end
$$;
create index if not exists students_class_sem_idx on students (class_id, semester);
create index if not exists students_class_sem_year_idx on public.students (class_id, semester, academic_year);

-- Safe one-time backfill of current academic_year where missing (never overwrites existing values).
update public.students s
   set academic_year = coalesce(
     (select f.academic_year
        from public.forms f
       where f.class_id = s.class_id
         and f.semester = s.semester
       order by f.academic_year desc, f.created_at desc
       limit 1),
     (select case
               when extract(month from (now() at time zone 'Asia/Kolkata')) >= 6 then
                 extract(year from (now() at time zone 'Asia/Kolkata'))::int::text
                 || '-' ||
                 lpad(((extract(year from (now() at time zone 'Asia/Kolkata'))::int + 1) % 100)::text, 2, '0')
               else
                 (extract(year from (now() at time zone 'Asia/Kolkata'))::int - 1)::text
                 || '-' ||
                 lpad((extract(year from (now() at time zone 'Asia/Kolkata'))::int % 100)::text, 2, '0')
             end)
   )
 where s.academic_year is null;

-- Academic-year-scoped enrollment & attendance history (no link to anonymous responses).
create table if not exists public.student_enrollments (
  id                         uuid primary key default gen_random_uuid(),
  student_id                 uuid not null references public.students (id) on delete cascade,
  academic_year              text not null check (academic_year ~ '^\d{4}-\d{2}$'),
  class_id                   uuid not null references public.classes (id) on delete restrict,
  semester                   text not null,
  batch                      text check (
                               batch is null or (
                                 batch = upper(btrim(batch))
                                 and char_length(batch) between 1 and 10
                               )
                             ),
  attendance_percent         numeric(5, 2) not null default 0 check (attendance_percent between 0 and 100),
  attended_classes           integer not null default 0 check (attended_classes >= 0),
  total_classes              integer not null default 0 check (total_classes >= 0),
  status                     text not null default 'active' check (status in ('active', 'promoted')),
  promoted_at                timestamptz,
  promoted_to_class_id       uuid references public.classes (id) on delete restrict,
  promoted_to_semester       text,
  promoted_to_academic_year  text check (promoted_to_academic_year is null or promoted_to_academic_year ~ '^\d{4}-\d{2}$'),
  promoted_by                uuid,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create unique index if not exists student_enrollments_student_year_class_sem_key
  on public.student_enrollments (student_id, academic_year, class_id, semester);
create index if not exists student_enrollments_year_class_sem_status_idx
  on public.student_enrollments (academic_year, class_id, semester, status);

-- Audit log of each semester or year promotion batch (no link to anonymous responses).
create table if not exists public.student_promotions (
  id                    uuid primary key default gen_random_uuid(),
  promotion_type        text not null check (promotion_type in ('semester', 'year')),
  source_academic_year  text not null check (source_academic_year ~ '^\d{4}-\d{2}$'),
  source_class_id       uuid not null references public.classes (id) on delete restrict,
  source_semester       text not null,
  target_academic_year  text not null check (target_academic_year ~ '^\d{4}-\d{2}$'),
  target_class_id       uuid not null references public.classes (id) on delete restrict,
  target_semester       text not null,
  promoted_count        integer not null check (promoted_count >= 0),
  promoted_by           uuid,
  promoted_at           timestamptz not null default now()
);

-- Student elective/OE choices per choice group (enrollment only; no link to anonymous responses).
create table if not exists public.student_subject_choices (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.students (id) on delete cascade,
  class_id       uuid not null references public.classes (id) on delete cascade,
  semester       text not null,
  elective_group text not null check (elective_group = btrim(elective_group) and char_length(elective_group) between 1 and 50),
  subject_id     uuid not null references public.subjects (id) on delete restrict,
  updated_at     timestamptz not null default now()
);
create unique index if not exists student_subject_choices_student_group_key
  on public.student_subject_choices (student_id, class_id, semester, upper(elective_group));
create index if not exists student_subject_choices_subject_idx
  on public.student_subject_choices (subject_id);

create table if not exists admins (
  id             uuid primary key default gen_random_uuid(),
  email          text not null,
  name           text not null,
  role           text not null,
  course         text,
  designation    text not null default '',
  password_hash  text not null,
  created_at     timestamptz not null default now()
);
-- Extend existing staff accounts without changing their passwords or requiring a reset.
alter table public.admins
  add column if not exists teacher_id uuid,
  add column if not exists must_change_password boolean not null default false,
  add column if not exists active boolean not null default true,
  add column if not exists session_version integer not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.admins'::regclass and conname = 'admins_teacher_id_fkey') then
    alter table public.admins add constraint admins_teacher_id_fkey
      foreign key (teacher_id) references public.teachers (id) on delete restrict;
  end if;

  if not exists (select 1 from pg_constraint where conrelid = 'public.admins'::regclass and conname = 'admins_scope_check') then
    -- Replace the two original checks together. Only HODs have a course; only teachers have a teacher ID.
    alter table public.admins
      drop constraint if exists admins_check,
      drop constraint if exists admins_role_check,
      add constraint admins_role_check check (role in ('admin', 'hod', 'teacher')),
      add constraint admins_scope_check check (
        (role = 'hod') = (course is not null)
        and (role = 'teacher') = (teacher_id is not null)
      );
  end if;
end
$$;
create unique index if not exists admins_teacher_id_key on public.admins (teacher_id);
create unique index if not exists admins_email_key on admins (lower(email));

-- One form per class + semester + academic year, shared by all its teachers.
create table if not exists forms (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  class_id        uuid not null references classes (id) on delete restrict,
  semester        text not null,
  academic_year   text not null check (academic_year ~ '^\d{4}-\d{2}$'),
  min_attendance  numeric(5, 2) not null default 75 check (min_attendance between 0 and 100),
  open_date       date not null,
  close_date      date not null,
  status          text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (close_date >= open_date),
  unique (class_id, semester, academic_year)
);

-- Keep published questions locked even if a form without feedback returns to draft.
alter table forms add column if not exists questions_published boolean not null default false;
update forms set questions_published = true where status <> 'draft' and not questions_published;

create table if not exists form_questions (
  id          uuid primary key default gen_random_uuid(),
  form_id     uuid not null references forms (id) on delete cascade,
  category    text not null,
  text        text not null,
  sort_order  integer not null,
  unique (form_id, sort_order)
);

-- Who has submitted. This is what enforces "one submission per student per form".
create table if not exists submissions (
  id            uuid primary key default gen_random_uuid(),
  form_id       uuid not null references forms (id) on delete restrict,
  student_id    uuid not null references students (id) on delete cascade,
  reference_id  text not null unique,
  submitted_at  timestamptz not null default now(),
  unique (form_id, student_id)
);
create index if not exists submissions_form_idx on submissions (form_id);

-- The anonymous answers. One row per teacher per submitted form. No student link.
create table if not exists responses (
  id             uuid primary key default gen_random_uuid(),
  form_id        uuid not null references forms (id) on delete restrict,
  assignment_id  uuid not null references assignments (id) on delete restrict,
  comment        text check (comment is null or char_length(comment) <= 500),
  comment_hidden boolean not null default false,
  submitted_on   date not null default ((now() at time zone 'Asia/Kolkata')::date)
);
alter table responses add column if not exists comment_hidden boolean not null default false;
create index if not exists responses_form_idx on responses (form_id);
create index if not exists responses_assignment_idx on responses (assignment_id);

create table if not exists response_ratings (
  response_id  uuid not null references responses (id) on delete cascade,
  question_id  uuid not null references form_questions (id) on delete restrict,
  score        smallint not null check (score between 1 and 5),
  primary key (response_id, question_id)
);
create index if not exists response_ratings_question_idx on response_ratings (question_id);

-- One interpretation per teacher and period. The generation scope is kept with the draft.
create table if not exists public.teacher_ai_reports (
  id                uuid primary key default gen_random_uuid(),
  teacher_id        uuid not null references public.teachers (id) on delete restrict,
  academic_year     text not null,
  semester          text,
  scope_course      text,
  content           jsonb not null,
  status            text not null default 'draft' check (status in ('draft', 'released')),
  include_comments  boolean not null default false,
  data_hash         text not null,
  created_by        uuid not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  released_at       timestamptz
);
create unique index if not exists teacher_ai_reports_teacher_period_key
  on public.teacher_ai_reports (teacher_id, academic_year, coalesce(semester, ''));

-- Safe one-time backfill of current student enrollments (never overwrites existing rows).
insert into public.student_enrollments (
  student_id, academic_year, class_id, semester, batch,
  attendance_percent, attended_classes, total_classes, status
)
select
  s.id, s.academic_year, s.class_id, s.semester, s.batch,
  s.attendance_percent, s.attended_classes, s.total_classes, 'active'
from public.students s
where s.academic_year is not null
on conflict (student_id, academic_year, class_id, semester) do nothing;

-- Lock every table away from the public Supabase API.
alter table classes           enable row level security;
alter table teachers          enable row level security;
alter table subjects          enable row level security;
alter table assignments       enable row level security;
alter table students          enable row level security;
alter table public.student_enrollments enable row level security;
alter table public.student_promotions  enable row level security;
alter table public.student_subject_choices enable row level security;
alter table admins            enable row level security;
alter table forms             enable row level security;
alter table form_questions    enable row level security;
alter table submissions       enable row level security;
alter table responses         enable row level security;
alter table response_ratings  enable row level security;
alter table public.teacher_ai_reports enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on all tables in schema public from authenticated;
  end if;
end
$$;
