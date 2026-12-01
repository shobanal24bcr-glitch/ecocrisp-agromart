import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Offer, BulkRequest, Notification } from '../models/Misc';
import { CommunityPost, NewsArticle, NewsBookmark } from '../models/Community';
import { User } from '../models/User';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { emitAdminUpdate, emitNewsArticleUpdate, emitOfferUpdate, emitCommunityUpdate, emitAdminNewBulk, emitUserNotification } from '../sockets/io';
const router = Router();
// Ensure uploads/news folder exists
const newsUploadDir = path.join(process.cwd(), 'uploads', 'news');
if (!fs.existsSync(newsUploadDir)) {
    fs.mkdirSync(newsUploadDir, { recursive: true });
}
const newsStorage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, newsUploadDir);
    },
    filename: (_req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
        cb(null, `news-${uniqueSuffix}${ext}`);
    },
});
const newsUpload = multer({
    storage: newsStorage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (_req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        }
        else {
            cb(new Error('Only image files (JPG, PNG, WEBP, GIF, SVG) are allowed'));
        }
    },
});
// POST /api/news/upload-image & /api/content/news/upload-image
router.post('/news/upload-image', requireAuth, requireAdmin, (req, res) => {
    newsUpload.single('image')(req, res, (err) => {
        if (err) {
            return res.status(400).json({ success: false, message: err.message || 'Image upload failed' });
        }
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'No image file provided' });
        }
        const host = req.get('host');
        const protocol = req.protocol;
        const imageUrl = `${protocol}://${host}/uploads/news/${req.file.filename}`;
        res.json({
            success: true,
            data: {
                imageUrl,
                filename: req.file.filename,
            },
        });
    });
});
// ── Offers ───────────────────────────────────────────────────────────────
export async function checkAndSyncOfferValidity() {
    const now = new Date();
    try {
        // 1. Auto-disable expired offers
        const expiredOffers = await Offer.find({
            isDeleted: { $ne: true },
            isActive: true,
            validUntil: { $exists: true, $ne: null, $lte: now },
        });
        for (const exp of expiredOffers) {
            exp.isActive = false;
            await exp.save();
            emitOfferUpdate('update', exp);
        }
        // 2. Check for offers expiring soon (<= 2 hours remaining) and notify customers
        const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60 * 1000);
        const endingSoonOffers = await Offer.find({
            isDeleted: { $ne: true },
            isActive: true,
            validUntil: { $exists: true, $ne: null, $gt: now, $lte: twoHoursLater },
            expiringNotified: { $ne: true },
        });
        if (endingSoonOffers.length > 0) {
            const customers = await User.find({ role: 'customer', isDeleted: { $ne: true } }).select('_id');
            for (const off of endingSoonOffers) {
                const remainingMinutes = Math.max(1, Math.round((new Date(off.validUntil).getTime() - now.getTime()) / (60 * 1000)));
                const timeLeftStr = remainingMinutes >= 60 ? `${Math.round(remainingMinutes / 60)} hour(s)` : `${remainingMinutes} mins`;
                for (const cust of customers) {
                    try {
                        const notif = await Notification.create({
                            user: cust._id,
                            type: 'offer',
                            title: '⚡ Limited Time Offer Ending Soon! / ஆஃபர் விரைவில் முடிவடைகிறது!',
                            message: `Hurry! Special offer "${off.title || off.productName || off.code}" (${off.discountValue}% OFF) expires in ${timeLeftStr}. Use code ${off.code} before time runs out!`,
                            link: '/products',
                        });
                        emitUserNotification(String(cust._id), notif);
                    }
                    catch { }
                }
                off.expiringNotified = true;
                await off.save();
            }
        }
    }
    catch (err) {
        console.error('Error during offer validity check:', err);
    }
}
// Background poll every minute to automatically expire and notify
setInterval(() => {
    checkAndSyncOfferValidity().catch(() => { });
}, 60000);
router.get('/offers', async (req, res) => {
    await checkAndSyncOfferValidity();
    const now = new Date();
    const isAdminView = req.query.admin === 'true' || req.query.all === 'true';
    const filter = { isDeleted: { $ne: true } };
    if (!isAdminView) {
        filter.isActive = true;
        filter.$or = [{ validUntil: null }, { validUntil: { $exists: false } }, { validUntil: { $gt: now } }];
    }
    const items = await Offer.find(filter).sort({ createdAt: -1 });
    const enriched = items.map((o) => {
        const obj = o.toObject();
        const isExpired = Boolean(o.validUntil && new Date(o.validUntil) <= now);
        const isExpiringSoon = Boolean(o.validUntil && !isExpired && (new Date(o.validUntil).getTime() - now.getTime()) <= 2 * 3600 * 1000);
        return {
            ...obj,
            isExpired,
            isExpiringSoon,
            timeRemainingMs: o.validUntil ? Math.max(0, new Date(o.validUntil).getTime() - now.getTime()) : null,
            statusLabel: isExpired ? 'Offer Expired' : (isExpiringSoon ? 'Ending Soon' : (o.isActive ? 'Active' : 'Disabled')),
        };
    });
    res.json({ success: true, data: enriched });
});
router.post('/offers/validate', requireAuth, async (req, res) => {
    await checkAndSyncOfferValidity();
    const { code, orderTotal } = req.body;
    const offer = await Offer.findOne({ code: (code ?? '').toUpperCase(), isActive: true, isDeleted: { $ne: true } });
    if (!offer)
        return res.status(404).json({ success: false, message: 'Invalid promo code.' });
    if (offer.validUntil && offer.validUntil < new Date())
        return res.status(400).json({ success: false, message: 'This offer has expired.' });
    if (offer.usageLimit && offer.usedCount >= offer.usageLimit)
        return res.status(400).json({ success: false, message: 'This offer has reached its usage limit.' });
    if (orderTotal < offer.minOrderValue)
        return res.status(400).json({ success: false, message: `Minimum order value is ₹${offer.minOrderValue}.` });
    let discount = offer.discountType === 'percentage' ? (orderTotal * offer.discountValue) / 100 : offer.discountValue;
    if (offer.maxDiscount)
        discount = Math.min(discount, offer.maxDiscount);
    res.json({ success: true, data: { discount, offer } });
});
router.post('/offers', requireAuth, requireAdmin, async (req, res) => {
    const offer = await Offer.create(req.body);
    emitOfferUpdate('create', offer);
    res.json({ success: true, data: offer });
});
router.put('/offers/:id', requireAuth, requireAdmin, async (req, res) => {
    const offer = await Offer.findByIdAndUpdate(req.params.id, req.body, { new: true });
    emitOfferUpdate('update', offer);
    res.json({ success: true, data: offer });
});
router.delete('/offers/:id', requireAuth, requireAdmin, async (req, res) => {
    await Offer.findByIdAndUpdate(req.params.id, { isDeleted: true, deletedAt: new Date() });
    emitOfferUpdate('delete', { _id: req.params.id, id: req.params.id });
    res.json({ success: true });
});
// ── Bulk requests ────────────────────────────────────────────────────────
router.post('/bulk-requests', async (req, res) => {
    try {
        const { name, phone, email, productInterest, product, quantity, orderAmount, amount, deliveryDistrict, district, message, notes } = req.body;
        if (!name || !phone || !email || (!productInterest && !product)) {
            return res.status(400).json({ success: false, message: 'Name, phone, email, and product name are required.' });
        }
        const finalAmount = Number(orderAmount ?? amount ?? 0);
        const request = await BulkRequest.create({
            user: req.userId || undefined,
            name: String(name).trim(),
            phone: String(phone).trim(),
            email: String(email).trim().toLowerCase(),
            productInterest: String(productInterest || product).trim(),
            quantity: String(quantity || '').trim(),
            orderAmount: finalAmount,
            deliveryDistrict: String(deliveryDistrict || district || '').trim(),
            message: (message || notes || '').trim(),
            status: 'pending',
        });
        emitAdminNewBulk({
            id: String(request._id),
            name: request.name,
            product: request.productInterest,
            quantity: request.quantity,
            phone: request.phone,
            orderAmount: request.orderAmount,
        });
        res.json({ success: true, data: request });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to submit bulk request.' });
    }
});
router.get('/bulk-requests/admin/all', requireAuth, requireAdmin, async (_req, res) => {
    const items = await BulkRequest.find().sort({ createdAt: -1 });
    res.json({ success: true, data: items });
});
router.patch('/bulk-requests/:id', requireAuth, requireAdmin, async (req, res) => {
    const item = await BulkRequest.findByIdAndUpdate(req.params.id, req.body, { new: true });
    emitAdminUpdate('bulk_requests', 'update', item);
    res.json({ success: true, data: item });
});
// ── Community ────────────────────────────────────────────────────────────
router.get('/community', async (req, res) => {
    const { category, page = '1', limit = '50' } = req.query;
    const filter = {};
    if (category && category !== 'all')
        filter.category = category;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 50);
    const [items, total] = await Promise.all([
        CommunityPost.find(filter).populate('user', 'name').sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
        CommunityPost.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page: pageNum, totalPages: Math.ceil(total / limitNum) } });
});
router.get('/community/:id', async (req, res) => {
    const post = await CommunityPost.findById(req.params.id).populate('user', 'name').populate('comments.user', 'name');
    if (!post)
        return res.status(404).json({ success: false, message: 'Post not found.' });
    res.json({ success: true, data: post });
});
router.post('/community', requireAuth, async (req, res) => {
    try {
        const { category, title, content, imageUrl, image_url, beforeImageUrl, before_image_url, afterImageUrl, after_image_url, productsUsed, products_used, plantGrowth, plant_growth } = req.body;
        const finalBefore = (beforeImageUrl || before_image_url || '').trim();
        const finalAfter = (afterImageUrl || after_image_url || '').trim();
        const finalImageUrl = (finalBefore || imageUrl || image_url || '').trim();
        const usedProductsList = Array.isArray(productsUsed) ? productsUsed : (Array.isArray(products_used) ? products_used : (productsUsed || products_used ? [String(productsUsed || products_used)] : []));
        const post = await CommunityPost.create({
            category: category || 'showcase',
            title: title || 'Farmer Field Transformation',
            content: content || 'Before and After field application results.',
            imageUrl: finalImageUrl,
            beforeImageUrl: finalBefore,
            afterImageUrl: finalAfter,
            productsUsed: usedProductsList,
            plantGrowth: String(plantGrowth || plant_growth || '').trim(),
            user: req.userId,
        });
        await post.populate('user', 'name');
        emitCommunityUpdate('create', post);
        res.json({ success: true, data: post });
    }
    catch (err) {
        res.status(400).json({ success: false, message: err.message || 'Failed to create community post.' });
    }
});
router.delete('/community/:id', requireAuth, async (req, res) => {
    try {
        const post = await CommunityPost.findById(req.params.id);
        if (!post)
            return res.status(404).json({ success: false, message: 'Post not found.' });
        if (String(post.user) !== req.userId && req.userRole !== 'admin' && req.userRole !== 'manager') {
            return res.status(403).json({ success: false, message: 'Unauthorized to delete this post.' });
        }
        await CommunityPost.findByIdAndUpdate(req.params.id, { isDeleted: true, deletedAt: new Date() });
        emitCommunityUpdate('delete', { _id: req.params.id, id: req.params.id });
        res.json({ success: true, message: 'Post deleted successfully.' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to delete post.' });
    }
});
router.post('/community/:id/like', requireAuth, async (req, res) => {
    const post = await CommunityPost.findById(req.params.id);
    if (!post)
        return res.status(404).json({ success: false, message: 'Post not found.' });
    const already = post.likes.some((id) => String(id) === req.userId);
    if (already)
        post.likes = post.likes.filter((id) => String(id) !== req.userId);
    else
        post.likes.push(req.userId);
    await post.save();
    emitCommunityUpdate('like', post);
    res.json({ success: true, data: { likesCount: post.likes.length, liked: !already } });
});
router.post('/community/:id/comments', requireAuth, async (req, res) => {
    const post = await CommunityPost.findById(req.params.id);
    if (!post)
        return res.status(404).json({ success: false, message: 'Post not found.' });
    post.comments.push({ user: req.userId, content: req.body.content, createdAt: new Date() });
    await post.save();
    await post.populate('comments.user', 'name');
    emitCommunityUpdate('comment', post);
    res.json({ success: true, data: post.comments[post.comments.length - 1] });
});
// ── News ─────────────────────────────────────────────────────────────────
import { syncLiveAgricultureNews } from '../services/agricultureNewsService';
router.get('/news', async (_req, res) => {
    const items = await NewsArticle.find({ isPublished: true }).sort({ createdAt: -1 });
    res.json({ success: true, data: items });
});
router.post('/news/sync', async (_req, res) => {
    try {
        const result = await syncLiveAgricultureNews(false);
        res.json({ success: true, data: result, message: 'News synchronized successfully.' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'News sync failed.' });
    }
});
router.get('/news/admin/all', requireAuth, requireAdmin, async (_req, res) => {
    const items = await NewsArticle.find().sort({ createdAt: -1 });
    res.json({ success: true, data: items });
});
router.get('/news/:slug', async (req, res) => {
    const article = await NewsArticle.findOne({ slug: req.params.slug });
    if (!article)
        return res.status(404).json({ success: false, message: 'Article not found.' });
    res.json({ success: true, data: article });
});
router.post('/news', requireAuth, requireAdmin, async (req, res) => {
    const article = await NewsArticle.create(req.body);
    emitNewsArticleUpdate('create', article);
    res.json({ success: true, data: article });
});
router.put('/news/:id', requireAuth, requireAdmin, async (req, res) => {
    const article = await NewsArticle.findByIdAndUpdate(req.params.id, req.body, { new: true });
    emitNewsArticleUpdate('update', article);
    res.json({ success: true, data: article });
});
router.delete('/news/:id', requireAuth, requireAdmin, async (req, res) => {
    await NewsArticle.findByIdAndUpdate(req.params.id, { isDeleted: true, deletedAt: new Date() });
    emitNewsArticleUpdate('delete', { _id: req.params.id, id: req.params.id });
    res.json({ success: true });
});
router.post('/news/:id/bookmark', requireAuth, async (req, res) => {
    await NewsBookmark.findOneAndUpdate({ user: req.userId, article: req.params.id }, { user: req.userId, article: req.params.id }, { upsert: true });
    res.json({ success: true });
});
export default router;
