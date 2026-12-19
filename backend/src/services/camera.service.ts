import { Prisma } from '@prisma/client';
import prisma from '@/config/database';
import { recordAuditLog } from './audit.service';
import { CameraServiceError } from './camera.service-errors';
import { cameraRecordingService } from './camera-recording.service';
import { config } from '@/config';
import { assertPrivateCameraAddress, checkTcpPort, decryptCameraCredentials, encryptCameraCredentials } from './camera.security';

type CameraScope = { businessId: number; branchId?: number; userId: number };
type CameraPayload = {
  name?: string;
  ipAddress?: string;
  onvifPort?: number;
  rtspPort?: number;
  streamPath?: string;
  branchId?: number | null;
  credentials?: { username: string; password: string };
  clearCredentials?: boolean;
  status?: 'active' | 'inactive';
};

const cameraSelect = {
  id: true,
  businessId: true,
  branchId: true,
  name: true,
  ipAddress: true,
  onvifPort: true,
  rtspPort: true,
  streamPath: true,
  status: true,
  connectionStatus: true,
  lastCheckedAt: true,
  recordingEnabled: true,
  recordingStatus: true,
  lastRecordingError: true,
  createdAt: true,
  updatedAt: true,
  credentialCiphertext: true,
} satisfies Prisma.BusinessCameraSelect;

const publicCamera = <T extends { credentialCiphertext: string | null }>(camera: T) => {
  const { credentialCiphertext, ...safeCamera } = camera;
  return { ...safeCamera, credentialsConfigured: Boolean(credentialCiphertext) };
};

export class CameraService {
  async list(scope: CameraScope) {
    const cameras = await prisma.businessCamera.findMany({
      where: {
        businessId: scope.businessId,
        ...(scope.branchId !== undefined ? { branchId: scope.branchId } : {}),
      },
      orderBy: [{ branchId: 'asc' }, { name: 'asc' }],
      select: cameraSelect,
    });
    return cameras.map(publicCamera);
  }

  async create(scope: CameraScope, data: Required<Pick<CameraPayload, 'name' | 'ipAddress'>> & CameraPayload, ipAddress?: string, userAgent?: string) {
    assertPrivateCameraAddress(data.ipAddress);
    if (scope.branchId !== undefined && data.branchId !== undefined && data.branchId !== scope.branchId) {
      throw new CameraServiceError('Branch-scoped users can only register cameras for their own branch.', 403);
    }
    const branchId = scope.branchId ?? data.branchId ?? null;
    const encryptedCredentials = data.credentials ? encryptCameraCredentials(data.credentials) : null;

    return prisma.$transaction(async (transaction) => {
      if (branchId !== null) {
        const branch = await transaction.branch.findFirst({
          where: { id: branchId, businessId: scope.businessId },
          select: { id: true },
        });
        if (!branch) throw new CameraServiceError('Branch not found or does not belong to this business.', 400);
      }
      const count = await transaction.businessCamera.count({ where: { businessId: scope.businessId } });
      if (count >= config.cameras.maxCamerasPerBusiness) {
        throw new CameraServiceError('This business has reached the configured camera limit.', 409);
      }

      const camera = await transaction.businessCamera.create({
        data: {
          businessId: scope.businessId,
          branchId,
          createdBy: scope.userId,
          name: data.name,
          ipAddress: data.ipAddress,
          onvifPort: data.onvifPort ?? 80,
          rtspPort: data.rtspPort ?? 554,
          streamPath: data.streamPath ?? '/Streaming/Channels/101',
          credentialCiphertext: encryptedCredentials,
        },
        select: cameraSelect,
      });
      await recordAuditLog(transaction, {
        userId: scope.userId,
        businessId: scope.businessId,
        module: 'cameras',
        action: 'create',
        resourceType: 'camera',
        resourceId: camera.id,
        newValues: {
          name: camera.name,
          ipAddress: camera.ipAddress,
          branchId: camera.branchId,
          onvifPort: camera.onvifPort,
          rtspPort: camera.rtspPort,
        },
        ipAddress,
        userAgent,
      });
      return publicCamera(camera);
    });
  }

