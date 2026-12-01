import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Truck, CheckCircle, Package, Wifi, FileText, Download, ShoppingBag, ArrowLeft, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { orderService, trackingService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { T, ORDER_STATUS_CONFIG } from '../../constants';
import { formatPrice, formatDate, formatDateTime, getStatusLabel, getStatusBadgeClass, getPaymentStatusBadgeClass, getPaymentStatusLabel, maskOrderId } from '../../utils';
import { generateInvoicePdf } from '../../utils/invoice';
import { Button, Input, Spinner } from '../../components/ui';
import type { OrderStatus } from '../../types';

const STEPS: OrderStatus[] = ['placed','confirmed','packed','shipped','out_for_delivery','delivered'];

export default function OrderTracking() {
  const { lang } = useAuth();
  const t = T[lang];
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { orderId } = useParams<{ orderId?: string }>();
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // If no orderId is provided in URL, redirect directly to My Orders
  useEffect(() => {
    if (!orderId) {
      navigate('/orders', { replace: true });
    }
  }, [orderId, navigate]);

  const byIdQuery = useQuery({
    queryKey: ['track-order-id', orderId],
    queryFn: () => trackingService.getOrder(orderId!),
    enabled: Boolean(orderId),
  });

  const { data: order, isLoading } = byIdQuery;

  const [isLive, setIsLive] = useState(false);
  useEffect(() => {
    if (!order?.id) return;
    setIsLive(true);
    const unsubscribe = trackingService.subscribeToOrder(order.id, () => {
      qc.invalidateQueries({ queryKey: ['track-order-id', order.id] });
    });
    return () => { unsubscribe(); setIsLive(false); };
  }, [order?.id, qc]);

  const handleDownloadInvoice = () => {
    if (!order) return;
    if (order.status === 'cancelled' || order.status === 'returned' || order.status === 'refunded') {
      toast.error('Tax invoice cannot be generated for cancelled orders.');
      return;
    }
    setIsGeneratingPdf(true);
    try {
      generateInvoicePdf(order);
      toast.success('✓ Tax Invoice (PDF) downloaded successfully!');
    } catch (err: any) {
      console.error('Invoice error:', err);
      toast.error(err?.message || 'Could not generate invoice bill. Please try again.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const currentStep = order ? (ORDER_STATUS_CONFIG[order.status]?.step ?? 0) : -1;

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between mb-8">
          <button
            onClick={() => navigate('/orders')}
            className="text-xs text-gray-500 hover:text-green-700 flex items-center gap-1 font-medium transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {lang === 'ta' ? 'என் ஆர்டர்களுக்குத் திரும்பு' : 'Back to My Orders'}
          </button>
          {order && order.status !== 'cancelled' && order.status !== 'returned' && order.status !== 'refunded' && (
            <button
              onClick={handleDownloadInvoice}
              disabled={isGeneratingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-green-200 text-green-800 text-xs font-semibold hover:bg-green-50 shadow-xs transition-all cursor-pointer"
            >
              {isGeneratingPdf ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-green-700" /> : <FileText className="w-3.5 h-3.5 text-green-700" />}
              <span>{isGeneratingPdf ? (lang === 'ta' ? 'உருவாக்குகிறது...' : 'Generating...') : (lang === 'ta' ? 'ரசீதை பதிவிறக்கு' : 'Download Invoice')}</span>
            </button>
          )}
        </div>

        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-xs">
            <Truck className="w-8 h-8 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
            {lang === 'ta' ? 'நேரலை ஆர்டர் நிலை' : 'Live Order Status'}
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            {lang === 'ta' ? 'உங்கள் ஆர்டருக்கான நிகழ்நேர நிலை மற்றும் அதிகாரப்பூர்வ ஜிஎஸ்டி ரசீது' : 'Real-time status updates & official tax invoice bill for your order'}
          </p>
        </div>

        {/* Result */}
        {isLoading && <div className="flex justify-center py-8"><Spinner size="lg" /></div>}

        {!isLoading && !order && (
          <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center shadow-sm">
            <Package className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <p className="font-semibold text-gray-600">{lang === 'ta' ? 'ஆர்டர் கிடைக்கவில்லை' : 'Order not found'}</p>
            <p className="text-sm text-gray-400 mt-1">{lang === 'ta' ? 'உங்கள் சுயவிவரம் → என் ஆர்டர்கள் பக்கத்தில் ஆர்டர்களை காண்க.' : 'Please view your orders from your Profile → My Orders.'}</p>
          </div>
        )}

        {order && (
          <div className="space-y-6">
            {/* Header & Status Card */}
            <div className="bg-white rounded-2xl border border-green-100 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-gray-50">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-mono text-base font-bold text-green-800">
                        {order.status === 'delivered' ? maskOrderId(order.order_number) : order.order_number}
                      </p>
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getStatusBadgeClass(order.status)}`}>
                        {getStatusLabel(order.status, lang)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{lang === 'ta' ? 'ஆர்டர் செய்தவர்' : 'Placed by'} {order.delivery_name}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {isLive && (
                      <span className="text-[10px] text-green-700 bg-green-50 border border-green-200 font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Wifi className="w-3 h-3 text-green-600 animate-pulse" /> {lang === 'ta' ? 'நேரலை' : 'Live'}
                      </span>
                    )}
                    {order.status !== 'cancelled' && order.status !== 'returned' && order.status !== 'refunded' ? (
                      <button
                        onClick={handleDownloadInvoice}
                        disabled={isGeneratingPdf}
                        className="px-3 py-1.5 rounded-xl bg-green-700 hover:bg-green-800 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-75"
                        title="Generate official Tax Invoice PDF"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isGeneratingPdf ? (lang === 'ta' ? 'உருவாக்குகிறது...' : 'Generating...') : (lang === 'ta' ? 'ரசீதை பதிவிறக்கு' : 'Download Invoice')}</span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg">
                        {lang === 'ta' ? 'ரத்து செய்யப்பட்டது · ரசீது இல்லை' : 'Cancelled · No Invoice'}
                      </span>
                    )}
                  </div>
                </div>

                {order.status === 'cancelled' && (
                  <div className="mb-4 text-xs bg-red-50 border border-red-200 rounded-xl p-3 text-red-800 flex items-start gap-2.5">
                    <span className="font-bold text-red-600 text-base leading-none">✕</span>
                    <div>
                      <p className="font-bold text-red-900">{lang === 'ta' ? 'இந்த ஆர்டர் ரத்து செய்யப்பட்டுள்ளது.' : 'This order has been cancelled.'}</p>
                      <p className="mt-0.5 text-red-700">
                        {lang === 'ta'
                          ? 'ஷிப்மென்ட் நிறுத்தப்பட்டு பொருட்கள் இருப்புக்குத் திரும்பின. ஜிஎஸ்டி ரசீது செல்லுபடியாகாது.'
                          : 'Shipment has been halted and ordered items restored to farm inventory. Tax invoice is voided and cannot be generated.'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Return Requested Banner */}
                {order.status === 'return_requested' && (
                  <div className="mb-4 text-xs bg-amber-50 border border-amber-300 rounded-xl p-4 text-amber-950 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-800 font-bold text-base flex-shrink-0">
                      ⏳
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-amber-950 text-sm">
                          {lang === 'ta' ? 'ரிட்டர்ன் கோரிக்கை சமர்ப்பிக்கப்பட்டது · அட்மின் ஒப்புதல் நிலுவையில் உள்ளது' : 'Return Requested · Pending Store Admin Approval'}
                        </p>
                        <span className="bg-amber-200 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {lang === 'ta' ? 'மதிப்பாய்வு' : 'In Review'}
                        </span>
                      </div>
                      <p className="mt-1 text-amber-900">
                        {lang === 'ta'
                          ? `உங்கள் கோரிக்கை எங்கள் கிடங்கு நிர்வாகத்திற்கு அனுப்பப்பட்டுள்ளது (காரணம்: "${order.return_reason || 'பொருள் குறைபாடு'}"). அட்மின் ஒப்புதல் அளித்ததும் டெலிவரி ஏஜென்ட் பிக்அப் செய்ய ஒதுக்கப்படுவார்.`
                          : `Your request has been submitted to store admin (Reason: "${order.return_reason || 'Product dissatisfaction'}"). Once approved, a delivery partner will be dispatched to your address for pickup.`}
                      </p>
                    </div>
                  </div>
                )}

                {/* Return Approved & Pickup Scheduled Banner */}
                {order.status === 'return_approved' && (
                  <div className="mb-4 bg-purple-50 border border-purple-200 rounded-2xl p-4 text-purple-950 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center text-lg font-bold flex-shrink-0 shadow-xs">
                          🛵
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-sm text-purple-950">
                              {lang === 'ta' ? 'ரிட்டர்ன் அங்கீகரிக்கப்பட்டது · பிக்அப் ஏஜென்ட் ஒதுக்கப்பட்டார்' : 'Return Approved · Doorstep Pickup Scheduled'}
                            </h4>
                            <span className="bg-purple-200 text-purple-900 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              {lang === 'ta' ? 'பிக்அப் தயார்' : 'Pickup Ready'}
                            </span>
                          </div>
                          <p className="text-xs text-purple-800 mt-0.5">
                            {lang === 'ta' ? 'பிக்அப் பார்ட்னர்:' : 'Pickup Partner:'}{' '}
                            <strong>{order.pickup_agent_name || order.assigned_agent_name || 'Delivery Partner'}</strong>{' '}
                            {order.pickup_agent_phone && `(📞 ${order.pickup_agent_phone})`}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Customer Return Verification OTP Card */}
                    {order.return_otp && (
                      <div className="bg-white border-2 border-purple-300 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                        <div className="flex items-center gap-2.5">
                          <span className="text-xl">🔑</span>
                          <div>
                            <span className="text-xs font-bold text-purple-950 block">
                              {lang === 'ta' ? 'ரிட்டர்ன் சரிபார்ப்பு OTP' : 'Return Pickup Verification OTP'}
                            </span>
                            <span className="text-[11px] text-gray-500">
                              {lang === 'ta' ? 'பொருளை ஏஜென்டிடம் கொடுக்கும்போது இந்த OTP-ஐ பகிரவும்.' : 'Share this OTP with our delivery partner when they collect the parcel.'}
                            </span>
                          </div>
                        </div>
                        <div className="bg-purple-50 border border-purple-300 px-3.5 py-1.5 rounded-lg text-center self-start sm:self-auto">
                          <span className="font-mono text-xl font-black text-purple-900 tracking-widest">{order.return_otp}</span>
                        </div>
                      </div>
                    )}

                    {/* Refund Information Alert */}
                    <div className="bg-purple-100/70 border border-purple-200 rounded-xl p-3 text-xs text-purple-900 flex items-start gap-2">
                      <span className="text-base">ℹ️</span>
                      <div>
                        <p className="font-bold">
                          {order.payment_method === 'cod'
                            ? (lang === 'ta' ? '💵 கேஷ் ஆன் டெலிவரி பணம் திரும்பப் பெறுதல்' : '💵 Cash on Delivery Handover')
                            : (lang === 'ta' ? '💳 ஆன்லைன் கட்டணம் திரும்பப் பெறுதல் (3-4 வேலை நாட்கள்)' : '💳 Online Payment Refund (3-4 Business Days)')}
                        </p>
                        <p className="mt-0.5 text-purple-800 text-[11px]">
                          {order.payment_method === 'cod'
                            ? (lang === 'ta'
                                ? `பொருட்களைப் பெற்றதும் எங்கள் டெலிவரி ஏஜென்ட் ₹${order.total} ரொக்கப் பணத்தை நேரடியாக உங்கள் கையில் கொடுப்பார்.`
                                : `Our delivery partner will collect the package and hand over ₹${order.total} cash directly to you at your doorstep.`)
                            : (lang === 'ta'
                                ? `பொருட்கள் பிக்அப் செய்யப்பட்டதும் ₹${order.total} உங்கள் மூல வங்கிக் கணக்கிற்கு அனுப்பப்பட்டு 3-4 வேலை நாட்களில் வந்து சேரும்.`
                                : `Upon package pickup, your refund of ₹${order.total} will be initiated and credited to your original payment source / bank account within 3-4 business days.`)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Returned Banner */}
                {order.status === 'returned' && (
                  <div className="mb-4 text-xs bg-purple-50 border border-purple-200 rounded-xl p-4 text-purple-900 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center text-purple-700 font-bold flex-shrink-0">
                      ✓
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-purple-900 text-sm">
                          {lang === 'ta' ? 'பொருள் திரும்பப் பெறப்பட்டது · ரிட்டர்ன் நிறைவு பெற்றது' : 'Return Completed · Package Picked Up'}
                        </p>
                        <span className="bg-purple-200 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {lang === 'ta' ? 'முடிக்கப்பட்டது' : 'Completed'}
                        </span>
                      </div>
                      <p className="mt-1 text-purple-800">
                        {order.payment_method === 'cod'
                          ? (lang === 'ta'
                              ? `பொருட்கள் ஏஜென்டால் பெறப்பட்டுவிட்டது. ₹${order.total} ரொக்கப் பணம் உங்கள் கையில் வழங்கப்பட்டுவிட்டது.`
                              : `Items have been collected by our delivery partner. ₹${order.total} cash refund has been handed over to you at your doorstep.`)
                          : (lang === 'ta'
                              ? `பொருட்கள் ஏஜென்டால் பெறப்பட்டுவிட்டது. ₹${order.total} பணம் உங்கள் கணக்கிற்கு திரும்ப அனுப்பும் செயல்முறை தொடங்கப்பட்டுள்ளது. 3-4 வேலை நாட்களில் உங்கள் வங்கிக் கணக்கில் வரவு வைக்கப்படும்.`
                              : `Items have been collected. Your refund of ₹${order.total} has been initiated and will be credited to your bank account / source within 3-4 business days.`)}
                      </p>
                      <div className="mt-3">
                        <button
                          onClick={() => navigate('/orders')}
                          className="px-3.5 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                        >
                          {lang === 'ta' ? 'மீண்டும் வாங்க ஆர்டர்களுக்கு செல்லவும்' : 'Buy Again from Orders'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {order.status === 'delivered' && (
                  <div className="mb-4 text-xs bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-emerald-900 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4 text-emerald-600" />
                        {lang === 'ta' ? 'ஆர்டர் டெலிவரி செய்யப்பட்டது · 7 நாட்கள் எளிதான ரிட்டர்ன் பாலிசி' : 'Order Delivered · 7-Day Easy Return Policy'}
                      </p>
                      <p className="mt-0.5 text-emerald-700 text-[11px]">
                        {lang === 'ta'
                          ? 'பொருளில் ஏதேனும் குறைபாடு இருந்தால், டெலிவரி செய்யப்பட்ட 7 நாட்களுக்குள் "என் ஆர்டர்கள்" பக்கத்தில் இருந்து திருப்பி அனுப்பலாம்.'
                          : 'If you have any issues with the items, you can easily request a return within 7 days from your My Orders page.'}
                      </p>
                    </div>
                    <button
                      onClick={() => navigate('/orders')}
                      className="px-3 py-1.5 bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 rounded-lg text-xs font-bold whitespace-nowrap transition-colors shadow-2xs cursor-pointer"
                    >
                      {lang === 'ta' ? 'ரிட்டர்ன் கோரிக்கை வைக்க' : 'Request Return'}
                    </button>
                  </div>
                )}

                {/* Customer Delivery Verification OTP Card */}
                {order.delivery_otp && !['delivered', 'cancelled', 'returned', 'refunded'].includes(order.status) && (
                  <div className="mb-4 bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-teal-500/20 p-[1.5px] rounded-2xl shadow-xs">
                    <div className="bg-amber-50/70 border border-amber-200/80 rounded-[15px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold text-xl flex-shrink-0 shadow-xs">
                          🔑
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
                              {lang === 'ta' ? 'டெலிவரி சரிபார்ப்பு OTP' : 'Delivery Verification OTP'}
                            </span>
                            <span className="text-[10px] bg-amber-200/80 text-amber-900 font-bold px-2 py-0.5 rounded-full">
                              {lang === 'ta' ? 'ரகசியமானது' : 'Confidential'}
                            </span>
                          </div>
                          <p className="text-xs text-amber-800 mt-0.5">
                            {lang === 'ta'
                              ? 'பொருட்களைப் பெறும்போது உங்கள் டெலிவரி பார்ட்னரிடம் இந்த 4 இலக்க குறியீட்டை பகிரவும்.'
                              : 'Share this 4-digit code with your delivery partner at your doorstep to receive your parcel.'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 self-start sm:self-auto bg-white border-2 border-amber-400 px-4 py-2 rounded-xl shadow-xs">
                        <span className="text-xs text-amber-800 font-bold">OTP:</span>
                        <span className="font-mono text-2xl font-black tracking-widest text-gray-900">
                          {order.delivery_otp}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Assigned Delivery Agent Badge */}
                {order.assigned_agent_name && (
                  <div className="mb-4 bg-emerald-50/80 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-emerald-200 text-emerald-900 flex items-center justify-center text-lg flex-shrink-0">
                        🛵
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                          {lang === 'ta' ? 'ஒதுக்கப்பட்ட டெலிவரி பார்ட்னர்' : 'Assigned Delivery Partner'}
                        </p>
                        <p className="text-sm font-semibold text-emerald-950">
                          {order.assigned_agent_name}
                        </p>
                      </div>
                    </div>
                    {order.assigned_agent_phone && (
                      <div className="text-right">
                        <span className="text-[10px] text-emerald-700 block font-medium">{lang === 'ta' ? 'தொடர்பு எண்' : 'Phone'}</span>
                        <span className="font-mono text-xs font-bold text-emerald-950">{order.assigned_agent_phone}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-gray-500 bg-gray-50/70 p-3.5 rounded-xl border border-gray-100">
                  <div>
                    <span className="text-gray-400 block text-[11px]">{lang === 'ta' ? 'மொத்த தொகை' : 'Total Amount'}</span>
                    <span className="font-bold text-green-800 text-sm">{formatPrice(Number(order.total))}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block text-[11px]">{lang === 'ta' ? 'ஆர்டர் தேதி' : 'Order Date'}</span>
                    <span className="font-semibold text-gray-700">{order.placed_at ? formatDate(order.placed_at) : '—'}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block text-[11px]">{lang === 'ta' ? 'கட்டணம்' : 'Payment'}</span>
                    <span className={`font-semibold inline-block mt-0.5 px-1.5 py-0.2 rounded border text-[10px] ${getPaymentStatusBadgeClass(order.payment_status)}`}>
                      {getPaymentStatusLabel(order.payment_status, lang)}
                    </span>
                    <span className="text-gray-500 capitalize block text-[10px]">{order.payment_method?.replace(/_/g,' ')}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block text-[11px]">{lang === 'ta' ? 'மதிப்பிடப்பட்ட டெலிவரி' : 'Est. Delivery'}</span>
                    <span className="font-semibold text-gray-700">{order.estimated_delivery ? formatDate(order.estimated_delivery) : (lang === 'ta' ? '3-5 வேலை நாட்கள்' : '3-5 business days')}</span>
                  </div>
                </div>
              </div>

              {/* Status timeline */}
              <div className="p-6">
                <h3 className="font-semibold text-gray-900 mb-6 text-sm">{lang === 'ta' ? 'ஷிப்மென்ட் முன்னேற்ற நிலை' : 'Shipment Progress'}</h3>
                <div className="relative">
                  <div className="absolute left-5 top-3 bottom-3 w-0.5 bg-gray-100" />
                  <div className="space-y-6">
                    {STEPS.map((step) => {
                      const cfg = ORDER_STATUS_CONFIG[step];
                      const done = !['cancelled','returned','refunded'].includes(order.status) && currentStep >= (cfg?.step ?? 0);
                      const isCurrent = order.status === step;
                      const historyEntry = order.status_history?.find((h) => h.status === step);
                      return (
                        <div key={step} className="flex gap-5 relative">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 z-10 border-2 transition-all ${
                            done ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-gray-200 text-gray-300'
                          }`}>
                            <CheckCircle className="w-4 h-4" />
                          </div>
                          <div className="pt-2">
                            <p className={`font-semibold text-sm ${done ? 'text-gray-800' : 'text-gray-400'}`}>{getStatusLabel(step as any, lang)}</p>
                            {isCurrent && order.status !== 'delivered' && (
                              <p className="text-xs text-green-600 mt-0.5 font-medium">{lang === 'ta' ? '● தற்போதைய நிலை' : '● Current Status'}</p>
                            )}
                            {step === 'delivered' && done && (
                              <p className="text-xs text-green-600 mt-0.5 font-medium">{lang === 'ta' ? 'ஆர்டர் வெற்றிகரமாக டெலிவரி செய்யப்பட்டது! 🎉' : 'Order delivered successfully! 🎉'}</p>
                            )}
                            {step === 'placed' && (
                              <p className="text-xs text-gray-400 mt-0.5">{order.placed_at ? formatDate(order.placed_at) : ''}</p>
                            )}
                            {historyEntry && step !== 'placed' && (
                              <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(historyEntry.created_at)}</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {['cancelled','returned','refunded'].includes(order.status) && (
                      <div className="flex gap-5 relative">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 z-10 border-2 bg-red-50 border-red-200 text-red-500">✕</div>
                        <div className="pt-2"><p className="font-semibold text-sm text-red-600">{getStatusLabel(order.status, lang)}</p></div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Delivery address */}
              <div className="px-6 pb-6">
                <div className="bg-gray-50 rounded-xl p-4 text-xs text-gray-500">
                  <p className="font-semibold text-gray-700 mb-1">{lang === 'ta' ? 'டெலிவரி முகவரி' : 'Delivery Address'}</p>
                  <p>{order.delivery_address}, {order.delivery_village}</p>
                  <p>{order.delivery_district}, {order.delivery_state} – {order.delivery_pincode}</p>
                  <p className="mt-1 text-gray-400">{lang === 'ta' ? 'தொலைபேசி:' : 'Phone:'} {order.delivery_phone}</p>
                </div>
              </div>
            </div>

            {/* Order Items & Invoice Details Card */}
            <div className="bg-white rounded-2xl border border-green-100 shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900 text-sm flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-green-700" />
                  {lang === 'ta' ? 'ஆர்டர் செய்யப்பட்ட பொருட்கள் & பில் சுருக்கம்' : 'Ordered Items & Bill Summary'}
                </h3>
                <button
                  onClick={handleDownloadInvoice}
                  disabled={isGeneratingPdf}
                  className="text-xs text-green-700 hover:text-green-900 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {lang === 'ta' ? 'ரசீதை பதிவிறக்கு (PDF)' : 'Regenerate Bill (PDF)'}
                </button>
              </div>

              {/* Items List */}
              {order.items && order.items.length > 0 ? (
                <div className="divide-y divide-gray-100 mb-5">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="py-3 flex items-center justify-between text-sm">
                      <div className="flex items-center gap-3">
                        {item.product_image ? (
                          <img
                            src={item.product_image}
                            alt={item.product_name}
                            className="w-12 h-12 object-cover rounded-xl border border-gray-100 bg-gray-50"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-green-50 flex items-center justify-center text-green-700 font-bold text-xs border border-green-100">
                            🌿
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-gray-800 text-xs sm:text-sm">{item.product_name}</p>
                          <p className="text-[11px] text-gray-400">
                            {item.pack_size ? `${item.pack_size} · ` : ''}{lang === 'ta' ? 'அளவு' : 'Qty'}: {item.quantity} × {formatPrice(Number(item.unit_price))}
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-gray-800 text-xs sm:text-sm">
                        {formatPrice(Number(item.total_price))}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 mb-4">{lang === 'ta' ? 'பொருட்களின் விவரங்கள் இல்லை.' : 'No item details available.'}</p>
              )}

              {/* Pricing Breakdown */}
              <div className="bg-gray-50/80 rounded-xl p-4 space-y-2 text-xs border border-gray-100">
                <div className="flex justify-between text-gray-600">
                  <span>{lang === 'ta' ? 'துணை மொத்தம்' : 'Subtotal'}</span>
                  <span className="font-medium">{formatPrice(Number(order.subtotal))}</span>
                </div>
                {Number(order.discount) > 0 && (
                  <div className="flex justify-between text-green-700 font-medium">
                    <span>{lang === 'ta' ? 'தள்ளுபடி / சேமிப்பு' : 'Discount / Savings'}</span>
                    <span>-{formatPrice(Number(order.discount))}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-600">
                  <span>{lang === 'ta' ? 'டெலிவரி கட்டணம்' : 'Delivery Charges'}</span>
                  <span className={Number(order.delivery_charge) === 0 ? 'text-green-600 font-semibold' : 'font-medium'}>
                    {Number(order.delivery_charge) === 0 ? (lang === 'ta' ? 'இலவசம்' : 'FREE') : formatPrice(Number(order.delivery_charge))}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold text-gray-900 border-t border-gray-200 pt-2">
                  <span>{lang === 'ta' ? 'மொத்த தொகை' : 'Total Amount'}</span>
                  <span className="text-green-800">{formatPrice(Number(order.total))}</span>
                </div>
              </div>

              {/* Invoice Action Banner */}
              <div className="mt-5 p-4 bg-green-50/70 border border-green-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-green-900">Official Tax Invoice</p>
                  <p className="text-[11px] text-green-700">
                    Download or regenerate your GST-compliant computer-generated invoice bill anytime.
                  </p>
                </div>
                <button
                  onClick={handleDownloadInvoice}
                  disabled={isGeneratingPdf}
                  className="px-4 py-2 bg-green-700 hover:bg-green-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 flex-shrink-0 cursor-pointer disabled:opacity-75"
                >
                  <Download className="w-3.5 h-3.5" />
                  {isGeneratingPdf ? 'Regenerating Bill...' : 'Download Invoice (PDF)'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
