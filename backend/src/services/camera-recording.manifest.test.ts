import path from 'node:path';
import { parseRecordingManifestLine } from './camera-recording.manifest';

describe('camera recording manifest parser', () => {
  const root = path.resolve('test-recordings');

  it('parses FFmpeg segment CSV entries with quoted paths and three fields', () => {
    const file = path.join(root, '1', '2', '2026-11-11', '13-10-00.mp4');
    const result = parseRecordingManifestLine(`"${file}",0.000000,300.000000`, root);

    expect(result?.absolutePath).toBe(file);
    expect(result?.startedAt.toISOString()).toBe('2026-11-11T13:10:00.000Z');
    expect(result?.endedAt.toISOString()).toBe('2026-11-11T13:15:00.000Z');
  });

  it('rejects malformed, zero-duration, and out-of-root entries', () => {
    expect(parseRecordingManifestLine('malformed,0', root)).toBeNull();
    expect(parseRecordingManifestLine(`${path.join(root, '2026-11-11', '13-10-00.mp4')},2,2`, root)).toBeNull();
    expect(parseRecordingManifestLine('C:\\outside\\2026-11-11\\13-10-00.mp4,0,300', root)).toBeNull();
  });
});
