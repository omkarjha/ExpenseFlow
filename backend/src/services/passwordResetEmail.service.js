import nodemailer from 'nodemailer'

export async function sendPasswordResetEmail(email, token, { frontendOrigin, emailConfig }) {
  const transporter = nodemailer.createTransport(emailConfig)
  const resetUrl = `${frontendOrigin}/reset-password#token=${encodeURIComponent(token)}`
  await transporter.sendMail({
    from: emailConfig.from,
    to: email,
    subject: 'Reset your ExpenseFlow password',
    text: `A password reset was requested for your ExpenseFlow account. Use this link within 15 minutes: ${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>A password reset was requested for your ExpenseFlow account.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 15 minutes. If you did not request this, you can ignore this email.</p>`,
  })
}
