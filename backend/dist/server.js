import express from 'express';
import { createServer } from 'http';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
// Load environment variables
dotenv.config();
import { connectDB } from './config/db';
import { initIO } from './sockets/io';
import authRouter from './routes/auth';
import ordersRouter from './routes/orders';
import productsRouter from './routes/products';
import categoriesRouter from './routes/categories';
import emailRouter from './routes/email';
import paymentRouter from './routes/payment';
import miscRouter from './routes/misc';
import contentRouter from './routes/content';
import chatbotRouter from './routes/chatbot'; // AI Plant Doctor chatbot (image diagnosis + Q&A)
import adminAssistantRouter from './routes/adminAssistant'; // AI Admin Assistant (admin-only, natural-language ops)
import contactRouter from './routes/contact'; // Contact messages & support messaging
import settingsRouter from './routes/settings'; // Store configuration, COD toggle, notifications
import deliveryRouter from './routes/delivery'; // Delivery Partner Portal routes
dotenv.config();
// Crash protection to prevent server termination from transient unhandled errors
process.on('uncaughtException', (err) => {
    console.error('⚠️ [Uncaught Exception caught, server kept running]:', err);
});
process.on('unhandledRejection', (reason) => {
    console.error('⚠️ [Unhandled Rejection caught, server kept running]:', reason);
});
const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT ?? 5000;
// HTTP keep-alive settings to prevent unexpected connection closure
httpServer.keepAliveTimeout = 65000;
httpServer.headersTimeout = 66000;
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps, curl, postman) or in development
        if (!origin || process.env.NODE_ENV === 'development') {
            return callback(null, true);
        }
        const allowed = [process.env.CLIENT_URL, 'http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173'].filter(Boolean);
        if (allowed.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
}));
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10000, standardHeaders: true, legacyHeaders: false });
app.use('/api/', limiter);
// Capture the raw request body alongside the parsed JSON. The Razorpay
// webhook signature is computed over the exact raw bytes Razorpay sent, so
// req.body (already parsed/re-serialized) can't be used for that check —
// see routes/payment.ts's /webhook handler, which reads (req as any).rawBody.
app.use(express.json({
    limit: '10mb',
    verify: (req, _res, buf) => { req.rawBody = buf; },
}));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'production')
    app.use(morgan('dev'));
