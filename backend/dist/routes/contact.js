import { Router } from 'express';
import { ContactMessage, Notification } from '../models/Misc';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { emitAdminUpdate, emitContactMessageUpdate, emitUserNotification } from '../sockets/io';
import { emailService } from '../services/emailService';
const router = Router();
// ── Customer: Submit new contact message (GATED WITH LOGIN) ───────────────
router.post('/messages', requireAuth, async (req, res) => {
    try {
        const { name, email, phone, subject, message } = req.body;
        if (!name || !email || !message) {
            return res.status(400).json({ success: false, message: 'Name, email, and message are required.' });
        }
        const contactMsg = await ContactMessage.create({
            user: req.userId,
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phone: phone ? phone.trim() : '',
            subject: (subject || 'General Enquiry').trim(),
            message: message.trim(),
            messages: [
                {
                    sender: 'customer',
                    senderName: name.trim(),
                    message: message.trim(),
                    createdAt: new Date(),
                },
            ],
            status: 'pending',
        });
        emitAdminUpdate('contact_messages', 'create', contactMsg);
        emitContactMessageUpdate(contactMsg);
        res.json({
            success: true,
            message: 'Your message has been sent successfully. Our support team will review and reply to you shortly.',
            data: contactMsg,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to submit contact message.' });
    }
});
// ── Customer: Reply back in an existing thread ───────────────────────────
router.post('/messages/:id/customer-reply', requireAuth, async (req, res) => {
    try {
        const { reply } = req.body;
        if (!reply || !reply.trim()) {
            return res.status(400).json({ success: false, message: 'Reply text is required.' });
        }
        const msg = await ContactMessage.findOne({ _id: req.params.id, user: req.userId });
        if (!msg) {
            return res.status(404).json({ success: false, message: 'Contact thread not found.' });
        }
        // Ensure messages array exists
        if (!msg.messages || msg.messages.length === 0) {
            msg.messages = [
                {
                    sender: 'customer',
                    senderName: msg.name,
                    message: msg.message,
                    createdAt: msg.createdAt || new Date(),
                },
            ];
            if (msg.adminReply) {
                msg.messages.push({
                    sender: 'admin',
                    senderName: 'EcoCrisp Support',
                    message: msg.adminReply,
                    createdAt: msg.repliedAt || new Date(),
                });
            }
        }
        msg.messages.push({
            sender: 'customer',
            senderName: msg.name,
            message: reply.trim(),
            createdAt: new Date(),
        });
        msg.status = 'pending'; // Re-open or mark pending so Admin sees customer replied!
        await msg.save();
        emitAdminUpdate('contact_messages', 'update', msg);
        emitContactMessageUpdate(msg);
        res.json({
            success: true,
            message: 'Your reply has been sent.',
            data: msg,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Customer: View my submitted messages ─────────────────────────────────
router.get('/messages/my', requireAuth, async (req, res) => {
    try {
        const messages = await ContactMessage.find({ user: req.userId }).sort({ createdAt: -1 });
        res.json({ success: true, data: messages });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Admin: View all customer messages ─────────────────────────────────────
router.get('/messages/admin/all', requireAuth, requireAdmin, async (_req, res) => {
    try {
        const messages = await ContactMessage.find()
            .populate('user', 'name email phone avatar')
            .populate('repliedBy', 'name email')
            .sort({ createdAt: -1 });
        res.json({ success: true, data: messages });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Admin: Reply to customer message ───────────────────────────────────────
router.post('/messages/:id/reply', requireAuth, requireAdmin, async (req, res) => {
    try {
        const reply = (req.body.reply || req.body.message || req.body.response || '').trim();
        if (!reply) {
            return res.status(400).json({ success: false, message: 'Reply text is required.' });
        }
        const msg = await ContactMessage.findById(req.params.id).populate('user', 'name email phone');
        if (!msg) {
            return res.status(404).json({ success: false, message: 'Contact message not found.' });
        }
        // Ensure messages array exists
        if (!msg.messages || msg.messages.length === 0) {
            msg.messages = [
                {
                    sender: 'customer',
                    senderName: msg.name,
                    message: msg.message,
                    createdAt: msg.createdAt || new Date(),
                },
            ];
            if (msg.adminReply) {
                msg.messages.push({
                    sender: 'admin',
                    senderName: 'EcoCrisp Support',
                    message: msg.adminReply,
                    createdAt: msg.repliedAt || new Date(),
                });
            }
        }
        msg.messages.push({
            sender: 'admin',
            senderName: 'EcoCrisp Support',
            message: reply.trim(),
            createdAt: new Date(),
        });
        msg.adminReply = reply.trim();
        msg.repliedAt = new Date();
        msg.repliedBy = req.userId;
        msg.status = 'responded';
        await msg.save();
        // 1. Create In-App Notification for customer
        const targetUserId = String(msg.user?._id || msg.user);
        if (targetUserId) {
            const notif = await Notification.create({
                user: targetUserId,
                type: 'system',
                title: `EcoCrisp Support Replied: "${msg.subject}"`,
                message: reply.trim().slice(0, 200),
                link: '/contact',
            });
            emitUserNotification(targetUserId, notif);
        }
        // 2. Send email notification to customer
        if (msg.email) {
            await emailService.sendContactReplyEmail({
                to: msg.email,
                customerName: msg.name || 'Customer',
                subject: msg.subject || 'Support Message',
                originalMessage: msg.message,
                replyMessage: reply.trim(),
            });
        }
        emitAdminUpdate('contact_messages', 'update', msg);
        emitContactMessageUpdate(msg);
        res.json({
            success: true,
            message: 'Reply sent to customer successfully.',
            data: msg,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Admin: Update message status (e.g. mark closed / pending) ─────────────
router.patch('/messages/:id/status', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { status } = req.body;
        if (!['pending', 'responded', 'closed'].includes(status)) {
            return res.status(400).json({ success: false, message: 'Invalid status.' });
        }
        const msg = await ContactMessage.findByIdAndUpdate(req.params.id, { status }, { new: true });
        if (!msg)
            return res.status(404).json({ success: false, message: 'Message not found.' });
        emitAdminUpdate('contact_messages', 'update', msg);
        emitContactMessageUpdate(msg);
        res.json({ success: true, data: msg });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
export default router;
