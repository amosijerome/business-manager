import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import net from 'node:net';
import { config } from '@/config';
import { CameraServiceError } from './camera.service-errors';

export interface CameraCredentials {
  username: string;
  password: string;
}

export function assertPrivateCameraAddress(address: string): void {
  if (net.isIP(address) !== 4) {
    throw new CameraServiceError('Camera address must be a private IPv4 address reachable on the authorized business LAN.', 400);
  }
  const octets = address.split('.').map(Number);
  const isPrivate =
    octets[0] === 10 ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168);
  if (!isPrivate) {
    throw new CameraServiceError('Only RFC1918 private IPv4 camera addresses are allowed.', 400);
  }
}

const getEncryptionKey = (): Buffer => {
  const encoded = config.cameras.credentialsEncryptionKey;
  if (!encoded) {
    throw new CameraServiceError('Camera credentials are disabled until CAMERA_CREDENTIALS_ENCRYPTION_KEY is configured.', 503);
  }
  const key = Buffer.from(encoded, 'base64');
  if (key.length !== 32) {
    throw new CameraServiceError('CAMERA_CREDENTIALS_ENCRYPTION_KEY must be a base64-encoded 32-byte key.', 503);
  }
  return key;
};

export function encryptCameraCredentials(credentials: CameraCredentials): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(credentials), 'utf8'),
    cipher.final(),
  ]);
  return [
    'v1',
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
}

export function decryptCameraCredentials(ciphertext: string | null): CameraCredentials | null {
  if (!ciphertext) return null;
  const [version, encodedIv, encodedTag, encodedData, extra] = ciphertext.split(':');
  if (version !== 'v1' || !encodedIv || !encodedTag || !encodedData || extra !== undefined) {
    throw new CameraServiceError('Stored camera credentials are invalid or use an unsupported encryption version.', 500);
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(encodedIv, 'base64'));
    decipher.setAuthTag(Buffer.from(encodedTag, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(encodedData, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    const credentials = JSON.parse(plaintext) as CameraCredentials;
    if (typeof credentials.username !== 'string' || typeof credentials.password !== 'string') {
      throw new Error('Invalid credential payload');
    }
    return credentials;
  } catch (error) {
    if (error instanceof CameraServiceError) throw error;
    throw new CameraServiceError('Camera credentials could not be decrypted. Check the configured encryption key.', 503);
  }
}

export function checkTcpPort(address: string, port: number, timeoutMs = 2500): Promise<boolean> {
  assertPrivateCameraAddress(address);
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: address, port });
    const finish = (reachable: boolean) => {
      socket.destroy();
      resolve(reachable);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

export function buildCameraStreamUrl(
  address: string,
  port: number,
  streamPath: string,
  credentials: CameraCredentials | null
): string {
  assertPrivateCameraAddress(address);
  const auth = credentials
    ? `${encodeURIComponent(credentials.username)}:${encodeURIComponent(credentials.password)}@`
    : '';
  return `rtsp://${auth}${address}:${port}${streamPath}`;
}
