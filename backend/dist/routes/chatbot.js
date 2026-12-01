import { Router } from 'express';
import multer from 'multer';
import { Product } from '../models/Product';
import { AiPlantDoctor } from '../models/AiPlantDoctor';
import { diagnosePlantImage, answerAgriQuestion, isAiConfigured, } from '../services/aiPlantDoctorService';
const router = Router();
// ─────────────────────────────────────────────────────────────────────────
// AI Plant Doctor chatbot — fully public (no requireAuth), matching the
// requirement that guests can use image diagnosis + text chat without
// logging in. Product recommendations returned here are the same public,
// published-product fields already exposed by GET /api/products, so no
// extra data is leaked to guests. Gating guests away from actually
// viewing/purchasing a product happens entirely on the frontend when they
// click a recommended product card.
// ─────────────────────────────────────────────────────────────────────────
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8MB
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE },
    fileFilter: (_req, file, cb) => {
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
            return cb(new Error('UNSUPPORTED_FILE_TYPE'));
        }
        cb(null, true);
    },
});
// Lightweight per-process guard against accidental rapid double-submits
const recentRequestKeys = new Map();
function isDuplicate(key) {
    const now = Date.now();
    const last = recentRequestKeys.get(key);
    recentRequestKeys.set(key, now);
    if (recentRequestKeys.size > 500) {
        for (const [k, t] of recentRequestKeys)
            if (now - t > 10000)
                recentRequestKeys.delete(k);
    }
    return !!last && now - last < 2000;
}
// Minimal stop words to avoid dropping meaningful words like soil, powder, manure, peat, compost, neem
const FILLER_WORDS = new Set([
    'the', 'and', 'for', 'with', 'in', 'of', 'a', 'an', 'to', 'is', 'it', 'use', 'apply',
    'good', 'best', 'solution', 'treatment', 'treatments', 'mix', 'water', 'per', 'litre',
    'grams', 'spray', 'cure', 'cures', 'disease', 'diseases', 'help', 'helps',
]);
async function getStoreProductsCatalogSummary() {
    try {
        const products = await Product.find({ isPublished: true })
            .populate('category', 'name')
            .select('name nameTa category benefits suitableCrops packSize price')
            .lean();
        if (!products || products.length === 0)
            return '';
        return products.map((p) => {
            const cat = p.category?.name || 'General';
            const crops = Array.isArray(p.suitableCrops) ? p.suitableCrops.join(', ') : (p.suitableCrops || 'All Crops');
            const benefits = typeof p.benefits === 'string' ? p.benefits.replace(/\n+/g, '; ') : (Array.isArray(p.benefits) ? p.benefits.join('; ') : '');
            return `- Product Name: "${p.name}" (Tamil: "${p.nameTa || ''}"), Category: "${cat}", Suitable Crops: "${crops}", Key Benefits: "${benefits}"`;
        }).join('\n');
    }
    catch (err) {
        console.error('Error loading products catalog summary:', err);
        return '';
    }
}
async function matchProductsForKeywords(keywords, treatmentType = '', reason = '') {
    try {
        const allPublished = await Product.find({ isPublished: true })
            .populate('category', 'name')
            .lean();
        if (!allPublished || allPublished.length === 0)
            return [];
        const combinedSearchStr = [...keywords, treatmentType, reason]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        const rawTokens = combinedSearchStr
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length >= 3 && !FILLER_WORDS.has(w));
        const uniqueTokens = Array.from(new Set(rawTokens));
        if (uniqueTokens.length === 0 && !treatmentType && keywords.length === 0)
            return [];
        // Score each product for relevance
        const scored = allPublished.map((p) => {
            let score = 0;
            const nameLower = (p.name || '').toLowerCase();
            const nameTaLower = (p.nameTa || '').toLowerCase();
            const slugLower = (p.slug || '').toLowerCase();
            const catName = (p.category?.name || '').toLowerCase();
            const benefitsLower = (Array.isArray(p.benefits) ? p.benefits.join(' ') : String(p.benefits || '')).toLowerCase();
            const cropsLower = (Array.isArray(p.suitableCrops) ? p.suitableCrops.join(' ') : String(p.suitableCrops || '')).toLowerCase();
            const descLower = (p.description || '').toLowerCase();
            // 1. Direct name substring / exact product match (+30)
            if (nameLower && combinedSearchStr.includes(nameLower)) {
                score += 30;
            }
            if (slugLower && combinedSearchStr.includes(slugLower.replace(/-/g, ' '))) {
                score += 25;
            }
            // 2. Token match on name (+15 per token)
            for (const token of uniqueTokens) {
                if (nameLower.includes(token))
                    score += 15;
                if (nameTaLower && nameTaLower.includes(token))
                    score += 15;
                if (catName.includes(token))
                    score += 8;
                if (benefitsLower.includes(token))
                    score += 6;
                if (cropsLower.includes(token))
                    score += 5;
                if (descLower.includes(token))
                    score += 2;
            }
            return { product: p, score };
        });
        const topMatches = scored
            .filter((item) => item.score >= 6)
            .sort((a, b) => b.score - a.score)
            .slice(0, 1)
            .map((item) => item.product);
        return topMatches.map((p) => ({
            id: String(p._id),
            name: p.name,
            slug: p.slug,
            price: p.price,
            mrp: p.mrp,
            stock: p.stock,
            image: p.images?.find((i) => i.isPrimary)?.url ?? p.images?.[0]?.url ?? null,
            manufacturer: p.manufacturer || 'EcoCrisp',
            packSize: p.packSize || '',
        }));
    }
    catch (err) {
        console.error('Error in matchProductsForKeywords:', err);
        return [];
    }
}
async function enrichRecommendations(recommendations) {
    const enriched = [];
    const primaryRecs = (recommendations || []).slice(0, 1);
    for (const rec of primaryRecs) {
        const matchedProducts = await matchProductsForKeywords(rec.searchKeywords ?? [], rec.treatmentType ?? '', rec.reason ?? '');
        const isAvailableInStore = matchedProducts.length > 0 && rec.isAvailableInStore !== false;
        if (isAvailableInStore) {
            enriched.push({
                ...rec,
                isAvailableInStore: true,
                matchedProducts: matchedProducts.slice(0, 1),
            });
        }
        else {
            // Product/medicine is NOT available in our store
            // STRICT REQUIREMENT: Only provide the name and reason!
            // Absolutely NO external shop names, NO external websites, NO dosage/application methods!
            enriched.push({
                treatmentType: rec.treatmentType,
                isAvailableInStore: false,
                reason: rec.reason,
                dosage: '',
                applicationMethod: '',
                frequency: '',
                precautions: '',
                searchKeywords: rec.searchKeywords || [],
                matchedProducts: [],
            });
        }
    }
    return enriched;
}
// GET /api/chatbot/status — lets the widget know if the AI backend is configured
router.get('/status', (_req, res) => {
    res.json({ success: true, data: { available: isAiConfigured() } });
});
// POST /api/chatbot/diagnose  (multipart/form-data: image, note?)
router.post('/diagnose', (req, res, next) => {
    upload.single('image')(req, res, (err) => {
        if (err) {
            if (err.message === 'UNSUPPORTED_FILE_TYPE') {
                return res.status(400).json({ success: false, message: 'Unsupported image format. Please upload a JPG, PNG, or WEBP image.' });
            }
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({ success: false, message: 'Image is too large. Please upload an image under 8MB.' });
            }
            return res.status(400).json({ success: false, message: 'Could not process the uploaded image.' });
        }
        next();
    });
}, async (req, res) => {
    try {
        if (!isAiConfigured()) {
            return res.status(503).json({ success: false, message: 'The AI plant doctor is temporarily unavailable. Please try again later.' });
        }
        const file = req.file;
        if (!file) {
            return res.status(400).json({ success: false, message: 'Please attach a plant/leaf image.' });
        }
        const dupKey = `img:${req.ip}`;
        if (isDuplicate(dupKey)) {
            return res.status(429).json({ success: false, message: 'Please wait a moment before sending another image.' });
        }
        const base64 = file.buffer.toString('base64');
        const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 500) : undefined;
        const lang = typeof req.body?.lang === 'string' ? req.body.lang : undefined;
        const catalogContext = await getStoreProductsCatalogSummary();
        const diagnosis = await diagnosePlantImage(base64, file.mimetype, note, lang, catalogContext);
        const recommendations = await enrichRecommendations(diagnosis.recommendations);
        // Persist diagnosis to D5 AI Plant Doctor Database
        try {
            await AiPlantDoctor.create({
                queryType: 'image_diagnosis',
                queryText: note || 'Plant image leaf diagnosis',
                imageMime: file.mimetype,
                plantName: diagnosis.plantName,
                diseaseDetected: diagnosis.diseaseName || (diagnosis.isHealthy ? 'Healthy Plant' : 'Unknown'),
                severity: (diagnosis.severity?.toLowerCase() || 'none'),
                confidenceScore: diagnosis.confidence ?? undefined,
                treatmentSummary: diagnosis.treatmentSummary,
                organicRemedies: diagnosis.prevention ? [diagnosis.prevention] : [],
                recommendedProducts: recommendations.map((r) => ({
                    name: r.treatmentType || '',
                    reason: r.reason,
                })),
                replyText: diagnosis.cause || diagnosis.treatmentSummary,
                language: lang || 'ta',
            });
        }
        catch (saveErr) {
            console.warn('Could not save AiPlantDoctor record:', saveErr);
        }
        res.json({ success: true, data: { ...diagnosis, recommendations } });
    }
    catch (err) {
        console.error('Chatbot diagnose error:', err.message);
        res.status(500).json({ success: false, message: "Sorry, I'm temporarily unavailable. Please try again in a few moments." });
    }
});
// POST /api/chatbot/message  { message, history?, lang? }
router.post('/message', async (req, res) => {
    try {
        if (!isAiConfigured()) {
            return res.status(503).json({ success: false, message: 'The AI plant doctor is temporarily unavailable. Please try again later.' });
        }
        const { message, history, lang } = req.body;
        if (!message || typeof message !== 'string' || !message.trim()) {
            return res.status(400).json({ success: false, message: 'Please type a question.' });
        }
        if (message.length > 1000) {
            return res.status(400).json({ success: false, message: 'Message is too long. Please keep it under 1000 characters.' });
        }
        const dupKey = `msg:${req.ip}:${message.trim().toLowerCase()}`;
        if (isDuplicate(dupKey)) {
            return res.status(429).json({ success: false, message: 'Please wait a moment before sending that again.' });
        }
        const catalogContext = await getStoreProductsCatalogSummary();
        const result = await answerAgriQuestion(message.trim(), Array.isArray(history) ? history : [], lang, catalogContext);
        const recommendations = await enrichRecommendations(result.recommendations);
        // Persist query to D5 AI Plant Doctor Database
        try {
            await AiPlantDoctor.create({
                queryType: 'text_query',
                queryText: message.trim(),
                replyText: result.reply,
                recommendedProducts: recommendations.map((r) => ({
                    name: r.productName || r.treatmentType,
                    reason: r.reason,
                })),
                language: lang || 'ta',
            });
        }
        catch (saveErr) {
            console.warn('Could not save AiPlantDoctor record:', saveErr);
        }
        res.json({ success: true, data: { reply: result.reply, recommendations } });
    }
    catch (err) {
        console.error('Chatbot message error:', err.message);
        res.status(500).json({ success: false, message: "Sorry, I'm temporarily unavailable. Please try again in a few moments." });
    }
});
export default router;
