import { createInterface } from 'node:readline'
import mongoose from 'mongoose'
import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { developmentDatabaseName } from '../config/mongo-uri.js'
import { ZodError } from 'zod'
import { AppError } from '../utils/AppError.js'
import { provisionInitialAdmin } from '../modules/users/provision-admin.js'

type AdminInput = {
  name: string
  email: string
  password: string
}

const ask = (question: string, hidden = false): Promise<string> =>
  new Promise((resolve, reject) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })

    const onData = (chunk: Buffer | string) => {
      if (!hidden) {
        return
      }

      const text = String(chunk)

      if (text === '\n' || text === '\r' || text === '\u0004') {
        return
      }

      process.stdout.clearLine(0)
      process.stdout.cursorTo(0)
      process.stdout.write(`${question}${'*'.repeat(rl.line.length)}`)
    }

    if (hidden) {
      process.stdin.on('data', onData)
    }

    rl.question(question, (answer) => {
      process.stdin.removeListener('data', onData)
      rl.close()
      resolve(answer.trim())
    })

    rl.on('error', reject)
  })

const readAdminInput = async (): Promise<AdminInput | null> => {
  const name = process.env.ADMIN_NAME?.trim()
  const email = process.env.ADMIN_EMAIL?.trim()
  const password = process.env.ADMIN_PASSWORD

  if (name && email && password) {
    return { name, email, password }
  }

  if (!process.stdin.isTTY) {
    console.error(
      'Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD to create an administrator without a prompt.',
    )
    return null
  }

  return {
    name: name || (await ask('Administrator name: ')),
    email: email || (await ask('Administrator email: ')),
    password: password || (await ask('Administrator password: ', true)),
  }
}

try {
  const input = await readAdminInput()

  if (!input) {
    process.exitCode = 1
  } else {
    await connectDatabase()

    if (mongoose.connection.name !== developmentDatabaseName) {
      console.error('Refusing to create an administrator outside shelfmerch_vendors_dev.')
      process.exitCode = 1
    } else {
      await provisionInitialAdmin(input, mongoose.connection.name)
      console.log('Administrator account is ready.')
    }
  }
} catch (error) {
  if (error instanceof ZodError) {
    console.error('Administrator details are invalid.')

    for (const issue of error.issues) {
      console.error(`${issue.path.join('.') || 'value'}: ${issue.message}`)
    }
  } else if (error instanceof AppError) {
    console.error(error.message)
  } else {
    const message = error instanceof Error ? error.message : 'Administrator setup failed'
    console.error(message)
  }

  process.exitCode = 1
} finally {
  await disconnectDatabase()
}
