import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Order } from '../models/Order';
import { Payment } from '../models/Payment';
import { Address } from '../models/Address';
import { Notification, Wishlist, BulkRequest, ContactMessage } from '../models/Misc';
import { AiAssistantLog } from '../models/AiAssistantLog';
dotenv.config();
async function resetAndSeed() {
    await connectDB();
    console.log('Connected to MongoDB. Starting database reset...');
    // 1. Clear all customer data & orders
    await User.deleteMany({});
    await Order.deleteMany({});
    await Payment.deleteMany({});
    await Address.deleteMany({});
    await Notification.deleteMany({});
    await Wishlist.deleteMany({});
    await BulkRequest.deleteMany({});
    await ContactMessage.deleteMany({});
    await AiAssistantLog.deleteMany({});
    console.log('✓ Cleared all users, orders, payments, addresses, notifications, wishlists, and messages.');
    // 2. Drop old indexes on users collection if any conflicting ones exist
    try {
        const indexes = await mongoose.connection.collection('users').indexes();
        for (const idx of indexes) {
            if (idx.name && idx.name !== '_id_') {
                await mongoose.connection.collection('users').dropIndex(idx.name);
            }
        }
        console.log('✓ Reset users collection indexes.');
    }
    catch (err) {
        console.log('Index reset notice:', err.message);
    }
    // 3. Create fresh Admin account
    const adminEmail = 'santhoshkumar060915@gmail.com';
    const adminPassword = 'admin123';
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    const admin = await User.create({
        email: adminEmail,
        passwordHash,
        name: 'Santhosh Kumar',
        phone: '9942498866',
        role: 'admin',
        language: 'en',
        notifyEmail: true,
        notifySms: true,
        hasCompletedFirstLoginOtp: false, // Will require email OTP on first login!
    });
    console.log(`\n======================================================`);
    console.log(`🎉 [DATABASE RESET COMPLETE & ADMIN SEEDED]`);
    console.log(`Admin Username / Email: santhoshkumar060915 (${adminEmail})`);
    console.log(`Admin Password: ${adminPassword}`);
    console.log(`Admin Role: ${admin.role}`);
    console.log(`First Login OTP Required: Yes`);
    console.log(`Total Users: ${await User.countDocuments()}`);
    console.log(`Total Orders: ${await Order.countDocuments()}`);
    console.log(`======================================================\n`);
    process.exit(0);
}
resetAndSeed().catch((err) => {
    console.error('Reset failed:', err);
    process.exit(1);
});
