import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();
export function isSmtpConfigured() {
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!user || !pass)
        return false;
    const lowerUser = user.toLowerCase();
    const lowerPass = pass.toLowerCase();
    if (lowerUser.includes('your-email') ||
        lowerUser.includes('example.com') ||
        lowerPass.includes('your-app-password') ||
        lowerPass.includes('xxxx') ||
        lowerPass === '') {
        return false;
    }
    return true;
}
export function getTransporter() {
    const host = process.env.SMTP_HOST || 'smtp.gmail.com';
    const port = Number(process.env.SMTP_PORT || 465);
    const isGmail = host.toLowerCase().includes('gmail.com');
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.replace(/\s+/g, '');
    if (isGmail) {
        return nodemailer.createTransport({
            service: 'gmail',
            auth: { user, pass },
            tls: { rejectUnauthorized: false },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
        });
    }
    return nodemailer.createTransport({
        host,
        port,
        secure: port === 465, // true for 465 (SSL), false for 587 (STARTTLS)
        auth: { user, pass },
        tls: { rejectUnauthorized: false },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        ...(port === 587 ? { requireTLS: true } : {}),
    });
}
import { getSettings } from '../models/Settings';
function getFromAddress() {
    return process.env.EMAIL_FROM ?? `EcoCrisp Agromart <${process.env.SMTP_USER || 'santoshkongu2006@gmail.com'}>`;
}
const FROM = process.env.EMAIL_FROM ?? `EcoCrisp Agromart <${process.env.SMTP_USER || 'santoshkongu2006@gmail.com'}>`;
async function sendMailSafe(options) {
    const recipient = Array.isArray(options.to) ? options.to.join(',') : String(options.to || '');
    const subject = String(options.subject || '');
    const html = String(options.html || options.text || '');
    // Check store settings: if admin disabled email notifications, block email service!
    try {
        const settings = await getSettings();
        if (settings.email_notifications === false) {
            console.log(`✉️ [EMAIL SERVICES BLOCKED] Email notifications are disabled in Admin Settings. Skipped sending to: "${recipient}". Subject: "${subject}".`);
            return false;
        }
    }
    catch (err) {
        // If settings check fails, continue
    }
    // 1. Try Brevo HTTPS REST API (Port 443 — works even behind strict college/campus firewalls)
    const brevoKey = process.env.BREVO_API_KEY?.trim();
    if (brevoKey) {
        try {
            const res = await fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: {
                    'api-key': brevoKey,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    sender: { name: 'EcoCrisp Agromart', email: process.env.SMTP_USER || 'santhoshkumar060915@gmail.com' },
                    to: [{ email: recipient }],
                    subject,
                    htmlContent: html,
                }),
            });
            const data = await res.json();
            if (res.ok && (data?.messageId || data?.messageIds)) {
                console.log(`✉️ [BREVO HTTPS EMAIL SENT] Delivered to "${recipient}". Subject: "${subject}". ID: ${data.messageId || data.messageIds}`);
                return true;
            }
        }
        catch (err) {
            console.error('❌ [Brevo API Error]:', err.message);
        }
    }
    // 2. Try Resend HTTPS REST API (Port 443 — works behind any firewall)
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
        try {
            const res = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${resendKey}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    from: process.env.EMAIL_FROM || 'EcoCrisp Agromart <onboarding@resend.dev>',
                    to: [recipient],
                    subject,
                    html,
                }),
            });
            const data = await res.json();
            if (res.ok && data?.id) {
                console.log(`✉️ [RESEND HTTPS EMAIL SENT] Delivered to "${recipient}". Subject: "${subject}". ID: ${data.id}`);
                return true;
            }
        }
        catch (err) {
            console.error('❌ [Resend API Error]:', err.message);
        }
    }
    // 3. Standard SMTP (Nodemailer)
    if (!isSmtpConfigured()) {
        console.log(`[SMTP DEV] SMTP not configured. Skipped sending email to "${options.to}" with subject "${options.subject}".`);
        return false;
    }
    try {
        const transporter = getTransporter();
        const info = await transporter.sendMail({
            from: getFromAddress(),
            ...options,
        });
        console.log(`✉️ [REALTIME EMAIL SENT] Successfully delivered email to "${options.to}". Subject: "${options.subject}". MessageId: ${info.messageId}`);
        return true;
    }
    catch (err) {
        if (err.code === 'EAUTH' || err.responseCode === 535) {
            console.error(`❌ [SMTP Authentication Error] Gmail rejected credentials for "${process.env.SMTP_USER}".`);
            console.error(`   👉 Reason: Invalid or expired Google App Password.`);
            console.error(`   👉 Solution: Please generate a fresh 16-character Google App Password from https://myaccount.google.com/apppasswords and update SMTP_PASS in backend/.env`);
        }
        else {
            console.error(`❌ [SMTP Error] Failed to send email to ${options.to}:`, err.message);
        }
        return false;
    }
}
export async function sendOrderConfirmation(order) {
    if (!order.customer_email)
        return;
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    const trackUrl = `${clientUrl}/track/${order.order_number}`;
    const itemsHtml = order.items.map((i) => `<tr>
      <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;font-size:14px;color:#1f2937">${i.name}</td>
      <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:center;font-size:14px;color:#374151">${i.quantity}</td>
      <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:14px;font-weight:600;color:#166534">₹${(i.unit_price * i.quantity).toLocaleString('en-IN')}</td>
    </tr>`).join('');
    await sendMailSafe({
        from: FROM,
        to: order.customer_email,
        subject: `🎉 Order Confirmed #${order.order_number} | Velan Traders`,
        html: `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #166534 0%, #15803d 100%); padding: 28px 24px; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-family: Georgia, serif; letter-spacing: 0.5px;">Velan Traders</h1>
        <p style="color: #bbf7d0; margin: 6px 0 0; font-size: 13px;">EcoCrisp AgroMart — Pure & Direct Farm Inputs</p>
      </div>

      <div style="padding: 28px 24px;">
        <div style="text-align: center; margin-bottom: 24px;">
          <span style="display: inline-block; background: #dcfce7; color: #166534; font-weight: 700; font-size: 12px; padding: 4px 12px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.5px;">Order Placed Successfully</span>
          <h2 style="color: #111827; margin: 12px 0 6px; font-size: 20px;">Thank You, ${order.customer_name}!</h2>
          <p style="color: #4b5563; margin: 0; font-size: 14px;">We've received your order and our team is preparing it for dispatch from Kangayam.</p>
        </div>

        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 14px 18px; margin: 20px 0; display: flex; justify-content: space-between;">
          <div style="font-size: 13px; color: #166534;">
            <strong>Order Number:</strong> <span style="font-family: monospace; font-size: 15px; font-weight: bold;">${order.order_number}</span>
          </div>
        </div>

        <h3 style="color: #374151; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; margin: 20px 0 8px; border-bottom: 2px solid #f3f4f6; padding-bottom: 6px;">Order Summary</h3>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
          <thead>
            <tr style="background: #f9fafb;">
              <th style="padding: 8px; text-align: left; font-size: 12px; color: #6b7280; text-transform: uppercase;">Product</th>
              <th style="padding: 8px; text-align: center; font-size: 12px; color: #6b7280; text-transform: uppercase;">Qty</th>
              <th style="padding: 8px; text-align: right; font-size: 12px; color: #6b7280; text-transform: uppercase;">Total</th>
            </tr>
          </thead>
          <tbody>${itemsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="2" style="padding: 12px 8px; font-weight: 700; text-align: right; font-size: 15px; color: #111827;">Grand Total:</td>
              <td style="padding: 12px 8px; font-weight: 800; text-align: right; font-size: 17px; color: #166534;">₹${order.total.toLocaleString('en-IN')}</td>
            </tr>
          </tfoot>
        </table>

        <div style="background: #f9fafb; border-radius: 8px; padding: 14px 16px; margin: 20px 0; font-size: 13px; color: #374151; line-height: 1.6;">
          <p style="margin: 0 0 6px;"><strong>📍 Delivery Address:</strong> ${order.delivery_address}</p>
          <p style="margin: 0;"><strong>💳 Payment Method:</strong> <span style="text-transform: capitalize;">${order.payment_method.replace(/_/g, ' ')}</span></p>
        </div>

        <div style="text-align: center; margin: 28px 0 16px;">
          <a href="${trackUrl}" style="display: inline-block; background: #166534; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 700; font-size: 14px; box-shadow: 0 2px 4px rgba(22, 101, 52, 0.2);">
            🚚 Track Live Order Status
          </a>
          <p style="color: #9ca3af; font-size: 11px; margin-top: 8px;">Or visit: <a href="${trackUrl}" style="color: #166534;">${trackUrl}</a></p>
        </div>

        <div style="border-top: 1px solid #e5e7eb; padding-top: 18px; margin-top: 24px; font-size: 12px; color: #6b7280; text-align: center;">
          <p style="margin: 0 0 4px;">Need help? Call our helpline at <strong>+91 99424 98866</strong> or WhatsApp us directly.</p>
          <p style="margin: 0; color: #9ca3af;">Velan Traders, Kangayam, Tiruppur District, Tamil Nadu — 638701</p>
        </div>
      </div>
    </div>`,
    });
}
export async function sendOrderStatusUpdate(params) {
    if (!params.customer_email)
        return;
    const messages = {
        confirmed: 'Your order has been confirmed and is being prepared.',
        packed: 'Your order has been packed and is ready for shipment.',
        shipped: 'Your order is on the way!',
        out_for_delivery: 'Your order is out for delivery today!',
        delivered: 'Your order has been delivered. Thank you for choosing Velan Traders!',
        cancelled: 'Your order has been cancelled.',
    };
    await sendMailSafe({
        from: FROM, to: params.customer_email,
        subject: `Order ${params.status_label} - ${params.order_number} | Velan Traders`,
        html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto">
      <div style="background:#166534;padding:24px;text-align:center"><h1 style="color:#fff;margin:0;font-family:Georgia,serif">Velan Traders</h1></div>
      <div style="padding:32px 24px">
        <h2>Order Update: ${params.status_label}</h2>
        <p>Dear ${params.customer_name},</p>
        <p>${messages[params.status] ?? 'Your order status has been updated.'}</p>
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:16px;margin:20px 0;text-align:center">
          <p style="margin:0;font-size:20px;font-weight:bold;color:#166534">${params.status_label}</p>
          <p style="margin:4px 0 0;color:#4b5563;font-size:14px">Order: ${params.order_number}</p>
        </div>
      </div></div>`,
    });
}
export async function sendPaymentSuccess(params) {
    if (!params.customer_email)
        return;
    await sendMailSafe({
        from: FROM, to: params.customer_email,
        subject: `Payment Received - ${params.order_number} | Velan Traders`,
        html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto">
      <div style="background:#166534;padding:24px;text-align:center"><h1 style="color:#fff;margin:0;font-family:Georgia,serif">Velan Traders</h1></div>
      <div style="padding:32px 24px">
        <h2 style="color:#166534">Payment Successful ✓</h2>
        <p>Dear ${params.customer_name}, we've received your payment.</p>
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:16px;margin:20px 0">
          <p style="margin:0 0 6px;font-weight:bold;color:#166534">Order Number: ${params.order_number}</p>
          <p style="margin:0 0 6px;font-size:14px;color:#374151">Amount Paid: ₹${params.amount.toLocaleString('en-IN')}</p>
          <p style="margin:0;font-size:12px;color:#6b7280">Transaction ID: ${params.payment_id}</p>
        </div>
        <p>Your order is now confirmed and being prepared for dispatch.</p>
      </div></div>`,
    });
}
export async function sendPaymentFailed(params) {
    if (!params.customer_email)
        return;
    await sendMailSafe({
        from: FROM, to: params.customer_email,
        subject: `Payment Failed - ${params.order_number} | Velan Traders`,
        html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto">
      <div style="background:#166534;padding:24px;text-align:center"><h1 style="color:#fff;margin:0;font-family:Georgia,serif">Velan Traders</h1></div>
      <div style="padding:32px 24px">
        <h2 style="color:#b91c1c">Payment Failed</h2>
        <p>Dear ${params.customer_name}, unfortunately your payment for order <strong>${params.order_number}</strong> could not be processed.</p>
        <p>No amount has been deducted, or it will be auto-refunded by your bank within a few business days if it was. Please try again from your Orders page.</p>
      </div></div>`,
    });
}
export async function sendRegistrationOtp(email, otp, name) {
    console.log(`[EMAIL SERVICE] Sending registration OTP email to ${email}`);
    return await sendMailSafe({
        from: FROM,
        to: email,
        subject: `${otp} is your Velan Traders Registration OTP`,
        html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,0.05)">
      <div style="background:#166534;padding:24px;text-align:center">
        <h1 style="color:#ffffff;margin:0;font-family:Georgia,serif;font-size:24px">Velan Traders</h1>
        <p style="color:#bbf7d0;margin:4px 0 0;font-size:13px">Cultivating Quality, Delivering Trust</p>
      </div>
      <div style="padding:32px 24px;background:#ffffff">
        <h2 style="color:#166534;margin-top:0;font-size:20px">Welcome to Velan Traders!</h2>
        <p style="color:#374151;font-size:14px;line-height:1.5">
          ${name ? `Dear <strong>${name}</strong>,` : 'Hello,'}<br/>
          Thank you for joining Velan Traders. Please use the following One-Time Password (OTP) to complete your customer account registration:
        </p>
        <div style="background:#f0fdf4;border:2px solid #166534;border-radius:12px;padding:20px;text-align:center;margin:24px 0">
          <span style="font-size:36px;font-weight:bold;font-family:monospace;letter-spacing:10px;color:#166534">${otp}</span>
        </div>
        <p style="color:#6b7280;font-size:13px;margin:0">
          ⏱️ This OTP is valid for <strong>10 minutes</strong>. Do not share this code with anyone.
        </p>
      </div>
    </div>`,
    });
}
export async function sendAdminOtp(email, otp) {
    console.log(`[EMAIL SERVICE] Sending admin login OTP email to ${email}`);
    return await sendMailSafe({
        from: FROM, to: email, subject: 'Velan Traders - Admin Login OTP',
        html: `<div style="font-family:sans-serif;max-width:400px;margin:0 auto;padding:32px">
      <h2 style="color:#166534;text-align:center">Velan Traders Admin Login OTP</h2>
      <div style="background:#f0fdf4;border:2px solid #166534;border-radius:12px;padding:24px;text-align:center;margin:20px 0">
        <span style="font-size:36px;font-weight:bold;font-family:monospace;letter-spacing:8px;color:#166534">${otp}</span>
      </div>
      <p style="color:#6b7280;font-size:13px">Valid for 10 minutes. Use this code to complete your initial admin authorization.</p>
    </div>`,
    });
}
export async function sendCustomEmail(to, subject, message) {
    await sendMailSafe({
        from: FROM, to, subject,
        html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto">
      <div style="background:#166534;padding:24px;text-align:center">
        <h1 style="color:#fff;margin:0;font-family:Georgia,serif">Velan Traders</h1>
      </div>
      <div style="padding:32px 24px;white-space:pre-wrap;color:#111827;font-size:15px;line-height:1.6">${message}</div>
    </div>`,
    });
}
export async function sendContactReplyEmail(params) {
    await sendMailSafe({
        from: FROM,
        to: params.to,
        subject: `Response to your query: ${params.subject} | Velan Traders`,
        html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto">
      <div style="background:#166534;padding:24px;text-align:center">
        <h1 style="color:#fff;margin:0;font-family:Georgia,serif">Velan Traders</h1>
      </div>
      <div style="padding:32px 24px">
        <h2 style="color:#166534">Hello ${params.customerName},</h2>
        <p>Thank you for contacting Velan Traders Support. Here is our response regarding <strong>"${params.subject}"</strong>:</p>
        <div style="background:#f0fdf4;border-left:4px solid #166534;padding:16px;margin:20px 0;border-radius:4px">
          <p style="margin:0;font-weight:bold;color:#166534;font-size:13px;text-transform:uppercase">Support Response</p>
          <p style="margin:8px 0 0;color:#1f2937;white-space:pre-wrap;font-size:14px;line-height:1.6">${params.replyMessage}</p>
        </div>
        <div style="background:#f9fafb;border:1px solid #e5e7eb;padding:14px;margin:20px 0;border-radius:8px">
          <p style="margin:0 0 4px;font-size:12px;color:#6b7280;font-weight:bold">Your Original Message:</p>
        <p style="color:#6b7280;font-size:13px;margin-top:24px">If you have any further questions, feel free to reply to this email or visit our website.</p>
      </div>
    </div>`,
    });
}
export async function sendForgotPasswordOtp(email, otp, name) {
    console.log(`[EMAIL SERVICE] Sending password reset OTP email to ${email}`);
    return await sendMailSafe({
        from: FROM,
        to: email,
        subject: `${otp} is your Velan Traders Password Reset OTP`,
        html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,0.05)">
      <div style="background:#166534;padding:24px;text-align:center">
        <h1 style="color:#ffffff;margin:0;font-family:Georgia,serif;font-size:24px">Velan Traders</h1>
        <p style="color:#bbf7d0;margin:4px 0 0;font-size:13px">Cultivating Quality, Delivering Trust</p>
      </div>
      <div style="padding:32px 24px;background:#ffffff">
        <h2 style="color:#166534;margin-top:0;font-size:20px">Reset Your Password</h2>
        <p style="color:#374151;font-size:14px;line-height:1.5">
          ${name ? `Dear <strong>${name}</strong>,` : 'Hello,'}<br/>
          We received a request to reset your password. Use the following One-Time Password (OTP) to proceed:
        </p>
        <div style="background:#f0fdf4;border:2px solid #166534;border-radius:12px;padding:20px;text-align:center;margin:24px 0">
          <span style="font-size:36px;font-weight:bold;font-family:monospace;letter-spacing:10px;color:#166534">${otp}</span>
        </div>
        <p style="color:#6b7280;font-size:13px;margin:0">
          ⏱️ This OTP is valid for <strong>10 minutes</strong>. If you did not request this, please ignore this email.
        </p>
      </div>
    </div>`,
    });
}
export async function sendAgentWelcomeEmail(email, name, phone, otp, tempPass) {
    console.log(`[EMAIL SERVICE] Sending Delivery Agent welcome credentials & OTP to ${email}`);
    return await sendMailSafe({
        from: FROM,
        to: email,
        subject: `${otp} is your Velan Traders Delivery Agent Verification OTP`,
        html: `<div style="font-family:sans-serif;max-width:500px;margin:0 auto;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,0.05)">
      <div style="background:#166534;padding:24px;text-align:center">
        <h1 style="color:#ffffff;margin:0;font-family:Georgia,serif;font-size:24px">Velan Traders</h1>
        <p style="color:#bbf7d0;margin:4px 0 0;font-size:13px">Delivery Partner Portal</p>
      </div>
      <div style="padding:28px 24px;background:#ffffff">
        <h2 style="color:#166534;margin-top:0;font-size:18px">Welcome to the Delivery Team, ${name}!</h2>
        <p style="color:#374151;font-size:14px;line-height:1.5">
          You have been registered as a delivery partner with mobile <strong>+91 ${phone}</strong>.
        </p>
        <div style="background:#f0fdf4;border:2px solid #166534;border-radius:12px;padding:20px;text-align:center;margin:20px 0">
          <p style="margin:0 0 6px;font-size:12px;color:#166534;font-weight:bold;text-transform:uppercase;letter-spacing:1px">First-Time Login Verification OTP</p>
          <span style="font-size:36px;font-weight:bold;font-family:monospace;letter-spacing:10px;color:#166534">${otp}</span>
        </div>
        ${tempPass ? `<p style="font-size:13px;color:#4b5563;background:#f3f4f6;padding:10px 14px;border-radius:8px;margin-bottom:16px">Initial Password: <strong style="font-family:monospace;color:#111827">${tempPass}</strong></p>` : ''}
        <p style="color:#6b7280;font-size:12px;margin:0">
          Log in at the Delivery Agent portal using your phone number <strong>+91 ${phone}</strong> and enter this OTP to activate your account.
        </p>
      </div>
    </div>`,
    });
}
export const emailService = {
    sendOrderConfirmation,
    sendOrderStatusUpdate,
    sendPaymentSuccess,
    sendPaymentFailed,
    sendAdminOtp,
    sendRegistrationOtp,
    sendForgotPasswordOtp,
    sendAgentWelcomeEmail,
    sendCustomEmail,
    sendContactReplyEmail,
    isSmtpConfigured,
};