  async update(scope: CameraScope, cameraId: number, data: CameraPayload, ipAddress?: string, userAgent?: string) {
    const current = await this.findCamera(scope, cameraId);
    const nextIp = data.ipAddress ?? current.ipAddress;
    assertPrivateCameraAddress(nextIp);
    if (scope.branchId !== undefined && data.branchId !== undefined && data.branchId !== scope.branchId) {
      throw new CameraServiceError('Branch-scoped users can only manage cameras for their own branch.', 403);
    }
    const nextBranchId = scope.branchId ?? (data.branchId === undefined ? current.branchId : data.branchId);
    if (nextBranchId !== null) {
      const branch = await prisma.branch.findFirst({
        where: { id: nextBranchId, businessId: scope.businessId },
        select: { id: true },
      });
      if (!branch) throw new CameraServiceError('Branch not found or does not belong to this business.', 400);
    }

    const endpointChanged = Boolean(data.ipAddress || data.rtspPort || data.streamPath || data.credentials || data.clearCredentials);
    if (endpointChanged) await cameraRecordingService.stopCamera(cameraId);
    const credentialCiphertext = data.credentials
      ? encryptCameraCredentials(data.credentials)
      : data.clearCredentials ? null : undefined;

    const updated = await prisma.$transaction(async (transaction) => {
      const camera = await transaction.businessCamera.update({
        where: { id: cameraId },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.ipAddress !== undefined ? { ipAddress: data.ipAddress } : {}),
          ...(data.onvifPort !== undefined ? { onvifPort: data.onvifPort } : {}),
          ...(data.rtspPort !== undefined ? { rtspPort: data.rtspPort } : {}),
          ...(data.streamPath !== undefined ? { streamPath: data.streamPath } : {}),
          ...(data.branchId !== undefined && scope.branchId === undefined ? { branchId: data.branchId } : {}),
          ...(credentialCiphertext !== undefined ? { credentialCiphertext } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(endpointChanged ? { connectionStatus: 'unknown', lastCheckedAt: null } : {}),
        },
        select: cameraSelect,
      });
      await recordAuditLog(transaction, {
        userId: scope.userId,
        businessId: scope.businessId,
        module: 'cameras',
        action: 'update',
        resourceType: 'camera',
        resourceId: cameraId,
        oldValues: {
          name: current.name,
          ipAddress: current.ipAddress,
          branchId: current.branchId,
          status: current.status,
        },
        newValues: {
          name: camera.name,
          ipAddress: camera.ipAddress,
          branchId: camera.branchId,
          status: camera.status,
          credentialsChanged: data.credentials !== undefined || data.clearCredentials === true,
        },
        ipAddress,
        userAgent,
      });
      return camera;
    });
    if ((endpointChanged || data.status !== undefined) && updated.recordingEnabled) {
      await cameraRecordingService.sync();
    }
    return publicCamera(updated);
  }

  async remove(scope: CameraScope, cameraId: number, ipAddress?: string, userAgent?: string): Promise<void> {
    const current = await this.findCamera(scope, cameraId);
    await cameraRecordingService.stopCamera(cameraId);
    await prisma.$transaction(async (transaction) => {
      await transaction.businessCamera.delete({ where: { id: cameraId } });
      await recordAuditLog(transaction, {
        userId: scope.userId,
        businessId: scope.businessId,
        module: 'cameras',
        action: 'delete',
        resourceType: 'camera',
        resourceId: cameraId,
        oldValues: { name: current.name, ipAddress: current.ipAddress, branchId: current.branchId },
        ipAddress,
        userAgent,
      });
    });
    await cameraRecordingService.removeCameraFiles(scope.businessId, cameraId);
  }

  async checkHealth(scope: CameraScope, cameraId: number, ipAddress?: string, userAgent?: string) {
    const camera = await this.findCamera(scope, cameraId);
    assertPrivateCameraAddress(camera.ipAddress);
    const [onvifReachable, rtspReachable] = await Promise.all([
      checkTcpPort(camera.ipAddress, camera.onvifPort),
      checkTcpPort(camera.ipAddress, camera.rtspPort),
    ]);
    const checkedAt = new Date();
    const connectionStatus = onvifReachable || rtspReachable ? 'online' : 'offline';
    const updated = await prisma.$transaction(async (transaction) => {
      const result = await transaction.businessCamera.update({
        where: { id: cameraId },
        data: { connectionStatus, lastCheckedAt: checkedAt },
        select: cameraSelect,
      });
      await recordAuditLog(transaction, {
        userId: scope.userId,
        businessId: scope.businessId,
        module: 'cameras',
        action: 'health_check',
        resourceType: 'camera',
        resourceId: cameraId,
        newValues: { onvifReachable, rtspReachable, connectionStatus },
        ipAddress,
        userAgent,
      });
      return result;
    });
    return {
      camera: publicCamera(updated),
      onvifReachable,
      rtspReachable,
      checkedAt: checkedAt.toISOString(),
    };
  }

  async setRecording(scope: CameraScope, cameraId: number, enabled: boolean, ipAddress?: string, userAgent?: string) {
    const camera = await this.findCamera(scope, cameraId);
    if (enabled) {
      if (camera.status !== 'active') throw new CameraServiceError('Activate this camera before enabling recording.', 409);
      assertPrivateCameraAddress(camera.ipAddress);
      if (camera.credentialCiphertext) decryptCameraCredentials(camera.credentialCiphertext);
      if (!await checkTcpPort(camera.ipAddress, camera.rtspPort)) {
        throw new CameraServiceError('The camera RTSP port is not reachable from the BMOS server.', 409);
      }
      const [businessCount, systemCount] = await Promise.all([
        prisma.businessCamera.count({
          where: { businessId: scope.businessId, recordingEnabled: true, id: { not: cameraId } },
        }),
        prisma.businessCamera.count({ where: { recordingEnabled: true, id: { not: cameraId } } }),
      ]);
      if (businessCount >= config.cameras.maxCamerasPerBusiness) {
        throw new CameraServiceError('This business has reached its configured recording limit.', 409);
      }
      if (systemCount >= config.cameras.maxConcurrentRecordings) {
        throw new CameraServiceError('This business has reached the configured concurrent recording limit.', 409);
      }
    }

    const updated = await prisma.$transaction(async (transaction) => {
      const result = await transaction.businessCamera.update({
        where: { id: cameraId },
        data: {
          recordingEnabled: enabled,
          recordingStatus: enabled ? 'starting' : 'stopped',
          lastRecordingError: null,
        },
        select: cameraSelect,
      });
      await recordAuditLog(transaction, {
        userId: scope.userId,
        businessId: scope.businessId,
        module: 'cameras',
        action: enabled ? 'recording_enabled' : 'recording_disabled',
        resourceType: 'camera',
        resourceId: cameraId,
        oldValues: { recordingEnabled: camera.recordingEnabled },
        newValues: { recordingEnabled: enabled },
        ipAddress,
        userAgent,
      });
      return result;
    });

    if (enabled) await cameraRecordingService.sync();
    else await cameraRecordingService.stopCamera(cameraId);
    return publicCamera(updated);
  }

  async listRecordings(scope: CameraScope, cameraId: number) {
    await this.findCamera(scope, cameraId);
    const recordings = await prisma.businessCameraRecording.findMany({
      where: {
        cameraId,
        camera: {
          businessId: scope.businessId,
          ...(scope.branchId !== undefined ? { branchId: scope.branchId } : {}),
        },
      },
      orderBy: { startedAt: 'desc' },
      take: 100,
      select: { id: true, startedAt: true, endedAt: true, sizeBytes: true },
    });
    return recordings.map((recording) => ({ ...recording, sizeBytes: Number(recording.sizeBytes) }));
  }

  async getRecording(scope: CameraScope, cameraId: number, recordingId: number) {
    const recording = await prisma.businessCameraRecording.findFirst({
      where: {
        id: recordingId,
        cameraId,
        camera: {
          businessId: scope.businessId,
          ...(scope.branchId !== undefined ? { branchId: scope.branchId } : {}),
        },
      },
      select: { relativePath: true, camera: { select: { businessId: true } } },
    });
    if (!recording) throw new CameraServiceError('Recording not found.', 404);
    return cameraRecordingService.getRecordingPath(recording.camera.businessId, cameraId, recording.relativePath);
  }

  private async findCamera(scope: CameraScope, cameraId: number) {
    const camera = await prisma.businessCamera.findFirst({
      where: {
        id: cameraId,
        businessId: scope.businessId,
        ...(scope.branchId !== undefined ? { branchId: scope.branchId } : {}),
      },
      select: cameraSelect,
    });
    if (!camera) throw new CameraServiceError('Camera not found.', 404);
    return camera;
  }
}

export const cameraService = new CameraService();
