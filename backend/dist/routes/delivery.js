import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { Notification } from '../models/Misc';
import { emitOrderUpdate, emitAdminUpdate } from '../sockets/io';
import { sendOrderStatusUpdate, sendAgentWelcomeEmail } from '../services/emailService';
import { sendMobileOtp } from '../services/smsService';
import { requireAuth, requireAdmin } from '../middleware/auth';
const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-minimum-32-chars';
// In-memory OTP store for delivery agent first-time login and admin creation
const agentLoginOtpStore = new Map();
// ─────────────────────────────────────────────────────────────────────────
// Middleware: Verify Delivery Agent JWT
// ─────────────────────────────────────────────────────────────────────────
async function requireDeliveryAgent(req, res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ success: false, message: 'Delivery agent authentication required.' });
        }
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, JWT_SECRET);
        const userId = decoded.id || decoded.sub;
        const user = await User.findById(userId);
        if (!user || (user.role !== 'delivery_agent' && user.role !== 'admin')) {
            return res.status(403).json({ success: false, message: 'Access denied. Delivery partner role required.' });
        }
        req.agent = {
            id: String(user._id),
            name: user.name,
            phone: user.phone,
            email: user.email || '',
            role: user.role,
        };
        next();
    }
    catch (err) {
        return res.status(401).json({ success: false, message: 'Invalid or expired delivery agent session.' });
    }
}
// POST /api/delivery/login — Authenticate delivery agent via Mobile Phone OR Email ID
router.post('/login', async (req, res) => {
    try {
        const { identifier, password } = req.body;
        if (!identifier || !password) {
            return res.status(400).json({ success: false, message: 'Please enter your mobile phone number or email address, and password.' });
        }
        const rawInput = String(identifier).trim();
        const cleanLower = rawInput.toLowerCase();
        const cleanPhone = rawInput.replace(/\D/g, '').slice(-10);
        const escapedEmail = cleanLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const searchConditions = [
            { email: { $regex: new RegExp(`^${escapedEmail}$`, 'i') } },
            { phone: rawInput },
            { name: { $regex: new RegExp(`^${escapedEmail}$`, 'i') } },
        ];
        if (cleanPhone.length === 10) {
            searchConditions.push({ phone: cleanPhone }, { phone: `+91${cleanPhone}` }, { phone: `+91 ${cleanPhone}` }, { phone: `0${cleanPhone}` }, { phone: { $regex: new RegExp(cleanPhone + '$') } });
        }
        const user = await User.findOne({
            $or: searchConditions,
            role: { $in: ['delivery_agent', 'admin'] },
            isDeleted: { $ne: true },
        });
        if (!user) {
            // Check if this credential belongs to a Customer or Admin without delivery role
            const anyUser = await User.findOne({
                $or: searchConditions,
                isDeleted: { $ne: true },
            });
            if (anyUser && anyUser.role === 'customer') {
                return res.status(403).json({
                    success: false,
                    message: '⚠️ This account belongs to a Customer. Please sign in via the customer portal at /login, not the delivery portal.',
                });
            }
            return res.status(401).json({ success: false, message: 'Invalid delivery agent credentials. Please check your phone number or email.' });
        }
        const isMatch = await bcrypt.compare(password, user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: 'Incorrect password.' });
        }
        // Check if First-Time Login OTP is required for delivery agents
        if (user.role === 'delivery_agent' && user.hasCompletedFirstLoginOtp === false) {
            const otp = String(Math.floor(100000 + Math.random() * 900000));
            agentLoginOtpStore.set(String(user._id), {
                otp,
                expires: Date.now() + 10 * 60 * 1000,
                phone: user.phone || '',
            });
            console.log(`[DELIVERY AUTH] First-time login OTP generated for ${user.name} (${user.phone}): ${otp}`);
            // Dispatch real SMS to registered mobile number
            let smsNotice = 'OTP generated';
            if (user.phone) {
                try {
                    const smsRes = await sendMobileOtp(user.phone, otp, user.name);
                    smsNotice = smsRes.message || 'SMS dispatched';
                }
                catch (err) {
                    console.error('[Agent SMS Dispatch Error]:', err.message);
                }
            }
            const maskedPhone = user.phone && user.phone.length >= 10
                ? `+91 ${user.phone.slice(0, 3)}•••••${user.phone.slice(-2)}`
                : user.phone || 'registered phone';
            return res.json({
                success: true,
                requiresOtp: true,
                agentId: String(user._id),
                name: user.name,
                maskedPhone,
                message: `First-time verification OTP sent via SMS to ${maskedPhone}.`,
                devOtp: otp, // For rapid testing / fallback if SMS gateway has no balance
            });
        }
        // Direct Login (First login already verified)
        const token = jwt.sign({ id: user._id, sub: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
        res.json({
            success: true,
            requiresOtp: false,
            token,
            agent: {
                id: String(user._id),
                name: user.name,
                phone: user.phone,
                email: user.email,
                role: user.role,
            },
        });
    }
    catch (err) {
        console.error('Delivery login error:', err);
        res.status(500).json({ success: false, message: err.message || 'Login failed.' });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// POST /api/delivery/verify-first-login-otp
// ─────────────────────────────────────────────────────────────────────────
router.post('/verify-first-login-otp', async (req, res) => {
    try {
        const { agentId, otp } = req.body;
        if (!agentId || !otp) {
            return res.status(400).json({ success: false, message: 'Agent ID and OTP are required.' });
        }
        const stored = agentLoginOtpStore.get(String(agentId));
        if (!stored || stored.expires < Date.now() || stored.otp !== String(otp).trim()) {
            return res.status(401).json({ success: false, message: 'Invalid or expired OTP code. Please check your SMS or resend code.' });
        }
        // Clear consumed OTP
        agentLoginOtpStore.delete(String(agentId));
        const user = await User.findById(agentId);
        if (!user || user.role !== 'delivery_agent') {
            return res.status(404).json({ success: false, message: 'Delivery agent not found.' });
        }
        // Mark first-time OTP verified
        user.hasCompletedFirstLoginOtp = true;
        await user.save();
        const token = jwt.sign({ id: user._id, sub: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
        res.json({
            success: true,
            message: 'Mobile verification complete! Welcome to Delivery Portal.',
            token,
            agent: {
                id: String(user._id),
                name: user.name,
                phone: user.phone,
                email: user.email,
                role: user.role,
            },
        });
    }
    catch (err) {
        console.error('Verify first-login OTP error:', err);
        res.status(500).json({ success: false, message: err.message || 'Verification failed.' });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// POST /api/delivery/resend-first-login-otp
// ─────────────────────────────────────────────────────────────────────────
router.post('/resend-first-login-otp', async (req, res) => {
    try {
        const { agentId } = req.body;
        if (!agentId) {
            return res.status(400).json({ success: false, message: 'Agent ID is required.' });
        }
        const user = await User.findById(agentId);
        if (!user || user.role !== 'delivery_agent') {
            return res.status(404).json({ success: false, message: 'Delivery agent not found.' });
        }
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        agentLoginOtpStore.set(String(user._id), {
            otp,
            expires: Date.now() + 10 * 60 * 1000,
            phone: user.phone || '',
        });
        console.log(`[DELIVERY AUTH] Resending OTP for ${user.name} (${user.phone}): ${otp}`);
        if (user.phone) {
            await sendMobileOtp(user.phone, otp, user.name).catch((err) => {
                console.error('[SMS Resend Error]:', err.message);
            });
        }
        if (user.email) {
            await sendAgentWelcomeEmail(user.email, user.name, user.phone, otp).catch((err) => {
                console.error('[Email Resend Error]:', err.message);
            });
        }
        const maskedPhone = user.phone && user.phone.length >= 10
            ? `+91 ${user.phone.slice(0, 3)}•••••${user.phone.slice(-2)}`
            : user.phone || 'registered phone';
        res.json({
            success: true,
            message: `A fresh OTP has been sent via SMS to ${maskedPhone}.`,
            devOtp: otp,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Resend failed.' });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// ADMIN AGENT MANAGEMENT ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────
// GET /api/delivery/admin/agents — List all delivery agents with active/completed order metrics
router.get('/admin/agents', requireAuth, requireAdmin, async (_req, res) => {
    try {
        const agents = await User.find({ role: 'delivery_agent', isDeleted: { $ne: true } })
            .select('_id name phone email hasCompletedFirstLoginOtp createdAt updatedAt')
            .sort({ createdAt: -1 });
        const agentsWithStats = await Promise.all(agents.map(async (agent) => {
            const agentFilter = {
                $or: [
                    { assignedAgent: agent._id },
                    { assignedAgent: String(agent._id) },
                    { assignedAgentName: agent.name },
                    { assignedAgentPhone: agent.phone },
                    { pickupAgent: agent._id },
                    { pickupAgentName: agent.name },
                ],
            };
            const activeOrdersCount = await Order.countDocuments({
                ...agentFilter,
                status: { $in: ['processing', 'shipped', 'out_for_delivery', 'return_approved'] },
            });
            const deliveredOrdersCount = await Order.countDocuments({
                $or: [
                    { assignedAgent: agent._id },
                    { assignedAgent: String(agent._id) },
                    { assignedAgentName: agent.name },
                    { assignedAgentPhone: agent.phone },
                ],
                status: 'delivered',
            });
            const returnedOrdersCount = await Order.countDocuments({
                ...agentFilter,
                status: 'returned',
            });
            return {
                id: String(agent._id),
                _id: String(agent._id),
                name: agent.name,
                phone: agent.phone,
                email: agent.email || '',
                hasCompletedFirstLoginOtp: Boolean(agent.hasCompletedFirstLoginOtp),
                createdAt: agent.createdAt,
                activeOrdersCount,
                deliveredOrdersCount,
                returnedOrdersCount,
            };
        }));
        res.json({ success: true, data: agentsWithStats });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/delivery/admin/agents/:id/orders — Get all orders (active & completed) assigned to an agent
router.get('/admin/agents/:id/orders', requireAuth, requireAdmin, async (req, res) => {
    try {
        const agent = await User.findById(req.params.id);
        if (!agent) {
            return res.status(404).json({ success: false, message: 'Agent not found.' });
        }
        const orders = await Order.find({
            $or: [
                { assignedAgent: agent._id },
                { assignedAgent: String(agent._id) },
                { assignedAgentName: agent.name },
                { assignedAgentPhone: agent.phone },
                { pickupAgent: agent._id },
                { pickupAgentName: agent.name },
            ],
        })
            .select('orderNumber status paymentMethod paymentStatus total deliveryName deliveryPhone deliveryEmail deliveryAddress deliveryVillage deliveryDistrict deliveryState deliveryPincode items statusHistory deliveredAt returnStatus returnPickedUpAt createdAt')
            .sort({ createdAt: -1 });
        res.json({
            success: true,
            agent: {
                id: String(agent._id),
                name: agent.name,
                phone: agent.phone,
                email: agent.email,
            },
            data: orders,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/delivery/admin/agents — Create new delivery agent with phone, password & optional SMS dispatch
router.post('/admin/agents', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { name, phone, email, password, sendOtpNow } = req.body;
        if (!name || typeof name !== 'string' || name.trim().length < 2) {
            return res.status(400).json({ success: false, message: 'Please enter a valid agent name (min 2 characters).' });
        }
        const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
        if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
            return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit Indian mobile number.' });
        }
        if (!password || String(password).length < 6) {
            return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
        }
        // Check existing phone across ALL roles (Customer, Admin, Delivery Agent)
        const existingPhone = await User.findOne({
            $or: [
                { phone: cleanPhone },
                { phone: `+91${cleanPhone}` },
                { phone: `+91 ${cleanPhone}` },
                { phone: `0${cleanPhone}` },
                { phone: { $regex: new RegExp(cleanPhone + '$') } },
            ],
            isDeleted: { $ne: true },
        });
        if (existingPhone) {
            if (existingPhone.role === 'customer') {
                return res.status(409).json({
                    success: false,
                    message: `⚠️ Mobile number +91 ${cleanPhone} is already registered to a Customer account. Delivery agents cannot share mobile numbers with customers. Please provide a different number.`,
                });
            }
            if (existingPhone.role === 'admin' || existingPhone.role === 'manager') {
                return res.status(409).json({
                    success: false,
                    message: `⚠️ Mobile number +91 ${cleanPhone} is already registered to an Administrator. Please provide a separate mobile number for this delivery agent.`,
                });
            }
            return res.status(409).json({
                success: false,
                message: `⚠️ Mobile number +91 ${cleanPhone} is already registered to another delivery agent.`,
            });
        }
        // Check existing email if provided across ALL roles
        let finalEmail = email ? String(email).trim().toLowerCase() : '';
        if (finalEmail) {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(finalEmail)) {
                return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
            }
            const escapedEmail = finalEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const existingEmail = await User.findOne({
                email: { $regex: new RegExp(`^${escapedEmail}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (existingEmail) {
                if (existingEmail.role === 'customer') {
                    return res.status(409).json({
                        success: false,
                        message: `⚠️ Email ID (${finalEmail}) is already registered to a Customer account. Delivery agents cannot share email addresses with customers. Please use a unique email ID.`,
                    });
                }
                if (existingEmail.role === 'admin' || existingEmail.role === 'manager') {
                    return res.status(409).json({
                        success: false,
                        message: `⚠️ Email ID (${finalEmail}) is already registered to an Administrator. Delivery agents cannot share email addresses with admins. Please use a unique email ID.`,
                    });
                }
                return res.status(409).json({
                    success: false,
                    message: `⚠️ Email ID (${finalEmail}) is already registered to another delivery agent.`,
                });
            }
        }
        else {
            finalEmail = `${cleanPhone}@agent.ecocrisp.com`;
        }
        const passwordHash = await bcrypt.hash(password, 10);
        const agent = await User.create({
            name: name.trim(),
            phone: cleanPhone,
            email: finalEmail,
            passwordHash,
            role: 'delivery_agent',
            language: 'en',
            notifyEmail: Boolean(email),
            notifySms: true,
            hasCompletedFirstLoginOtp: false, // Requires first-time OTP verification upon login!
        });
        // Generate initial verification OTP
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        agentLoginOtpStore.set(String(agent._id), {
            otp,
            expires: Date.now() + 24 * 60 * 60 * 1000, // Valid 24h
            phone: cleanPhone,
        });
        console.log(`[DELIVERY AGENT CREATED] ID: ${agent._id}, Phone: ${cleanPhone}, First-login OTP: ${otp}`);
        let smsDispatched = false;
        let emailDispatched = false;
        if (sendOtpNow !== false) {
            try {
                await sendMobileOtp(cleanPhone, otp, agent.name);
                smsDispatched = true;
            }
            catch (err) {
                console.error('[SMS Dispatch Error during Agent Creation]:', err.message);
            }
            if (finalEmail) {
                try {
                    await sendAgentWelcomeEmail(finalEmail, agent.name, cleanPhone, otp, password);
                    emailDispatched = true;
                }
                catch (err) {
                    console.error('[Email Dispatch Error during Agent Creation]:', err.message);
                }
            }
        }
        emitAdminUpdate('delivery_agents', 'create', agent);
        res.status(201).json({
            success: true,
            message: `Delivery agent ${agent.name} created successfully! Verification OTP generated and sent to +91 ${cleanPhone}.`,
            data: {
                id: String(agent._id),
                _id: String(agent._id),
                name: agent.name,
                phone: agent.phone,
                email: agent.email,
                hasCompletedFirstLoginOtp: false,
                createdAt: agent.createdAt,
                activeOrdersCount: 0,
                deliveredOrdersCount: 0,
                devOtp: otp,
                smsDispatched,
            },
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/delivery/admin/agents/:id/reset-password — Reset password & trigger re-verification
router.post('/admin/agents/:id/reset-password', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { newPassword, requireOtpAgain } = req.body;
        if (!newPassword || String(newPassword).length < 6) {
            return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
        }
        const agent = await User.findOne({ _id: req.params.id, role: 'delivery_agent', isDeleted: { $ne: true } });
        if (!agent) {
            return res.status(404).json({ success: false, message: 'Delivery agent not found.' });
        }
        agent.passwordHash = await bcrypt.hash(newPassword, 10);
        let devOtp = '';
        if (requireOtpAgain) {
            agent.hasCompletedFirstLoginOtp = false;
            const otp = String(Math.floor(100000 + Math.random() * 900000));
            devOtp = otp;
            agentLoginOtpStore.set(String(agent._id), {
                otp,
                expires: Date.now() + 24 * 60 * 60 * 1000,
                phone: agent.phone,
            });
            if (agent.phone) {
                await sendMobileOtp(agent.phone, otp, agent.name).catch(() => { });
            }
        }
        await agent.save();
        emitAdminUpdate('delivery_agents', 'update');
        res.json({
            success: true,
            message: `Password reset successfully for ${agent.name}.`,
            devOtp,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// DELETE /api/delivery/admin/agents/:id — Remove agent
router.delete('/admin/agents/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const agent = await User.findOneAndUpdate({ _id: req.params.id, role: 'delivery_agent' }, { isDeleted: true, deletedAt: new Date() }, { new: true });
        if (!agent) {
            return res.status(404).json({ success: false, message: 'Delivery agent not found.' });
        }
        emitAdminUpdate('delivery_agents', 'delete', { id: req.params.id });
        res.json({ success: true, message: `Delivery agent ${agent.name} removed successfully.` });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/delivery/admin/agents/:id/activation-status — Inspect pending task & OTP info
router.get('/admin/agents/:id/activation-status', requireAuth, requireAdmin, async (req, res) => {
    try {
        const agent = await User.findOne({ _id: req.params.id, role: 'delivery_agent', isDeleted: { $ne: true } });
        if (!agent) {
            return res.status(404).json({ success: false, message: 'Delivery agent not found.' });
        }
        const stored = agentLoginOtpStore.get(String(agent._id));
        const isPending = !agent.hasCompletedFirstLoginOtp;
        res.json({
            success: true,
            data: {
                agentId: String(agent._id),
                name: agent.name,
                phone: agent.phone,
                email: agent.email || '',
                hasCompletedFirstLoginOtp: Boolean(agent.hasCompletedFirstLoginOtp),
                isPending,
                pendingTask: isPending ? 'first_login_otp_verification' : 'none',
                taskTitle: isPending ? 'Mobile & Email OTP Verification' : 'Completed',
                activeOtp: stored && stored.expires > Date.now() ? stored.otp : null,
                expiresAt: stored ? stored.expires : null,
            },
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/delivery/admin/agents/:id/send-activation-otp — Resend fresh OTP to both Mobile and Email
router.post('/admin/agents/:id/send-activation-otp', requireAuth, requireAdmin, async (req, res) => {
    try {
        const agent = await User.findOne({ _id: req.params.id, role: 'delivery_agent', isDeleted: { $ne: true } });
        if (!agent) {
            return res.status(404).json({ success: false, message: 'Delivery agent not found.' });
        }
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        agentLoginOtpStore.set(String(agent._id), {
            otp,
            expires: Date.now() + 24 * 60 * 60 * 1000,
            phone: agent.phone || '',
            email: agent.email || '',
        });
        let smsSent = false;
        let emailSent = false;
        if (agent.phone) {
            try {
                await sendMobileOtp(agent.phone, otp, agent.name);
                smsSent = true;
            }
            catch (err) {
                console.error('[SMS Dispatch Error]:', err.message);
            }
        }
        if (agent.email) {
            try {
                await sendAgentWelcomeEmail(agent.email, agent.name, agent.phone, otp);
                emailSent = true;
            }
            catch (err) {
                console.error('[Email Dispatch Error]:', err.message);
            }
        }
        const targets = [];
        if (agent.phone)
            targets.push(`SMS to +91 ${agent.phone}`);
        if (agent.email)
            targets.push(`Email to ${agent.email}`);
        res.json({
            success: true,
            message: `Fresh verification OTP code sent via ${targets.join(' & ')}.`,
            data: {
                devOtp: otp,
                phone: agent.phone,
                email: agent.email,
                smsSent,
                emailSent,
            },
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/delivery/admin/agents/:id/complete-activation — Complete verification via OTP or Admin direct approval
router.post('/admin/agents/:id/complete-activation', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { otp, directActivate } = req.body;
        const agent = await User.findOne({ _id: req.params.id, role: 'delivery_agent', isDeleted: { $ne: true } });
        if (!agent) {
            return res.status(404).json({ success: false, message: 'Delivery agent not found.' });
        }
        if (agent.hasCompletedFirstLoginOtp) {
            return res.json({ success: true, message: 'Agent is already active and verified.' });
        }
        // If not direct admin activation, validate OTP
        if (!directActivate) {
            const stored = agentLoginOtpStore.get(String(agent._id));
            if (!otp) {
                return res.status(400).json({ success: false, message: 'Please enter the 6-digit OTP code or choose Direct Activation.' });
            }
            if (!stored || stored.expires < Date.now() || stored.otp !== String(otp).trim()) {
                return res.status(400).json({ success: false, message: 'Invalid or expired OTP code. Please enter the correct code or click Resend.' });
            }
        }
        // Mark as verified and active
        agent.hasCompletedFirstLoginOtp = true;
        await agent.save();
        agentLoginOtpStore.delete(String(agent._id));
        emitAdminUpdate('delivery_agents', 'update', {
            id: String(agent._id),
            hasCompletedFirstLoginOtp: true,
        });
        res.json({
            success: true,
            message: `Agent ${agent.name} has been successfully verified and activated!`,
            data: {
                id: String(agent._id),
                hasCompletedFirstLoginOtp: true,
            },
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// GET /api/delivery/me — verify active session
// ─────────────────────────────────────────────────────────────────────────
router.get('/me', requireDeliveryAgent, async (req, res) => {
    res.json({ success: true, data: req.agent });
});
// ─────────────────────────────────────────────────────────────────────────
// GET /api/delivery/orders — orders assigned to this delivery agent
// ─────────────────────────────────────────────────────────────────────────
router.get('/orders', requireDeliveryAgent, async (req, res) => {
    try {
        // If admin is inspecting, show all shipped/out_for_delivery/delivered, otherwise agent's orders
        const query = req.agent?.role === 'admin'
            ? { status: { $in: ['shipped', 'out_for_delivery', 'delivered'] } }
            : { assignedAgent: req.agent?.id };
        const orders = await Order.find(query)
            .select('orderNumber status paymentMethod paymentStatus total deliveryName deliveryPhone deliveryEmail deliveryAddress deliveryVillage deliveryDistrict deliveryState deliveryPincode items statusHistory deliveredAt createdAt')
            .sort({ createdAt: -1 });
        res.json({ success: true, data: orders });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// POST /api/delivery/orders/:id/out-for-delivery
// ─────────────────────────────────────────────────────────────────────────
router.post('/orders/:id/out-for-delivery', requireDeliveryAgent, async (req, res) => {
    try {
        const order = await Order.findById(req.params.id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        if (req.agent?.role !== 'admin' && String(order.assignedAgent) !== req.agent?.id) {
            return res.status(403).json({ success: false, message: 'This order is not assigned to you.' });
        }
        order.status = 'out_for_delivery';
        order.statusHistory.push({
            status: 'out_for_delivery',
            note: `Delivery partner ${req.agent.name} is on the way for doorstep delivery.`,
            createdAt: new Date(),
        });
        await order.save();
        emitOrderUpdate(String(order._id), order);
        emitAdminUpdate('orders', 'update', order);
        emitAdminUpdate('delivery_agents', 'update');
        await Notification.create({
            user: order.user,
            type: 'order_update',
            title: '🛵 Out for Delivery!',
            message: `Your order ${order.orderNumber} is out for delivery with ${req.agent.name}. Please keep your 4-digit Delivery OTP ready.`,
            link: `/track/${order._id}`,
        });
        try {
            await sendOrderStatusUpdate({
                customer_email: order.deliveryEmail,
                customer_name: order.deliveryName,
                order_number: order.orderNumber,
                status: 'out_for_delivery',
                status_label: 'Out for Delivery',
            });
        }
        catch { }
        res.json({ success: true, message: 'Order is now Out for Delivery.', data: order });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// POST /api/delivery/orders/:id/complete — verify customer OTP & deliver
// ─────────────────────────────────────────────────────────────────────────
router.post('/orders/:id/complete', requireDeliveryAgent, async (req, res) => {
    try {
        const { otp } = req.body;
        if (!otp) {
            return res.status(400).json({ success: false, message: 'Please enter the 4-digit Customer Delivery OTP.' });
        }
        const order = await Order.findById(req.params.id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        if (req.agent?.role !== 'admin' && String(order.assignedAgent) !== req.agent?.id) {
            return res.status(403).json({ success: false, message: 'This order is not assigned to you.' });
        }
        if (order.status === 'delivered') {
            return res.status(400).json({ success: false, message: 'This order has already been marked as Delivered.' });
        }
        // Strict 4-Digit Customer OTP Verification
        const cleanOtp = String(otp).trim();
        if (cleanOtp !== String(order.deliveryOtp)) {
            return res.status(400).json({
                success: false,
                message: '⚠️ Invalid OTP! The code entered does not match the customer OTP. Please ask the customer to check their Order Tracking screen or SMS.',
            });
        }
        order.status = 'delivered';
        order.deliveredAt = new Date();
        if (order.paymentMethod === 'cod') {
            order.paymentStatus = 'paid';
            order.paidAt = new Date();
        }
        order.statusHistory.push({
            status: 'delivered',
            note: `Package handed over safely by delivery partner ${req.agent.name}. Verified with Customer OTP (${cleanOtp}).`,
            createdAt: new Date(),
        });
        await order.save();
        // Instant real-time Socket.io broadcast to Admin and Customer
        emitOrderUpdate(String(order._id), order);
        emitAdminUpdate('orders', 'update', order);
        emitAdminUpdate('delivery_agents', 'update');
        await Notification.create({
            user: order.user,
            type: 'order_update',
            title: '✓ Order Delivered!',
            message: `Your order ${order.orderNumber} has been safely delivered by ${req.agent.name}. Thank you for choosing EcoCrisp Agromart!`,
            link: `/track/${order._id}`,
        });
        try {
            await sendOrderStatusUpdate({
                customer_email: order.deliveryEmail,
                customer_name: order.deliveryName,
                order_number: order.orderNumber,
                status: 'delivered',
                status_label: 'Delivered',
            });
        }
        catch { }
        res.json({
            success: true,
            message: '✓ Order delivered successfully with OTP verification!',
            data: order,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// GET /api/delivery/returns — return pickups assigned to the logged-in agent
// ─────────────────────────────────────────────────────────────────────────
router.get('/returns', requireDeliveryAgent, async (req, res) => {
    try {
        const isSuperAdmin = req.agent?.role === 'admin';
        const query = isSuperAdmin
            ? { status: 'return_approved' }
            : {
                status: 'return_approved',
                $or: [{ pickupAgent: req.agent?.id }, { assignedAgent: req.agent?.id }],
            };
        const orders = await Order.find(query).sort({ updatedAt: -1 });
        res.json({ success: true, data: orders });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// POST /api/delivery/returns/:id/complete — Agent collects package & handles refund
// ─────────────────────────────────────────────────────────────────────────
router.post('/returns/:id/complete', requireDeliveryAgent, async (req, res) => {
    try {
        const { otp } = req.body;
        if (!otp) {
            return res.status(400).json({ success: false, message: 'Please enter the 4-digit Customer Return OTP.' });
        }
        const order = await Order.findById(req.params.id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        if (req.agent?.role !== 'admin' &&
            String(order.pickupAgent) !== req.agent?.id &&
            String(order.assignedAgent) !== req.agent?.id) {
            return res.status(403).json({ success: false, message: 'This return pickup is not assigned to you.' });
        }
        if (order.status === 'returned') {
            return res.status(400).json({ success: false, message: 'This return has already been marked as Returned.' });
        }
        // Verify Return OTP
        const cleanOtp = String(otp).trim();
        const expectedOtp = String(order.returnOtp || order.deliveryOtp || '');
        if (cleanOtp !== expectedOtp) {
            return res.status(400).json({
                success: false,
                message: '⚠️ Invalid Return OTP! Please enter the 4-digit Return OTP displayed on the customer tracking/orders screen.',
            });
        }
        // Restock returned items to farm inventory
        for (const item of order.items) {
            if (item.product) {
                await Product.findByIdAndUpdate(item.product, { $inc: { stock: Math.abs(item.quantity) } });
            }
        }
        const isCod = order.paymentMethod === 'cod';
        order.status = 'returned';
        order.returnStatus = 'completed';
        order.returnPickedUpAt = new Date();
        order.refundAmount = order.total;
        let refundMessage = '';
        if (isCod) {
            // COD: Instant Doorstep Cash Handover
            order.refundStatus = 'refunded';
            refundMessage = `Doorstep Cash Handover: Our delivery partner has collected the returned package and handed over cash refund of ₹${order.total} to you at your doorstep. Return completed!`;
            order.statusHistory.push({
                status: 'returned',
                note: `Return completed & package collected by ${req.agent?.name}. Cash refund of ₹${order.total} handed over to customer at doorstep.`,
                createdAt: new Date(),
            });
        }
        else {
            // Online: 3-4 Days Bank Refund
            order.refundStatus = 'processing';
            refundMessage = `Online Refund Initiated: Our delivery partner has collected the returned package. Your refund of ₹${order.total} has been initiated to your original payment method and will reflect in your account within 3-4 business days.`;
            order.statusHistory.push({
                status: 'returned',
                note: `Return completed & package collected by ${req.agent?.name}. Online refund of ₹${order.total} initiated (credits within 3-4 business days).`,
                createdAt: new Date(),
            });
        }
        await order.save();
        // Notify customer
        await Notification.create({
            user: order.user,
            type: 'order_update',
            title: isCod ? '✓ Return & Cash Refund Completed' : '✓ Return Picked Up — Refund in 3-4 Days',
            message: refundMessage,
            link: `/orders`,
        });
        emitOrderUpdate(String(order._id), order);
        emitAdminUpdate('orders', 'update', order);
        emitAdminUpdate('inventory', 'update');
        try {
            await sendOrderStatusUpdate({
                customer_email: order.deliveryEmail,
                customer_name: order.deliveryName,
                order_number: order.orderNumber,
                status: 'returned',
                status_label: isCod ? 'Return Picked Up & Cash Refunded' : 'Return Picked Up & Refund Processing (3-4 Days)',
            });
        }
        catch { }
        res.json({
            success: true,
            message: isCod
                ? `✓ Return pickup complete! Handed over ₹${order.total} cash to customer.`
                : `✓ Return pickup complete! Online refund of ₹${order.total} initiated (3-4 business days).`,
            data: order,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
export default router;
