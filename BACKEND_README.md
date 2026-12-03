# Backend setup (Express + TypeScript + Supabase)

Copy these files over your repo (same paths), then:

1. `npm install`
2. Supabase: create a project -> Project Settings -> Database -> copy the connection string
   (URL-encode special characters in the password, e.g. `@` -> `%40`).
3. `cp .env.example .env` and set `DATABASE_URL`, `JWT_SECRET` (long random string),
   optionally `DEEPSEEK_API_KEY` or `GEMINI_API_KEY` for AI question generation
   (without keys a built-in mock generator is used).
4. Create tables: `npm run db:schema` (or paste `supabase/schema.sql` in the Supabase SQL Editor).
   Re-run this step after a backend update to apply schema changes to an existing database without reseeding it.
5. Either
   - real use: `npm run admin:create -- --email you@college.edu --name "Your Name" --password "..."`
     (HOD: add `--role hod --course "B.Sc. IT"`), or
   - demo data (development only): `ALLOW_DEMO_SEED=1 npm run db:seed`
     (seeded students log in with the roll number and demo password `Password@123`).
     The seed command refuses to run unless `ALLOW_DEMO_SEED=1` is set. It also refuses hosted
     Supabase hosts (`*.supabase.co`, `*.pooler.supabase.com`) unless you add `--force`, because
     demo seeding can overwrite real data. The environment variable must be set for the seed
     process (on Windows PowerShell: `$env:ALLOW_DEMO_SEED="1"; npm run db:seed`).
6. `npm run dev` -> http://localhost:3000
7. Tests (need a local throwaway Postgres, they wipe it): set TEST_DATABASE_URL, then `npm test`.

Behind a proxy/host (Render, Railway, etc.) set `TRUST_PROXY=1` and `NODE_ENV=production`, build with `npm run build`.
