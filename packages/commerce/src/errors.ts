export type CommerceErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'INSUFFICIENT_STOCK'
  | 'EXPIRED_RESERVATION'
  | 'INVALID_STATUS_TRANSITION';

export class CommerceError extends Error {
  constructor(
    public readonly code: CommerceErrorCode,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'CommerceError';
  }
}
