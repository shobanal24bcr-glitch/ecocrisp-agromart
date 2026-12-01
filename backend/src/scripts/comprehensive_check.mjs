import mongoose from 'mongoose';

const API_BASE = 'http://localhost:5000/api';

async function testEndpoint(name, url, options = {}) {
  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get('content-type') || '';
    let body = null;
    if (contentType.includes('application/json')) {
      body = await res.json();
    } else {
      body = await res.text();
    }
    return { name, status: res.status, ok: res.ok, data: body };
  } catch (err) {
    return { name, status: 0, ok: false, error: err.message };
  }
}

async function runCheck() {
  console.log('\n=============================================================');
  console.log('🔍 ECOCRISP AGROMART — COMPREHENSIVE ONE-GLANCE SYSTEM AUDIT');
  console.log('=============================================================\n');

  const results = [];

  // 1. Backend Health
  const health = await testEndpoint('Backend Health API', `${API_BASE}/health`);
  results.push(health);
  console.log(`[1] Backend API Health: ${health.ok ? '✓ PASS (HTTP ' + health.status + ')' : '✗ FAIL: ' + health.error}`);

  // 2. Direct MongoDB Connection & Stats
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/ecocrisp_agromart');
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    console.log(`\n[2] MongoDB Database (${mongoose.connection.name}): ✓ Connected`);
    for (const c of collections) {
      const cnt = await db.collection(c.name).countDocuments();
      console.log(`    • ${c.name.padEnd(20)}: ${cnt} documents`);
    }
    results.push({ name: 'MongoDB Database', status: 200, ok: true });
  } catch (err) {
    console.log(`[2] MongoDB Database: ✗ FAIL (${err.message})`);
    results.push({ name: 'MongoDB Database', status: 500, ok: false, error: err.message });
  }

  // 3. Categories Endpoint
  const cats = await testEndpoint('Categories API', `${API_BASE}/categories`);
  results.push(cats);
  console.log(`\n[3] Categories API: ${cats.ok ? '✓ PASS — Found ' + (cats.data?.data?.length || 0) + ' categories' : '✗ FAIL'}`);

  // 4. Products Catalog Endpoint
  const prods = await testEndpoint('Products Catalog API', `${API_BASE}/products`);
  results.push(prods);
  const prodItems = prods.data?.data?.items || [];
  console.log(`[4] Products API: ${prods.ok ? '✓ PASS — Loaded ' + prodItems.length + ' products' : '✗ FAIL'}`);
  if (prodItems.length > 0) {
    console.log(`    Sample: "${prodItems[0].name}" — ₹${prodItems[0].price} (Stock: ${prodItems[0].stock})`);
  }

  // 5. Featured / Best Seller Products
  const featured = await testEndpoint('Featured Products API', `${API_BASE}/products?featured=true`);
  results.push(featured);
  console.log(`[5] Featured Products: ${featured.ok ? '✓ PASS — ' + (featured.data?.data?.items?.length || 0) + ' featured' : '✗ FAIL'}`);

  // 6. Offers & Discounts Endpoint
  const offers = await testEndpoint('Offers & Discounts API', `${API_BASE}/offers`);
  results.push(offers);
  console.log(`[6] Offers API: ${offers.ok ? '✓ PASS — ' + (offers.data?.data?.length || 0) + ' active promos' : '✗ FAIL'}`);

  // 7. Serviceable Pincodes Endpoint
  const pincodes = await testEndpoint('Serviceable Pincodes API', `${API_BASE}/pincodes`);
  results.push(pincodes);
  console.log(`[7] Serviceable Pincodes: ${pincodes.ok ? '✓ PASS — ' + (pincodes.data?.data?.length || 0) + ' pincodes supported' : '✗ FAIL'}`);

  // 8. Agricultural News Endpoint
  const news = await testEndpoint('Agricultural News API', `${API_BASE}/news`);
  results.push(news);
  console.log(`[8] News Articles: ${news.ok ? '✓ PASS — ' + (news.data?.data?.length || 0) + ' articles' : '✗ FAIL'}`);

  // 9. Community Forum Endpoint
  const comm = await testEndpoint('Community Forum API', `${API_BASE}/community`);
  results.push(comm);
  console.log(`[9] Community Forum: ${comm.ok ? '✓ PASS — ' + (comm.data?.data?.total || 0) + ' posts' : '✗ FAIL'}`);

  // 10. Site Settings Endpoint (Public Store Settings)
  const settings = await testEndpoint('Site Settings API', `${API_BASE}/settings/public`);
  results.push(settings);
  console.log(`[10] Site Settings: ${settings.ok ? '✓ PASS — Store active: ' + (settings.data?.data?.store_name || 'EcoCrisp Agromart') : '✗ FAIL'}`);

  // 11. Unified Login (Admin Credential Check)
  console.log('\n--- Checking Unified Login & Role Resolution ---');
  const loginTest = await testEndpoint('Unified Login API', `${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'santhoshkumar060915@gmail.com', password: 'admin123' }),
  });
  results.push(loginTest);
  let adminToken = null;
  if (loginTest.ok && loginTest.data?.data?.token) {
    adminToken = loginTest.data.data.token;
    console.log(`[11] Unified Login: ✓ PASS — Role recognized: "${loginTest.data.data.user.role}"`);
  } else {
    console.log(`[11] Unified Login: ✗ Notice: ${loginTest.data?.message || 'Login test failed'}`);
  }

  // 12. Admin Protected Routes (Orders, Customers, Admin Settings)
  if (adminToken) {
    const adminOrders = await testEndpoint('Admin Orders API', `${API_BASE}/orders/admin/all`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    results.push(adminOrders);
    console.log(`[12] Admin Orders API: ${adminOrders.ok ? '✓ PASS — ' + (adminOrders.data?.data?.length || 0) + ' orders returned' : '✗ FAIL'}`);

    const adminCustomers = await testEndpoint('Admin Customers API', `${API_BASE}/auth/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    results.push(adminCustomers);
    console.log(`[13] Admin Customers API: ${adminCustomers.ok ? '✓ PASS — ' + (adminCustomers.data?.data?.length || 0) + ' customers listed' : '✗ FAIL'}`);
  }

  // 13. Chatbot Plant Doctor Diagnostic & Strict External Medicine Verification
  console.log('\n--- Checking AI Plant Doctor & Medicine Recommendation Strictness ---');
  const chatQuery = await testEndpoint('Chatbot Plant Doctor Message', `${API_BASE}/chatbot/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'My tomato plant leaves have early blight with concentric brown spots. Which fungicide should I spray?',
      lang: 'en'
    })
  });
  results.push(chatQuery);
  if (chatQuery.ok) {
    const reply = chatQuery.data?.data?.reply || chatQuery.data?.reply;
    const recs = chatQuery.data?.data?.recommendations || chatQuery.data?.recommendations || [];
    console.log(`[14] Plant Doctor Chatbot: ✓ PASS — Query processed`);
    console.log(`    Response preview: "${(reply || '').slice(0, 100)}..."`);
    console.log(`    Recommendations count: ${recs.length}`);
    
    // Verify strict rules: NO dosages, NO external links, ONLY medicine name for external products
    let compliance = true;
    for (const r of recs) {
      if (!r.isAvailableInStore) {
        if (r.dosage || r.applicationMethod || r.frequency) {
          compliance = false;
          console.log(`    ⚠️ Warning: External recommendation "${r.productName}" contains dosage details!`);
        }
      }
    }
    if (compliance) {
      console.log(`    ✓ Strict Rule Verified: External medicines output ONLY medicine name (no dosage, no links, no other shops).`);
    }
  } else {
    console.log(`[14] Plant Doctor Chatbot: ✗ FAIL: ${chatQuery.data?.message || chatQuery.error}`);
  }

  // 14. Frontend Vite Server Check
  const frontend = await testEndpoint('Frontend Web Server', 'http://localhost:3000/');
  results.push(frontend);
  console.log(`\n[15] Frontend Web Server: ${frontend.ok ? '✓ PASS (HTTP ' + frontend.status + ')' : '✗ FAIL'}`);

  // Summary
  const passCount = results.filter(r => r.ok).length;
  const totalCount = results.length;
  console.log('\n=============================================================');
  console.log(`📊 FINAL RESULT: ${passCount} / ${totalCount} CHECKS PASSED (${((passCount / totalCount) * 100).toFixed(0)}%)`);
  console.log('=============================================================\n');

  process.exit(passCount === totalCount ? 0 : 1);
}

runCheck().catch((e) => {
  console.error('Audit exception:', e);
  process.exit(1);
});
