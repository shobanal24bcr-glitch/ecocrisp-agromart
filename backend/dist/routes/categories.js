import { Router } from 'express';
import { Category } from '../models/Category';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { emitCategoryUpdate } from '../sockets/io';
const router = Router();
router.get('/', async (_req, res) => {
    const items = await Category.find({
        isActive: true,
        isDeleted: { $ne: true },
        name: { $nin: [/organic & bio/i, /non-organic/i] },
    }).sort({ sortOrder: 1 });
    res.json({ success: true, data: items });
});
router.get('/admin/all', requireAuth, requireAdmin, async (_req, res) => {
    const items = await Category.find({
        isDeleted: { $ne: true },
        name: { $nin: [/organic & bio/i, /non-organic/i] },
    }).sort({ sortOrder: 1 });
    res.json({ success: true, data: items });
});
router.post('/', requireAuth, requireAdmin, async (req, res) => {
    try {
        const category = await Category.create(req.body);
        emitCategoryUpdate('create', category);
        res.json({ success: true, data: category });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const category = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true });
        emitCategoryUpdate('update', category);
        res.json({ success: true, data: category });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        await Category.findByIdAndUpdate(req.params.id, {
            isDeleted: true,
            deletedAt: new Date(),
        });
        emitCategoryUpdate('delete', { _id: req.params.id, id: req.params.id });
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
export default router;
