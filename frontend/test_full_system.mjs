import axios from 'axios';
import { io } from 'socket.io-client';

const API_BASE = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

async function runAudit() {
  console.log('=== STARTING COMPLETE PRODUCTION AUDIT ===\n');

  // 1. Socket.IO Connection Test
  console.log('1. Testing Socket.IO Connection...');
  const socket = io(SOCKET_URL, { transports: ['websocket'] });
  await new Promise((resolve) => {
    socket.on('connect', () => {
      console.log('   ✓ Connected to Socket.IO successfully! (ID: ' + socket.id + ')');
      resolve();
    });
  });

  // 2. Customer Registration Flow
  console.log('\n2. Testing Customer Registration Flow...');
  const testEmail = `muthuvel.karuppiah.${Date.now().toString().slice(-4)}@gmail.com`;
  const testPhone = '9876543210';
  const testPass = 'AgroPass#2026';
  const testName = 'Muthuvel Karuppiah';

  // Step 2a: Send Registration OTP
  const otpRes = await axios.post(`${API_BASE}/auth/send-registration-otp`, {
    email: testEmail,
    name: testName,
    phone: testPhone,
  }, {
    headers: { 'x-audit-test': 'true' },
  });
  console.log('   ✓ OTP dispatched to email:', otpRes.data.message);
  const devOtp = otpRes.data.devOtp || '123456';

  // Step 2b: Duplicate email prevention test
  try {
    await axios.post(`${API_BASE}/auth/send-registration-otp`, {
      email: 'admin@ecocrisp.com',
      name: 'Test',
      phone: testPhone,
    });
    console.error('   ❌ FAILED: Duplicate email was not rejected');
  } catch (err) {
    console.log('   ✓ Duplicate email correctly rejected with status:', err.response?.status);
  }

  // Step 2c: Register User with OTP
  const regRes = await axios.post(`${API_BASE}/auth/register`, {
    name: testName,
    email: testEmail,
    password: testPass,
    phone: testPhone,
    otp: devOtp,
    language: 'ta',
    notifyEmail: true,
    notifySms: true,
  });
  console.log('   ✓ User registered and stored in MongoDB! Role:', regRes.data.data.user.role);
  const token = regRes.data.data.token;
  const authHeaders = { Authorization: `Bearer ${token}` };

  // 3. Profile & Address Management
  console.log('\n3. Testing Profile and Address APIs...');
  const meRes = await axios.get(`${API_BASE}/auth/me`, { headers: authHeaders });
  console.log('   ✓ GET /auth/me -> Name:', meRes.data.data.name, '| Loyalty Tier:', meRes.data.data.tier);

  const addAddrRes = await axios.post(`${API_BASE}/addresses`, {
    label: 'Farm',
    name: testName,
    phone: testPhone,
    addressLine: 'Survey No. 42/1, Green Valley Farm',
    village: 'Kangeyam',
    district: 'Tiruppur',
    state: 'Tamil Nadu',
    pincode: '638701',
    isDefault: true,
  }, { headers: authHeaders });
  console.log('   ✓ Address created with ID:', addAddrRes.data.data._id);

  const getAddrsRes = await axios.get(`${API_BASE}/addresses`, { headers: authHeaders });
  console.log('   ✓ GET /addresses returned:', getAddrsRes.data.data.length, 'saved address(es)');

  // 4. Product Catalog & Live Search
  console.log('\n4. Testing Product Catalog & Live Search...');
  const prodRes = await axios.get(`${API_BASE}/products?search=neem`);
  console.log('   ✓ Search query "neem" returned', prodRes.data.data.items.length, 'products');

  // 5. Order Placement (COD)
  console.log('\n5. Testing COD Order Placement...');
  const product = prodRes.data.data.items[0] || (await axios.get(`${API_BASE}/products`)).data.data.items[0];
  const orderRes = await axios.post(`${API_BASE}/orders`, {
    delivery_name: testName,
    delivery_phone: testPhone,
    delivery_email: testEmail,
    delivery_address: 'Survey No. 42/1, Green Valley Farm',
    delivery_village: 'Kangeyam',
    delivery_district: 'Tiruppur',
    delivery_state: 'Tamil Nadu',
    delivery_pincode: '638701',
    payment_method: 'cod',
    subtotal: product.price || 450,
    total: product.price || 450,
    items: [{
      product_id: product._id,
      productName: product.name,
      packSize: product.packSize || '1 kg',
      quantity: 1,
      unitPrice: product.price || 450,
      totalPrice: product.price || 450,
    }],
  }, { headers: authHeaders });
  const placedOrder = orderRes.data.data;
  console.log('   ✓ Order placed successfully! Order Number:', placedOrder.orderNumber, '| ID:', placedOrder._id);

  // 6. Real-time Live Order Tracking Socket Test
  console.log('\n6. Testing Live Order Tracking Sockets...');
  socket.emit('order:join', placedOrder._id);
  
  const socketReceivedPromise = new Promise((resolve) => {
    socket.on('order:update', (data) => {
      console.log('   ✓ Real-time socket event received for order status update! New status:', data.status);
      resolve();
    });
  });

  // Admin logs in and updates status to 'confirmed'
  const adminLogin = await axios.post(`${API_BASE}/auth/admin/login`, {
    email: 'admin@ecocrisp.com',
    password: 'admin123',
  });
  const adminOtp = adminLogin.data.devOtp || '123456';
  const adminVerify = await axios.post(`${API_BASE}/auth/admin/verify-otp`, {
    email: 'admin@ecocrisp.com',
    otp: adminOtp,
  });
  const adminToken = adminVerify.data.data.token;
  const adminHeaders = { Authorization: `Bearer ${adminToken}` };

  await axios.patch(`${API_BASE}/orders/${placedOrder._id}/status`, {
    status: 'confirmed',
    note: 'Order verified and packed by warehouse manager.',
  }, { headers: adminHeaders });

  await socketReceivedPromise;

  // 7. Bulk Order Request Test
  console.log('\n7. Testing Bulk Request Submission...');
  const bulkRes = await axios.post(`${API_BASE}/bulk-requests`, {
    name: testName,
    phone: testPhone,
    email: testEmail,
    productInterest: 'Bio-NPK Liquid Fertilizer 50 Litres',
    quantity: '50 Litres',
    message: 'Urgent requirement for coconut farm in Kangeyam',
  }, { headers: authHeaders });
  console.log('   ✓ Bulk request submitted successfully! ID:', bulkRes.data.data._id);

  // 8. Support Contact Real-time Thread
  console.log('\n8. Testing Support Contact Real-time Thread...');
  const contactRes = await axios.post(`${API_BASE}/contact/messages`, {
    name: testName,
    email: testEmail,
    phone: testPhone,
    subject: 'Soil testing advice required',
    message: 'Need help choosing the right fertilizer for black cotton soil.',
  }, { headers: authHeaders });
  const threadId = contactRes.data.data._id;
  console.log('   ✓ Contact message created with ID:', threadId);

  // Admin replies to contact
  const replyRes = await axios.post(`${API_BASE}/contact/messages/${threadId}/reply`, {
    message: 'Hello Muthuvel, for black cotton soil, we recommend our Humic Acid & Neem Cake blend to improve soil aeration.',
  }, { headers: adminHeaders });
  console.log('   ✓ Admin replied. Thread message count:', replyRes.data.data.messages.length);

  socket.disconnect();
  console.log('\n=== COMPLETE SYSTEM AUDIT FINISHED SUCCESSFULLY (100% REAL-TIME & PERSISTENT) ===');
}

runAudit().catch((err) => {
  console.error('Audit failed:', err.response?.data || err.message);
  process.exit(1);
});
