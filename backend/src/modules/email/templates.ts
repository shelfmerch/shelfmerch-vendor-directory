import { fileURLToPath } from 'node:url'
import type { OutboundMail } from './mailer.js'
import { env } from '../../config/env.js'

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

const logoId = 'directory-logo@shelfmerch.com'
const logoPath = fileURLToPath(new URL('../../../assets/shelfmerch.png', import.meta.url))
const timeZone = 'Asia/Kolkata'
const expiryDate = new Intl.DateTimeFormat('en-GB', {
  timeZone,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const expiryTime = new Intl.DateTimeFormat('en-US', {
  timeZone,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

type AccountEmailInput = {
  name: string
  email: string
  link: string
  expiresAt: Date
}

const buildAccountEmail = (
  input: AccountEmailInput,
  kind: 'invitation' | 'reset',
): Omit<OutboundMail, 'to'> => {
  const invitation = kind === 'invitation'
  const subject = invitation
    ? "You're invited to join ShelfMerch Vendor Directory"
    : 'Reset your ShelfMerch Vendor Directory password'
  const date = expiryDate.format(input.expiresAt)
  const time = expiryTime.format(input.expiresAt) + ' IST'
  const intro = invitation
    ? 'Your administrator has invited you to join the'
    : 'We received a request to reset your password for the'
  const instructions = invitation
    ? 'Use the link below to set your password. Once you sign in, you can search for vendors and look up their contact details.'
    : 'Use the link below to choose a new password. You can use this link only once.'
  const action = invitation ? 'Accept invitation and set password' : 'Reset your password'
  const help = invitation
    ? "If you weren't expecting this invitation, please contact your administrator."
    : "If you didn't request a password reset, you can ignore this email. Your password will stay the same."
  const footer = `This ${invitation ? 'invitation' : 'password reset link'} was sent to ${input.email}. Please don't forward this email.`
  const copyright = `\u00a9 ${new Date().toLocaleDateString('en-US', { timeZone, year: 'numeric' })} ShelfMerch. All rights reserved.`
  const text = [
    `Hi ${input.name},`,
    `${intro} ShelfMerch Vendor Directory.`,
    instructions,
    `${action}\n${input.link}`,
    `This link expires on ${date} at ${time}.`,
    help,
    'Regards,\nThe ShelfMerch team',
    footer,
    copyright,
  ].join('\n\n')

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    @media only screen and (max-width:550px) {
      .outer { padding:6px !important; }
      .message { padding:24px 18px 18px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#eee;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eeeeee">
    <tr><td align="center" class="outer" style="padding:16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:1150px;">
        <tr aria-hidden="true">
          ${['#eb5055', '#28af71', '#2887e2', '#f8b42c']
            .map(
              (color) =>
                `<td width="25%" height="2" bgcolor="${color}" style="font-size:0;line-height:2px;">&nbsp;</td>`,
            )
            .join('')}
        </tr>
        <tr><td colspan="4" align="left" class="message" style="padding:38px 40px 22px;color:#192537;font-family:Arial,sans-serif;font-size:14px;line-height:22px;overflow-wrap:anywhere;">
          <p style="margin:0 0 16px;">Hi ${escapeHtml(input.name)},</p>
          <p style="margin:0 0 16px;">${intro} <strong>ShelfMerch Vendor Directory</strong>.</p>
          <p style="margin:0 0 16px;">${instructions}</p>
          <p style="margin:21px 0;"><a href="${escapeHtml(input.link)}" style="color:#075bcc;text-decoration:underline;">${action}</a></p>
          <p style="margin:0 0 16px;">This link expires on <strong>${date} at <span style="white-space:nowrap;">${time}</span></strong>.</p>
          <p style="margin:0 0 16px;">${escapeHtml(help)}</p>
          <p style="margin:27px 0 8px;">Regards,<br>The ShelfMerch team</p>
          <img src="cid:${logoId}" width="126" alt="ShelfMerch" style="display:block;border:0;height:auto;">
          <p style="border-top:1px solid #d8dce1;margin:26px 0 0;padding-top:16px;color:#5b6570;font-size:12px;line-height:19px;">${escapeHtml(footer)}</p>
          <p style="text-align:center;margin:22px 0 0;font-size:11px;line-height:18px;color:#68717d;">${copyright}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`

  return {
    subject,
    text,
    html,
    attachments: [
      { filename: 'shelfmerch.png', path: logoPath, cid: logoId, contentType: 'image/png' },
    ],
  }
}

export const buildInvitationEmail = (input: AccountEmailInput) =>
  buildAccountEmail(input, 'invitation')

export const buildPasswordResetEmail = (input: AccountEmailInput) =>
  buildAccountEmail(input, 'reset')

export const invitationLink = (token: string): string =>
  `${env.appUrl.replace(/\/$/, '')}/accept-invitation?token=${encodeURIComponent(token)}`

export const passwordResetLink = (token: string): string =>
  `${env.appUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`
