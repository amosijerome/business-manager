jest.mock('@/config', () => ({
  config: { cameras: { credentialsEncryptionKey: Buffer.alloc(32, 7).toString('base64') } },
}));

import {
  assertPrivateCameraAddress,
  buildCameraStreamUrl,
  decryptCameraCredentials,
  encryptCameraCredentials,
} from './camera.security';

describe('camera security utilities', () => {
  it.each(['10.2.3.4', '172.16.0.1', '172.31.255.254', '192.168.10.8'])('allows private address %s', (address) => {
    expect(() => assertPrivateCameraAddress(address)).not.toThrow();
  });

  it.each(['8.8.8.8', '172.32.0.1', '192.169.1.1', '127.0.0.1', '169.254.169.254', 'camera.local'])(
    'rejects non-private or non-literal address %s',
    (address) => {
      expect(() => assertPrivateCameraAddress(address)).toThrow();
    }
  );

  it('encrypts credentials and escapes them only when building an RTSP stream URL', () => {
    const secret = encryptCameraCredentials({ username: 'operator', password: 'pass@word:1' });
    expect(secret).not.toContain('operator');
    expect(secret).not.toContain('pass@word:1');
    expect(decryptCameraCredentials(secret)).toEqual({ username: 'operator', password: 'pass@word:1' });
    expect(buildCameraStreamUrl('192.168.1.20', 554, '/live/main', {
      username: 'operator',
      password: 'pass@word:1',
    })).toBe('rtsp://operator:pass%40word%3A1@192.168.1.20:554/live/main');
  });
});
