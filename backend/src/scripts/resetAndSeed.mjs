import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

async function run() {
  await mongoose.connect('mongodb://127.0.0.1:27017/ecocrisp_agromart');
  console.log('Connected to MongoDB. Starting database reset...');

  const db = mongoose.connection.db;

  await db.collection('users').deleteMany({});
  await db.collection('orders').deleteMany({});
  await db.collection('payments').deleteMany({});
  await db.collection('addresses').deleteMany({});
  await db.collection('notifications').deleteMany({});
  await db.collection('wishlists').deleteMany({});
  await db.collection('bulkrequests').deleteMany({});
  await db.collection('contactmessages').deleteMany({});
  await db.collection('aiassistantlogs').deleteMany({});

  console.log('✓ Cleared all users, orders, payments, addresses, notifications, wishlists, messages.');

  // Drop conflicting indexes on users
  try {
    const indexes = await db.collection('users').indexes();
    for (const idx of indexes) {
      if (idx.name !== '_id_') {
        await db.collection('users').dropIndex(idx.name);
      }
    }
    console.log('✓ Reset users collection indexes.');
  } catch (err) {
    console.log('Index reset:', err.message);
  }

  const adminEmail = 'santhoshkumar060915@gmail.com';
  const adminPassword = 'admin123';
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await db.collection('users').insertOne({
    email: adminEmail,
    passwordHash,
    name: 'Santhosh Kumar',
    phone: '9942498866',
    role: 'admin',
    language: 'en',
    notifyEmail: true,
    notifySms: true,
    hasCompletedFirstLoginOtp: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const userCount = await db.collection('users').countDocuments();
  const orderCount = await db.collection('orders').countDocuments();
  const productCount = await db.collection('products').countDocuments();

  console.log(`\n======================================================`);
  console.log(`🎉 [DATABASE RESET COMPLETE & ADMIN SEEDED]`);
  console.log(`Admin Username / Email: santhoshkumar060915 (${adminEmail})`);
  console.log(`Admin Password: ${adminPassword}`);
  console.log(`Total Users: ${userCount}`);
  console.log(`Total Orders: ${orderCount}`);
  console.log(`Total Products: ${productCount}`);
  console.log(`======================================================\n`);

  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
