import mongoose from 'mongoose'
import { establishConnection, isDatabaseReady } from './database-connection.js'
import { env } from './env.js'

const connectWithMongoose = async (uri: string): Promise<void> => {
  await mongoose.connect(uri, {
    autoIndex: true,
    serverSelectionTimeoutMS: 5000,
  })
}

export const connectDatabase = async (): Promise<void> => {
  if (!env.MONGODB_URI) {
    console.log('MongoDB is not configured')
    return
  }

  const alreadyConnected = isDatabaseReady()
  await establishConnection(env.MONGODB_URI, connectWithMongoose)

  if (!alreadyConnected && isDatabaseReady()) {
    console.log(`MongoDB connected to database "${mongoose.connection.name}"`)
  }
}

export { disconnectDatabase } from './database-connection.js'
export { isDatabaseReady } from './database-connection.js'
