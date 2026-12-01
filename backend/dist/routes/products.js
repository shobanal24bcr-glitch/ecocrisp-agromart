import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Product } from '../models/Product';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { emitProductUpdate, emitProductStockUpdate, emitProductDelete } from '../sockets/io';
const router = Router();
// Ensure uploads/products folder exists
const uploadDir = path.join(process.cwd(), 'uploads', 'products');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}
const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
        cb(null, `product-${uniqueSuffix}${ext}`);
    },
});
const upload = multer({
    storage,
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
// POST /api/products/upload-image (upload product image from admin's local system)
router.post('/upload-image', requireAuth, requireAdmin, (req, res) => {
    upload.single('image')(req, res, (err) => {
        if (err) {
            return res.status(400).json({ success: false, message: err.message || 'Image upload failed' });
        }
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'No image file provided' });
        }
        const host = req.get('host');
        const protocol = req.protocol;
        const imageUrl = `${protocol}://${host}/uploads/products/${req.file.filename}`;
        res.json({
            success: true,
            data: {
                imageUrl,
                filename: req.file.filename,
            },
        });
    });
});
import mongoose from 'mongoose';
import { Category } from '../models/Category';
// ── Admin All Products (must be before /:slug) ────────────────────────────
router.get('/admin/all', requireAuth, requireAdmin, async (_req, res) => {
    try {
        const items = await Product.find({ isDeleted: { $ne: true } }).populate('category').sort({ createdAt: -1 });
        res.json({ success: true, data: items });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/products?search=&category=&page=&limit=&featured=
router.get('/', async (req, res) => {
    try {
        const { search, category, page = '1', limit = '100', featured, sort } = req.query;
        const filter = { isPublished: true, isDeleted: { $ne: true } };
        if (category && category !== 'all' && category !== '') {
            if (mongoose.Types.ObjectId.isValid(category)) {
                filter.category = new mongoose.Types.ObjectId(category);
            }
            else {
                const cat = await Category.findOne({
                    $or: [
                        { name: { $regex: new RegExp(`^${category}$`, 'i') } },
                        { nameTa: { $regex: new RegExp(`^${category}$`, 'i') } },
                    ],
                });
                if (cat) {
                    filter.category = cat._id;
                }
                else {
                    filter.category = category;
                }
            }
        }
        if (featured === 'true')
            filter.isFeatured = true;
        if (search && search.trim()) {
            const s = search.trim();
            filter.$or = [
                { name: { $regex: s, $options: 'i' } },
                { nameTa: { $regex: s, $options: 'i' } },
                { description: { $regex: s, $options: 'i' } },
                { manufacturer: { $regex: s, $options: 'i' } },
                { badge: { $regex: s, $options: 'i' } },
                { suitableCrops: { $regex: s, $options: 'i' } },
            ];
        }
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.max(1, parseInt(limit, 10) || 100);
        const sortMap = {
            price_asc: { price: 1 }, price_low: { price: 1 },
            price_desc: { price: -1 }, price_high: { price: -1 },
            newest: { createdAt: -1 },
        };
        const sortSpec = sortMap[sort ?? ''] ?? { sortOrder: 1, createdAt: -1 };
        const [items, total] = await Promise.all([
            Product.find(filter).populate('category').sort(sortSpec).skip((pageNum - 1) * limitNum).limit(limitNum),
            Product.countDocuments(filter),
        ]);
        res.json({ success: true, data: { items, total, page: pageNum, totalPages: Math.ceil(total / limitNum) } });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/products/:slugOrId
router.get('/:slug', async (req, res) => {
    try {
        const param = req.params.slug;
        let query = { slug: param, isDeleted: { $ne: true } };
        if (mongoose.Types.ObjectId.isValid(param)) {
            query = { $or: [{ _id: param }, { slug: param }], isDeleted: { $ne: true } };
        }
        const product = await Product.findOne(query).populate('category');
        if (!product)
            return res.status(404).json({ success: false, message: 'Product not found.' });
        res.json({ success: true, data: product });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
function sanitizeProductPayload(body, isUpdate = false) {
    const data = { ...body };
    if (data.category === '' || data.category === 'null') {
        data.category = null;
    }
    else if (data.category !== undefined && data.category !== null) {
        if (mongoose.Types.ObjectId.isValid(data.category)) {
            data.category = new mongoose.Types.ObjectId(data.category);
        }
    }
    else if (isUpdate && data.category === undefined) {
        // Preserve existing category on partial updates
        delete data.category;
    }
    else if (!isUpdate && data.category === undefined) {
        data.category = null;
    }
    return data;
}
router.post('/', requireAuth, requireAdmin, async (req, res) => {
    try {
        const payload = sanitizeProductPayload(req.body, false);
        const product = await Product.create({ ...payload, createdBy: req.userId });
        await product.populate('category');
        emitProductUpdate(product);
        res.json({ success: true, data: product });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const payload = sanitizeProductPayload(req.body, true);
        const product = await Product.findByIdAndUpdate(req.params.id, { $set: payload }, { new: true }).populate('category');
        if (!product)
            return res.status(404).json({ success: false, message: 'Product not found.' });
        emitProductUpdate(product);
        emitProductStockUpdate(String(product._id), product.stock, product);
        res.json({ success: true, data: product });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        await Product.findByIdAndUpdate(req.params.id, {
            isDeleted: true,
            deletedAt: new Date(),
        });
        emitProductDelete(req.params.id);
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// ── Product Reviews (Verified Purchasers Only) ───────────────────────────
import { Review } from '../models/Review';
import { Order } from '../models/Order';
import { User } from '../models/User';
// GET /api/products/:id/reviews
router.get('/:id/reviews', async (req, res) => {
    try {
        let productId = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            const prod = await Product.findOne({ slug: productId }).select('_id');
            if (prod)
                productId = String(prod._id);
        }
        const reviews = await Review.find({ product: productId }).sort({ createdAt: -1 });
        res.json({ success: true, data: reviews });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/products/:id/can-review — check if current user purchased this product
router.get('/:id/can-review', requireAuth, async (req, res) => {
    try {
        let productId = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            const prod = await Product.findOne({ slug: productId }).select('_id');
            if (prod)
                productId = String(prod._id);
        }
        const validDeliveredOrder = await Order.findOne({
            user: req.userId,
            'items.product': new mongoose.Types.ObjectId(productId),
            status: { $nin: ['cancelled', 'returned', 'refunded', 'return_requested', 'return_approved'] },
            returnStatus: { $nin: ['requested', 'approved', 'pickup_assigned', 'completed'] },
        });
        const returnedOrder = await Order.findOne({
            user: req.userId,
            'items.product': new mongoose.Types.ObjectId(productId),
            $or: [
                { status: { $in: ['returned', 'refunded', 'return_requested', 'return_approved'] } },
                { returnStatus: { $in: ['requested', 'approved', 'pickup_assigned', 'completed'] } },
            ],
        });
        const isReturned = Boolean(returnedOrder && !validDeliveredOrder);
        const existingReview = await Review.findOne({ product: productId, user: req.userId });
        res.json({
            success: true,
            data: {
                canReview: Boolean(validDeliveredOrder && !isReturned),
                isReturned,
                orderNumber: validDeliveredOrder?.orderNumber || returnedOrder?.orderNumber,
                hasReviewed: Boolean(existingReview),
                existingReview,
            },
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/products/:id/reviews — submit review (only verified purchaser and not returned)
router.post('/:id/reviews', requireAuth, async (req, res) => {
    try {
        let productId = req.params.id;
        let product = mongoose.Types.ObjectId.isValid(productId) ? await Product.findById(productId) : null;
        if (!product) {
            product = await Product.findOne({ slug: productId });
        }
        if (!product && req.body.productName) {
            product = await Product.findOne({ name: req.body.productName });
        }
        if (!product)
            return res.status(404).json({ success: false, message: 'Product not found.' });
        // Validate if user has non-returned purchase
        const validDeliveredOrder = await Order.findOne({
            user: req.userId,
            $or: [
                { 'items.product': product._id },
                { 'items.productName': product.name },
            ],
            status: { $nin: ['cancelled', 'returned', 'refunded', 'return_requested', 'return_approved'] },
            returnStatus: { $nin: ['requested', 'approved', 'pickup_assigned', 'completed'] },
        });
        const returnedOrder = await Order.findOne({
            user: req.userId,
            $and: [
                {
                    $or: [
                        { 'items.product': product._id },
                        { 'items.productName': product.name },
                    ],
                },
                {
                    $or: [
                        { status: { $in: ['returned', 'refunded', 'return_requested', 'return_approved'] } },
                        { returnStatus: { $in: ['requested', 'approved', 'pickup_assigned', 'completed'] } },
                    ],
                },
            ],
        });
        if (returnedOrder && !validDeliveredOrder) {
            return res.status(403).json({
                success: false,
                message: 'Reviews cannot be submitted for returned products.',
            });
        }
        if (!validDeliveredOrder) {
            return res.status(403).json({
                success: false,
                message: 'You can submit a review only after purchasing this product.',
            });
        }
        const { rating, comment } = req.body;
        const numRating = Number(rating);
        if (!numRating || numRating < 1 || numRating > 5) {
            return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5 stars.' });
        }
        if (!comment || !comment.trim()) {
            return res.status(400).json({ success: false, message: 'Please write a review comment.' });
        }
        const userDoc = await User.findById(req.userId).select('name');
        const reviewerName = userDoc?.name || 'Verified Buyer';
        const review = await Review.findOneAndUpdate({ product: product._id, user: req.userId }, {
            userName: reviewerName,
            rating: numRating,
            comment: comment.trim(),
            order: validDeliveredOrder._id,
        }, { upsert: true, new: true });
        // Dynamically calculate and update product rating & review count
        const allReviews = await Review.find({ product: product._id });
        const totalRating = allReviews.reduce((sum, r) => sum + r.rating, 0);
        const avgRating = totalRating / (allReviews.length || 1);
        product.rating = Math.round(avgRating * 10) / 10;
        product.reviewsCount = allReviews.length;
        await product.save();
        emitProductUpdate(product);
        res.json({
            success: true,
            message: 'Review submitted successfully!',
            data: {
                review,
                productRating: product.rating,
                reviewsCount: product.reviewsCount,
            },
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
export default router;