// Serve uploaded static files (products, media)
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));
app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), service: 'Velan Traders API' });
});
app.use('/api/auth', authRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/products', productsRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/email', emailRouter);
app.use('/api/payment', paymentRouter);
// Direct aliases matching Razorpay standard web checkout specification
app.post('/api/create-order', (req, res, next) => { req.url = '/create-order'; paymentRouter(req, res, next); });
app.post('/api/verify-payment', (req, res, next) => { req.url = '/verify-payment'; paymentRouter(req, res, next); });
app.use('/api', miscRouter); // notifications, wishlist, addresses, pincode
app.use('/api', contentRouter); // offers, bulk-requests, community, news
app.use('/api/contact', contactRouter); // customer messages & admin response management
app.use('/api/settings', settingsRouter); // store configuration, COD toggle, notifications
app.use('/api/chatbot', chatbotRouter); // AI Plant Doctor — public, no requireAuth
app.use('/api/admin/assistant', adminAssistantRouter); // AI Admin Assistant — auth+admin enforced inside the router
app.use('/api/delivery', deliveryRouter); // Delivery Partner portal
app.use((_req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
});
app.use((err, _req, res, _next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
});
import { User } from './models/User';
import bcrypt from 'bcryptjs';
async function ensureAdminExists() {
    try {
        const adminCount = await User.countDocuments({ role: { $in: ['admin', 'manager'] } });
        if (adminCount === 0) {
            const email = 'santhoshkumar060915@gmail.com';
            const password = 'admin123';
            const passwordHash = await bcrypt.hash(password, 10);
            await User.create({
                email,
                passwordHash,
                name: 'Velan Traders Admin',
                role: 'admin',
                language: 'en',
                hasCompletedFirstLoginOtp: false,
            });
            console.log(`\n======================================================`);
            console.log(`[SEED] Created default admin account:`);
            console.log(`Email / Username: santhoshkumar060915`);
            console.log(`Password: ${password}`);
            console.log(`======================================================\n`);
        }
    }
    catch (err) {
        console.error('Failed to ensure default admin user:', err.message);
    }
}
import { CommunityPost } from './models/Community';
async function ensureCommunityDummyRecord() {
    try {
        const count = await CommunityPost.countDocuments();
        if (count === 0) {
            const admin = await User.findOne({ role: 'admin' });
            if (admin) {
                await CommunityPost.create({
                    user: admin._id,
                    title: 'Crop Transformation – Organic Fertilizer Field Progress',
                    content: 'Direct field results comparing soil quality and crop growth before and after applying EcoCrisp organic fertilizer.',
                    category: 'showcase',
                    beforeImageUrl: 'https://images.unsplash.com/photo-1592417817098-8f3d6ef23940?w=800&h=600&fit=crop',
                    afterImageUrl: 'https://images.unsplash.com/photo-1574943320219-553eb213f72d?w=800&h=600&fit=crop',
                    imageUrl: 'https://images.unsplash.com/photo-1592417817098-8f3d6ef23940?w=800&h=600&fit=crop',
                });
                console.log('[SEED] Ensured 1 dummy community record with Before & After photos.');
            }
        }
    }
    catch (err) {
        console.error('Failed to ensure dummy community record:', err.message);
    }
}
import { execSync } from 'child_process';
function freePort(port) {
    try {
        if (process.platform === 'win32') {
            const output = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
            const lines = output.trim().split('\n');
            const killedPids = new Set();
            for (const line of lines) {
                const parts = line.trim().split(/\s+/);
                const state = parts[3];
                const pid = parseInt(parts[parts.length - 1], 10);
                if (state === 'LISTENING' && pid && pid !== process.pid && !killedPids.has(pid)) {
                    killedPids.add(pid);
                    console.log(`🧹 Reclaiming busy Port ${port} from stale process (PID: ${pid})...`);
                    try {
                        execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
                    }
                    catch { }
                }
            }
        }
        else {
            execSync(`lsof -ti :${port} | xargs kill -9`, { stdio: 'ignore' });
        }
    }
    catch {
        // Port was already free or no conflicting process found
    }
}
async function start() {
    try {
        await connectDB();
        await ensureAdminExists();
        await ensureCommunityDummyRecord();
    }
    catch (dbErr) {
        console.error('⚠️ [Database Init Warning]:', dbErr.message);
        console.log('Server will continue starting while MongoDB reconnects in the background.');
    }
    initIO(httpServer); // Socket.io — powers live order tracking & real-time sync
    let retried = false;
    httpServer.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            if (httpServer.listening)
                return;
            if (!retried) {
                retried = true;
                console.warn(`⚠️ Port ${PORT} is occupied. Automatically terminating stale process and reclaiming port...`);
                freePort(PORT);
                setTimeout(() => {
                    if (!httpServer.listening) {
                        try {
                            httpServer.close();
                        }
                        catch { }
                        httpServer.listen(PORT);
                    }
                }, 500);
            }
            else {
                console.error(`❌ Port ${PORT} could not be bound after retry. Please check background processes.`);
            }
        }
        else {
            console.error('HTTP Server Error:', err);
        }
    });
    // Ensure port is free before attempting to listen
    freePort(PORT);
    httpServer.listen(PORT, () => {
        console.log(`\n======================================================`);
        console.log(`🌾 Velan Traders Backend Server Running on Port ${PORT}`);
        console.log(`Health Check: http://localhost:${PORT}/api/health`);
        console.log(`MongoDB + Socket.io Active`);
        console.log(`======================================================\n`);
    });
}
function handleShutdown(signal) {
    console.log(`\n[SHUTDOWN] Received ${signal}. Closing HTTP server gracefully...`);
    try {
        httpServer.close(() => {
            console.log('[SHUTDOWN] HTTP server closed.');
            mongoose.connection.close(false).then(() => {
                console.log('[SHUTDOWN] MongoDB connection closed.');
                process.exit(0);
            }).catch(() => process.exit(0));
        });
    }
    catch {
        process.exit(0);
    }
    // Force exit after 1.5 seconds if cleanup hangs
    setTimeout(() => {
        process.exit(0);
    }, 1500);
}
// Clean nodemon reload handling
process.once('SIGUSR2', () => {
    try {
        httpServer.close();
    }
    catch { }
    process.kill(process.pid, 'SIGUSR2');
});
process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
start().catch((err) => {
    console.error('Failed to start server:', err);
});
export default app;
