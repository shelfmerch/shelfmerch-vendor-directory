import mongoose from 'mongoose'
import { redactConnectionString } from './mongo-uri.js'

export class DatabaseConnectionError extends Error {
  constructor(message = 'MongoDB connection failed') {
    super(message)
    this.name = 'DatabaseConnectionError'
  }
}

export type DatabaseConnect = (uri: string) => Promise<unknown>

export const isDatabaseReady = (): boolean => mongoose.connection.readyState === 1

export const establishConnection = async (
  uri: string | undefined,
  connect: DatabaseConnect,
): Promise<void> => {
  if (!uri) {
    return
  }

  try {
    await connect(uri)
  } catch (error) {
    const detail = redactConnectionString(
      error instanceof Error ? error.message : 'Unknown database error',
    )
    throw new DatabaseConnectionError(`MongoDB connection failed: ${detail}`)
  }
}

export const disconnectDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState === 0) {
    return
  }

  await mongoose.disconnect()
}
