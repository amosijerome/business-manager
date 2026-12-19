import { ChildProcess, spawn } from 'node:child_process';
import { mkdir, open, realpath, rm, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { config } from '@/config';
import prisma from '@/config/database';
import { logger } from '@/utils/logger';
import { buildCameraStreamUrl, decryptCameraCredentials } from './camera.security';
import { parseRecordingManifestLine, RecordingManifestSegment } from './camera-recording.manifest';
import { CameraServiceError } from './camera.service-errors';

type RecordingCamera = {
  id: number;
  businessId: number;
  ipAddress: string;
  rtspPort: number;
  streamPath: string;
  credentialCiphertext: string | null;
  recordingManifestOffset: bigint;
};

type ActiveRecorder = {
  process: ChildProcess;
  camera: RecordingCamera;
};

const SEGMENT_SECONDS = 300;
const SYNC_INTERVAL_MS = 60_000;

export class CameraRecordingService {
  private readonly activeRecorders = new Map<number, ActiveRecorder>();
  private timer: NodeJS.Timeout | undefined;
  private syncRunning = false;

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => { void this.sync(); }, SYNC_INTERVAL_MS);
    this.timer.unref();
    void this.sync();
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    const active = [...this.activeRecorders.entries()];
    await Promise.all(active.map(async ([cameraId, recorder]) => {
      await this.stopProcess(recorder.process);
      this.activeRecorders.delete(cameraId);
      await this.ingestManifest(recorder.camera);
      await this.setStatus(cameraId, 'stopped', null);
    }));
  }

  async stopCamera(cameraId: number): Promise<void> {
    const recorder = this.activeRecorders.get(cameraId);
    if (!recorder) return;
    this.activeRecorders.delete(cameraId);
    await this.stopProcess(recorder.process);
    await this.ingestManifest(recorder.camera);
    await this.setStatus(cameraId, 'stopped', null);
  }

  async sync(): Promise<void> {
    if (this.syncRunning) return;
    this.syncRunning = true;
    try {
      const cameras = await prisma.businessCamera.findMany({
        where: { status: 'active', recordingEnabled: true },
        orderBy: [{ businessId: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          businessId: true,
          ipAddress: true,
          rtspPort: true,
          streamPath: true,
          credentialCiphertext: true,
          recordingManifestOffset: true,
        },
      });

      for (const camera of cameras) {
        await this.ensureDailyFolders(camera.businessId, camera.id);
        await this.ingestManifest(camera);
      }
      await this.deleteExpiredSegments();
      const storageUsage = await prisma.businessCameraRecording.aggregate({ _sum: { sizeBytes: true } });
      const storedBytes = Number(storageUsage._sum.sizeBytes ?? 0n);
      if (storedBytes >= config.cameras.maxRecordingBytes) {
        await this.pauseRecorders(
          cameras,
          'Local recording storage limit reached; recording is paused until expired recordings are removed.'
        );
        return;
      }

      const eligible = this.selectEligibleCameras(cameras);
      const allowed = new Set(eligible.map((camera) => camera.id));
      for (const [cameraId, recorder] of this.activeRecorders) {
        if (!allowed.has(cameraId)) {
          this.activeRecorders.delete(cameraId);
          await this.stopProcess(recorder.process);
          await this.ingestManifest(recorder.camera);
          await this.setStatus(cameraId, 'paused', 'The configured camera recording limit has been reached.');
        }
      }

      for (const camera of eligible) {
        if (this.activeRecorders.has(camera.id)) continue;
        await this.startRecorder(camera);
      }
      for (const camera of cameras) {
        if (!allowed.has(camera.id) && !this.activeRecorders.has(camera.id)) {
          await this.setStatus(camera.id, 'paused', 'The configured camera recording limit has been reached.');
        }
      }
    } catch (error) {
      logger.error('Camera recording synchronization failed:', error);
    } finally {
      this.syncRunning = false;
    }
  }

  private selectEligibleCameras(cameras: RecordingCamera[]): RecordingCamera[] {
    const camerasByBusiness = new Map<number, RecordingCamera[]>();
    for (const camera of cameras) {
      const businessCameras = camerasByBusiness.get(camera.businessId) ?? [];
      businessCameras.push(camera);
      camerasByBusiness.set(camera.businessId, businessCameras);
    }

    const eligible: RecordingCamera[] = [];
    const perBusinessCount = new Map<number, number>();
    while (eligible.length < config.cameras.maxConcurrentRecordings) {
      let selectedInRound = false;
      for (const [businessId, businessCameras] of camerasByBusiness) {
        const selectedCount = perBusinessCount.get(businessId) ?? 0;
        if (selectedCount >= config.cameras.maxCamerasPerBusiness || selectedCount >= businessCameras.length) continue;
        eligible.push(businessCameras[selectedCount]);
        perBusinessCount.set(businessId, selectedCount + 1);
        selectedInRound = true;
        if (eligible.length >= config.cameras.maxConcurrentRecordings) break;
      }
      if (!selectedInRound) break;
    }
    return eligible;
  }

  private async startRecorder(camera: RecordingCamera): Promise<void> {
    try {
      const credentials = decryptCameraCredentials(camera.credentialCiphertext);
      const streamUrl = buildCameraStreamUrl(camera.ipAddress, camera.rtspPort, camera.streamPath, credentials);
      const cameraDirectory = this.cameraDirectory(camera.businessId, camera.id);
      await mkdir(cameraDirectory, { recursive: true, mode: 0o700 });
      await this.ensureDailyFolders(camera.businessId, camera.id);
      const outputPattern = path.join(cameraDirectory, '%Y-%m-%d', '%H-%M-%S.mp4');
      const manifestPath = path.join(cameraDirectory, 'segments.csv');

      await this.setStatus(camera.id, 'starting', null);
      const recorder = spawn('ffmpeg', [
        '-nostdin',
        '-hide_banner',
        '-loglevel', 'error',
        '-rtsp_transport', 'tcp',
        '-rw_timeout', '5000000',
        '-i', streamUrl,
        '-map', '0:v:0',
        '-an',
        '-c:v', 'copy',
        '-f', 'segment',
        '-segment_time', String(SEGMENT_SECONDS),
        '-reset_timestamps', '1',
        '-strftime', '1',
        '-segment_list', manifestPath,
        '-segment_list_type', 'csv',
        '-segment_format', 'mp4',
        outputPattern,
      ], { stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true, env: { ...process.env, TZ: 'UTC' } });

      this.activeRecorders.set(camera.id, { process: recorder, camera });
      recorder.once('spawn', () => {
        void this.setStatus(camera.id, 'recording', null);
      });
      recorder.once('error', () => {
        this.activeRecorders.delete(camera.id);
        void this.setStatus(camera.id, 'error', 'Recording process could not start. Verify FFmpeg is installed and the stream is reachable.');
      });
      recorder.once('exit', (code) => {
        const wasActive = this.activeRecorders.get(camera.id)?.process === recorder;
        if (wasActive) this.activeRecorders.delete(camera.id);
        if (wasActive && code !== 0) {
          void this.setStatus(camera.id, 'error', 'Camera recording stopped unexpectedly. Check the camera stream and credentials.');
          logger.warn('Camera recording process exited unexpectedly:', { cameraId: camera.id, exitCode: code });
        } else if (wasActive) {
          void this.setStatus(camera.id, 'stopped', null);
        }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Camera recording could not start.';
      await this.setStatus(camera.id, 'error', message.slice(0, 500));
    }
  }

  private async stopProcess(process: ChildProcess): Promise<void> {
    if (process.exitCode !== null || process.signalCode !== null) return;
    const exited = new Promise<void>((resolve) => process.once('exit', () => resolve()));
    process.kill('SIGTERM');
    const timeout = new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        process.kill('SIGKILL');
        resolve();
      }, 10_000);
      timer.unref();
    });
    await Promise.race([exited, timeout]);
  }

  private async setStatus(
    cameraId: number,
    recordingStatus: 'stopped' | 'starting' | 'recording' | 'paused' | 'error',
    lastRecordingError: string | null
  ): Promise<void> {
    await prisma.businessCamera.updateMany({
      where: { id: cameraId },
      data: { recordingStatus, lastRecordingError },
    });
  }

  private async pauseRecorders(cameras: RecordingCamera[], message: string): Promise<void> {
    for (const [cameraId, recorder] of this.activeRecorders) {
      this.activeRecorders.delete(cameraId);
      await this.stopProcess(recorder.process);
      await this.ingestManifest(recorder.camera);
    }
    await prisma.businessCamera.updateMany({
      where: { id: { in: cameras.map((camera) => camera.id) } },
      data: { recordingStatus: 'paused', lastRecordingError: message },
    });
  }

  private async deleteExpiredSegments(): Promise<void> {
    const cutoff = new Date(Date.now() - config.cameras.retentionDays * 24 * 60 * 60 * 1000);
    const expired = await prisma.businessCameraRecording.findMany({
      where: { endedAt: { lt: cutoff } },
      orderBy: { endedAt: 'asc' },
      take: 1000,
      select: { id: true, cameraId: true, relativePath: true, camera: { select: { businessId: true } } },
    });
    for (const recording of expired) {
      const filePath = this.resolveRecordingPath(recording.camera.businessId, recording.cameraId, recording.relativePath);
      await unlink(filePath).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
    if (expired.length) {
      await prisma.businessCameraRecording.deleteMany({ where: { id: { in: expired.map(({ id }) => id) } } });
    }
  }

  private async ingestManifest(camera: RecordingCamera): Promise<void> {
    const root = path.resolve(config.cameras.recordingDirectory);
    const cameraRoot = this.cameraDirectory(camera.businessId, camera.id);
    const manifestPath = path.join(this.cameraDirectory(camera.businessId, camera.id), 'segments.csv');
    const manifestStat = await stat(manifestPath).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (!manifestStat?.isFile()) return;

    let offset = Number(camera.recordingManifestOffset);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > manifestStat.size) {
      await prisma.businessCamera.updateMany({
        where: { id: camera.id },
        data: { recordingManifestOffset: 0n },
      });
      camera.recordingManifestOffset = 0n;
      offset = 0;
    }
    const manifest = await open(manifestPath, 'r');
    try {
      let position = offset;
      let incompleteLine = Buffer.alloc(0);
      while (position < manifestStat.size) {
        const chunk = Buffer.allocUnsafe(64 * 1024);
        const { bytesRead } = await manifest.read(chunk, 0, chunk.length, position);
        if (bytesRead === 0) break;
        position += bytesRead;
        const appended = Buffer.concat([incompleteLine, chunk.subarray(0, bytesRead)]);
        const lastNewline = appended.lastIndexOf(10);
        if (lastNewline < 0) {
          incompleteLine = appended;
          continue;
        }

        const completeBytes = appended.subarray(0, lastNewline + 1);
        const trailingBytes = appended.subarray(lastNewline + 1);
        const segments = completeBytes.toString('utf8').split(/\r?\n/).filter(Boolean)
          .map((line) => parseRecordingManifestLine(line, root))
          .filter((segment): segment is RecordingManifestSegment => segment !== null);
        const nextOffset = BigInt(position - trailingBytes.length);
        const validSegments = [];
        for (const segment of segments) {
          const relativePath = path.relative(cameraRoot, segment.absolutePath);
          if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) continue;
          const metadata = await stat(segment.absolutePath).catch((error: NodeJS.ErrnoException) => {
            if (error.code === 'ENOENT') return null;
            throw error;
          });
          if (!metadata?.isFile()) continue;
          validSegments.push({
            cameraId: camera.id,
            relativePath,
            startedAt: segment.startedAt,
            endedAt: segment.endedAt,
            sizeBytes: BigInt(metadata.size),
          });
        }
        await prisma.$transaction([
          ...(validSegments.length
            ? [prisma.businessCameraRecording.createMany({ data: validSegments, skipDuplicates: true })]
            : []),
          prisma.businessCamera.updateMany({
            where: { id: camera.id },
            data: { recordingManifestOffset: nextOffset },
          }),
        ]);
        camera.recordingManifestOffset = nextOffset;
        incompleteLine = trailingBytes;
      }
    } finally {
      await manifest.close();
    }
  }

  private cameraDirectory(businessId: number, cameraId: number): string {
    return path.join(path.resolve(config.cameras.recordingDirectory), String(businessId), String(cameraId));
  }

  async getRecordingPath(businessId: number, cameraId: number, relativePath: string): Promise<string> {
    const resolved = this.resolveRecordingPath(businessId, cameraId, relativePath);
    const resolveExistingPath = (target: string) => realpath(target).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    const [cameraRoot, filePath] = await Promise.all([
      resolveExistingPath(this.cameraDirectory(businessId, cameraId)),
      resolveExistingPath(resolved),
    ]);
    if (!cameraRoot || !filePath) throw new CameraServiceError('Recording file not found.', 404);
    if (!filePath.startsWith(`${cameraRoot}${path.sep}`)) {
      throw new Error('Recording file is outside the camera directory.');
    }
    const metadata = await stat(filePath);
    if (!metadata?.isFile()) throw new CameraServiceError('Recording file not found.', 404);
    return filePath;
  }

  async removeCameraFiles(businessId: number, cameraId: number): Promise<void> {
    const root = path.resolve(config.cameras.recordingDirectory);
    const cameraDirectory = this.cameraDirectory(businessId, cameraId);
    if (!cameraDirectory.startsWith(`${root}${path.sep}`)) {
      throw new Error('Camera recording directory is outside the configured recording root.');
    }
    await rm(cameraDirectory, { recursive: true, force: true });
  }

  private resolveRecordingPath(businessId: number, cameraId: number, relativePath: string): string {
    if (path.isAbsolute(relativePath) || relativePath.split(/[\\/]/).includes('..')) {
      throw new Error('Stored recording path is invalid.');
    }
    const root = this.cameraDirectory(businessId, cameraId);
    const resolved = path.resolve(root, relativePath);
    if (!resolved.startsWith(`${root}${path.sep}`)) throw new Error('Stored recording path is outside the camera directory.');
    return resolved;
  }

  private dateFolder(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private async ensureDailyFolders(businessId: number, cameraId: number): Promise<void> {
    const cameraDirectory = this.cameraDirectory(businessId, cameraId);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    await Promise.all([
      mkdir(path.join(cameraDirectory, this.dateFolder(today)), { recursive: true, mode: 0o700 }),
      mkdir(path.join(cameraDirectory, this.dateFolder(tomorrow)), { recursive: true, mode: 0o700 }),
    ]);
  }
}

export const cameraRecordingService = new CameraRecordingService();
