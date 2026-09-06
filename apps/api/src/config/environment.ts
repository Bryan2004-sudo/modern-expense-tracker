import { z } from 'zod';

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5432/expense_tracker'),
  WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
  DEFAULT_CURRENCY: z
    .string()
    .regex(/^[A-Za-z]{3}$/)
    .transform((value) => value.toUpperCase())
    .default('PHP'),
  DEFAULT_TIME_ZONE: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
        return true;
      } catch {
        return false;
      }
    }, 'DEFAULT_TIME_ZONE must be a valid IANA time zone such as Asia/Manila.')
    .default('UTC'),
  EXCHANGE_RATE_API_URL: z.string().url().default('https://api.frankfurter.dev/v2'),
  EXCHANGE_RATE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(8000),
  EXCHANGE_RATE_CACHE_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(720),
  EXCHANGE_RATE_STALE_AFTER_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  CURRENCY_LIST_CACHE_TTL_MINUTES: z.coerce.number().int().min(1).max(10080).default(1440),
  RECURRING_WORKER_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  RECURRING_POLL_INTERVAL_MS: z.coerce.number().int().min(10000).max(3600000).default(60000),
  CRON_JOB_SECRET: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(32).max(512).optional(),
  ),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().email().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
});

export type Environment = z.infer<typeof environmentSchema>;

let cachedEnvironment: Environment | undefined;

export function getEnvironment(): Environment {
  cachedEnvironment ??= environmentSchema.parse(process.env);
  return cachedEnvironment;
}

export function resetEnvironmentForTests(): void {
  cachedEnvironment = undefined;
}
