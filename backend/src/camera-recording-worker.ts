import { connectDatabase, disconnectDatabase } from './config';
import { cameraRecordingService } from './services/camera-recording.service';
import { logger } from './utils';

const startWorker = async () => {
  await connectDatabase();
  cameraRecordingService.start();
  logger.info('Camera recording worker started');

  let stopping = false;
  const stopWorker = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    logger.info('Camera recording worker shutting down', { signal });
    await cameraRecordingService.stop();
    await disconnectDatabase();
  };

  process.once('SIGTERM', () => { void stopWorker('SIGTERM'); });
  process.once('SIGINT', () => { void stopWorker('SIGINT'); });
};

void startWorker().catch((error: unknown) => {
  logger.error('Camera recording worker failed to start', error);
  process.exitCode = 1;
});
