import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { signToken, requireAuth, requireAdmin } from '../middleware/auth';
import { sendAdminOtp, sendRegistrationOtp, sendForgotPasswordOtp } from '../services/emailService';
import { sendMobileOtp } from '../services/smsService';
import { emitAdminNewCustomer, emitAdminUpdate } from '../sockets/io';
const router = Router();
const otpStore = new Map();
const resetOtpStore = new Map();
const registrationOtpStore = new Map();
// Helper validation functions
function validateName(name) {
    if (!name || typeof name !== 'string')
        return false;
    const trimmed = name.trim();
    return /^[a-zA-Z\s.]{2,50}$/.test(trimmed);
}
function validateEmail(email) {
    if (!email || typeof email !== 'string')
        return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim().toLowerCase());
}
function cleanAndValidatePhone(phone) {
    if (!phone || typeof phone !== 'string')
        return { valid: false, phone: '' };
    let digits = phone.replace(/\D/g, '');
    if (digits.startsWith('91') && digits.length === 12) {
        digits = digits.slice(2);
    }
    else if (digits.startsWith('0') && digits.length === 11) {
        digits = digits.slice(1);
    }
    const valid = /^[6-9]\d{9}$/.test(digits);
    return { valid, phone: digits };
}
function validatePassword(password) {
    if (!password || typeof password !== 'string')
        return false;
    return password.length >= 8;
}
export async function calculateCustomerLoyaltyTier(_userId) {
    return {
        tier: 'normal',
        userType: 'Normal User',
        tierDiscountPercent: 0,
        orderCount: 0,
        totalSpent: 0,
        nextTierOrdersNeeded: 0,
    };
}
// ── Customer registration step 1: Send OTP to Email ─────────────────────
router.post('/send-registration-otp', async (req, res) => {
    try {
        const { name, email, phone, password } = req.body;
        if (!validateName(name)) {
            return res.status(400).json({ success: false, message: 'Full name must contain only letters and spaces (min 2 characters).' });
        }
        if (!validateEmail(email)) {
            return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
        }
        if (password && !validatePassword(password)) {
            return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
        }
        const cleanEmail = email.trim().toLowerCase();
        const existing = await User.findOne({ email: cleanEmail });
        if (existing) {
            return res.status(409).json({ success: false, message: 'An account with this email address already exists. Please sign in.' });
        }
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        registrationOtpStore.set(cleanEmail, {
            otp,
            expires: Date.now() + 10 * 60 * 1000,
            name: name.trim(),
            phone: phone ? String(phone).trim() : '',
            password,
        });
        console.log(`[AUTH] Dispatching verification OTP to email: ${cleanEmail}`);
        // Send real-time Email with OTP
        let emailSent = false;
        try {
            emailSent = await sendRegistrationOtp(cleanEmail, otp, name.trim());
        }
        catch (err) {
            console.error('[Email Dispatch Error]:', err.message);
        }
        // Also send SMS OTP if phone provided
        if (phone) {
            sendMobileOtp(String(phone).trim(), otp, name.trim()).catch((err) => {
                console.error('[Mobile SMS Dispatch Error]:', err.message);
            });
        }
        if (!emailSent) {
            return res.status(500).json({
                success: false,
                message: 'Unable to deliver verification email. Please check your email address or SMTP configuration.',
            });
        }
        res.json({
            success: true,
            emailSent: true,
            message: `Verification OTP sent to ${cleanEmail}. Please check your Inbox or Spam folder.`,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Customer registration step 2: Verify Email OTP & Create User ─────────
router.post('/register', async (req, res) => {
    try {
        const { name, email, phone, password, otp, language, notifyEmail, notifySms } = req.body;
        if (!validateName(name)) {
            return res.status(400).json({ success: false, message: 'Full name must contain only letters and spaces (min 2 characters).' });
        }
        if (!validateEmail(email)) {
            return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
        }
        if (!validatePassword(password)) {
            return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
        }
        const cleanEmail = email.trim().toLowerCase();
        const stored = registrationOtpStore.get(cleanEmail);
        const isValidOtp = stored && stored.expires >= Date.now() && stored.otp === String(otp).trim();
        if (!isValidOtp) {
            return res.status(401).json({ success: false, message: 'Invalid or expired OTP code. Please check your email inbox or spam folder.' });
        }
        // Delete OTP once consumed
        registrationOtpStore.delete(cleanEmail);
        const existing = await User.findOne({ email: cleanEmail });
        if (existing) {
            return res.status(409).json({ success: false, message: 'An account with this email address already exists.' });
        }
        const phoneCheck = phone ? cleanAndValidatePhone(phone) : { valid: false, phone: '' };
        const passwordHash = await bcrypt.hash(password, 10);
        const user = await User.create({
            name: name.trim(),
            email: cleanEmail,
            phone: phoneCheck.valid ? phoneCheck.phone : (phone || ''),
            passwordHash,
            role: 'customer',
            language: language === 'ta' ? 'ta' : 'en',
            notifyEmail: notifyEmail !== undefined ? Boolean(notifyEmail) : true,
            notifySms: notifySms !== undefined ? Boolean(notifySms) : true,
        });
        // Real-time live push to Admin Dashboard
        emitAdminNewCustomer({
            id: String(user._id),
            name: user.name,
            email: user.email,
            phone: user.phone,
            createdAt: user.createdAt,
        });
        emitAdminUpdate('all', 'create');
        const token = signToken(String(user._id));
        const loyalty = await calculateCustomerLoyaltyTier(String(user._id));
        res.json({ success: true, data: { token, user: { ...user.toJSON(), ...loyalty } } });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Check email availability before sending OTP ─────────────────────────
router.post('/check-email', async (req, res) => {
    try {
        const { email } = req.body;
        if (!validateEmail(email)) {
            return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
        }
        const existing = await User.findOne({ email: email.trim().toLowerCase() });
        if (existing) {
            return res.status(409).json({ success: false, message: 'An account with this email address already exists. Please sign in.' });
        }
        res.json({ success: true, message: 'Email is available for registration.' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Customer forgot password: send OTP to email ─────────────────────────
router.post('/forgot-password', async (req, res) => {
    try {
        const { email } = req.body;
        if (!validateEmail(email)) {
            return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
        }
        const cleanEmail = email.trim().toLowerCase();
        const user = await User.findOne({ email: cleanEmail });
        if (!user) {
            return res.status(404).json({ success: false, message: 'No account found with this email address.' });
        }
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        resetOtpStore.set(cleanEmail, { otp, expires: Date.now() + 10 * 60 * 1000 });
        console.log(`[AUTH] Dispatching password reset OTP to email: ${cleanEmail}`);
        // Send email with OTP
        const emailSent = await sendForgotPasswordOtp(cleanEmail, otp, user.name).catch((err) => {
            console.error('[Forgot Password Email Error]:', err.message);
            return false;
        });
        // Also send SMS OTP if user has phone registered
        if (user.phone) {
            sendMobileOtp(String(user.phone).trim(), otp, user.name).catch((err) => {
                console.error('[Forgot Password Mobile SMS Error]:', err.message);
            });
        }
        if (!emailSent) {
            return res.status(500).json({
                success: false,
                message: 'Unable to deliver password reset email. Please try again later or contact support.',
            });
        }
        res.json({
            success: true,
            message: `Password reset OTP sent to ${cleanEmail}. Please check your Inbox or Spam folder.`,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Customer reset password: verify OTP & update password ───────────────
router.post('/reset-password', async (req, res) => {
    try {
        const { email, otp, newPassword } = req.body;
        if (!validateEmail(email)) {
            return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
        }
        if (!validatePassword(newPassword)) {
            return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
        }
        const cleanEmail = email.trim().toLowerCase();
        const stored = resetOtpStore.get(cleanEmail);
        const isValidOtp = stored && stored.expires >= Date.now() && stored.otp === String(otp).trim();
        if (!isValidOtp) {
            return res.status(401).json({ success: false, message: 'Invalid or expired OTP code. Please request a new OTP.' });
        }
        const user = await User.findOne({ email: cleanEmail });
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }
        resetOtpStore.delete(cleanEmail);
        user.passwordHash = await bcrypt.hash(newPassword, 10);
        await user.save();
        res.json({ success: true, message: 'Password updated successfully. You can now log in.' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Customer login (Email / Phone + Password — Instant, No OTP) ─────────
router.post('/login', async (req, res) => {
    try {
        const { email, phone, password } = req.body;
        const rawIdentifier = String(email || phone || '').trim();
        if (!rawIdentifier) {
            return res.status(400).json({ success: false, message: 'Please enter your email or mobile number.' });
        }
        if (!password) {
            return res.status(400).json({ success: false, message: 'Password is required.' });
        }
        const cleanInput = rawIdentifier.toLowerCase();
        const cleanPhone = rawIdentifier.replace(/\D/g, '').slice(-10);
        const escapedInput = cleanInput.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const searchConditions = [
            { email: { $regex: new RegExp(`^${escapedInput}$`, 'i') } },
            { email: `${cleanInput}@gmail.com` },
            { phone: rawIdentifier },
        ];
        if (cleanPhone.length === 10) {
            searchConditions.push({ phone: cleanPhone }, { phone: `+91${cleanPhone}` }, { phone: `+91 ${cleanPhone}` }, { phone: `0${cleanPhone}` }, { phone: { $regex: new RegExp(cleanPhone + '$') } });
        }
        if (!rawIdentifier.includes('@')) {
            searchConditions.push({ name: { $regex: new RegExp(`^${escapedInput}$`, 'i') } });
            searchConditions.push({ email: new RegExp('^' + cleanInput.replace(/@.*$/, '') + '(@.*)?$', 'i') });
        }
        const user = await User.findOne({
            $or: searchConditions,
            isDeleted: { $ne: true },
        });
        if (!user) {
            return res.status(401).json({ success: false, message: 'Invalid email or password.' });
        }
        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
            return res.status(401).json({ success: false, message: 'Invalid email or password.' });
        }
        const token = signToken(String(user._id));
        const loyalty = await calculateCustomerLoyaltyTier(String(user._id));
        res.json({ success: true, data: { token, user: { ...user.toJSON(), ...loyalty } } });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Admin: List registered customers ─────────────────────────────────────
router.get('/users', requireAuth, requireAdmin, async (req, res) => {
    try {
        const users = await User.find({ role: 'customer', isDeleted: { $ne: true } }).sort({ createdAt: -1 }).limit(100);
        res.json({ success: true, data: users });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Admin: Soft-delete customer account ──────────────────────────────────
router.delete('/users/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const user = await User.findByIdAndUpdate(req.params.id, { isDeleted: true, deletedAt: new Date() }, { new: true });
        if (!user)
            return res.status(404).json({ success: false, message: 'User not found.' });
        res.json({ success: true, message: 'Customer removed successfully.' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Current user (session restore) ──────────────────────────────────────
router.get('/me', requireAuth, async (req, res) => {
    const user = await User.findById(req.userId);
    if (!user)
        return res.status(404).json({ success: false, message: 'User not found.' });
    const loyalty = await calculateCustomerLoyaltyTier(String(user._id));
    res.json({ success: true, data: { ...user.toJSON(), ...loyalty } });
});
// ── Update profile (name/phone/language/notification prefs) ────────────
router.patch('/me', requireAuth, async (req, res) => {
    try {
        const { name, phone, language, notifyEmail, notifySms } = req.body;
        let cleanPhone = phone;
        if (phone) {
            const check = cleanAndValidatePhone(phone);
            if (check.valid)
                cleanPhone = check.phone;
        }
        const user = await User.findByIdAndUpdate(req.userId, {
            ...(name && { name }),
            ...(cleanPhone && { phone: cleanPhone }),
            ...(language && { language }),
            ...(notifyEmail !== undefined && { notifyEmail }),
            ...(notifySms !== undefined && { notifySms }),
        }, { new: true });
        res.json({ success: true, data: user });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Change password (authenticated user) ────────────────────────────────
router.post('/change-password', requireAuth, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ success: false, message: 'Current password and new password are required.' });
        }
        if (newPassword.length < 8) {
            return res.status(400).json({ success: false, message: 'New password must be at least 8 characters long.' });
        }
        const user = await User.findById(req.userId);
        if (!user)
            return res.status(404).json({ success: false, message: 'User not found.' });
        const valid = await bcrypt.compare(currentPassword, user.passwordHash);
        if (!valid) {
            return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
        }
        user.passwordHash = await bcrypt.hash(newPassword, 10);
        await user.save();
        res.json({ success: true, message: 'Password changed successfully.' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Admin login: Credentials check + First-Time OTP / Direct Login ───────
router.post('/admin/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const cleanInput = (email ?? '').trim().toLowerCase();
        // Search admin by email or username
        const user = await User.findOne({
            $or: [
                { email: cleanInput },
                { email: `${cleanInput}@gmail.com` },
                { email: new RegExp('^' + cleanInput.replace(/@.*$/, '') + '(@.*)?$', 'i') }
            ],
            role: { $in: ['admin', 'manager'] }
        });
        if (!user) {
            return res.status(403).json({ success: false, message: 'Access Denied - Unauthorized User' });
        }
        const valid = await bcrypt.compare(password ?? '', user.passwordHash);
        if (!valid)
            return res.status(401).json({ success: false, message: 'Invalid email or password.' });
        // If admin has ALREADY completed first login with OTP, direct login without OTP!
        if (user.hasCompletedFirstLoginOtp === true) {
            const token = signToken(String(user._id));
            return res.json({
                success: true,
                requiresOtp: false,
                message: 'Admin authentication successful',
                data: { token, user }
            });
        }
        // First time admin login -> Send OTP to admin email
        const adminEmail = (user.email || `${cleanInput}@gmail.com`).toLowerCase();
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        otpStore.set(adminEmail, { otp, expires: Date.now() + 10 * 60 * 1000 });
        await sendAdminOtp(adminEmail, otp);
        res.json({
            success: true,
            requiresOtp: true,
            email: adminEmail,
            message: 'First-time login verification OTP sent to admin email.',
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Admin login step 2: verify first-time OTP, issue token ───────────────
router.post('/admin/verify-otp', async (req, res) => {
    try {
        const { email, otp } = req.body;
        const cleanInput = (email ?? '').trim().toLowerCase();
        // Find the admin user
        const user = await User.findOne({
            $or: [
                { email: cleanInput },
                { email: `${cleanInput}@gmail.com` },
                { email: new RegExp('^' + cleanInput.replace(/@.*$/, '') + '(@.*)?$', 'i') }
            ],
            role: { $in: ['admin', 'manager'] }
        });
        if (!user)
            return res.status(404).json({ success: false, message: 'Admin user not found.' });
        const adminEmail = (user.email || cleanInput).toLowerCase();
        const stored = otpStore.get(adminEmail) || otpStore.get(cleanInput);
        if (!stored || stored.expires < Date.now() || stored.otp !== String(otp).trim()) {
            return res.status(401).json({ success: false, message: 'Invalid or expired OTP' });
        }
        otpStore.delete(adminEmail);
        otpStore.delete(cleanInput);
        // Mark that admin has completed first login OTP verification!
        user.hasCompletedFirstLoginOtp = true;
        await user.save();
        const token = signToken(String(user._id));
        res.json({ success: true, data: { token, user } });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── GET /api/auth/users — Admin retrieves registered customer users ─────────
router.get('/users', requireAuth, requireAdmin, async (_req, res) => {
    try {
        const users = await User.find({ role: { $in: ['customer', 'user'] } })
            .select('-passwordHash')
            .sort({ createdAt: -1 });
        res.json({ success: true, data: users });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
export default router;
