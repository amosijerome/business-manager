import { createApp } from './app'
import { config, connectDatabase, disconnectDatabase } from './config'
import { logger } from './utils'
import { startAssistantReportScheduler } from './services/assistant.scheduler'
import { cameraRecordingService } from './services/camera-recording.service'

/**
 * Start the server
 */
const startServer = async () => {
  try {
    // Connect to database
    await connectDatabase()

    // Create Express app
    const app = createApp()
    const stopAssistantReportScheduler = startAssistantReportScheduler()
    if (config.cameras.recordingWorkerEnabled) cameraRecordingService.start()

    // Start listening
    const server = app.listen(config.port, config.host, () => {
      logger.info(`🚀 Server running on port ${config.port}`)
      logger.info(`📍 Environment: ${config.env}`)
      logger.info(`🔗 API URL: http://localhost:${config.port}${config.apiPrefix}`)
      logger.info(`💚 Health check: http://localhost:${config.port}/health`)
    })

    // Graceful shutdown
    const gracefulShutdown = async (signal: string) => {
      logger.info(`\n${signal} received, shutting down gracefully...`)
      stopAssistantReportScheduler()
      
      server.close(async () => {
        logger.info('HTTP server closed')
        if (config.cameras.recordingWorkerEnabled) await cameraRecordingService.stop()
        await disconnectDatabase()
        
        logger.info('Shutdown complete')
        process.exit(0)
      })

      // Force shutdown after 30 seconds
      setTimeout(() => {
        logger.error('Forced shutdown after timeout')
        process.exit(1)
      }, 30000)
    }

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
    process.on('SIGINT', () => gracefulShutdown('SIGINT'))

    // Handle uncaught errors
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error)
      gracefulShutdown('UNCAUGHT_EXCEPTION')
    })

    process.on('unhandledRejection', (reason, promise) => {
      logger.error(`Unhandled Rejection at: ${String(promise)} | reason: ${String(reason)}`)
      gracefulShutdown('UNHANDLED_REJECTION')
    })

  } catch (error) {
    logger.error('Failed to start server:', error)
    console.error('DETAILED ERROR:', error)
    process.exit(1)
  }
}

// Start the server
startServer()
