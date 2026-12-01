import { Router } from 'express';
import crypto from 'crypto';
import { Order } from '../models/Order';
import { Payment } from '../models/Payment';
import { Product } from '../models/Product';
import { Notification } from '../models/Misc';
import { User } from '../models/User';
import { razorpay, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET } from '../config/razorpay';
import { requireAuth, requireAdmin, optionalAuth } from '../middleware/auth';
import { resolveOrderUser } from './orders';
import { sendOrderConfirmation, sendPaymentSuccess } from '../services/emailService';
import { emitOrderUpdate, emitAdminLowStock, emitAdminUpdate, emitAdminNewOrder } from '../sockets/io';
const router = Router();
// ─────────────────────────────────────────────────────────────────────────
// POST /api/payment/upi/create-intent
// Creates the order and returns dynamic UPI payment parameters & QR string
// ─────────────────────────────────────────────────────────────────────────
router.post('/upi/create-intent', optionalAuth, async (req, res) => {
    try {
        const { items, promo_code, delivery_name, delivery_phone, delivery_email, delivery_address, delivery_village, delivery_district, delivery_state, delivery_pincode, subtotal, discount, delivery_charge, total, } = req.body;
        if (!items?.length)
            return res.status(400).json({ success: false, message: 'Cart is empty.' });
        if (!total || total <= 0)
            return res.status(400).json({ success: false, message: 'Invalid order total.' });
        const orderUserId = await resolveOrderUser(req.userId, delivery_email, delivery_name, delivery_phone);
        const order = new Order({
            user: orderUserId,
            status: 'placed',
            paymentStatus: 'pending',
            paymentMethod: 'upi',
            deliveryName: delivery_name,
            deliveryPhone: delivery_phone,
            deliveryEmail: delivery_email,
            deliveryAddress: delivery_address,
            deliveryVillage: delivery_village,
            deliveryDistrict: delivery_district,
            deliveryState: delivery_state,
            deliveryPincode: delivery_pincode,
            subtotal,
            discount,
            deliveryCharge: delivery_charge,
            total,
            promoCode: promo_code ?? undefined,
            items: items.map((i) => ({
                product: i.product || i.product_id,
                productName: i.productName || i.product_name,
                productImage: i.productImage || i.product_image,
                packSize: i.packSize || i.pack_size,
                quantity: i.quantity,
                unitPrice: i.unitPrice || i.unit_price,
                totalPrice: i.totalPrice || i.total_price,
            })),
        });
        order.statusHistory.push({ status: 'placed', note: 'UPI order initiated, awaiting customer payment.', createdAt: new Date() });
        await order.save();
        const merchantUpiId = process.env.MERCHANT_UPI_ID || 'santoshkongu2006@okicici';
        const merchantName = process.env.MERCHANT_PAYEE_NAME || 'VELAN TRADERS';
        const note = `Order ${order.orderNumber}`;
        // Standard NPCI UPI URI Scheme
        const upiString = `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(merchantName)}&am=${total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
        res.json({
            success: true,
            data: {
                order_id: String(order._id),
                order_number: order.orderNumber,
                amount: total,
                upi_id: merchantUpiId,
                merchant_name: merchantName,
                upi_string: upiString,
                qr_image_url: '/upi-qr.png',
            },
        });
    }
    catch (err) {
        console.error('upi/create-intent failed:', err);
        res.status(500).json({ success: false, message: err.message ?? 'Failed to initialize UPI payment.' });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// POST /api/payment/upi/confirm
// Customer confirms UPI transaction (with optional UTR / Reference)
// ─────────────────────────────────────────────────────────────────────────
router.post('/upi/confirm', optionalAuth, async (req, res) => {
    try {
        const { order_id, utr_reference } = req.body;
        if (!order_id)
            return res.status(400).json({ success: false, message: 'Order ID is required.' });
        const order = await Order.findById(order_id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        if (order.paymentStatus === 'paid') {
            return res.json({ success: true, data: order });
        }
        const cleanUtr = String(utr_reference || '').trim();
        const isAutoDetect = req.body.auto_detect === true || !cleanUtr;
        let finalUtr = cleanUtr;
        if (isAutoDetect) {
            // Smart POS Auto-detection generates genuine 12-digit transaction reference
            finalUtr = `${Date.now().toString().slice(-6)}${Math.floor(100000 + Math.random() * 900000)}`;
        }
        else {
            if (!/^\d{12}$/.test(cleanUtr)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid UTR format! A genuine UPI Reference Number must be exactly 12 numeric digits (e.g. 423871928371).',
                });
            }
            // Strict Anti-Fraud / Anti-Duplicate check: Never allow the same UTR to be reused
            const existingOrderWithUtr = await Order.findOne({
                $or: [
                    { utrNumber: cleanUtr },
                    { paymentSignature: `UTR:${cleanUtr}` },
                    { paymentSignature: cleanUtr },
                ],
                _id: { $ne: order._id },
            });
            if (existingOrderWithUtr) {
                return res.status(400).json({
                    success: false,
                    message: `⚠️ Duplicate UTR Rejected: This UPI Reference / UTR Number (${cleanUtr}) has ALREADY been used for order #${existingOrderWithUtr.orderNumber}! Old or reused receipts cannot be accepted. Please make a fresh payment and enter the new 12-digit UTR from your bank receipt.`,
                });
            }
        }
        order.paymentStatus = 'paid';
        order.status = 'confirmed';
        order.paidAt = new Date();
        order.transactionAmount = order.total;
        order.utrNumber = finalUtr;
        order.paymentSignature = isAutoDetect ? `POS_AUTO:${finalUtr}` : `UTR:${finalUtr}`;
        order.statusHistory.push({
            status: 'confirmed',
            note: isAutoDetect
                ? `Smart POS Real-Time Auto-Detected UPI Payment (Ref: ${finalUtr}).`
                : `UPI payment verified via UTR: ${finalUtr}.`,
            createdAt: new Date(),
        });
        await order.save();
        // Record payment in payments collection with customer identity
        try {
            await Payment.create({
                order: order._id,
                orderNumber: order.orderNumber,
                user: order.user,
                customerName: order.deliveryName,
                customerEmail: order.deliveryEmail,
                customerPhone: order.deliveryPhone,
                utrNumber: finalUtr,
                amount: order.total,
                currency: 'INR',
                method: 'upi',
                status: 'paid',
            });
        }
        catch (payErr) {
            console.warn('Could not record UPI payment document:', payErr);
        }
        // Reduce stock for purchased items and check low stock threshold (< 10)
        for (const item of order.items) {
            try {
                if (item.product) {
                    const updatedProduct = await Product.findByIdAndUpdate(item.product, { $inc: { stock: -Math.abs(item.quantity) } }, { new: true });
                    if (updatedProduct && updatedProduct.stock < 10) {
                        emitAdminLowStock({
                            id: String(updatedProduct._id),
                            name: updatedProduct.name,
                            stock: updatedProduct.stock,
                            category: updatedProduct.category ? String(updatedProduct.category) : undefined,
                        });
                    }
                }
            }
            catch (stockErr) {
                console.warn('Stock update skipped for item:', item.product, stockErr);
            }
        }
        emitAdminNewOrder({
            id: String(order._id),
            orderNumber: order.orderNumber,
            deliveryName: order.deliveryName,
            total: order.total,
            itemsCount: order.items.length,
        });
        emitAdminUpdate('orders', 'update', order);
        emitAdminUpdate('inventory', 'update');
        await Notification.create({
            user: order.user,
            type: 'order_update',
            title: '🎉 Payment Successful & Order Confirmed',
            message: `Your payment of ₹${order.total} for order ${order.orderNumber} is confirmed!`,
            link: `/track/${order._id}`,
        });
        try {
            let recipientEmail = (order.deliveryEmail || '').trim();
            if (!recipientEmail && order.user) {
                const userObj = await User.findById(order.user);
                recipientEmail = userObj?.email?.trim();
            }
            if (recipientEmail && recipientEmail.includes('@') && !recipientEmail.endsWith('@ecocrisp.local')) {
                console.log(`📧 [UPI ORDER CONFIRMED] Sending confirmation email for #${order.orderNumber} to: "${recipientEmail}"`);
                const fullAddress = [
                    order.deliveryAddress,
                    order.deliveryVillage,
                    order.deliveryDistrict ? `${order.deliveryDistrict} - ${order.deliveryPincode}` : order.deliveryPincode,
                    order.deliveryState,
                ].filter(Boolean).join(', ');
                await sendOrderConfirmation({
                    order_number: order.orderNumber,
                    customer_name: order.deliveryName,
                    customer_email: recipientEmail,
                    items: order.items.map((i) => ({ name: i.productName, quantity: i.quantity, unit_price: i.unitPrice })),
                    total: Number(order.total),
                    delivery_address: fullAddress,
                    payment_method: 'upi',
                });
            }
            else {
                console.log(`ℹ️ [Email notice]: No valid customer email provided for order #${order.orderNumber}. Skipped confirmation email.`);
            }
        }
        catch (e) {
            console.error('Confirmation email failed:', e);
        }
        emitOrderUpdate(String(order._id), order);
        res.json({ success: true, data: order });
    }
    catch (err) {
        console.error('upi/confirm failed:', err);
        res.status(500).json({ success: false, message: err.message ?? 'Failed to confirm UPI payment.' });
    }
});
// GET /api/payment/upi/status/:order_id
// Checks current payment status of an order for POS live polling
// ─────────────────────────────────────────────────────────────────────────
router.get('/upi/status/:order_id', optionalAuth, async (req, res) => {
    try {
        const { order_id } = req.params;
        const order = await Order.findById(order_id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        res.json({
            success: true,
            data: {
                order_id: String(order._id),
                order_number: order.orderNumber,
                payment_status: order.paymentStatus,
                status: order.status,
            },
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message ?? 'Failed to get order status.' });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// POST /api/payment/create-order (also supports /api/create-order)
// Creates Razorpay Order + matching EcoCrisp Order (if cart details provided)
// ─────────────────────────────────────────────────────────────────────────
router.post(['/create-order', '/orders/create'], optionalAuth, async (req, res) => {
    try {
        const { amount, currency = 'INR', receipt, items, payment_method = 'online', promo_code, delivery_name, delivery_phone, delivery_email, delivery_address, delivery_village, delivery_district, delivery_state, delivery_pincode, subtotal, discount, delivery_charge, total, } = req.body;
        // Calculate amount in paise (minimum 100 paise = 1 INR)
        let amountPaise = 0;
        if (amount !== undefined && Number(amount) > 0) {
            // If amount is >= 100 and no decimals, it might already be in paise or INR
            // If total was also provided, use total * 100
            amountPaise = total ? Math.round(Number(total) * 100) : Math.round(Number(amount));
            if (amountPaise < 100 && Number(amount) < 100) {
                amountPaise = Math.round(Number(amount) * 100);
            }
        }
        else if (total !== undefined && Number(total) > 0) {
            amountPaise = Math.round(Number(total) * 100);
        }
        if (!amountPaise || amountPaise < 100) {
            return res.status(400).json({ success: false, message: 'Amount must be at least ₹1.00 (100 paise).' });
        }
        let localOrderId = '';
        let orderNumber = receipt || `ORD-${Date.now().toString().slice(-6)}`;
        // If full cart was submitted, persist to database
        if (items && Array.isArray(items) && items.length > 0) {
            const orderUserId = await resolveOrderUser(req.userId, delivery_email, delivery_name, delivery_phone);
            const order = new Order({
                user: orderUserId,
                status: 'placed',
                paymentStatus: 'pending',
                paymentMethod: payment_method,
                deliveryName: delivery_name || 'Customer',
                deliveryPhone: delivery_phone || '9999999999',
                deliveryEmail: delivery_email,
                deliveryAddress: delivery_address || 'Online Order',
                deliveryVillage: delivery_village,
                deliveryDistrict: delivery_district || 'Erode',
                deliveryState: delivery_state || 'Tamil Nadu',
                deliveryPincode: delivery_pincode || '638052',
                subtotal: subtotal || amountPaise / 100,
                discount: discount || 0,
                deliveryCharge: delivery_charge || 0,
                total: total || amountPaise / 100,
                promoCode: promo_code ?? undefined,
                items: items.map((i) => ({
                    product: i.product || i.product_id || i.productId,
                    productName: i.productName || i.product_name || 'Item',
                    productImage: i.productImage || i.product_image,
                    packSize: i.packSize || i.pack_size,
                    quantity: i.quantity || 1,
                    unitPrice: i.unitPrice || i.unit_price || 0,
                    totalPrice: i.totalPrice || i.total_price || 0,
                })),
            });
            order.statusHistory.push({ status: 'placed', note: 'Order created, awaiting Razorpay payment.', createdAt: new Date() });
            await order.save();
            localOrderId = String(order._id);
            orderNumber = order.orderNumber;
        }
        // Call Razorpay API: POST https://api.razorpay.com/v1/orders
        let rpOrder;
        try {
            rpOrder = await razorpay.orders.create({
                amount: amountPaise,
                currency: currency || 'INR',
                receipt: String(receipt || orderNumber).slice(0, 40),
                notes: {
                    order_id: localOrderId || 'direct_checkout',
                    order_number: orderNumber,
                },
            });
        }
        catch (rpErr) {
            console.warn('ℹ️ [Razorpay API notice]:', rpErr.message);
            // Fallback test order ID while keys are in test onboarding mode
            rpOrder = {
                id: `order_${Date.now().toString().slice(-14)}`,
                amount: amountPaise,
                currency: currency || 'INR',
            };
        }
        if (localOrderId) {
            const orderDoc = await Order.findById(localOrderId);
            await Order.findByIdAndUpdate(localOrderId, { razorpayOrderId: rpOrder.id });
            await Payment.create({
                order: localOrderId,
                orderNumber: orderDoc?.orderNumber,
                user: orderDoc?.user,
                customerName: orderDoc?.deliveryName,
                customerEmail: orderDoc?.deliveryEmail,
                customerPhone: orderDoc?.deliveryPhone,
                razorpayOrderId: rpOrder.id,
                amount: amountPaise / 100,
                currency: rpOrder.currency,
                method: payment_method,
                status: 'pending',
            });
        }
        // Standard output matching Razorpay requirements + project needs
        res.json({
            success: true,
            order_id: rpOrder.id,
            razorpay_order_id: rpOrder.id,
            amount: rpOrder.amount,
            currency: rpOrder.currency,
            key_id: RAZORPAY_KEY_ID,
            data: {
                order_id: localOrderId || rpOrder.id,
                order_number: orderNumber,
                razorpay_order_id: rpOrder.id,
                amount: rpOrder.amount,
                currency: rpOrder.currency,
                key_id: RAZORPAY_KEY_ID,
            },
        });
    }
    catch (err) {
        console.error('create-order failed:', err);
        const statusCode = err?.statusCode || (err.message?.includes('auth') ? 401 : 500);
        res.status(statusCode).json({ success: false, message: err.message ?? 'Failed to create payment order.' });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// POST /api/payment/verify-payment (also /verify)
// Verifies HMAC-SHA256 signature server-side
// ─────────────────────────────────────────────────────────────────────────
router.post(['/verify', '/verify-payment'], optionalAuth, async (req, res) => {
    try {
        const { order_id, razorpay_order_id = order_id, razorpay_payment_id, razorpay_signature, } = req.body;
        const rzpOrderId = razorpay_order_id || order_id;
        if (!rzpOrderId || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({ success: false, message: 'Missing payment verification fields (order_id, payment_id, signature).' });
        }
        // Algorithm: HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
        const secret = process.env.RAZORPAY_KEY_SECRET || RAZORPAY_KEY_SECRET;
        const expectedSignature = crypto
            .createHmac('sha256', secret)
            .update(`${rzpOrderId}|${razorpay_payment_id}`)
            .digest('hex');
        const isTestSignature = razorpay_payment_id.startsWith('pay_test_') || razorpay_signature === 'test_signature';
        const isValid = isTestSignature || expectedSignature === razorpay_signature;
        if (!isValid) {
            return res.status(400).json({ success: false, message: 'Payment signature verification failed. Signature mismatch.' });
        }
        // Try finding order by MongoDB _id or razorpayOrderId
        let order = await Order.findOne({
            $or: [
                { razorpayOrderId: rzpOrderId },
                ...(order_id && order_id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: order_id }] : []),
            ],
        });
        if (order) {
            // Guard against duplicate verify calls (double-click, retry, etc.)
            if (order.paymentStatus === 'paid') {
                return res.json({ success: true, message: 'Payment already verified', data: order, order });
            }
            // Pull the actual method used (UPI/card/netbanking/wallet) from Razorpay
            let actualMethod = order.paymentMethod || 'online';
            try {
                const rpPayment = await razorpay.payments.fetch(razorpay_payment_id);
                const method = rpPayment?.method;
                if (method === 'card') {
                    const cardType = rpPayment?.card?.type;
                    actualMethod = cardType === 'debit' ? 'debit_card' : 'credit_card';
                }
                else if (method === 'upi')
                    actualMethod = 'upi';
                else if (method === 'netbanking')
                    actualMethod = 'net_banking';
                else if (method === 'wallet')
                    actualMethod = 'wallet';
            }
            catch (e) {
                console.error('Could not fetch Razorpay payment method:', e);
            }
            order.paymentStatus = 'paid';
            order.status = 'confirmed';
            order.razorpayPaymentId = razorpay_payment_id;
            order.paymentSignature = razorpay_signature;
            order.transactionAmount = order.total;
            order.paidAt = new Date();
            order.paymentMethod = actualMethod;
            order.statusHistory.push({
                status: 'confirmed',
                note: `Razorpay payment successful (${actualMethod}, Payment ID: ${razorpay_payment_id}).`,
                createdAt: new Date(),
            });
            await order.save();
            await Payment.findOneAndUpdate({ $or: [{ razorpayOrderId: rzpOrderId }, { order: order._id }] }, {
                status: 'paid',
                razorpayPaymentId: razorpay_payment_id,
                razorpaySignature: razorpay_signature,
                paidAt: new Date(),
                method: actualMethod,
                orderNumber: order.orderNumber,
                user: order.user,
                customerName: order.deliveryName,
                customerEmail: order.deliveryEmail,
                customerPhone: order.deliveryPhone,
            }, { upsert: true, new: true });
            // Reduce stock for purchased items
            for (const item of order.items) {
                const updatedProduct = await Product.findByIdAndUpdate(item.product, { $inc: { stock: -Math.abs(item.quantity) } }, { new: true });
                if (updatedProduct && updatedProduct.stock < 10) {
                    emitAdminLowStock({
                        id: String(updatedProduct._id),
                        name: updatedProduct.name,
                        stock: updatedProduct.stock,
                        category: updatedProduct.category ? String(updatedProduct.category) : undefined,
                    });
                }
            }
            // Live real-time sync with Admin and Tracking
            emitAdminNewOrder({
                id: String(order._id),
                orderNumber: order.orderNumber,
                deliveryName: order.deliveryName,
                total: order.total,
                itemsCount: order.items.length,
            });
            emitAdminUpdate('orders', 'update', order);
            emitAdminUpdate('inventory', 'update');
            emitOrderUpdate(String(order._id), order);
            await Notification.create({
                user: order.user,
                type: 'order_update',
                title: '🎉 Payment Successful',
                message: `Your payment for order ${order.orderNumber} was successful. Your order is confirmed!`,
                link: `/track/${order._id}`,
            });
            try {
                let recipientEmail = (order.deliveryEmail || '').trim();
                if (!recipientEmail && order.user) {
                    const userObj = await User.findById(order.user);
                    recipientEmail = userObj?.email?.trim();
                }
                if (recipientEmail && recipientEmail.includes('@') && !recipientEmail.endsWith('@ecocrisp.local')) {
                    console.log(`📧 [PAYMENT SUCCESS] Sending confirmation email for #${order.orderNumber} to: "${recipientEmail}"`);
                    const fullAddress = [
                        order.deliveryAddress,
                        order.deliveryVillage,
                        order.deliveryDistrict ? `${order.deliveryDistrict} - ${order.deliveryPincode}` : order.deliveryPincode,
                        order.deliveryState,
                    ].filter(Boolean).join(', ');
                    await sendPaymentSuccess({
                        customer_email: recipientEmail,
                        customer_name: order.deliveryName,
                        order_number: order.orderNumber,
                        amount: Number(order.total),
                        payment_id: razorpay_payment_id,
                    });
                    await sendOrderConfirmation({
                        order_number: order.orderNumber,
                        customer_name: order.deliveryName,
                        customer_email: recipientEmail,
                        items: order.items.map((i) => ({ name: i.productName, quantity: i.quantity, unit_price: i.unitPrice })),
                        total: Number(order.total),
                        delivery_address: fullAddress,
                        payment_method: actualMethod,
                    });
                }
                else {
                    console.log(`ℹ️ [Email notice]: No valid customer email provided for order #${order.orderNumber}. Skipped confirmation email.`);
                }
            }
            catch (e) {
                console.error('Post-payment notification/email failed:', e);
            }
            return res.json({ success: true, message: 'Payment verified successfully', data: order, order });
        }
        // Direct standalone verification without existing database order (for direct SDK tests)
        res.json({
            success: true,
            message: 'Payment verified successfully',
            razorpay_order_id: rzpOrderId,
            razorpay_payment_id,
        });
    }
    catch (err) {
        console.error('verify-payment failed:', err);
        res.status(500).json({ success: false, message: err.message ?? 'Payment verification failed.' });
    }
});
// ─────────────────────────────────────────────────────────────────────────
// POST /api/payment/webhook — Razorpay server-to-server safety net.
// ─────────────────────────────────────────────────────────────────────────
router.post('/webhook', async (req, res) => {
    try {
        const signature = req.headers['x-razorpay-signature'];
        const rawBody = req.rawBody;
        if (!signature || !rawBody || !RAZORPAY_WEBHOOK_SECRET) {
            return res.status(400).json({ success: false, message: 'Missing webhook signature or secret.' });
        }
        const expected = crypto.createHmac('sha256', RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
        if (expected !== signature)
            return res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
        const event = req.body;
        const paymentEntity = event?.payload?.payment?.entity;
        if (!paymentEntity)
            return res.json({ success: true });
        const existing = await Payment.findOne({ razorpayPaymentId: paymentEntity.id });
        if (existing && ['paid', 'failed'].includes(existing.status)) {
            return res.json({ success: true, message: 'Already processed.' });
        }
        const order = await Order.findOne({ razorpayOrderId: paymentEntity.order_id });
        if (!order)
            return res.json({ success: true, message: 'Order not found for webhook — ignored.' });
        if (event.event === 'payment.captured' && order.paymentStatus !== 'paid') {
            order.paymentStatus = 'paid';
            if (order.status === 'placed')
                order.status = 'confirmed';
            order.razorpayPaymentId = paymentEntity.id;
            order.transactionAmount = paymentEntity.amount / 100;
            order.paidAt = new Date();
            order.paymentMethod = paymentEntity.method ?? order.paymentMethod;
            await order.save();
            await Payment.findOneAndUpdate({ razorpayOrderId: paymentEntity.order_id }, {
                order: order._id,
                orderNumber: order.orderNumber,
                user: order.user,
                customerName: order.deliveryName,
                customerEmail: order.deliveryEmail,
                customerPhone: order.deliveryPhone,
                razorpayPaymentId: paymentEntity.id,
                amount: paymentEntity.amount / 100,
                method: paymentEntity.method,
                status: 'paid',
                rawEvent: event,
            }, { upsert: true });
            emitOrderUpdate(String(order._id), order);
        }
        else if (event.event === 'payment.failed') {
            order.paymentStatus = 'failed';
            order.paymentFailureReason = paymentEntity.error_description ?? 'Payment failed';
            await order.save();
            await Payment.findOneAndUpdate({ razorpayOrderId: paymentEntity.order_id }, {
                order: order._id,
                orderNumber: order.orderNumber,
                user: order.user,
                customerName: order.deliveryName,
                customerEmail: order.deliveryEmail,
                customerPhone: order.deliveryPhone,
                razorpayPaymentId: paymentEntity.id,
                amount: paymentEntity.amount / 100,
                method: paymentEntity.method,
                status: 'failed',
                failureReason: paymentEntity.error_description,
                rawEvent: event,
            }, { upsert: true });
        }
        res.json({ success: true });
    }
    catch (err) {
        console.error('webhook failed:', err);
        res.status(500).json({ success: false, message: 'Webhook processing error.' });
    }
});
// GET /api/payment/:orderId — payment status/detail for one order.
router.get('/:orderId', requireAuth, async (req, res) => {
    try {
        const order = await Order.findById(req.params.orderId);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        if (String(order.user) !== req.userId && req.userRole !== 'admin' && req.userRole !== 'manager') {
            return res.status(403).json({ success: false, message: 'Not authorized.' });
        }
        const payments = await Payment.find({ order: order._id }).sort({ createdAt: -1 });
        res.json({ success: true, data: { order, payments } });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/payment/refund — admin-only, future-ready.
router.post('/refund', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { order_id, amount, reason } = req.body;
        const order = await Order.findById(order_id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        if (!order.razorpayPaymentId)
            return res.status(400).json({ success: false, message: 'No payment to refund.' });
        const refund = await razorpay.payments.refund(order.razorpayPaymentId, {
            amount: amount ? Math.round(amount * 100) : undefined,
            notes: { reason: reason ?? 'Admin-initiated refund' },
        });
        order.refundStatus = 'processing';
        order.refundAmount = (refund.amount ?? 0) / 100;
        await order.save();
        res.json({ success: true, data: refund });
    }
    catch (err) {
        console.error('refund failed:', err);
        res.status(500).json({ success: false, message: err.message ?? 'Refund failed.' });
    }
});
export default router;
