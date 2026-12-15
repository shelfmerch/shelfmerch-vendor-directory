import { env } from '../../config/env.js'

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

const layout = (heading: string, body: string): string => `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f5f5f5;color:#181818;font-family:Inter,Segoe UI,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e9e9e9;border-radius:16px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;color:#737373;">ShelfMerch</p>
                <h1 style="margin:12px 0 0;font-size:24px;line-height:1.3;">${heading}</h1>
                ${body}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

const button = (href: string, label: string): string =>
  `<p style="margin:28px 0;"><a href="${escapeHtml(href)}" style="display:inline-block;background:#181818;color:#ffffff;text-decoration:none;border-radius:10px;padding:12px 18px;font-weight:600;">${escapeHtml(label)}</a></p>`

export const buildInvitationEmail = (input: {
  name: string
  email: string
  link: string
  expiresAt: Date
}): { subject: string; text: string; html: string } => {
  const subject = "You're invited to join ShelfMerch Vendor Directory"
  const expiry = input.expiresAt.toUTCString()
  const text = [
    `Hi ${input.name},`,
    '',
    'You have been invited to access the ShelfMerch Vendor Directory.',
    '',
    'Create your password to securely access our shared vendor information, catalogs, price lists and supplier contact details.',
    '',
    `Accept Invitation: ${input.link}`,
    '',
    `This invitation expires on ${expiry}.`,
    `It was sent to ${input.email} and is intended only for that person.`,
    'Contact your administrator if you were not expecting this invitation.',
  ].join('\n')
  const html = layout(
    'Vendor Directory',
    `<p style="margin:20px 0 0;font-size:16px;line-height:1.6;">Hi ${escapeHtml(input.name)},</p>
     <p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#181818;">You have been invited to access the ShelfMerch Vendor Directory.</p>
     <p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#737373;">Create your password to securely access our shared vendor information, catalogs, price lists and supplier contact details.</p>
     ${button(input.link, 'Accept Invitation')}
     <p style="margin:0;font-size:13px;line-height:1.6;color:#737373;">This invitation expires on ${escapeHtml(expiry)}.</p>
     <p style="margin:12px 0 0;font-size:13px;line-height:1.6;color:#737373;">This invitation was sent to ${escapeHtml(input.email)} and is intended only for that person. Contact your administrator if you were not expecting it.</p>`,
  )

  return { subject, text, html }
}

export const buildPasswordResetEmail = (input: {
  link: string
  minutes: number
}): { subject: string; text: string; html: string } => {
  const subject = 'Reset your ShelfMerch Vendor Directory password'
  const text = [
    'A password reset was requested for your ShelfMerch Vendor Directory account.',
    '',
    `Reset password: ${input.link}`,
    '',
    `This link expires in ${input.minutes} minutes and can be used once.`,
    'If you did not request this, you can ignore this email.',
  ].join('\n')
  const html = layout(
    'Reset your password',
    `<p style="margin:20px 0 0;font-size:15px;line-height:1.6;">A password reset was requested for your ShelfMerch Vendor Directory account.</p>
     ${button(input.link, 'Reset password')}
     <p style="margin:0;font-size:13px;line-height:1.6;color:#737373;">This link expires in ${input.minutes} minutes and can be used once. If you did not request this, you can ignore this email.</p>`,
  )

  return { subject, text, html }
}

export const invitationLink = (token: string): string =>
  `${env.appUrl.replace(/\/$/, '')}/accept-invitation?token=${encodeURIComponent(token)}`

export const passwordResetLink = (token: string): string =>
  `${env.appUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`
