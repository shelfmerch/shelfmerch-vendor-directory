import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import { env } from '../config/env.js'
import { AppError } from '../utils/AppError.js'
import { redactSensitive } from '../utils/redact.js'

type ErrorResponse = {
  success: false
  message: string
  details?: { path: string; message: string }[]
  stack?: string
}

const isInvalidJson = (error: unknown): error is SyntaxError =>
  error instanceof SyntaxError && 'body' in error && 'status' in error

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (res.headersSent) {
    return
  }

  if (error instanceof ZodError) {
    const body: ErrorResponse = {
      success: false,
      message: 'Validation failed',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.') || 'value',
        message: issue.message,
      })),
    }

    res.status(400).json(body)
    return
  }

  if (error instanceof AppError) {
    const body: ErrorResponse = {
      success: false,
      message: error.message,
    }

    if (env.NODE_ENV === 'development' && error.stack) {
      body.stack = redactSensitive(error.stack)
    }

    res.status(error.statusCode).json(body)
    return
  }

  if (isInvalidJson(error)) {
    res.status(400).json({
      success: false,
      message: 'Invalid JSON body',
    } satisfies ErrorResponse)
    return
  }

  const logged = error instanceof Error ? `${error.name}: ${error.message}` : 'Unexpected error'
  console.error(redactSensitive(logged))

  const body: ErrorResponse = {
    success: false,
    message: 'Internal server error',
  }

  if (env.NODE_ENV === 'development' && error instanceof Error && error.stack) {
    body.stack = redactSensitive(error.stack)
  }

  res.status(500).json(body)
}
