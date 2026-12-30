import nodemailer from 'nodemailer';
import { COMPANY } from '@shared/brand';

const { MAIL_HOST, MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, MAIL_ENCRYPTION, MAIL_FROM_ADDRESS } = process.env;
const FROM_NAME = COMPANY;

export const isMailConfigured = () => Boolean(MAIL_HOST && MAIL_USERNAME && MAIL_PASSWORD);

function sender(): { from: string; replyTo?: string } {
  const username = (MAIL_USERNAME || '').trim();
  const configured = (MAIL_FROM_ADDRESS || '').trim() || username;
  // Gmail rejects "From" addresses other than the signed-in account, so reply to the configured one instead.
  const gmail = (MAIL_HOST || '').toLowerCase().includes('gmail');
  if (gmail && configured.toLowerCase() !== username.toLowerCase()) return { from: `"${FROM_NAME}" <${username}>`, replyTo: configured };
  return { from: `"${FROM_NAME}" <${configured}>` };
}

export async function sendPasswordResetCode(to: string, code: string): Promise<void> {
  const port = Number(MAIL_PORT || 587);
  const transport = nodemailer.createTransport({
    host: MAIL_HOST,
    port,
    secure: MAIL_ENCRYPTION === 'ssl' || port === 465,
    auth: { user: MAIL_USERNAME, pass: MAIL_PASSWORD },
  });
  await transport.sendMail({
    ...sender(),
    to,
    subject: `${code} is your ${COMPANY} password code`,
    text: `Your password reset code is ${code}.\n\nIt works for 5 minutes. If you didn't ask for it, ignore this email.`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#16281E">
        <h2 style="margin:0 0 12px;color:#1F5A3A">${FROM_NAME}</h2>
        <p>Your password reset code is:</p>
        <p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0">${code}</p>
        <p style="color:#666;font-size:14px">It works for 5 minutes. If you didn't ask for it, ignore this email.</p>
      </div>`,
  });
}
