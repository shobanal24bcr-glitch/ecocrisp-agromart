import { Router } from 'express';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { Notification } from '../models/Misc';
import { User } from '../models/User';
import { getSettings } from '../models/Settings';
import { requireAuth, requireAdmin, optionalAuth } from '../middleware/auth';
import { sendOrderConfirmation, sendOrderStatusUpdate } from '../services/emailService';
import { emitOrderUpdate, emitAdminLowStock, emitAdminUpdate, emitAdminNewOrder, emitAdminOrderUpdate } from '../sockets/io';
import { getProductSalesReport, getProductSalesComparison, getAnnualMonthlyProductTrends, } from '../services/productSalesReportService';
const router = Router();
export async function resolveOrderUser(userId, email, name, phone) {
    if (userId)
        return userId;
    const cleanEmail = email?.trim().toLowerCase();
    if (cleanEmail) {
        const existingUser = await User.findOne({ email: cleanEmail });
        if (existingUser)
            return String(existingUser._id);
    }
    if (phone) {
        const cleanPhone = phone.trim();
        const existingUser = await User.findOne({ phone: cleanPhone });
        if (existingUser)
            return String(existingUser._id);
    }
    // Create a customer user so orders always belong to a valid user in DB
    const customerUser = await User.create({
        name: name?.trim() || 'Customer',
        email: cleanEmail || `customer_${Date.now()}@ecocrisp.local`,
        phone: phone?.trim() || '',
        passwordHash: 'guest_customer_user',
        role: 'customer',
        language: 'en',
        notifyEmail: true,
        notifySms: true,
    });
    return String(customerUser._id);
}
const STATUS_LABELS = {
    placed: 'Placed', confirmed: 'Confirmed', packed: 'Packed',
    shipped: 'Shipped', out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned', refunded: 'Refunded',
};
// GET /api/orders — the logged-in customer's own orders
router.get('/', requireAuth, async (req, res) => {
    const orders = await Order.find({ user: req.userId }).sort({ createdAt: -1 });
    res.json({ success: true, data: orders });
});
// GET /api/orders/admin/all — admin order management list
router.get('/admin/all', requireAuth, requireAdmin, async (_req, res) => {
    const orders = await Order.find().populate('user', 'name email').sort({ createdAt: -1 });
    res.json({ success: true, data: orders });
});
// GET /api/orders/delivery-agents — get all active delivery agents for assignment
router.get('/delivery-agents', requireAuth, requireAdmin, async (_req, res) => {
    try {
        const agents = await User.find({ role: 'delivery_agent', isDeleted: { $ne: true } })
            .select('_id name phone email')
            .sort({ name: 1 });
        res.json({ success: true, data: agents });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// PATCH /api/orders/:id/assign-agent — admin assigns a delivery agent to an order
router.patch('/:id/assign-agent', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { agentId } = req.body;
        const order = await Order.findById(req.params.id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        const agent = await User.findOne({ _id: agentId, role: 'delivery_agent' });
        if (!agent)
            return res.status(404).json({ success: false, message: 'Delivery agent not found.' });
        order.assignedAgent = agent._id;
        order.assignedAgentName = agent.name;
        order.assignedAgentPhone = agent.phone;
        // Advance to shipped if order was placed or confirmed or packed
        if (['placed', 'confirmed', 'packed'].includes(order.status)) {
            order.status = 'shipped';
        }
        order.statusHistory.push({
            status: order.status,
            note: `Assigned to delivery agent ${agent.name} (${agent.phone}).`,
            updatedBy: req.userId,
            createdAt: new Date(),
        });
        await order.save();
        emitOrderUpdate(String(order._id), order);
        emitAdminUpdate('orders', 'update', order);
        emitAdminUpdate('delivery_agents', 'update');
        res.json({ success: true, message: `Order assigned to ${agent.name}`, data: order });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/orders/admin/product-sales-report — monthly product sales report with unique buyers and stock
router.get('/admin/product-sales-report', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { month, year } = req.query;
        const report = await getProductSalesReport(month, year);
        res.json({ success: true, data: report });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to generate product sales report.' });
    }
});
// GET /api/orders/admin/product-sales-comparison — compare two months side-by-side
router.get('/admin/product-sales-comparison', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { m1, y1, m2, y2 } = req.query;
        const now = new Date();
        const month1 = m1 ? parseInt(m1, 10) : now.getMonth() + 1;
        const year1 = y1 ? parseInt(y1, 10) : now.getFullYear();
        const month2 = m2 ? parseInt(m2, 10) : (month1 === 1 ? 12 : month1 - 1);
        const year2 = y2 ? parseInt(y2, 10) : (month1 === 1 ? year1 - 1 : year1);
        const comparison = await getProductSalesComparison(month1, year1, month2, year2);
        res.json({ success: true, data: comparison });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to compare product sales.' });
    }
});
// GET /api/orders/admin/product-sales-trends — 12-month annual product sales trend
router.get('/admin/product-sales-trends', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { year, productId } = req.query;
        const trends = await getAnnualMonthlyProductTrends(year ? parseInt(year, 10) : undefined, productId);
        res.json({ success: true, data: trends });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message || 'Failed to load product sales trends.' });
    }
});
// GET /api/orders/:id — single order (direct lookup by ID for customer or admin)
router.get('/:id', optionalAuth, async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order)
        return res.status(404).json({ success: false, message: 'Order not found.' });
    res.json({ success: true, data: order });
});
// GET /api/orders/track/:orderNumber — public order-number tracking lookup
router.get('/track/:orderNumber', optionalAuth, async (req, res) => {
    const order = await Order.findOne({ orderNumber: req.params.orderNumber });
    if (!order)
        return res.status(404).json({ success: false, message: 'Order not found.' });
    res.json({ success: true, data: order });
});
// POST /api/orders — Cash on Delivery order creation
// (online payments go through /api/payment/create-order + /verify instead)
router.post('/', optionalAuth, async (req, res) => {
    try {
        const { items, delivery_name, deliveryName, delivery_phone, deliveryPhone, delivery_email, deliveryEmail, delivery_address, deliveryAddress, delivery_village, deliveryVillage, delivery_district, deliveryDistrict, delivery_state, deliveryState, delivery_pincode, deliveryPincode, subtotal, discount, delivery_charge, deliveryCharge, total, promo_code, promoCode, payment_method, paymentMethod, payment_status, paymentStatus, status, notes, } = req.body;
        if (!items?.length)
            return res.status(400).json({ success: false, message: 'Cart is empty.' });
        if (!total || total <= 0)
            return res.status(400).json({ success: false, message: 'Invalid order total.' });
        const chosenPaymentMethod = paymentMethod || payment_method || 'cod';
        // Verify Cash on Delivery setting
        if (chosenPaymentMethod === 'cod') {
            const settings = await getSettings();
            if (settings.cod_enabled === false) {
                return res.status(400).json({
                    success: false,
                    message: 'Cash on Delivery (COD) is currently disabled by store administration. Please choose an online payment method.',
                });
            }
        }
        const finalName = deliveryName || delivery_name || 'Customer';
        const finalEmail = deliveryEmail || delivery_email;
        const finalPhone = deliveryPhone || delivery_phone;
        const orderUserId = await resolveOrderUser(req.userId, finalEmail, finalName, finalPhone);
        const order = new Order({
            user: orderUserId,
            status: status || 'placed',
            paymentStatus: paymentStatus || 'pending',
            paymentMethod: chosenPaymentMethod,
            deliveryName: deliveryName || delivery_name,
            deliveryPhone: deliveryPhone || delivery_phone,
            deliveryEmail: finalEmail,
            deliveryAddress: deliveryAddress || delivery_address,
            deliveryVillage: deliveryVillage || delivery_village,
            deliveryDistrict: deliveryDistrict || delivery_district,
            deliveryState: deliveryState || delivery_state,
            deliveryPincode: deliveryPincode || delivery_pincode,
            subtotal: Number(subtotal || 0),
            discount: Number(discount || 0),
            deliveryCharge: Number(deliveryCharge ?? delivery_charge ?? 0),
            total: Number(total),
            promoCode: promoCode ?? promo_code ?? undefined,
            notes,
            items: items.map((i) => ({
                product: i.product || i.product_id,
                productName: i.productName || i.product_name,
                productImage: i.productImage || i.product_image,
                packSize: i.packSize || i.pack_size,
                quantity: Number(i.quantity),
                unitPrice: Number(i.unitPrice ?? i.unit_price ?? 0),
                totalPrice: Number(i.totalPrice ?? i.total_price ?? 0),
            })),
        });
        order.statusHistory.push({ status: 'placed', note: 'Order placed (Cash on Delivery).', createdAt: new Date() });
        await order.save();
        // COD orders are confirmed on placement — reduce stock immediately and check low stock threshold (< 10)
        for (const i of order.items) {
            if (i.product) {
                const updatedProduct = await Product.findByIdAndUpdate(i.product, { $inc: { stock: -Math.abs(i.quantity) } }, { new: true });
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
        emitAdminNewOrder({
            id: String(order._id),
            orderNumber: order.orderNumber,
            deliveryName: order.deliveryName,
            total: order.total,
            itemsCount: order.items.length,
        });
        emitAdminUpdate('orders', 'create', order);
        emitAdminUpdate('inventory', 'update');
        await Notification.create({
            user: req.userId, type: 'order_update', title: 'Order Placed',
            message: `Your order ${order.orderNumber} has been placed successfully.`,
            link: `/track/${order._id}`,
        });
        try {
            let recipientEmail = (order.deliveryEmail || '').trim();
            if (!recipientEmail && (req.userId || order.user)) {
                const userObj = await User.findById(req.userId || order.user);
                recipientEmail = userObj?.email?.trim();
            }
            if (recipientEmail && recipientEmail.includes('@') && !recipientEmail.endsWith('@ecocrisp.local')) {
                console.log(`📧 [ORDER CONFIRMED] Sending instant confirmation email for #${order.orderNumber} to: "${recipientEmail}"`);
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
                    total: order.total,
                    delivery_address: fullAddress,
                    payment_method: order.paymentMethod,
                });
            }
            else {
                console.log(`ℹ️ [Email notice]: No valid customer email provided for order #${order.orderNumber}. Skipped confirmation email.`);
            }
        }
        catch (e) {
            console.error('Order confirmation email sending failed:', e);
        }
        res.json({ success: true, data: order });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// PATCH /api/orders/:id/status — admin-only status update.
// Triggers history entry, notification, email, AND a live socket.io push
// to anyone currently on that order's tracking page (replaces the
// Supabase Realtime subscription the Postgres version used).
router.patch('/:id/status', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { status, note } = req.body;
        const order = await Order.findById(req.params.id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        // Validate forward progression in delivery pipeline
        const FORWARD_STEPS = ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'];
        const currentIdx = FORWARD_STEPS.indexOf(order.status);
        const newIdx = FORWARD_STEPS.indexOf(status);
        if (currentIdx !== -1 && newIdx !== -1 && newIdx < currentIdx) {
            return res.status(400).json({
                success: false,
                message: `Cannot move status backwards from "${STATUS_LABELS[order.status] || order.status}" to "${STATUS_LABELS[status] || status}". Previous states are locked.`,
            });
        }
        if (status === 'cancelled' && ['shipped', 'out_for_delivery', 'delivered'].includes(order.status)) {
            return res.status(400).json({
                success: false,
                message: 'Cannot cancel an order that has already been shipped or delivered.',
            });
        }
        if (order.status === 'cancelled' && status !== 'cancelled' && status !== 'refunded') {
            return res.status(400).json({
                success: false,
                message: 'Order is cancelled. It cannot be moved back to the delivery pipeline.',
            });
        }
        if (order.status === 'returned' && status !== 'returned' && status !== 'refunded') {
            return res.status(400).json({
                success: false,
                message: 'Order is returned. Only "refunded" status can follow.',
            });
        }
        if (order.status === 'refunded' && status !== 'refunded') {
            return res.status(400).json({
                success: false,
                message: 'Order is already refunded. Status cannot be modified.',
            });
        }
        order.status = status;
        if (status === 'delivered' && !order.deliveredAt) {
            order.deliveredAt = new Date();
        }
        order.statusHistory.push({ status, note, updatedBy: req.userId, createdAt: new Date() });
        await order.save();
        const statusLabel = STATUS_LABELS[status] ?? status;
        await Notification.create({
            user: order.user, type: 'order_update', title: `Order ${statusLabel}`,
            message: `Your order ${order.orderNumber} has been updated: ${statusLabel}.`,
            link: `/orders`,
        });
        try {
            await sendOrderStatusUpdate({
                customer_email: order.deliveryEmail, customer_name: order.deliveryName,
                order_number: order.orderNumber, status, status_label: statusLabel,
            });
        }
        catch (e) {
            console.error('Status email failed:', e);
        }
        // Live push — the customer's orders page updates instantly.
        emitOrderUpdate(String(order._id), order);
        emitAdminOrderUpdate({
            id: String(order._id),
            orderNumber: order.orderNumber,
            status: order.status,
            customerName: order.deliveryName,
        });
        emitAdminUpdate('orders', 'update', order);
        res.json({ success: true, data: order });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// PATCH /api/orders/:id/cancel — customer or admin can cancel an order if it hasn't shipped
router.patch('/:id/cancel', requireAuth, async (req, res) => {
    try {
        const order = await Order.findById(req.params.id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        if (String(order.user) !== req.userId && req.userRole !== 'admin') {
            return res.status(403).json({ success: false, message: 'Not authorized.' });
        }
        if (['shipped', 'out_for_delivery', 'delivered'].includes(order.status)) {
            return res.status(400).json({ success: false, message: 'Cannot cancel an order that has already been shipped or delivered.' });
        }
        if (order.status === 'cancelled') {
            return res.status(400).json({ success: false, message: 'Order is already cancelled.' });
        }
        order.status = 'cancelled';
        order.statusHistory.push({
            status: 'cancelled',
            note: req.body?.reason || 'Cancelled by customer',
            updatedBy: req.userId,
            createdAt: new Date(),
        });
        await order.save();
        // Restock the items back to inventory
        for (const i of order.items) {
            if (i.product) {
                await Product.findByIdAndUpdate(i.product, { $inc: { stock: Math.abs(i.quantity) } });
            }
        }
        await Notification.create({
            user: order.user,
            type: 'order_update',
            title: 'Order Cancelled',
            message: `Your order ${order.orderNumber} has been cancelled successfully.`,
            link: `/orders`,
        });
        emitOrderUpdate(String(order._id), order);
        emitAdminOrderUpdate({
            id: String(order._id),
            orderNumber: order.orderNumber,
            status: order.status,
            customerName: order.deliveryName,
        });
        emitAdminUpdate('orders', 'update', order);
        emitAdminUpdate('inventory', 'update');
        res.json({ success: true, data: order });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// PATCH /api/orders/:id/return — Step 1: customer requests a return within 7 days of delivery
router.patch('/:id/return', requireAuth, async (req, res) => {
    try {
        const order = await Order.findById(req.params.id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        if (String(order.user) !== req.userId && req.userRole !== 'admin' && req.userRole !== 'manager') {
            return res.status(403).json({ success: false, message: 'Not authorized to return this order.' });
        }
        if (order.status !== 'delivered') {
            return res.status(400).json({ success: false, message: 'Only delivered orders can be returned.' });
        }
        // Determine actual delivery date
        const deliveredEntry = order.statusHistory.find((s) => s.status === 'delivered');
        const deliveredDate = order.deliveredAt || deliveredEntry?.createdAt || order.updatedAt || order.createdAt;
        const diffMs = Date.now() - new Date(deliveredDate).getTime();
        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
        if (diffMs > sevenDaysMs) {
            return res.status(400).json({
                success: false,
                message: 'The 7-day return window has expired. Returns are only allowed within 7 days of verified delivery.',
            });
        }
        const returnReason = req.body?.reason || 'Customer requested return within 7-day delivery window.';
        order.status = 'return_requested';
        order.returnStatus = 'requested';
        order.returnReason = returnReason;
        order.returnRequestedAt = new Date();
        order.refundStatus = 'requested';
        order.statusHistory.push({
            status: 'return_requested',
            note: `Return Requested: ${returnReason}`,
            updatedBy: req.userId,
            createdAt: new Date(),
        });
        await order.save();
        // Notify customer
        await Notification.create({
            user: order.user,
            type: 'order_update',
            title: 'Return Request Received',
            message: `Your return request for order ${order.orderNumber} has been received and is pending store admin approval.`,
            link: `/orders`,
        });
        // Notify all admins/managers
        const admins = await User.find({ role: { $in: ['admin', 'manager'] } });
        for (const adm of admins) {
            await Notification.create({
                user: adm._id,
                type: 'order_update',
                title: 'New Return Request',
                message: `Order #${order.orderNumber} by ${order.deliveryName}: Return requested ("${returnReason}"). Action required.`,
                link: `/admin/orders`,
            });
        }
        emitOrderUpdate(String(order._id), order);
        emitAdminOrderUpdate({
            id: String(order._id),
            orderNumber: order.orderNumber,
            status: 'return_requested',
            customerName: order.deliveryName,
        });
        emitAdminUpdate('orders', 'update', order);
        res.json({
            success: true,
            message: 'Return request submitted successfully. It is now awaiting admin approval.',
            data: order,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// PATCH /api/orders/:id/approve-return — Step 2: admin approves return and assigns pickup agent
router.patch('/:id/approve-return', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { agentId } = req.body;
        if (!agentId)
            return res.status(400).json({ success: false, message: 'Pickup agent ID is required.' });
        const order = await Order.findById(req.params.id);
        if (!order)
            return res.status(404).json({ success: false, message: 'Order not found.' });
        if (order.status !== 'return_requested') {
            return res.status(400).json({ success: false, message: 'Order must be in "return_requested" status to approve return.' });
        }
        const agent = await User.findById(agentId);
        if (!agent)
            return res.status(404).json({ success: false, message: 'Delivery agent not found.' });
        const returnOtp = Math.floor(1000 + Math.random() * 9000).toString();
        order.status = 'return_approved';
        order.returnStatus = 'pickup_assigned';
        order.returnOtp = returnOtp;
        order.pickupAgent = agent._id;
        order.pickupAgentName = agent.name;
        order.pickupAgentPhone = agent.phone;
        order.returnApprovedAt = new Date();
        order.statusHistory.push({
            status: 'return_approved',
            note: `Return approved by Admin. Assigned for doorstep pickup to ${agent.name} (${agent.phone}).`,
            updatedBy: req.userId,
            createdAt: new Date(),
        });
        await order.save();
        // Notify customer with Return OTP
        await Notification.create({
            user: order.user,
            type: 'order_update',
            title: 'Return Approved & Pickup Scheduled',
            message: `Your return for order #${order.orderNumber} is approved! Delivery Partner ${agent.name} (${agent.phone}) will collect your package. Share Return OTP: ${returnOtp} at pickup.`,
            link: `/orders`,
        });
        emitOrderUpdate(String(order._id), order);
        emitAdminOrderUpdate({
            id: String(order._id),
            orderNumber: order.orderNumber,
            status: 'return_approved',
            customerName: order.deliveryName,
        });
        emitAdminUpdate('orders', 'update', order);
        res.json({
            success: true,
            message: `Return approved! Assigned to ${agent.name} for pickup. Customer notified with OTP ${returnOtp}.`,
            data: order,
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
export default router;
