import { Router } from 'express';
import { getSettings } from '../models/Settings';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { emitAdminUpdate } from '../sockets/io';
const router = Router();
// ── Public Store Settings (for Customer Checkout & Contact info) ────────────
router.get('/public', async (_req, res) => {
    try {
        const settings = await getSettings();
        res.json({
            success: true,
            data: {
                cod_enabled: settings.cod_enabled !== false,
                email_notifications: settings.email_notifications !== false,
                whatsapp_notifications: settings.whatsapp_notifications !== false,
                free_delivery_above: settings.free_delivery_above ?? 2000,
                delivery_charge: settings.delivery_charge ?? 0,
                store_name: settings.store_name || 'EcoCrisp Agromart',
                phone: settings.phone,
                email: settings.email,
                whatsapp: settings.whatsapp,
                hours: settings.hours,
                hours_ta: settings.hoursTa,
                address: settings.address,
                address_ta: settings.addressTa,
                facebook: settings.facebook,
                twitter: settings.twitter,
                instagram: settings.instagram,
            },
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to fetch settings.' });
    }
});
// ── Admin: Get all settings ────────────────────────────────────────────────
router.get('/', requireAuth, requireAdmin, async (_req, res) => {
    try {
        const settings = await getSettings();
        res.json({
            success: true,
            data: {
                cod_enabled: settings.cod_enabled !== false,
                email_notifications: settings.email_notifications !== false,
                whatsapp_notifications: settings.whatsapp_notifications !== false,
                free_delivery_above: settings.free_delivery_above ?? 2000,
                delivery_charge: settings.delivery_charge ?? 0,
                store_name: settings.store_name || 'EcoCrisp Agromart',
                gst_number: settings.gst_number || '',
                fssai_license: settings.fssai_license || '',
                business_category: settings.business_category || 'Agricultural Fertilizers',
                phone: settings.phone,
                email: settings.email,
                whatsapp: settings.whatsapp,
                hours: settings.hours,
                hours_ta: settings.hoursTa,
                address: settings.address,
                address_ta: settings.addressTa,
                facebook: settings.facebook,
                twitter: settings.twitter,
                instagram: settings.instagram,
                updated_at: settings.updatedAt,
            },
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to fetch settings.' });
    }
});
// ── Admin: Update settings ────────────────────────────────────────────────
router.patch('/', requireAuth, requireAdmin, async (req, res) => {
    try {
        const updates = req.body;
        let settings = await getSettings();
        if (updates.cod_enabled !== undefined)
            settings.cod_enabled = Boolean(updates.cod_enabled);
        if (updates.email_notifications !== undefined)
            settings.email_notifications = Boolean(updates.email_notifications);
        if (updates.whatsapp_notifications !== undefined)
            settings.whatsapp_notifications = Boolean(updates.whatsapp_notifications);
        if (updates.free_delivery_above !== undefined)
            settings.free_delivery_above = Number(updates.free_delivery_above);
        if (updates.delivery_charge !== undefined)
            settings.delivery_charge = Number(updates.delivery_charge);
        if (updates.store_name !== undefined)
            settings.store_name = String(updates.store_name);
        if (updates.gst_number !== undefined)
            settings.gst_number = String(updates.gst_number);
        if (updates.fssai_license !== undefined)
            settings.fssai_license = String(updates.fssai_license);
        if (updates.business_category !== undefined)
            settings.business_category = String(updates.business_category);
        if (updates.phone !== undefined)
            settings.phone = String(updates.phone);
        if (updates.email !== undefined)
            settings.email = String(updates.email);
        if (updates.whatsapp !== undefined)
            settings.whatsapp = String(updates.whatsapp);
        if (updates.hours !== undefined)
            settings.hours = String(updates.hours);
        if (updates.hours_ta !== undefined || updates.hoursTa !== undefined) {
            settings.hoursTa = String(updates.hours_ta || updates.hoursTa || '');
        }
        if (updates.address !== undefined)
            settings.address = String(updates.address);
        if (updates.address_ta !== undefined || updates.addressTa !== undefined) {
            settings.addressTa = String(updates.address_ta || updates.addressTa || '');
        }
        if (updates.facebook !== undefined)
            settings.facebook = String(updates.facebook);
        if (updates.twitter !== undefined)
            settings.twitter = String(updates.twitter);
        if (updates.instagram !== undefined)
            settings.instagram = String(updates.instagram);
        await settings.save();
        emitAdminUpdate('settings', 'update', settings);
        res.json({
            success: true,
            message: 'Settings updated successfully.',
            data: settings,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to update settings.' });
    }
});
export default router;
