import nodemailer, { type Transporter } from 'nodemailer'
import { env } from '../../config/env.js'

export type OutboundMail = {
  to: string
  subject: string
  text: string
  html: string
  attachments?: { filename: string; path: string; cid: string; contentType: string }[]
}

export type MailDelivery = {
  delivered: boolean
  messageId?: string
}

type MailMode = 'live' | 'capture' | 'disabled'

let mode: MailMode = 'live'
let failuresRemaining = 0
const captured: OutboundMail[] = []
let liveTransport: Transporter | undefined

export const resetOutboundMail = (): void => {
  mode = 'live'
  failuresRemaining = 0
  captured.length = 0
  liveTransport = undefined
}

export const captureOutboundMail = (): void => {
  mode = 'capture'
  failuresRemaining = 0
  captured.length = 0
}

export const disableOutboundMail = (): void => {
  mode = 'disabled'
  failuresRemaining = 0
  captured.length = 0
}

export const failNextOutboundMail = (count = 1): void => {
  mode = 'capture'
  failuresRemaining = count
}

export const sentMail = (): OutboundMail[] => captured.map((message) => ({ ...message }))

export const mailIsConfigured = (): boolean => {
  if (mode === 'capture') {
    return true
  }

  if (mode === 'disabled') {
    return false
  }

  return Boolean((env.EMAIL_USER && env.EMAIL_PASSWORD) || env.EMAIL_HOST)
}

const fromAddress = (): string => {
  if (env.EMAIL_FROM) {
    return env.EMAIL_FROM
  }

  if (env.EMAIL_USER) {
    return `"ShelfMerch" <${env.EMAIL_USER}>`
  }

  return 'ShelfMerch <noreply@shelfmerch.local>'
}

const getLiveTransport = (): Transporter => {
  if (!liveTransport) {
    if (env.EMAIL_HOST) {
      liveTransport = nodemailer.createTransport({
        host: env.EMAIL_HOST,
        port: env.EMAIL_PORT ?? 587,
        secure: env.emailSecure,
        auth:
          env.EMAIL_USER && env.EMAIL_PASSWORD
            ? { user: env.EMAIL_USER, pass: env.EMAIL_PASSWORD }
            : undefined,
      })
    } else {
      const password = env.EMAIL_SERVICE === 'gmail' ? env.EMAIL_PASSWORD?.replace(/\s/g, '') : env.EMAIL_PASSWORD
      liveTransport = nodemailer.createTransport({
        service: env.EMAIL_SERVICE,
        auth: {
          user: env.EMAIL_USER,
          pass: password,
        },
      })
    }
  }

  return liveTransport
}

export const sendMail = async (message: OutboundMail): Promise<MailDelivery> => {
  if (mode === 'disabled') {
    return { delivered: false }
  }

  if (failuresRemaining > 0) {
    failuresRemaining -= 1
    return { delivered: false }
  }

  if (mode === 'capture') {
    captured.push(message)
    return { delivered: true, messageId: 'captured-message' }
  }

  if (process.env.NODE_TEST_CONTEXT || !mailIsConfigured()) {
    return { delivered: false }
  }

  try {
    const info = await getLiveTransport().sendMail({
      from: fromAddress(),
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      attachments: message.attachments,
    })

    if (!info.messageId) {
      return { delivered: false }
    }

    return { delivered: true, messageId: info.messageId }
  } catch {
    return { delivered: false }
  }
}
