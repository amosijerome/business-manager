import express, { Application } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { config } from '@/config'
import { errorHandler, notFoundHandler, generalLimiter } from '@/middleware'
import { logger } from '@/utils'
import routes from './routes'

/**
 * Create and configure Express application
 */
export const createApp = (): Application => {
  const app = express()

  if (config.trustProxyHops > 0) {
    app.set('trust proxy', config.trustProxyHops)
  }

  app.use('/uploads/products', express.static(path.resolve(config.upload.uploadDir, 'products'), {
    maxAge: '1d',
    immutable: true,
    fallthrough: false,
  }))

  // Security middleware
  app.use(helmet())
  app.use(cors({
    origin: config.cors.origin,
    credentials: true,
  }))

  // Body parsing middleware
  app.use(express.json({ limit: '10mb' }))
  app.use(express.urlencoded({ extended: true, limit: '10mb' }))
  app.use(cookieParser())

  // Compression middleware
  app.use(compression())

  // Logging middleware
  if (config.env === 'development') {
    app.use(morgan('dev'))
  } else {
    app.use(morgan('combined', {
      stream: { write: (message) => logger.info('HTTP request', { accessLog: message.trim() }) },
    }))
  }

  // Rate limiting
  app.use(generalLimiter)

  // Health check endpoint
  app.get('/health', (_req, res) => {
    res.json({
      success: true,
      message: 'Server is healthy',
      data: {
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: config.env,
      },
    })
  })

  // API routes
  app.use(`${config.apiPrefix}/v1`, routes)
  app.use(config.apiPrefix, routes)

  const frontendPath = path.resolve(__dirname, '../../frontend/dist')
  const frontendEntry = path.join(frontendPath, 'index.html')
  if (existsSync(frontendEntry)) {
    app.use(express.static(frontendPath))
    app.get('*', (req, res, next) => {
      if (req.path === config.apiPrefix || req.path.startsWith(`${config.apiPrefix}/`)) {
        return next()
      }

      res.sendFile(frontendEntry)
    })
  }

  // 404 handler
  app.use(notFoundHandler)

  // Global error handler
  app.use(errorHandler)

  logger.info('Express app configured successfully')

  return app
}
