import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
// Local-only MongoDB Community Server. This project intentionally does NOT
// support MongoDB Atlas or any other cloud-hosted MongoDB service — the
// backend must only ever talk to a MongoDB instance running on the
// developer's own machine (viewed/managed via MongoDB Compass).
const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) {
    throw new Error('Missing MONGO_URI in environment variables. Set it in backend/.env, e.g.\n' +
        '  MONGO_URI=mongodb://127.0.0.1:27017/ecocrisp_agromart');
}
if (MONGO_URI.startsWith('mongodb+srv://')) {
    throw new Error('MONGO_URI points to a MongoDB Atlas / cloud cluster (mongodb+srv://), which is not allowed in this project.\n' +
        'Use a local MongoDB Community Server instead, e.g.\n' +
        '  MONGO_URI=mongodb://127.0.0.1:27017/ecocrisp_agromart');
}
// Resilient MongoDB connection options for persistent local connections
const mongooseOptions = {
    maxPoolSize: 25,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 15000,
    socketTimeoutMS: 0, // Disable socket timeout — prevents idle socket drops
    connectTimeoutMS: 20000,
    heartbeatFrequencyMS: 10000,
    family: 4, // Force IPv4 (127.0.0.1) on Windows to avoid IPv6 oscillation
    retryWrites: true,
    retryReads: true,
    autoIndex: true,
};
let isConnecting = false;
let reconnectTimer = null;
export async function connectDB() {
    mongoose.set('strictQuery', true);
    if (mongoose.connection.readyState === 1) {
        return;
    }
    if (isConnecting) {
        return;
    }
    isConnecting = true;
    try {
        await mongoose.connect(MONGO_URI, mongooseOptions);
        const dbName = mongoose.connection.name;
        console.log('✓ MongoDB Connected Successfully');
        console.log(`✓ Database: ${dbName}`);
        console.log(`✓ Host: ${mongoose.connection.host}:${mongoose.connection.port} (local IPv4)`);
    }
    catch (err) {
        console.error('❌ MongoDB initial connection failed:', err.message);
        scheduleReconnect();
        throw err;
    }
    finally {
        isConnecting = false;
    }
    // Register connection lifecycle listeners once
    if (!mongoose.connection.listeners('error').length) {
        mongoose.connection.on('error', (err) => {
            console.error('⚠️ MongoDB connection error:', err.message);
            if (mongoose.connection.readyState === 0) {
                scheduleReconnect();
            }
        });
        mongoose.connection.on('disconnected', () => {
            console.warn('⚠️ MongoDB connection lost. Automatically reconnecting...');
            scheduleReconnect();
        });
        mongoose.connection.on('reconnected', () => {
            console.log('✓ MongoDB reconnected successfully.');
            if (reconnectTimer) {
                clearTimeout(reconnectTimer);
                reconnectTimer = null;
            }
        });
        mongoose.connection.on('connected', () => {
            console.log('✓ MongoDB connection established.');
        });
    }
}
function scheduleReconnect() {
    if (reconnectTimer || isConnecting || mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) {
        return;
    }
    reconnectTimer = setTimeout(async () => {
        reconnectTimer = null;
        if (mongoose.connection.readyState === 0 && !isConnecting) {
            try {
                console.log('🔄 Attempting MongoDB reconnection...');
                await connectDB();
            }
            catch (err) {
                console.warn('⚠️ MongoDB reconnection attempt failed, will retry in 5s:', err.message);
                scheduleReconnect();
            }
        }
    }, 5000);
}
export default mongoose;
