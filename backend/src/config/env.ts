import dotenv from 'dotenv'
import { z } from 'zod'

// Load environment variables
dotenv.config()

/**
 * Environment variables validation schema
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().default('5000'),
  HOST: z.string().default('0.0.0.0'),
  API_PREFIX: z.string().default('/api'),
  TRUST_PROXY_HOPS: z.coerce.number().int().nonnegative().default(0),
  
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  
  RATE_LIMIT_WINDOW_MS: z.string().default('900000'),
  RATE_LIMIT_MAX_REQUESTS: z.string().default('100'),
  
  MAX_FILE_SIZE: z.string().default('5242880'),
  UPLOAD_DIR: z.string().default('./uploads'),
  
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_SECURE: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().optional(),

  CAMERA_CREDENTIALS_ENCRYPTION_KEY: z.string().optional(),
  CAMERA_RECORDING_DIR: z.string().default('./recordings'),
  CAMERA_RECORDING_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(180),
  CAMERA_RECORDING_MAX_BYTES: z.coerce.number().int().positive().default(40000000000000),
  CAMERA_MAX_COUNT_PER_BUSINESS: z.coerce.number().int().min(1).max(100).default(20),
  CAMERA_MAX_CONCURRENT_RECORDINGS: z.coerce.number().int().min(1).max(500).default(20),
  CAMERA_RECORDING_WORKER_ENABLED: z.enum(['true', 'false']).default('true'),
  
  APP_NAME: z.string().default('BMOS'),
  APP_URL: z.string().default('http://localhost:5173'),
})

/**
 * Validate and parse environment variables
 */
const validateEnv = () => {
  try {
    return envSchema.parse(process.env)
  } catch (error) {
    console.error('❌ Invalid environment variables:')
    if (error instanceof z.ZodError) {
      error.errors.forEach((err) => {
        console.error(`  - ${err.path.join('.')}: ${err.message}`)
      })
    }
    process.exit(1)
  }
}

export const env = validateEnv()

/**
 * Configuration object
 */
export const config = {
  env: env.NODE_ENV,
  port: parseInt(env.PORT, 10),
  host: env.HOST,
  apiPrefix: env.API_PREFIX,
  trustProxyHops: env.TRUST_PROXY_HOPS,
  
  database: {
    url: env.DATABASE_URL,
  },
  
  jwt: {
    secret: env.JWT_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    expiresIn: env.JWT_EXPIRES_IN,
    refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
  },
  
  cors: {
    origin: env.CORS_ORIGIN.split(',').map(origin => origin.trim()),
  },
  
  rateLimit: {
    windowMs: parseInt(env.RATE_LIMIT_WINDOW_MS, 10),
    max: parseInt(env.RATE_LIMIT_MAX_REQUESTS, 10),
  },
  
  upload: {
    maxFileSize: parseInt(env.MAX_FILE_SIZE, 10),
    uploadDir: env.UPLOAD_DIR,
  },

  cameras: {
    credentialsEncryptionKey: env.CAMERA_CREDENTIALS_ENCRYPTION_KEY,
    recordingDirectory: env.CAMERA_RECORDING_DIR,
    retentionDays: env.CAMERA_RECORDING_RETENTION_DAYS,
    maxRecordingBytes: env.CAMERA_RECORDING_MAX_BYTES,
    maxCamerasPerBusiness: env.CAMERA_MAX_COUNT_PER_BUSINESS,
    maxConcurrentRecordings: env.CAMERA_MAX_CONCURRENT_RECORDINGS,
    recordingWorkerEnabled: env.CAMERA_RECORDING_WORKER_ENABLED === 'true',
  },
  
  email: {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ? parseInt(env.SMTP_PORT, 10) : undefined,
    secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.EMAIL_FROM,
  },
  
  app: {
    name: env.APP_NAME,
    url: env.APP_URL,
  },
} as const

export default config
