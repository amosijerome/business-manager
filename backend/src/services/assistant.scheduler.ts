import { assistantService } from './assistant.service';
import { logger } from '@/utils/logger';

export function startAssistantReportScheduler(): () => void {
  let running = false;
  const processDueReports = async () => {
    if (running) return;
    running = true;
    try {
      await assistantService.sendDueReports();
    } catch (error) {
      logger.error('Automated business report delivery failed:', error);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => { void processDueReports(); }, 60_000);
  timer.unref();
  void processDueReports();
  return () => clearInterval(timer);
}
