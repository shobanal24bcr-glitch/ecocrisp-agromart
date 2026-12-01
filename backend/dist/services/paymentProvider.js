import crypto from 'crypto';
import { razorpay, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET } from '../config/razorpay.js';
import { BankTransaction } from '../models/BankTransaction.js';
// In-memory registry for automated scenario testing and test runs
class ProviderSimulatorRegistry {
    constructor() {
        this.transactions = new Map();
    }
    registerTransaction(tx) {
        this.transactions.set(tx.utr, tx);
    }
    getTransactionByUtr(utr) {
        return this.transactions.get(utr);
    }
    clear() {
        this.transactions.clear();
    }
}
export const simulatorRegistry = new ProviderSimulatorRegistry();
export class PaymentProviderService {
    /**
     * Checks if genuine Razorpay credentials are configured (not dummy / placeholder)
     */
    isRazorpayConfigured() {
        const key = RAZORPAY_KEY_ID || '';
        const secret = RAZORPAY_KEY_SECRET || '';
        if (!key || !secret)
            return false;
        if (key.includes('placeholder') || key.includes('xxxxxxxxxxxxxx'))
            return false;
        if (secret.includes('placeholder') || secret.includes('your-razorpay-key-secret'))
            return false;
        return true;
    }
    /**
     * Generates an order-linked dynamic QR code and payment session
     */
    async createDynamicQr(order) {
        const merchantUpiId = process.env.MERCHANT_UPI_ID || 'santoshkongu2006@okicici';
        const merchantName = process.env.MERCHANT_PAYEE_NAME || 'VELAN TRADERS';
        const paymentSessionId = `sess_${order._id}_${Date.now()}`;
        const amount = Number(order.total);
        const orderNumber = order.orderNumber;
        // Check if simulator mode is explicitly requested (e.g. for testing)
        if (process.env.UPI_PROVIDER === 'simulator' || process.env.NODE_ENV === 'test') {
            const upiString = `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(merchantName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Order ${orderNumber}`)}`;
            return {
                provider: 'simulator',
                qrCodeId: `sim_qr_${order._id}`,
                paymentSessionId,
                qrString: upiString,
                merchantUpiId,
                merchantName,
                amount,
                orderNumber,
                isProviderLive: true,
            };
        }
        // If Razorpay credentials are valid and live, create a dynamic Razorpay QR Code
        if (this.isRazorpayConfigured()) {
            try {
                const qrResponse = await razorpay.qrCode.create({
                    type: 'upi_qr',
                    name: `Order ${orderNumber}`,
                    usage: 'single_use',
                    fixed_amount: true,
                    payment_amount: Math.round(amount * 100),
                    description: `EcoCrisp AgroMart Order #${orderNumber}`,
                    notes: {
                        order_id: String(order._id),
                        order_number: orderNumber,
                        session_id: paymentSessionId,
                    },
                });
                return {
                    provider: 'razorpay',
                    qrCodeId: qrResponse.id,
                    paymentSessionId,
                    qrString: qrResponse.image_content,
                    qrImageUrl: qrResponse.image_url,
                    merchantUpiId: qrResponse.vpa || merchantUpiId,
                    merchantName,
                    amount,
                    orderNumber,
                    isProviderLive: true,
                };
            }
            catch (err) {
                console.error('Razorpay QR creation failed:', err?.error || err?.message || err);
            }
        }
        // Standard NPCI UPI URI with unique order reference
        const upiString = `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(merchantName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Order ${orderNumber}`)}`;
        return {
            provider: 'upi_standard',
            qrCodeId: paymentSessionId,
            paymentSessionId,
            qrString: upiString,
            merchantUpiId,
            merchantName,
            amount,
            orderNumber,
            isProviderLive: this.isRazorpayConfigured(),
        };
    }
    /**
     * Verifies UTR with the payment provider
     */
    async verifyUtr(order, cleanUtr) {
        const configuredMerchantVpa = process.env.MERCHANT_UPI_ID || 'santoshkongu2006@okicici';
        // 1. Check Simulator Mode (Used for automated scenario tests)
        if (process.env.UPI_PROVIDER === 'simulator' || process.env.NODE_ENV === 'test') {
            const simulatedTx = simulatorRegistry.getTransactionByUtr(cleanUtr);
            if (!simulatedTx) {
                return {
                    success: false,
                    status: 'FAILED',
                    message: 'Invalid UTR. Please enter the correct transaction reference number.',
                };
            }
            // Check if transaction belongs to this specific order's QR code
            if (simulatedTx.qrCodeId !== order.qrCodeId && simulatedTx.orderNumber !== order.orderNumber) {
                return {
                    success: false,
                    status: 'FAILED',
                    message: 'This transaction reference has already been used or does not belong to this order.',
                };
            }
            // Check transaction status
            if (simulatedTx.status === 'PENDING') {
                return {
                    success: false,
                    status: 'PENDING',
                    message: 'Payment is not yet confirmed. Please wait or check again.',
                };
            }
            if (simulatedTx.status === 'FAILED') {
                return {
                    success: false,
                    status: 'FAILED',
                    message: 'Payment transaction failed with provider. Order not confirmed.',
                };
            }
            // Check exact amount
            if (Math.abs(simulatedTx.amount - order.total) > 0.01) {
                return {
                    success: false,
                    status: 'FAILED',
                    message: `Payment amount mismatch. Expected ₹${order.total}, received ₹${simulatedTx.amount}.`,
                };
            }
            // Check payee
            if (simulatedTx.merchantUpiId !== configuredMerchantVpa) {
                return {
                    success: false,
                    status: 'FAILED',
                    message: 'Payment was made to an unauthorized payee / merchant account.',
                };
            }
            return {
                success: true,
                status: 'SUCCESS',
                message: 'Payment Successful',
                transactionId: `tx_sim_${cleanUtr}`,
                utr: cleanUtr,
                amountReceived: simulatedTx.amount,
                rawResponse: simulatedTx,
            };
        }
        // 2. Real Razorpay Dynamic QR Payment Verification
        if (this.isRazorpayConfigured()) {
            try {
                if (!order.qrCodeId || !order.qrCodeId.startsWith('qr_')) {
                    // If the order was created without a Razorpay dynamic QR ID
                    return {
                        success: false,
                        status: 'UNAVAILABLE',
                        message: 'Unable to verify payment right now. Please try again.',
                    };
                }
                // Fetch all payments for this specific Razorpay QR code
                const paymentsResponse = await razorpay.qrCode.fetchAllPayments(order.qrCodeId);
                const payments = paymentsResponse?.items || [];
                if (payments.length === 0) {
                    return {
                        success: false,
                        status: 'PENDING',
                        message: 'Payment is not yet confirmed. Please wait or check again.',
                    };
                }
                // Search for payment with matching 12-digit UTR/RRN
                const matchedPayment = payments.find((p) => {
                    const rrn = p?.acquirer_data?.rrn || p?.acquirer_data?.upi_transaction_id;
                    return String(rrn) === cleanUtr;
                });
                if (!matchedPayment) {
                    return {
                        success: false,
                        status: 'FAILED',
                        message: 'Invalid UTR. Please enter the correct UTR from your UPI payment.',
                    };
                }
                // Verify status
                if (matchedPayment.status !== 'captured' && matchedPayment.status !== 'authorized') {
                    return {
                        success: false,
                        status: 'PENDING',
                        message: 'Payment is not yet confirmed. Please wait or check again.',
                    };
                }
                // Verify exact amount
                const amountReceived = matchedPayment.amount / 100;
                if (Math.abs(amountReceived - order.total) > 0.01) {
                    return {
                        success: false,
                        status: 'FAILED',
                        message: `Payment amount mismatch. Order requires ₹${order.total}, but provider received ₹${amountReceived}.`,
                    };
                }
                return {
                    success: true,
                    status: 'SUCCESS',
                    message: 'Payment Successful',
                    transactionId: matchedPayment.id,
                    utr: cleanUtr,
                    amountReceived,
                    rawResponse: matchedPayment,
                };
            }
            catch (err) {
                console.error('Razorpay payment fetch error:', err?.error || err?.message || err);
                return {
                    success: false,
                    status: 'UNAVAILABLE',
                    message: 'Unable to verify payment right now. Please try again.',
                };
            }
        }
        // 3. Bank Transaction Ledger Verification (Direct Merchant UPI Mode)
        // Queries the real bank transactions recorded from bank credit SMS / gateway notifications
        const bankTx = await BankTransaction.findOne({ utr: cleanUtr });
        if (bankTx) {
            // Check if already used for another order
            if (bankTx.usedForOrder && String(bankTx.usedForOrder) !== String(order._id)) {
                return {
                    success: false,
                    status: 'FAILED',
                    message: 'This UTR has already been used.',
                };
            }
            // Check if transaction belongs to this specific order
            if (bankTx.orderNumber && bankTx.orderNumber !== order.orderNumber) {
                return {
                    success: false,
                    status: 'FAILED',
                    message: 'This transaction reference has already been used or does not belong to this order.',
                };
            }
            // Check status
            if (bankTx.status !== 'SUCCESS') {
                return {
                    success: false,
                    status: 'PENDING',
                    message: 'Payment is not yet confirmed. Please wait or check again.',
                };
            }
            // Check exact amount
            if (Math.abs(bankTx.amount - order.total) > 0.01) {
                return {
                    success: false,
                    status: 'FAILED',
                    message: `Payment amount mismatch. Expected ₹${order.total}, received ₹${bankTx.amount}.`,
                };
            }
            // Check payee
            if (bankTx.merchantUpiId !== configuredMerchantVpa) {
                return {
                    success: false,
                    status: 'FAILED',
                    message: 'Payment was made to an unauthorized payee / merchant account.',
                };
            }
            // Mark transaction as used for this order
            bankTx.usedForOrder = order._id;
            await bankTx.save();
            return {
                success: true,
                status: 'SUCCESS',
                message: 'Payment Successful',
                transactionId: `bank_${cleanUtr}`,
                utr: cleanUtr,
                amountReceived: bankTx.amount,
                rawResponse: bankTx.toObject(),
            };
        }
        // UTR not found in verified bank records → Strictly REJECT!
        return {
            success: false,
            status: 'FAILED',
            message: 'Invalid UTR. Please enter the correct UTR from your UPI payment.',
        };
    }
    /**
     * Verifies Razorpay Webhook Signature
     */
    verifyWebhookSignature(rawBody, signature) {
        if (!signature || !rawBody || !RAZORPAY_WEBHOOK_SECRET)
            return false;
        const expected = crypto.createHmac('sha256', RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
        return expected === signature;
    }
}
export const paymentProvider = new PaymentProviderService();
export default paymentProvider;
