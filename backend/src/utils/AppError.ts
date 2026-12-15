export class AppError extends Error {
  readonly statusCode: number
  readonly isOperational = true

  constructor(message: string, statusCode: number) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
  }
}
