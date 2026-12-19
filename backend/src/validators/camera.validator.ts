import { z } from 'zod';

const cameraStreamPath = z.string()
  .trim()
  .min(1)
  .max(255)
  .refine((value) => value.startsWith('/'), 'Stream path must start with a slash')
  .refine((value) => !value.includes('..') && !/[?#\s\\\r\n]/.test(value), 'Stream path must not contain traversal, query strings, or whitespace');

const cameraCredentials = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(255),
}).optional();

const cameraConnectionFields = {
  ipAddress: z.string().trim().min(1).max(45),
  onvifPort: z.number().int().min(1).max(65535).default(80),
  rtspPort: z.number().int().min(1).max(65535).default(554),
  streamPath: cameraStreamPath.default('/Streaming/Channels/101'),
};

export const createCameraSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    ...cameraConnectionFields,
    branchId: z.number().int().positive().nullable().optional(),
    credentials: cameraCredentials,
  }),
});

export const updateCameraSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    ipAddress: z.string().trim().min(1).max(45).optional(),
    onvifPort: z.number().int().min(1).max(65535).optional(),
    rtspPort: z.number().int().min(1).max(65535).optional(),
    streamPath: cameraStreamPath.optional(),
    branchId: z.number().int().positive().nullable().optional(),
    credentials: cameraCredentials,
    clearCredentials: z.boolean().optional(),
    status: z.enum(['active', 'inactive']).optional(),
  }).refine((body) => !(body.credentials && body.clearCredentials), {
    message: 'Provide new credentials or clear existing credentials, not both',
  }),
});

export const cameraIdSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
});

export const setCameraRecordingSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z.object({ enabled: z.boolean() }),
});

export const cameraRecordingFileSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/),
    recordingId: z.string().regex(/^\d+$/),
  }),
});
