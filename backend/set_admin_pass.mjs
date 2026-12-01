import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

async function updateAdmin() {
  const conn = await mongoose.connect('mongodb://127.0.0.1:27017/ecocrisp_agromart');
  const hash = await bcrypt.hash('admin123', 10);
  await conn.connection.collection('users').updateOne(
    { email: 'admin@ecocrisp.com' },
    { $set: { passwordHash: hash } }
  );
  console.log('Admin password updated to admin123');
  process.exit(0);
}

updateAdmin();
