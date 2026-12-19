import express from 'express'
import { createServer, request as httpRequest, type Server } from 'node:http'
import { loginAttemptLimiter } from './rateLimiter'

interface ResponseResult {
  status: number;
  body: { message: string };
}

function postLogin(port: number, result: 'invalid' | 'valid' = 'invalid'): Promise<ResponseResult> {
  return new Promise((resolve, reject) => {
    const request = httpRequest({
      hostname: '127.0.0.1',
      port,
      method: 'POST',
      path: '/login',
      headers: { 'x-test-login-result': result },
    }, response => {
      const chunks: Buffer[] = [];
      response.on('data', chunk => chunks.push(Buffer.from(chunk)));
      response.on('end', () => {
        try {
          resolve({
            status: response.statusCode ?? 0,
            body: JSON.parse(Buffer.concat(chunks).toString()) as { message: string },
          });
        } catch (error) {
          reject(error);
        }
      });
    });
    request.on('error', reject);
    request.end();
  });
}

describe('loginAttemptLimiter', () => {
  let server: Server;
  let port: number;

  beforeAll(async () => {
    const app = express();
    app.post('/login', loginAttemptLimiter, (request, response) => {
      const failed = request.header('x-test-login-result') !== 'valid';
      response.status(failed ? 401 : 200).json({ message: failed ? 'Invalid email or password' : 'Login successful' });
    });

    server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port');
    port = address.port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  });

  it('blocks after seven failed logins but does not count successful logins', async () => {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      expect((await postLogin(port)).status).toBe(401);
    }

    expect((await postLogin(port, 'valid')).status).toBe(200);
    expect((await postLogin(port)).status).toBe(401);

    const blocked = await postLogin(port);
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe('Too many login attempts, please try again after 15 minutes');
  });
});
