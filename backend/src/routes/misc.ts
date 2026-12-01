import { Router } from 'express';
import { Notification, Wishlist, ServicePincode } from '../models/Misc';
import { Address } from '../models/Address';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();

// ── Notifications ────────────────────────────────────────────────────────
router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  const items = await Notification.find({ user: req.userId }).sort({ createdAt: -1 }).limit(50);
  res.json({ success: true, data: items });
});

router.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  await Notification.findOneAndUpdate({ _id: req.params.id, user: req.userId }, { isRead: true });
  res.json({ success: true });
});

router.patch('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  await Notification.updateMany({ user: req.userId, isRead: false }, { isRead: true });
  res.json({ success: true });
});

// ── Wishlist ─────────────────────────────────────────────────────────────
router.get('/wishlist', requireAuth, async (req: AuthRequest, res) => {
  const items = await Wishlist.find({ user: req.userId }).populate('product');
  res.json({ success: true, data: items });
});

router.post('/wishlist/:productId', requireAuth, async (req: AuthRequest, res) => {
  try {
    await Wishlist.findOneAndUpdate(
      { user: req.userId, product: req.params.productId },
      { user: req.userId, product: req.params.productId },
      { upsert: true }
    );
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/wishlist/:productId', requireAuth, async (req: AuthRequest, res) => {
  await Wishlist.findOneAndDelete({ user: req.userId, product: req.params.productId });
  res.json({ success: true });
});

// ── Addresses ────────────────────────────────────────────────────────────
router.get('/addresses', requireAuth, async (req: AuthRequest, res) => {
  const items = await Address.find({ user: req.userId }).sort({ isDefault: -1, createdAt: -1 });
  res.json({ success: true, data: items });
});

router.post('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.body.isDefault) {
      await Address.updateMany({ user: req.userId }, { isDefault: false });
    }
    const count = await Address.countDocuments({ user: req.userId });
    const isFirst = count === 0;
    const address = await Address.create({
      ...req.body,
      user: req.userId,
      isDefault: req.body.isDefault ?? isFirst,
    });
    res.json({ success: true, data: address });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.body.isDefault) {
      await Address.updateMany({ user: req.userId, _id: { $ne: req.params.id } }, { isDefault: false });
    }
    const address = await Address.findOneAndUpdate({ _id: req.params.id, user: req.userId }, req.body, { new: true });
    res.json({ success: true, data: address });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  await Address.findOneAndDelete({ _id: req.params.id, user: req.userId });
  res.json({ success: true });
});

// ── Pincode serviceability check (public) ───────────────────────────────
router.get('/pincodes', async (_req, res) => {
  try {
    const items = await ServicePincode.find({ isServiceable: true }).sort({ district: 1, pincode: 1 });
    res.json({ success: true, data: items });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/pincode/:pincode', async (req, res) => {
  const entry = await ServicePincode.findOne({ pincode: req.params.pincode, isServiceable: true });
  if (!entry) return res.status(404).json({ success: false, message: 'Delivery not available for this pincode.' });
  res.json({ success: true, data: entry });
});

export default router;
