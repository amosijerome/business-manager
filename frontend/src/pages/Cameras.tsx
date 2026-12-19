import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, Camera, CheckCircle2, HelpCircle, CircleOff, HardDrive, Play, Plus, RefreshCw, Square, Trash2 } from 'lucide-react';
import cameraService from '../services/camera.service';
import type { BusinessCamera, CameraRecording } from '../services/camera.service';
import { useAuthStore } from '../store/authStore';

const initialForm = {
  name: '',
  ipAddress: '',
  onvifPort: 80,
  rtspPort: 554,
  streamPath: '/Streaming/Channels/101',
  username: '',
  password: '',
};

const errorMessage = (error: unknown) => {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { message?: string } } }).response;
    if (response?.data?.message) return response.data.message;
  }
  return error instanceof Error ? error.message : 'Camera operation failed.';
};

const formatBytes = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unknown size';
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
};

export function Cameras() {
  const { user } = useAuthStore();
  const canManage = Boolean(user?.permissions?.includes('cameras.manage'));
  const [cameras, setCameras] = useState<BusinessCamera[]>([]);
  const [recordings, setRecordings] = useState<CameraRecording[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<BusinessCamera | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    setError('');
    try {
      const currentCameras = await cameraService.list();
      setCameras(currentCameras);
      return currentCameras;
    } catch (requestError) {
      setError(errorMessage(requestError));
      return undefined;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    if (Boolean(form.username) !== Boolean(form.password)) {
      setError('Enter both camera credentials or leave both blank.');
      setSaving(false);
      return;
    }
    try {
      await cameraService.create({
        name: form.name.trim(),
        ipAddress: form.ipAddress.trim(),
        onvifPort: Number(form.onvifPort),
        rtspPort: Number(form.rtspPort),
        streamPath: form.streamPath.trim(),
        ...(form.username && form.password
          ? { credentials: { username: form.username, password: form.password } }
          : {}),
      });
      setForm(initialForm);
      setNotice('Camera registered. Run a connectivity check before enabling recording.');
      await refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const updateCamera = async (camera: BusinessCamera, operation: () => Promise<unknown>, message: string) => {
    setError('');
    setNotice('');
    try {
      await operation();
      setNotice(message);
      const currentCameras = await refresh();
      if (selectedCamera?.id === camera.id) {
        const latestCamera = currentCameras?.find(({ id }) => id === camera.id);
        if (latestCamera) setSelectedCamera(latestCamera);
      }
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const openRecordings = async (camera: BusinessCamera) => {
    setSelectedCamera(camera);
    setRecordings([]);
    setError('');
    setVideoUrl('');
    try {
      setRecordings(await cameraService.listRecordings(camera.id));
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const checkCamera = async (camera: BusinessCamera) => {
    setError('');
    setNotice('');
    try {
      const result = await cameraService.checkHealth(camera.id);
      setNotice(`ONVIF port: ${result.onvifReachable ? 'reachable' : 'unreachable'}; RTSP port: ${result.rtspReachable ? 'reachable' : 'unreachable'}. Port reachability does not verify video authentication.`);
      await refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const playRecording = async (recording: CameraRecording) => {
    if (!selectedCamera) return;
    setError('');
    try {
      const blob = await cameraService.getRecording(selectedCamera.id, recording.id);
      setVideoUrl(URL.createObjectURL(blob));
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">CCTV Cameras</h1>
        <p className="mt-1 text-sm text-gray-600">Manage authorized cameras connected to your business network.</p>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <p>Only register cameras you are authorized to manage. Camera addresses must be private IPv4 addresses reachable by the BMOS server. Recordings are stored on the server’s local recording volume.</p>
      </div>

      {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</div>}

      {canManage && (
        <form onSubmit={submit} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Plus className="h-5 w-5 text-indigo-600" />
            <h2 className="font-semibold text-gray-900">Register a camera</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium text-gray-700">Camera name
              <input required minLength={2} maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">Private IPv4 address
              <input required value={form.ipAddress} onChange={(event) => setForm({ ...form, ipAddress: event.target.value })} placeholder="192.168.1.50" className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">RTSP stream path
              <input required value={form.streamPath} onChange={(event) => setForm({ ...form, streamPath: event.target.value })} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">ONVIF port
              <input type="number" min={1} max={65535} value={form.onvifPort} onChange={(event) => setForm({ ...form, onvifPort: Number(event.target.value) })} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">RTSP port
              <input type="number" min={1} max={65535} value={form.rtspPort} onChange={(event) => setForm({ ...form, rtspPort: Number(event.target.value) })} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">Camera username (optional)
              <input autoComplete="off" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">Camera password (optional)
              <input type="password" autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
          </div>
          <p className="mt-3 text-xs text-gray-500">If the camera requires authentication, provide both credentials. They are encrypted at rest and are never returned by the API.</p>
          <button disabled={saving} className="mt-4 inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
            <Plus className="h-4 w-4" /> {saving ? 'Registering…' : 'Register camera'}
          </button>
        </form>
      )}

      <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 p-4">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-gray-500" />
            <h2 className="font-semibold text-gray-900">Registered cameras</h2>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{cameras.length}</span>
          </div>
          <button onClick={() => { setLoading(true); void refresh(); }} className="rounded-md p-2 text-gray-500 hover:bg-gray-100" aria-label="Refresh cameras"><RefreshCw className="h-4 w-4" /></button>
        </div>
        {loading ? <p className="p-6 text-sm text-gray-500">Loading cameras…</p> : cameras.length === 0 ? (
          <p className="p-6 text-sm text-gray-500">No cameras have been registered for this business.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {cameras.map((camera) => (
              <div key={camera.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{camera.name}</p>
                  <p className="text-sm text-gray-500">{camera.ipAddress}:{camera.rtspPort}{camera.streamPath}</p>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-1 text-gray-700">
                      {camera.connectionStatus === 'online' ? <CheckCircle2 className="h-3.5 w-3.5 text-green-600" /> : camera.connectionStatus === 'offline' ? <CircleOff className="h-3.5 w-3.5 text-red-600" /> : <HelpCircle className="h-3.5 w-3.5" />}
                      {camera.connectionStatus}
                    </span>
                    <span className="rounded-full bg-gray-100 px-2 py-1 text-gray-700">Recording: {camera.recordingStatus}</span>
                    <span className="rounded-full bg-gray-100 px-2 py-1 text-gray-700">{camera.credentialsConfigured ? 'Credentials configured' : 'No credentials'}</span>
                  </div>
                  {camera.lastRecordingError && <p className="mt-2 text-xs text-red-600">{camera.lastRecordingError}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {canManage && <button onClick={() => void checkCamera(camera)} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">Check connection</button>}
                  {canManage && <button onClick={() => void updateCamera(camera, () => cameraService.setRecording(camera.id, !camera.recordingEnabled), camera.recordingEnabled ? 'Recording stopped.' : 'Recording enabled.')} className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
                    {camera.recordingEnabled ? <><Square className="h-3.5 w-3.5" /> Stop recording</> : <><Play className="h-3.5 w-3.5" /> Start recording</>}
                  </button>}
                  <button onClick={() => void openRecordings(camera)} className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"><HardDrive className="h-3.5 w-3.5" /> Recordings</button>
                  {canManage && <button onClick={() => {
                    if (window.confirm(`Remove "${camera.name}" and delete its local recordings?`)) {
                      void updateCamera(camera, () => cameraService.remove(camera.id), 'Camera and its local recordings removed.');
                    }
                  }} className="rounded-md p-2 text-red-600 hover:bg-red-50" aria-label={`Remove ${camera.name}`}><Trash2 className="h-4 w-4" /></button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {selectedCamera && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Recordings — {selectedCamera.name}</h2>
            <button onClick={() => { setSelectedCamera(null); setRecordings([]); setVideoUrl(''); }} className="text-sm text-gray-500 hover:text-gray-900">Close</button>
          </div>
          {recordings.length === 0 ? <p className="mt-4 text-sm text-gray-500">No indexed recordings are available for this camera.</p> : (
            <ul className="mt-4 divide-y divide-gray-100">
              {recordings.map((recording) => (
                <li key={recording.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span>{new Date(recording.startedAt).toLocaleString()} · {formatBytes(recording.sizeBytes)}</span>
                  <button onClick={() => void playRecording(recording)} className="rounded-md bg-indigo-600 px-3 py-1.5 text-white hover:bg-indigo-700">Play</button>
                </li>
              ))}
            </ul>
          )}
          {videoUrl && <video key={videoUrl} src={videoUrl} controls className="mt-4 max-h-[560px] w-full rounded-lg bg-black" />}
        </section>
      )}
    </div>
  );
}
