import nodemailer, { Transporter } from 'nodemailer'
import { config } from '@/config'

export class EmailDeliveryNotConfiguredError extends Error {
  constructor() {
    super('Email delivery is not configured')
    this.name = 'EmailDeliveryNotConfiguredError'
  }
}

let transporter: Transporter | undefined

export const isEmailDeliveryConfigured = (): boolean => {
  const { host, port, user, pass, from } = config.email
  const hasAuthentication = Boolean(user || pass)
  return Boolean(host && port && from && (!hasAuthentication || (user && pass)))
}

const getTransporter = (): Transporter => {
  const { host, port, user, pass } = config.email

  if (!isEmailDeliveryConfigured() || !host || !port) {
    throw new EmailDeliveryNotConfiguredError()
  }

  if (!transporter) {
    const auth = user && pass ? { user, pass } : undefined
    transporter = nodemailer.createTransport({
      host,
      port,
      secure: config.email.secure,
      ...(auth ? { auth } : {}),
    })
  }

  return transporter
}

export const sendPasswordResetEmail = async (email: string, token: string): Promise<void> => {
  const from = config.email.from
  if (!from) {
    throw new EmailDeliveryNotConfiguredError()
  }

  const resetUrl = new URL('/reset-password', config.app.url)
  resetUrl.hash = new URLSearchParams({ token }).toString()

  await getTransporter().sendMail({
    from,
    to: email,
    subject: `Reset your ${config.app.name} password`,
    text: [
      `We received a request to reset your ${config.app.name} password.`,
      `Use this link within one hour: ${resetUrl.toString()}`,
      'If you did not request this, you can ignore this email.',
    ].join('\n\n'),
  })
}

export const sendBusinessAssistantReport = async (
  email: string,
  report: string
): Promise<void> => {
  const from = config.email.from
  if (!from) throw new EmailDeliveryNotConfiguredError()

  await getTransporter().sendMail({
    from,
    to: email,
    subject: `${config.app.name} automated business report`,
    text: report,
  })
}
