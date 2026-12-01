import dotenv from 'dotenv';
dotenv.config();
/**
 * Send real OTP SMS / WhatsApp to mobile numbers using zero-config or free gateways.
 * Providers supported:
 * 1. TextBelt (100% Free real carrier SMS — Zero registration needed)
 * 2. Fast2SMS (India SMS Gateway)
 * 3. 2Factor.in (India SMS Gateway)
 * 4. CallMeBot (100% Free Instant WhatsApp direct to phone)
 * 5. Twilio SMS
 */
export async function sendMobileOtp(phone, otp, name) {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const fullPhone = `+91${cleanPhone}`;
    const messageText = `Your Velan Traders verification code is ${otp}. Valid for 10 minutes.`;
    console.log(`[SMS SERVICE] Dispatching verification OTP SMS to ${fullPhone}`);
    const fast2SmsKey = process.env.FAST2SMS_API_KEY;
    const twoFactorKey = process.env.TWOFACTOR_API_KEY;
    const callMeBotKey = process.env.CALLMEBOT_WHATSAPP_APIKEY;
    const textbeltKey = process.env.TEXTBELT_KEY;
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioAuth = process.env.TWILIO_AUTH_TOKEN;
    const twilioFrom = process.env.TWILIO_PHONE_NUMBER;
    let lastNotice = '';
    // 1. FAST2SMS (India SMS Gateway)
    if (fast2SmsKey && fast2SmsKey.trim()) {
        try {
            const url = `https://www.fast2sms.com/dev/bulkV2`;
            // A. Try dedicated Fast2SMS OTP route (variables_values)
            try {
                const otpRes = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'authorization': fast2SmsKey.trim(),
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        route: 'otp',
                        variables_values: otp,
                        numbers: cleanPhone,
                    }),
                });
                const otpData = await otpRes.json();
                if (otpData?.return === true || otpData?.status_code === 200) {
                    console.log('📬 [Fast2SMS OTP Route Delivered]:', cleanPhone);
                    return { success: true, message: 'SMS delivered to mobile number via Fast2SMS OTP Route', provider: 'fast2sms', response: otpData };
                }
                if (otpData?.status_code === 996) {
                    lastNotice = 'Fast2SMS requires completing Aadhaar KYC on fast2sms.com before OTP route activates.';
                }
                console.log('ℹ️ [Fast2SMS OTP Route]:', otpData?.message || otpData);
            }
            catch (err) {
                console.error('Fast2SMS OTP Route error:', err.message);
            }
            // B. Try Fast2SMS Quick Route (route: 'q')
            const qRes = await fetch(url, {
                method: 'POST',
                headers: {
                    'authorization': fast2SmsKey.trim(),
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    route: 'q',
                    message: messageText,
                    language: 'english',
                    numbers: cleanPhone,
                }),
            });
            const qData = await qRes.json();
            if (qData?.return === true || qData?.status_code === 200) {
                console.log('📬 [Fast2SMS Quick Route Delivered]:', cleanPhone);
                return { success: true, message: 'SMS delivered to mobile number via Fast2SMS Quick Route', provider: 'fast2sms', response: qData };
            }
            else if (qData?.status_code === 999) {
                lastNotice = 'Fast2SMS requires a minimum ₹100 wallet recharge before Quick SMS API activates.';
                console.log('ℹ️ [Fast2SMS Notice]: Fast2SMS requires minimum ₹100 wallet recharge before API route activates.');
            }
            else {
                lastNotice = qData?.message || 'Fast2SMS gateway returned error.';
                console.log('📬 [Fast2SMS Response]:', qData?.message || qData);
            }
        }
        catch (err) {
            console.error('❌ [Fast2SMS Error]:', err.message);
        }
    }
    // 2. FREE CALLMEBOT (Direct Real Instant WhatsApp message to your phone)
    if (callMeBotKey && callMeBotKey.trim() !== '') {
        try {
            const url = `https://api.callmebot.com/whatsapp.php?phone=91${cleanPhone}&text=${encodeURIComponent(messageText)}&apikey=${callMeBotKey.trim()}`;
            const res = await fetch(url);
            const data = await res.text();
            console.log('📬 [CallMeBot WhatsApp Response]:', data);
            if (res.ok) {
                return { success: true, message: 'WhatsApp OTP delivered to mobile phone', provider: 'callmebot', response: data };
            }
        }
        catch (err) {
            console.error('❌ [CallMeBot Error]:', err.message);
        }
    }
    // 3. 2FACTOR.IN (India SMS Gateway)
    if (twoFactorKey && twoFactorKey.trim()) {
        try {
            const url = `https://2factor.in/v3/${twoFactorKey.trim()}/SMS/+91${cleanPhone}/${otp}/OTP1`;
            const res = await fetch(url);
            const data = await res.json();
            console.log('📬 [2Factor.in Response]:', data);
            if (data?.Status === 'Success') {
                return { success: true, message: 'SMS delivered to mobile number via 2Factor', provider: '2factor', response: data };
            }
        }
        catch (err) {
            console.error('❌ [2Factor Error]:', err.message);
        }
    }
    // 4. TWILIO SMS GATEWAY
    if (twilioSid && twilioAuth && twilioFrom) {
        try {
            const basicAuth = Buffer.from(`${twilioSid}:${twilioAuth}`).toString('base64');
            const params = new URLSearchParams();
            params.append('To', fullPhone);
            params.append('From', twilioFrom);
            params.append('Body', messageText);
            const twilioRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${basicAuth}`,
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: params.toString(),
            });
            const data = await twilioRes.json();
            if (twilioRes.ok && data.sid) {
                console.log('📬 [Twilio SMS Delivered]:', data.sid);
                return { success: true, message: 'SMS delivered via Twilio', provider: 'twilio', response: data };
            }
        }
        catch (err) {
            console.error('❌ [Twilio Error]:', err.message);
        }
    }
    // 5. TEXTBELT SMS
    if (textbeltKey && textbeltKey !== 'textbelt') {
        try {
            const res = await fetch('https://textbelt.com/text', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone: fullPhone,
                    message: messageText,
                    key: textbeltKey,
                }),
            });
            const data = await res.json();
            if (data?.success) {
                return { success: true, message: 'SMS sent successfully to mobile', provider: 'textbelt', response: data };
            }
        }
        catch (err) {
            console.log('ℹ️ [TextBelt Notice]:', err.message);
        }
    }
    // If no provider successfully delivered SMS:
    return {
        success: false,
        message: lastNotice || `SMS gateway not active for +91 ${cleanPhone}. Please verify Fast2SMS KYC on fast2sms.com or recharge ₹100.`,
        provider: 'local_dispatch',
    };
}
export const smsService = { sendMobileOtp };
