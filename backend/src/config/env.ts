import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config as loadEnv } from 'dotenv'
import { parseEnv } from './env-schema.js'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

loadEnv({ path: path.join(backendRoot, '.env') })

export const env = parseEnv(process.env)
