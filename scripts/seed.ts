import { config } from '../server/config';
import { db } from '../server/db';
import { seedDemoData } from '../server/seed';

function databaseHost(): string {
  try {
    return new URL(config.databaseUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

async function main() {
  const reset = process.argv.includes('--reset');
  const force = process.argv.includes('--force');

  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is not set. Add it to your .env file first.');
  }

  if (process.env.ALLOW_DEMO_SEED !== '1') {
    throw new Error(
      [
        'Refusing to run db:seed because demo data is disabled by default.',
        'This command inserts demo students, staff, forms, and responses that are not safe for real deployments.',
        'Set ALLOW_DEMO_SEED=1 only when you intentionally want to load demo data (for local development or a disposable test database).',
      ].join('\n')
    );
  }

  const host = databaseHost();
  const isSupabaseHost = host.includes('supabase.co') || host.includes('pooler.supabase.com');
  if (isSupabaseHost && !force) {
    throw new Error(
      [
        `Refusing to seed a hosted Supabase database (host: ${host}).`,
        'Demo seeding can overwrite or pollute real student and staff data on a live project.',
        'Pass --force only if you are certain this Supabase project is disposable.',
      ].join('\n')
    );
  }

  if (config.isProd && !force) {
    throw new Error('Refusing to load demo data with NODE_ENV=production. Add --force if you really mean it.');
  }

  const r = await seedDemoData({ reset });
  console.log('Demo data loaded:', r);
  console.log('');
  console.log('Demo logins (change or delete these before real students use the system):');
  console.log('  Admin   admin@sies.edu.in   Admin@2026');
  console.log('  HOD     hod.cs@sies.edu.in  Hod@2026');
  console.log('  Student 24CS002             Password@123');
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.end());
