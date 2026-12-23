import { randomBytes } from 'node:crypto';
import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

const GEMINI_PLACEHOLDER = 'MY_GEMINI_API_KEY';

function pickAiProvider(): 'deepseek' | 'gemini' | 'mock' {
  const forced = (process.env.AI_PROVIDER ?? '').toLowerCase();
  if (forced === 'deepseek' || forced === 'gemini' || forced === 'mock') return forced;
  if (process.env.DEEPSEEK_API_KEY) return 'deepseek';
  const gemini = process.env.GEMINI_API_KEY;
  if (gemini && gemini !== GEMINI_PLACEHOLDER) return 'gemini';
  return 'mock';
}

const rawJwtSecret = process.env.JWT_SECRET ?? '';
const jwtSecret =
  rawJwtSecret.length >= 32
    ? rawJwtSecret
    : isProd
      ? randomBytes(32).toString('hex')
      : 'dev-only-secret-change-me-dev-only-secret';

export const config = {
  isProd,
  port: Number(process.env.PORT ?? 3000),

  /** Supabase: Project Settings > Database > Connection string (URI). */
  databaseUrl: process.env.DATABASE_URL ?? '',
  /** auto = TLS for remote hosts, off for localhost. Or force with require / disable. */
  databaseSsl: (process.env.DATABASE_SSL ?? 'auto').toLowerCase(),
  dbPoolMax: Number(process.env.DB_POOL_MAX ?? 10),

  /** Signs login cookies. Must be a long random string in production. */
  jwtSecret,
  studentSessionHours: 8,
  adminSessionHours: 12,

  /** Number of reverse proxies in front of the app (Cloud Run, Render, etc. = 1). */
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
  /** Shared with the Cloudflare Pages Function in API-only deployments. */
  apiProxySecret: process.env.API_PROXY_SECRET ?? '',

  ai: {
    provider: pickAiProvider(),
    deepseekKey: process.env.DEEPSEEK_API_KEY ?? '',
    deepseekModel: process.env.DEEPSEEK_MODEL ?? 'deepseek-chat',
    geminiKey: process.env.GEMINI_API_KEY ?? '',
    geminiModel: process.env.GEMINI_MODEL ?? 'gemini-4-hydrogen',
    geminiQuestionModel: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  },
};

/** Call once at startup. Warns about missing optional/mocked configuration instead of crashing preview boots. */
export function assertConfig() {
  if (!config.databaseUrl) {
    console.warn('[AI Studio] DATABASE_URL is not set — database mock stub is active.');
  }
  if (rawJwtSecret.length < 32 && isProd) {
    console.warn('[AI Studio] JWT_SECRET is not set (or shorter than 32 chars) — using an ephemeral secret for this process.');
  }
}
