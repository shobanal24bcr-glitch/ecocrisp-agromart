// Run with: npm run seed:admin -- name@example.com yourpassword "Admin Name"
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { connectDB } from '../config/db';
import { User } from '../models/User';
dotenv.config();
async function main() {
    const [, , email, password, ...nameParts] = process.argv;
    if (!email || !password) {
        console.error('Usage: npm run seed:admin -- <email> <password> [name]');
        process.exit(1);
    }
    const name = nameParts.join(' ') || 'Admin';
    await connectDB();
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
        existing.role = 'admin';
        if (password)
            existing.passwordHash = await bcrypt.hash(password, 10);
        await existing.save();
        console.log(`Updated existing user "${email}" to role=admin.`);
    }
    else {
        const passwordHash = await bcrypt.hash(password, 10);
        await User.create({ email: email.toLowerCase(), passwordHash, name, role: 'admin' });
        console.log(`Created new admin user "${email}".`);
    }
    process.exit(0);
}
main().catch((err) => { console.error(err); process.exit(1); });
