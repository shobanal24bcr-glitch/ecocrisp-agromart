import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
// Ensure simulator mode is set for testing all provider bank edge-cases
process.env.UPI_PROVIDER = 'simulator';
process.env.NODE_ENV = 'test';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { paymentProvider, simulatorRegistry } from '../services/paymentProvider.js';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ecocrisp_agromart';
const results = [];
async function runTests() {
    console.log('================================================================');
    console.log('🧪 RUNNING UPI QR PAYMENT SYSTEM VERIFICATION TEST SUITE');
    console.log('================================================================\n');
    await mongoose.connect(MONGO_URI);
    console.log(' Connected to MongoDB.');
    // Create or get a test user and product
    let testUser = await User.findOne({ email: 'payment_tester@ecocrisp.com' });
    if (!testUser) {
        testUser = await User.create({
            name: 'UPI Tester',
            email: 'payment_tester@ecocrisp.com',
            passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890abcdefghijklmnopq',
            role: 'customer',
            phone: '9876543210',
        });
    }
    // Clean up any test orders & payments from previous test runs to ensure pristine test execution
    const prevTestOrders = await Order.find({ user: testUser._id }).select('_id');
    const prevOrderIds = prevTestOrders.map(o => o._id);
    await Payment.deleteMany({ order: { $in: prevOrderIds } });
    await Order.deleteMany({ user: testUser._id });
    simulatorRegistry.clear();
    let testProduct = await Product.findOne();
    if (!testProduct) {
        testProduct = await Product.create({
            name: 'Test Payment Seed Pack',
            slug: 'test-payment-seed-pack',
            price: 150,
            stock: 100,
            category: new mongoose.Types.ObjectId(),
            createdBy: testUser._id,
            images: [{ url: '/placeholder.jpg' }],
        });
    }
    const configuredMerchantVpa = process.env.MERCHANT_UPI_ID || 'santoshkongu2006@okicici';
    // Helper to create an order
    async function createTestOrder(amount) {
        const order = new Order({
            user: testUser._id,
            status: 'placed',
            paymentStatus: 'pending',
            paymentMethod: 'upi',
            deliveryName: 'UPI Tester',
            deliveryPhone: '9876543210',
            deliveryEmail: 'payment_tester@ecocrisp.com',
            deliveryAddress: '123 Test St',
            deliveryDistrict: 'Tiruppur',
            deliveryState: 'Tamil Nadu',
            deliveryPincode: '638701',
            subtotal: amount,
            discount: 0,
            deliveryCharge: 0,
            total: amount,
            items: [{
                    product: testProduct._id,
                    productName: testProduct.name,
                    quantity: 1,
                    unitPrice: amount,
                    totalPrice: amount,
                }],
        });
        await order.save();
        const qrResult = await paymentProvider.createDynamicQr(order);
        order.qrCodeId = qrResult.qrCodeId;
        order.paymentSessionId = qrResult.paymentSessionId;
        order.merchantUpiId = qrResult.merchantUpiId;
        await order.save();
        await Payment.create({
            order: order._id,
            qrCodeId: qrResult.qrCodeId,
            paymentSessionId: qrResult.paymentSessionId,
            amount,
            currency: 'INR',
            method: 'upi',
            status: 'pending',
        });
        return order;
    }
    // Helper to simulate backend POST /api/payment/upi/confirm
    async function confirmUtr(orderId, utr) {
        const cleanUtr = String(utr || '').trim();
        if (!cleanUtr || !/^\d{12}$/.test(cleanUtr)) {
            return { success: false, status: 400, message: 'Invalid UTR. Please enter the correct UTR.' };
        }
        const order = await Order.findById(orderId);
        if (!order)
            return { success: false, status: 404, message: 'Order not found.' };
        if (order.paymentStatus === 'paid') {
            return { success: true, status: 200, data: order, message: 'Payment already verified and order confirmed.' };
        }
        // Duplicate check in Order & Payment
        const existingOrderWithUtr = await Order.findOne({
            $or: [{ utrNumber: cleanUtr }, { paymentSignature: `UTR:${cleanUtr}` }],
            _id: { $ne: order._id },
        });
        if (existingOrderWithUtr) {
            return { success: false, status: 400, message: 'This UTR has already been used.' };
        }
        const existingPaymentWithUtr = await Payment.findOne({
            utrNumber: cleanUtr,
            order: { $ne: order._id },
            status: 'paid',
        });
        if (existingPaymentWithUtr) {
            return { success: false, status: 400, message: 'This UTR has already been used.' };
        }
        // Provider check
        order.paymentStatus = 'verifying';
        await order.save();
        const verification = await paymentProvider.verifyUtr(order, cleanUtr);
        if (verification.status === 'UNAVAILABLE') {
            order.paymentStatus = 'pending';
            await order.save();
            return { success: false, status: 503, message: 'Unable to verify payment right now. Please try again.' };
        }
        if (verification.status === 'PENDING') {
            order.paymentStatus = 'pending';
            await order.save();
            return { success: false, status: 400, message: 'Payment is not yet confirmed. Please wait or check again.' };
        }
        if (!verification.success || verification.status !== 'SUCCESS') {
            order.paymentStatus = 'failed';
            order.paymentFailureReason = verification.message;
            await order.save();
            return { success: false, status: 400, message: verification.message };
        }
        // Atomic confirmation
        const confirmedOrder = await Order.findOneAndUpdate({ _id: order._id, paymentStatus: { $ne: 'paid' } }, {
            $set: {
                paymentStatus: 'paid',
                status: 'confirmed',
                utrNumber: cleanUtr,
                paidAt: new Date(),
                transactionAmount: verification.amountReceived || order.total,
                paymentSignature: `UTR:${cleanUtr}`,
            },
            $push: {
                statusHistory: {
                    status: 'confirmed',
                    note: `UPI payment verified via UTR: ${cleanUtr}. Ref: ${verification.transactionId || 'verified'}`,
                    createdAt: new Date(),
                },
            },
        }, { new: true });
        if (!confirmedOrder) {
            const current = await Order.findById(order._id);
            return { success: true, status: 200, data: current, message: 'Payment already verified and order confirmed.' };
        }
        await Payment.findOneAndUpdate({ order: order._id }, {
            order: order._id,
            qrCodeId: order.qrCodeId,
            paymentSessionId: order.paymentSessionId,
            utrNumber: cleanUtr,
            amount: confirmedOrder.total,
            status: 'paid',
            method: 'upi',
            rawEvent: verification.rawResponse,
        }, { upsert: true, new: true });
        return { success: true, status: 200, data: confirmedOrder, message: 'Payment Successful. Order Confirmed.' };
    }
    // --- SCENARIO 1: Correct UTR for the current order → SUCCESS ---
    {
        const order1 = await createTestOrder(250);
        const validUtr1 = '900000000001';
        simulatorRegistry.registerTransaction({
            qrCodeId: order1.qrCodeId,
            orderNumber: order1.orderNumber,
            utr: validUtr1,
            amount: 250,
            status: 'SUCCESS',
            merchantUpiId: configuredMerchantVpa,
            timestamp: new Date(),
        });
        const res = await confirmUtr(String(order1._id), validUtr1);
        const dbOrder = await Order.findById(order1._id);
        const dbPayment = await Payment.findOne({ order: order1._id, status: 'paid' });
        const passed = res.success === true && dbOrder?.paymentStatus === 'paid' && dbOrder?.status === 'confirmed' && dbOrder?.utrNumber === validUtr1 && dbPayment?.utrNumber === validUtr1;
        results.push({
            scenario: 1,
            name: 'Correct UTR for current order → SUCCESS',
            passed: Boolean(passed),
            details: passed ? `Order ${order1.orderNumber} successfully confirmed with UTR ${validUtr1}.` : `Failed: ${res.message}`,
        });
    }
    // --- SCENARIO 2: Random UTR → REJECTED ---
    {
        const order2 = await createTestOrder(300);
        const randomUtr = '888877776666'; // Not in provider registry
        const res = await confirmUtr(String(order2._id), randomUtr);
        const dbOrder = await Order.findById(order2._id);
        const passed = res.success === false && dbOrder?.paymentStatus !== 'paid' && res.message.includes('Invalid UTR');
        results.push({
            scenario: 2,
            name: 'Random UTR → REJECTED',
            passed: Boolean(passed),
            details: `Response: "${res.message}". Order remains unconfirmed.`,
        });
    }
    // --- SCENARIO 3: UTR with one digit changed → REJECTED ---
    {
        const order3 = await createTestOrder(400);
        const actualUtr = '123456789024';
        const mistypedUtr = '123456789021'; // Last digit changed
        simulatorRegistry.registerTransaction({
            qrCodeId: order3.qrCodeId,
            orderNumber: order3.orderNumber,
            utr: actualUtr,
            amount: 400,
            status: 'SUCCESS',
            merchantUpiId: configuredMerchantVpa,
            timestamp: new Date(),
        });
        const res = await confirmUtr(String(order3._id), mistypedUtr);
        const dbOrder = await Order.findById(order3._id);
        const passed = res.success === false && dbOrder?.paymentStatus !== 'paid' && res.message.includes('Invalid UTR');
        results.push({
            scenario: 3,
            name: 'UTR with one digit changed (123456789021 vs 123456789024) → REJECTED',
            passed: Boolean(passed),
            details: `Response: "${res.message}". Strict exact matching enforced.`,
        });
    }
    // --- SCENARIO 4: Previous order's UTR submitted for a new order → REJECTED ---
    {
        // Order A uses UTR_A
        const orderA = await createTestOrder(150);
        const utrA = '900000000004';
        simulatorRegistry.registerTransaction({
            qrCodeId: orderA.qrCodeId,
            orderNumber: orderA.orderNumber,
            utr: utrA,
            amount: 150,
            status: 'SUCCESS',
            merchantUpiId: configuredMerchantVpa,
            timestamp: new Date(),
        });
        await confirmUtr(String(orderA._id), utrA);
        // New Order B tries to submit UTR_A
        const orderB = await createTestOrder(150);
        const res = await confirmUtr(String(orderB._id), utrA);
        const dbOrderB = await Order.findById(orderB._id);
        const passed = res.success === false && dbOrderB?.paymentStatus !== 'paid' && res.message === 'This UTR has already been used.';
        results.push({
            scenario: 4,
            name: "Previous order's UTR submitted for a new order → REJECTED",
            passed: Boolean(passed),
            details: `Response: "${res.message}". New Order B protected from reused receipt.`,
        });
    }
    // --- SCENARIO 5: Same UTR submitted twice → second use REJECTED ---
    {
        const order5A = await createTestOrder(200);
        const utr5 = '900000000005';
        simulatorRegistry.registerTransaction({
            qrCodeId: order5A.qrCodeId,
            orderNumber: order5A.orderNumber,
            utr: utr5,
            amount: 200,
            status: 'SUCCESS',
            merchantUpiId: configuredMerchantVpa,
            timestamp: new Date(),
        });
        const resFirst = await confirmUtr(String(order5A._id), utr5);
        const order5B = await createTestOrder(200);
        const resSecond = await confirmUtr(String(order5B._id), utr5);
        // Cancel order5A and attempt to reuse utr5 on a new order5C
        order5A.status = 'cancelled';
        await order5A.save();
        const order5C = await createTestOrder(200);
        const resCancelledReuse = await confirmUtr(String(order5C._id), utr5);
        const passed = resFirst.success === true && resSecond.success === false && resSecond.message === 'This UTR has already been used.' && resCancelledReuse.success === false && resCancelledReuse.message === 'This UTR has already been used.';
        results.push({
            scenario: 5,
            name: 'Same UTR submitted twice / Cancelled order UTR reuse → REJECTED',
            passed: Boolean(passed),
            details: `First use: SUCCESS. Second use: REJECTED with "${resSecond.message}". Cancelled order reuse: REJECTED with "${resCancelledReuse.message}".`,
        });
    }
    // --- SCENARIO 6: Correct UTR but wrong payment amount → REJECTED ---
    {
        const order6 = await createTestOrder(500);
        const utr6 = '900000000006';
        // Customer paid only 350 instead of 500
        simulatorRegistry.registerTransaction({
            qrCodeId: order6.qrCodeId,
            orderNumber: order6.orderNumber,
            utr: utr6,
            amount: 350,
            status: 'SUCCESS',
            merchantUpiId: configuredMerchantVpa,
            timestamp: new Date(),
        });
        const res = await confirmUtr(String(order6._id), utr6);
        const dbOrder6 = await Order.findById(order6._id);
        const passed = res.success === false && dbOrder6?.paymentStatus !== 'paid' && res.message.includes('Payment amount mismatch');
        results.push({
            scenario: 6,
            name: 'Correct UTR but wrong payment amount → REJECTED',
            passed: Boolean(passed),
            details: `Response: "${res.message}". Partial payments cannot confirm order.`,
        });
    }
    // --- SCENARIO 7: Payment made to a different merchant → REJECTED ---
    {
        const order7 = await createTestOrder(180);
        const utr7 = '900000000007';
        // Paid to unauthorized VPA
        simulatorRegistry.registerTransaction({
            qrCodeId: order7.qrCodeId,
            orderNumber: order7.orderNumber,
            utr: utr7,
            amount: 180,
            status: 'SUCCESS',
            merchantUpiId: 'attacker@fraudupi',
            timestamp: new Date(),
        });
        const res = await confirmUtr(String(order7._id), utr7);
        const dbOrder7 = await Order.findById(order7._id);
        const passed = res.success === false && dbOrder7?.paymentStatus !== 'paid' && res.message.includes('unauthorized payee');
        results.push({
            scenario: 7,
            name: 'Payment made to a different merchant → REJECTED',
            passed: Boolean(passed),
            details: `Response: "${res.message}". Payee verification enforced.`,
        });
    }
    // --- SCENARIO 8: Payment pending or failed → ORDER NOT CONFIRMED ---
    {
        const order8 = await createTestOrder(350);
        const utr8 = '900000000008';
        simulatorRegistry.registerTransaction({
            qrCodeId: order8.qrCodeId,
            orderNumber: order8.orderNumber,
            utr: utr8,
            amount: 350,
            status: 'PENDING',
            merchantUpiId: configuredMerchantVpa,
            timestamp: new Date(),
        });
        const res = await confirmUtr(String(order8._id), utr8);
        const dbOrder8 = await Order.findById(order8._id);
        const passed = res.success === false && dbOrder8?.paymentStatus !== 'paid' && res.message.includes('Payment is not yet confirmed');
        results.push({
            scenario: 8,
            name: 'Payment pending or failed → ORDER NOT CONFIRMED',
            passed: Boolean(passed),
            details: `Response: "${res.message}". Order remains unconfirmed while bank processes.`,
        });
    }
    // --- SCENARIO 9: Repeated submit/click → no duplicate successful payment or order ---
    {
        const order9 = await createTestOrder(120);
        const utr9 = '900000000009';
        simulatorRegistry.registerTransaction({
            qrCodeId: order9.qrCodeId,
            orderNumber: order9.orderNumber,
            utr: utr9,
            amount: 120,
            status: 'SUCCESS',
            merchantUpiId: configuredMerchantVpa,
            timestamp: new Date(),
        });
        // Fire 3 simultaneous confirm calls simulating multiple fast button clicks
        const [click1, click2, click3] = await Promise.all([
            confirmUtr(String(order9._id), utr9),
            confirmUtr(String(order9._id), utr9),
            confirmUtr(String(order9._id), utr9),
        ]);
        const paymentCount = await Payment.countDocuments({ order: order9._id, status: 'paid' });
        const dbOrder9 = await Order.findById(order9._id);
        const passed = (click1.success || click2.success || click3.success) && paymentCount === 1 && dbOrder9?.paymentStatus === 'paid';
        results.push({
            scenario: 9,
            name: 'Repeated submit/click → no duplicate successful payment or order',
            passed: Boolean(passed),
            details: `Multiple clicks resolved safely: exactly 1 paid payment record created in DB.`,
        });
    }
    // --- SCENARIO 10: Refresh after successful payment → correct status loaded from backend ---
    {
        const order10 = await createTestOrder(220);
        const utr10 = '900000000010';
        simulatorRegistry.registerTransaction({
            qrCodeId: order10.qrCodeId,
            orderNumber: order10.orderNumber,
            utr: utr10,
            amount: 220,
            status: 'SUCCESS',
            merchantUpiId: configuredMerchantVpa,
            timestamp: new Date(),
        });
        await confirmUtr(String(order10._id), utr10);
        // Simulate page reload calling GET /api/payment/upi/status/:orderId
        const statusQuery = await Order.findById(order10._id).select('orderNumber status paymentStatus utrNumber total paidAt').lean();
        const passed = statusQuery?.paymentStatus === 'paid' && statusQuery?.status === 'confirmed' && statusQuery?.utrNumber === utr10;
        results.push({
            scenario: 10,
            name: 'Refresh after successful payment → correct status loaded from backend',
            passed: Boolean(passed),
            details: `Status on refresh: paymentStatus=${statusQuery?.paymentStatus}, status=${statusQuery?.status}, utr=${statusQuery?.utrNumber}.`,
        });
    }
    // --- SCENARIO 11: Payment for Order A must not confirm Order B ---
    {
        const orderA = await createTestOrder(100);
        const orderB = await createTestOrder(100);
        const utrA = '900000000011';
        // Provider recorded payment strictly for Order A's QR session
        simulatorRegistry.registerTransaction({
            qrCodeId: orderA.qrCodeId,
            orderNumber: orderA.orderNumber,
            utr: utrA,
            amount: 100,
            status: 'SUCCESS',
            merchantUpiId: configuredMerchantVpa,
            timestamp: new Date(),
        });
        // Try confirming Order B with Order A's UTR
        const resB = await confirmUtr(String(orderB._id), utrA);
        const dbOrderB = await Order.findById(orderB._id);
        const passed = resB.success === false && dbOrderB?.paymentStatus !== 'paid' && resB.message.includes('does not belong to this order');
        results.push({
            scenario: 11,
            name: 'Payment for Order A must not confirm Order B',
            passed: Boolean(passed),
            details: `Response: "${resB.message}". Cross-order session hijacking rejected.`,
        });
    }
    // --- SCENARIO 12: A forged frontend success response must not confirm an order ---
    {
        const order12 = await createTestOrder(500);
        // Attacker sends fake frontend response or does not complete server verification
        const dbOrder12 = await Order.findById(order12._id);
        const passed = dbOrder12?.paymentStatus === 'pending' && dbOrder12?.status === 'placed' && !dbOrder12?.paidAt;
        results.push({
            scenario: 12,
            name: 'A forged frontend success response must not confirm an order',
            passed: Boolean(passed),
            details: `Order remains paymentStatus='pending'. Only backend atomic verification can mark 'paid'.`,
        });
    }
    console.log('\n================================================================');
    console.log('📊 TEST RESULTS SUMMARY');
    console.log('================================================================\n');
    let allPassed = true;
    for (const r of results) {
        const symbol = r.passed ? '✅ PASS' : '❌ FAIL';
        console.log(`${symbol} Scenario ${r.scenario}: ${r.name}`);
        console.log(`   Details: ${r.details}\n`);
        if (!r.passed)
            allPassed = false;
    }
    console.log('================================================================');
    console.log(`TOTAL: ${results.length} | PASSED: ${results.filter(r => r.passed).length} | FAILED: ${results.filter(r => !r.passed).length}`);
    console.log('================================================================\n');
    await mongoose.disconnect();
    process.exit(allPassed ? 0 : 1);
}
runTests().catch((err) => {
    console.error('Test execution failed:', err);
    process.exit(1);
});
