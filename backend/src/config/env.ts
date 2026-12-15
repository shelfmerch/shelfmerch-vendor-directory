import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config as loadEnv } from 'dotenv'
import { parseEnv } from './env-schema.js'
import { ensureDevelopmentSecrets } from './secrets.js'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const envPath = path.join(backendRoot, '.env')

loadEnv({ path: envPath })
ensureDevelopmentSecrets(envPath, process.env)

export const env = parseEnv(process.env)
