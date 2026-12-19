export class CameraServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'CameraServiceError';
    this.statusCode = statusCode;
  }
}
