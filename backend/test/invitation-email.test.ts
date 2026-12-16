import assert from 'node:assert/strict'
import { it } from 'node:test'
import nodemailer from 'nodemailer'
import { buildInvitationEmail, buildPasswordResetEmail } from '../src/modules/email/templates.js'

it('renders the invitation link, IST expiry and inline signature without sending mail', async () => {
  const link = 'https://example.com/accept-invitation?token=example&source=email'
  const message = buildInvitationEmail({
    name: 'Priya <Test>',
    email: 'priya@example.com',
    link,
    expiresAt: new Date('2026-12-16T20:00:00Z'),
  })
  assert.ok(message.html.includes('Hi Priya &lt;Test&gt;,'))
  assert.ok(message.html.includes(link.replace('&', '&amp;')))
  assert.ok(message.text.includes(link))
  for (const body of [message.text, message.html.replace(/<[^>]*>/g, '')]) {
    assert.ok(body.includes('17 December 2026 at 1:30 AM IST'))
    assert.ok(body.includes('priya@example.com'))
  }
  const transport = nodemailer.createTransport({ streamTransport: true, buffer: true })
  const mail = await transport.sendMail({ ...message, to: 'priya@example.com' })
  const source = mail.message.toString()
  const logo = message.attachments?.[0]
  assert.ok(logo)
  assert.ok(message.html.includes('cid:' + logo.cid))
  assert.ok(source.includes('Content-ID: <' + logo.cid + '>'))
  assert.match(source, /Content-Disposition: inline/i)
})

it('renders a personalized single-use password reset with the same signature', () => {
  const link = 'https://example.com/reset-password?token=sample&source=email'
  const message = buildPasswordResetEmail({
    name: 'Priya <Test>',
    email: 'priya@example.com',
    link,
    expiresAt: new Date('2026-12-16T20:00:00Z'),
  })
  assert.ok(message.html.includes('Hi Priya &lt;Test&gt;,'))
  assert.ok(message.html.includes(link.replace('&', '&amp;')))
  assert.ok(message.text.includes(link))
  assert.ok(message.attachments?.some((logo) => message.html.includes('cid:' + logo.cid)))
  for (const body of [message.text, message.html.replace(/<[^>]*>/g, '')]) {
    assert.ok(body.includes('Reset your password'))
    assert.ok(body.includes('17 December 2026 at 1:30 AM IST'))
    assert.ok(body.includes('only once'))
    assert.ok(body.includes('priya@example.com'))
    assert.ok(!body.includes('invitation'))
  }
})
