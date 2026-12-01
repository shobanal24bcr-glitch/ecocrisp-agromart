import http from 'http';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const API_BASE = 'http://localhost:5000/api';

async function request(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const res = await fetch(url, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data };
}

async function runVerification() {
  console.log('\n======================================================');
  console.log('🚀 RUNNING VELAN TRADERS COMPREHENSIVE SYSTEM AUDIT');
  console.log('======================================================\n');

  // Step 0: Ensure DB reset & Admin seed
  await mongoose.connect('mongodb://127.0.0.1:27017/ecocrisp_agromart');
  const db = mongoose.connection.db;

  await db.collection('users').deleteMany({});
  await db.collection('orders').deleteMany({});
  await db.collection('payments').deleteMany({});

  const adminHash = await bcrypt.hash('admin123', 10);
  await db.collection('users').insertOne({
    email: 'santhoshkumar060915@gmail.com',
    passwordHash: adminHash,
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

  const productsCount = await db.collection('products').countDocuments();
  const sampleProduct = await db.collection('products').findOne({});
  console.log(`✓ Database clean. 1 Admin user, 0 Orders, ${productsCount} Products ready.`);

  // Note: We test the server endpoints on port 5000
  // 1. ADMIN FIRST-TIME LOGIN (OTP REQUIRED)
  console.log('\n--- 1. Testing Admin First-Time Login with credentials (santhoshkumar060915 / admin123) ---');
  const adminLogin1 = await request(`${API_BASE}/auth/admin/login`, {
    method: 'POST',
    body: JSON.stringify({ email: 'santhoshkumar060915', password: 'admin123' }),
  });

  console.log('Admin First Login Response:', adminLogin1.data);
  if (adminLogin1.data?.requiresOtp !== true) {
    throw new Error('Admin first login should require OTP!');
  }
  const adminOtp = adminLogin1.data?.devOtp;
  console.log(`✓ Admin OTP successfully generated: ${adminOtp}`);

  // Verify Admin OTP
  const adminVerify = await request(`${API_BASE}/auth/admin/verify-otp`, {
    method: 'POST',
    body: JSON.stringify({ email: 'santhoshkumar060915', otp: adminOtp }),
  });
  console.log('Admin Verify Response:', { success: adminVerify.data?.success, role: adminVerify.data?.data?.user?.role });
  if (!adminVerify.data?.data?.token) {
    throw new Error('Admin verify failed to return token!');
  }
  const adminToken = adminVerify.data.data.token;
  console.log('✓ Admin successfully authenticated & OTP completed.');

  // 2. ADMIN SUBSEQUENT LOGIN (NO OTP REQUIRED - DIRECT LOGIN)
  console.log('\n--- 2. Testing Admin Subsequent Login (Should be direct without OTP) ---');
  const adminLogin2 = await request(`${API_BASE}/auth/admin/login`, {
    method: 'POST',
    body: JSON.stringify({ email: 'santhoshkumar060915', password: 'admin123' }),
  });
  console.log('Admin Second Login Response:', {
    success: adminLogin2.data?.success,
    requiresOtp: adminLogin2.data?.requiresOtp,
    hasToken: !!adminLogin2.data?.data?.token,
  });
  if (adminLogin2.data?.requiresOtp !== false || !adminLogin2.data?.data?.token) {
    throw new Error('Admin second login should NOT require OTP and should return token directly!');
  }
  console.log('✓ Admin subsequent login succeeded directly without OTP!');

  // 3. CUSTOMER REGISTRATION VIA MOBILE NUMBER + OTP
  console.log('\n--- 3. Testing Customer Registration (Mobile Number + OTP) ---');
  const testPhone = '9842154321';
  const customerName = 'Senthil Nathan';
  const customerPass = 'VelanFarmer123!';

  // Step 3a: Send Registration OTP
  const custOtpRes = await request(`${API_BASE}/auth/send-registration-otp`, {
    method: 'POST',
    body: JSON.stringify({ name: customerName, phone: testPhone, password: customerPass }),
  });
  console.log('Customer Send OTP Response:', custOtpRes.data);
  if (!custOtpRes.data?.success || !custOtpRes.data?.devOtp) {
    throw new Error('Customer send-registration-otp failed!');
  }
  const custOtp = custOtpRes.data.devOtp;
  console.log(`✓ Customer OTP generated for mobile +91 ${testPhone}: ${custOtp}`);

  // Step 3b: Verify OTP & Register
  const custRegRes = await request(`${API_BASE}/auth/register`, {
    method: 'POST',
    body: JSON.stringify({
      name: customerName,
      phone: testPhone,
      password: customerPass,
      otp: custOtp,
      notifySms: true,
      language: 'ta',
    }),
  });
  console.log('Customer Register Response:', {
    success: custRegRes.data?.success,
    user: custRegRes.data?.data?.user?.name,
    phone: custRegRes.data?.data?.user?.phone,
  });
  if (!custRegRes.data?.data?.token) {
    throw new Error('Customer registration failed to return token!');
  }
  const customerToken = custRegRes.data.data.token;
  const customerId = custRegRes.data.data.user._id || custRegRes.data.data.user.id;
  console.log('✓ Customer successfully registered using Mobile Number & OTP without email.');

  // Step 3c: Test Duplicate Mobile Number Constraint
  console.log('\n--- 4. Testing Duplicate Mobile Number Prevention ---');
  const duplicateRes = await request(`${API_BASE}/auth/send-registration-otp`, {
    method: 'POST',
    body: JSON.stringify({ name: 'Another Person', phone: testPhone, password: 'password123' }),
  });
  console.log('Duplicate Phone Registration Attempt Status:', duplicateRes.status, duplicateRes.data?.message);
  if (duplicateRes.status !== 409) {
    throw new Error('Duplicate phone number was NOT rejected with 409!');
  }
  console.log('✓ Duplicate mobile number successfully blocked!');

  // 5. CUSTOMER LOGIN (Mobile Number + Password)
  console.log('\n--- 5. Testing Customer Login (Mobile Number + Password) ---');
  const custLoginRes = await request(`${API_BASE}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ phone: testPhone, password: customerPass }),
  });
  console.log('Customer Login Response:', {
    success: custLoginRes.data?.success,
    userName: custLoginRes.data?.data?.user?.name,
    userPhone: custLoginRes.data?.data?.user?.phone,
  });
  if (!custLoginRes.data?.data?.token) {
    throw new Error('Customer login failed!');
  }
  console.log('✓ Customer login with mobile number & password succeeded.');

  // 6. CUSTOMER PLACES ORDER & VERIFIES VELAN TRADERS INVOICE PREFIX
  console.log('\n--- 6. Testing Order Placement & Order Number Prefix (VT-2026-...) ---');
  const prodsRes = await request(`${API_BASE}/products`);
  const product = prodsRes.data?.data?.items?.[0] || (await db.collection('products').findOne({}));
  if (product) {
    const orderRes = await request(`${API_BASE}/orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        delivery_name: customerName,
        delivery_phone: testPhone,
        delivery_address: '124, West Car Street',
        delivery_village: 'Kangayam Rural',
        delivery_district: 'Tiruppur',
        delivery_state: 'Tamil Nadu',
        delivery_pincode: '638701',
        payment_method: 'cod',
        subtotal: product.price || 450,
        total: product.price || 450,
        items: [
          {
            product: product.id || product._id,
            productName: product.name,
            packSize: product.pack_size || '1 KG',
            quantity: 1,
            unitPrice: product.price || 450,
            totalPrice: product.price || 450,
          },
        ],
      }),
    });
    console.log('Order Placement Response:', orderRes.data);
    if (!orderRes.data?.data?.orderNumber?.startsWith('VT-')) {
      throw new Error(`Order failed: ${orderRes.data?.message || 'Unknown error'}`);
    }
    console.log(`✓ Order successfully created with Velan Traders format: ${orderRes.data.data.orderNumber}`);
  }

  // 7. CUSTOMER PASSWORD RESET VIA MOBILE OTP
  console.log('\n--- 7. Testing Customer Forgot Password via Mobile OTP ---');
  const forgotRes = await request(`${API_BASE}/auth/forgot-password`, {
    method: 'POST',
    body: JSON.stringify({ phone: testPhone }),
  });
  console.log('Forgot Password Request:', forgotRes.data);
  const resetOtp = forgotRes.data?.devOtp;
  if (!resetOtp) throw new Error('Failed to generate reset OTP!');

  const newPass = 'NewVelanPass2026!';
  const resetRes = await request(`${API_BASE}/auth/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ phone: testPhone, otp: resetOtp, newPassword: newPass }),
  });
  console.log('Reset Password Response:', resetRes.data);

  // Verify login with new password
  const newLoginRes = await request(`${API_BASE}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ phone: testPhone, password: newPass }),
  });
  console.log('Login with New Password:', { success: newLoginRes.data?.success });
  if (!newLoginRes.data?.data?.token) {
    throw new Error('Failed to login with newly reset password!');
  }
  console.log('✓ Mobile OTP password reset successfully verified.');

  console.log('\n======================================================');
  console.log('🎉 ALL SYSTEM REQUIREMENTS VERIFIED SUCCESSFULLY! 100% PASS');
  console.log('======================================================\n');

  process.exit(0);
}

runVerification().catch((err) => {
  console.error('❌ Verification Audit Error:', err);
  process.exit(1);
});
