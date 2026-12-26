"use strict";
const nodemailer = require("nodemailer");

// Email transporter setup using Gmail
// Set environment variables: EMAIL_USER and EMAIL_PASS. Without both, no email is sent.
const { EMAIL_USER, EMAIL_PASS } = process.env;
const transporter =
  EMAIL_USER && EMAIL_PASS
    ? nodemailer.createTransport({
        service: "gmail",
        auth: { user: EMAIL_USER, pass: EMAIL_PASS },
      })
    : null;

// Development only: print one-time codes to the server console instead of emailing them.
const logDevCodes = () =>
  process.env.LOG_DEV_CODES === "true" &&
  process.env.NODE_ENV !== "production" &&
  !process.env.RENDER;

if (!transporter) {
  console.log("⚠️  EMAIL_USER / EMAIL_PASS not set: verification emails are disabled");
}

// Email a one-time code. Resolves to true only when it was delivered (or printed in development).
const sendVerificationEmail = async (to, code, purpose) => {
  const subject =
    purpose === "2fa_login"
      ? "Login Verification Code - DesignDen"
      : "Enable Two-Factor Authentication - DesignDen";

  const title =
    purpose === "2fa_login"
      ? "Login Verification"
      : "Enable Two-Factor Authentication";

  const mailOptions = {
    from: `"DesignDen Security" <${EMAIL_USER}>`,
    to: to,
    subject: subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #4F46E5; margin: 0;">👕 DesignDen</h1>
          <p style="color: #6b7280; margin-top: 5px;">Custom Clothing Platform</p>
        </div>
        
        <div style="background: #f9fafb; border-radius: 12px; padding: 30px; text-align: center;">
          <h2 style="color: #1f2937; margin-top: 0;">${title}</h2>
          <p style="color: #4b5563;">Your verification code is:</p>
          
          <div style="background: #4F46E5; color: white; font-size: 32px; font-weight: bold; letter-spacing: 8px; padding: 20px 30px; border-radius: 8px; display: inline-block; margin: 20px 0;">
            ${code}
          </div>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 20px;">
            This code will expire in <strong>5 minutes</strong>.
          </p>
          <p style="color: #9ca3af; font-size: 12px;">
            If you didn't request this code, please ignore this email.
          </p>
        </div>
        
        <div style="text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
          <p style="color: #9ca3af; font-size: 12px; margin: 0;">
            © 2026 DesignDen. All rights reserved.
          </p>
        </div>
      </div>
    `,
  };

  if (logDevCodes()) {
    console.log(`[dev] ${purpose} code for ${to}: ${code} (expires in 5 minutes)`);
    if (!transporter) return true;
  }
  if (!transporter) return false;

  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Verification email could not be sent:", error.message);
    return false;
  }
};

module.exports = { sendVerificationEmail };
