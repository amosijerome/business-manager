import api from './api';
import type { ApiResponse } from '../types';

export interface BusinessCamera {
  id: number;
  branchId: number | null;
  name: string;
  ipAddress: string;
  onvifPort: number;
  rtspPort: number;
  streamPath: string;
  status: 'active' | 'inactive';
  connectionStatus: 'unknown' | 'online' | 'offline';
  lastCheckedAt: string | null;
  recordingEnabled: boolean;
  recordingStatus: 'stopped' | 'starting' | 'recording' | 'paused' | 'error';
  lastRecordingError: string | null;
  credentialsConfigured: boolean;
}

export interface CameraRecording {
  id: number;
  startedAt: string;
  endedAt: string;
  sizeBytes: number;
}

export interface CameraInput {
  name: string;
  ipAddress: string;
  onvifPort: number;
  rtspPort: number;
  streamPath: string;
  credentials?: { username: string; password: string };
}

const cameraService = {
  async list(): Promise<BusinessCamera[]> {
    const response = await api.get<ApiResponse<BusinessCamera[]>>('/cameras');
    return response.data.data;
  },

  async create(input: CameraInput): Promise<BusinessCamera> {
    const response = await api.post<ApiResponse<BusinessCamera>>('/cameras', input);
    return response.data.data;
  },

  async update(id: number, input: { status?: 'active' | 'inactive' }): Promise<BusinessCamera> {
    const response = await api.put<ApiResponse<BusinessCamera>>(`/cameras/${id}`, input);
    return response.data.data;
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/cameras/${id}`);
  },

  async checkHealth(id: number): Promise<{
    camera: BusinessCamera;
    onvifReachable: boolean;
    rtspReachable: boolean;
    checkedAt: string;
  }> {
    const response = await api.post<ApiResponse<{
      camera: BusinessCamera;
      onvifReachable: boolean;
      rtspReachable: boolean;
      checkedAt: string;
    }>>(`/cameras/${id}/health-check`);
    return response.data.data;
  },

  async setRecording(id: number, enabled: boolean): Promise<BusinessCamera> {
    const response = await api.put<ApiResponse<BusinessCamera>>(`/cameras/${id}/recording`, { enabled });
    return response.data.data;
  },

  async listRecordings(id: number): Promise<CameraRecording[]> {
    const response = await api.get<ApiResponse<CameraRecording[]>>(`/cameras/${id}/recordings`);
    return response.data.data;
  },

  async getRecording(id: number, recordingId: number): Promise<Blob> {
    const response = await api.get<Blob>(`/cameras/${id}/recordings/${recordingId}/video`, {
      responseType: 'blob',
    });
    return response.data;
  },
};

export default cameraService;
