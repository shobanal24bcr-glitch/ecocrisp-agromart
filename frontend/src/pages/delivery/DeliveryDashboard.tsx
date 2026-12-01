import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Truck, LogOut, CheckCircle2, Package, Clock, ShieldCheck,
  User, Mail, Phone, MapPin, KeyRound, Loader2, RefreshCw, ShoppingBag, AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import { deliveryService, DeliveryOrder } from '../../services';
import { formatPrice } from '../../utils';
import { useAuth } from '../../context/AuthContext';

export default function DeliveryDashboard() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [agent, setAgent] = useState(() => deliveryService.getStoredAgent());
  const [activeTab, setActiveTab] = useState<'pending' | 'returns' | 'delivered'>('pending');
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  // Authentication Guard
  useEffect(() => {
    const token = deliveryService.getToken();
    if (!token) {
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  // Fetch orders assigned to this delivery agent
  const { data: orders = [], isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['delivery-assigned-orders'],
    queryFn: () => deliveryService.getAssignedOrders(),
    enabled: Boolean(deliveryService.getToken()),
  });

  // Fetch return pickups assigned to this delivery agent
  const { data: returnPickups = [], isLoading: isLoadingReturns, refetch: refetchReturns } = useQuery({
    queryKey: ['delivery-assigned-returns'],
    queryFn: () => deliveryService.getAssignedReturns(),
    enabled: Boolean(deliveryService.getToken()),
  });

  // Real-time live Socket.IO connection to auto-refresh whenever an order is updated/assigned
  useEffect(() => {
    let cleanup = () => {};
    import('../../lib/socket').then(({ getSocket }) => {
      const socket = getSocket();
      const handler = () => {
        qc.invalidateQueries({ queryKey: ['delivery-assigned-orders'] });
        qc.invalidateQueries({ queryKey: ['delivery-assigned-returns'] });
      };
      socket.on('order:update', handler);
      cleanup = () => socket.off('order:update', handler);
    });
    return () => cleanup();
  }, [qc]);

  const { signOut } = useAuth();
  const handleLogout = async () => {
    deliveryService.logout();
    await signOut();
    toast.success('Signed out of Delivery Portal.');
    navigate('/login', { replace: true });
  };

  const handleMarkOutForDelivery = async (orderId: string) => {
    setSubmittingId(orderId);
    try {
      await deliveryService.markOutForDelivery(orderId);
      toast.success('Order marked as Out for Delivery 🛵');
      qc.invalidateQueries({ queryKey: ['delivery-assigned-orders'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not update status.');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleCompleteReturnPickup = async (orderId: string) => {
    const enteredOtp = (otpInputs[orderId] || '').trim();
    if (!enteredOtp || enteredOtp.length !== 4) {
      toast.error('Please enter the 4-digit Customer Return OTP.');
      return;
    }

    setSubmittingId(orderId);
    try {
      const res = await deliveryService.completeReturnPickup(orderId, enteredOtp);
      toast.success(res ? '✓ Return Package Collected & Verified with OTP!' : 'Return completed.');
      setOtpInputs((prev) => ({ ...prev, [orderId]: '' }));
      qc.invalidateQueries({ queryKey: ['delivery-assigned-orders'] });
      qc.invalidateQueries({ queryKey: ['delivery-assigned-returns'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Return pickup verification failed.');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleCompleteDelivery = async (orderId: string) => {
    const enteredOtp = (otpInputs[orderId] || '').trim();
    if (!enteredOtp || enteredOtp.length !== 4) {
      toast.error('Please enter the 4-digit Customer Delivery OTP.');
      return;
    }

    setSubmittingId(orderId);
    try {
      await deliveryService.completeDelivery(orderId, enteredOtp);
      toast.success('✓ Package Delivered & Verified with OTP!');
      setOtpInputs((prev) => ({ ...prev, [orderId]: '' }));
      qc.invalidateQueries({ queryKey: ['delivery-assigned-orders'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Delivery verification failed.');
    } finally {
      setSubmittingId(null);
    }
  };

  const pendingOrders = orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled' && o.status !== 'return_approved' && o.status !== 'returned');
  const deliveredOrders = orders.filter((o) => o.status === 'delivered');

  const displayedOrders =
    activeTab === 'pending'
      ? pendingOrders
      : activeTab === 'returns'
      ? returnPickups
      : deliveredOrders;

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#0d2b12] text-white shadow-md px-4 sm:px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-green-600 to-emerald-400 flex items-center justify-center text-white shadow-sm">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-sm tracking-tight flex items-center gap-1.5">
              EcoCrisp Delivery Partner
            </h1>
            <p className="text-[11px] text-green-300 font-medium">
              Agent: {agent?.name || 'Partner'} · {agent?.phone}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              refetch();
              refetchReturns();
            }}
            disabled={isRefetching}
            title="Refresh Orders"
            className="p-2 rounded-xl text-green-200 hover:text-white hover:bg-white/10 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isRefetching ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-2xl w-full mx-auto p-4 sm:p-6 space-y-4">
        {/* Metric Badges / Tabs */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <button
            onClick={() => setActiveTab('pending')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'pending'
                ? 'bg-white border-green-600 shadow-md ring-2 ring-green-600/10'
                : 'bg-white/80 border-gray-200 hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-500">To Deliver</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                {pendingOrders.length}
              </span>
            </div>
            <p className="text-base sm:text-lg font-black text-gray-900 mt-1">{pendingOrders.length} Parcels</p>
          </button>

          <button
            onClick={() => setActiveTab('returns')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'returns'
                ? 'bg-white border-purple-600 shadow-md ring-2 ring-purple-600/10'
                : 'bg-white/80 border-gray-200 hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-purple-700">Pickups</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                {returnPickups.length}
              </span>
            </div>
            <p className="text-base sm:text-lg font-black text-purple-950 mt-1">{returnPickups.length} Returns</p>
          </button>

          <button
            onClick={() => setActiveTab('delivered')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'delivered'
                ? 'bg-white border-green-600 shadow-md ring-2 ring-green-600/10'
                : 'bg-white/80 border-gray-200 hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-500">Done</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-green-100 text-green-800">
                {deliveredOrders.length}
              </span>
            </div>
            <p className="text-base sm:text-lg font-black text-gray-900 mt-1">{deliveredOrders.length} Done</p>
          </button>
        </div>

        {/* Loading Spinner */}
        {isLoading && (
          <div className="py-20 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-green-700 mx-auto mb-2" />
            <p className="text-xs text-gray-500 font-medium">Loading your delivery assignments...</p>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && displayedOrders.length === 0 && (
          <div className="bg-white rounded-3xl p-10 text-center border border-gray-100 shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-gray-50 text-gray-400 flex items-center justify-center mx-auto mb-3">
              <Package className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-gray-800 text-base">No {activeTab} deliveries</h3>
            <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
              {activeTab === 'pending'
                ? 'You do not have any pending orders assigned right now. When the admin assigns you a parcel, it will appear here live!'
                : 'Completed orders will be logged here.'}
            </p>
          </div>
        )}

        {/* Order Cards List */}
        {!isLoading && displayedOrders.map((order) => {
          const isSubmitting = submittingId === order._id;
          const isCod = order.paymentMethod === 'cod';
          const isReturnCard = activeTab === 'returns' || order.status === 'return_approved';

          if (isReturnCard) {
            return (
              <div
                key={order._id}
                className="bg-white rounded-3xl border-2 border-purple-200 shadow-sm overflow-hidden transition-all hover:shadow-md"
              >
                {/* Return Card Header */}
                <div className="bg-purple-900/5 px-5 py-3.5 border-b border-purple-100 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-purple-600 uppercase tracking-wider">Return Pickup · Order No</span>
                    <p className="text-sm font-black text-gray-900">{order.orderNumber}</p>
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black bg-purple-100 text-purple-900 border border-purple-200 shadow-2xs">
                      🔄 Return Pickup Assigned
                    </span>
                  </div>
                </div>

                {/* Return Card Body */}
                <div className="p-5 space-y-4">
                  {/* 1. Customer Details */}
                  <div className="bg-purple-50/60 rounded-2xl p-4 border border-purple-100 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-gray-900">
                      <User className="w-4 h-4 text-purple-700 shrink-0" />
                      <span>Customer: {order.deliveryName}</span>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-gray-600">
                      <Mail className="w-4 h-4 text-purple-700 shrink-0" />
                      <span className="truncate">{order.deliveryEmail || 'No email provided'}</span>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-gray-900">
                        <Phone className="w-4 h-4 text-purple-700 shrink-0" />
                        <span className="tracking-wide">Phone: {order.deliveryPhone}</span>
                      </div>
                      <a
                        href={`tel:${order.deliveryPhone}`}
                        className="px-3 py-1 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold transition-colors inline-flex items-center gap-1 shadow-2xs"
                      >
                        <Phone className="w-3 h-3" /> Call
                      </a>
                    </div>
                  </div>

                  {/* 2. Customer Return Reason */}
                  <div className="bg-rose-50 border border-rose-200/80 rounded-2xl p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Customer Return Reason</span>
                    </div>
                    <p className="text-xs text-rose-950 font-medium italic pl-5">
                      "{order.returnReason || 'Customer requested return for this order'}"
                    </p>
                  </div>

                  {/* 3. Pickup Address */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700 uppercase tracking-wider">
                      <MapPin className="w-3.5 h-3.5 text-red-500" />
                      <span>Pickup Address</span>
                    </div>
                    <p className="text-xs text-gray-600 pl-5 leading-relaxed bg-gray-50 rounded-xl p-2.5 border border-gray-100">
                      {order.deliveryAddress}
                      {order.deliveryVillage ? `, ${order.deliveryVillage}` : ''}
                      {order.deliveryDistrict ? `, ${order.deliveryDistrict}` : ''}
                      {order.deliveryState ? `, ${order.deliveryState}` : ''}
                      {' — '}<strong className="text-gray-900 font-bold">{order.deliveryPincode}</strong>
                    </p>
                  </div>

                  {/* 4. Products to Pick Up */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700 uppercase tracking-wider">
                      <ShoppingBag className="w-3.5 h-3.5 text-purple-700" />
                      <span>Products to Collect ({order.items.length})</span>
                    </div>
                    <div className="bg-gray-50 rounded-2xl p-3 border border-gray-100 space-y-2">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-gray-800 truncate">{item.productName}</p>
                            <p className="text-[10px] text-gray-400">
                              {item.packSize ? `${item.packSize} · ` : ''}Qty: {item.quantity}
                            </p>
                          </div>
                          <span className="font-bold text-gray-700">{formatPrice(item.totalPrice)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 5. CRITICAL REFUND INSTRUCTIONS (COD vs Online Prepaid) */}
                  {isCod ? (
                    <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-900">
                          💵 Cash on Delivery (COD) Order
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-200 text-amber-900">
                          Instant Cash Return
                        </span>
                      </div>
                      <div className="p-3 bg-white/90 rounded-xl border border-amber-200 space-y-1 text-xs">
                        <p className="font-bold text-amber-950">
                          ⚡ <span className="underline decoration-amber-500 font-black">HAND OVER CASH TO CUSTOMER:</span>
                        </p>
                        <p className="text-amber-900 leading-snug">
                          Collect the package and hand over <strong className="text-sm font-black text-green-700">{formatPrice(order.total)}</strong> cash directly to the customer at their doorstep right now.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-blue-50 border-2 border-blue-300 rounded-2xl p-4 space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-blue-900">
                          💳 Online / Prepaid Order
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-200 text-blue-900">
                          Direct Bank Refund
                        </span>
                      </div>
                      <div className="p-3 bg-white/90 rounded-xl border border-blue-200 space-y-1 text-xs">
                        <p className="font-bold text-blue-950">
                          🛑 <span className="text-red-600 font-black underline">DO NOT GIVE ANY CASH:</span>
                        </p>
                        <p className="text-blue-900 leading-snug">
                          Collect the returned package only. The refund of <strong className="font-black text-blue-950">{formatPrice(order.total)}</strong> will be credited directly to the customer's original payment method / Bank Account within <strong className="font-bold text-blue-950">3 to 4 business days</strong>.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* 6. Return OTP Verification Box */}
                  <div className="bg-purple-900/5 rounded-2xl p-4 border border-purple-200 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-purple-950">
                      <KeyRound className="w-4 h-4 text-purple-700" />
                      <span>Customer Return OTP Verification</span>
                    </div>
                    <p className="text-[11px] text-purple-900 leading-snug">
                      Ask the customer for the 4-digit Return OTP displayed in their order screen to confirm collection.
                    </p>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={otpInputs[order._id] || ''}
                        onChange={(e) =>
                          setOtpInputs((prev) => ({
                            ...prev,
                            [order._id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                          }))
                        }
                        placeholder="• • • •"
                        className="w-32 py-2.5 px-3 text-center text-base font-black tracking-widest bg-white border border-purple-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-600 text-gray-900"
                      />
                      <button
                        onClick={() => handleCompleteReturnPickup(order._id)}
                        disabled={isSubmitting || (otpInputs[order._id] || '').length !== 4}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Verifying...
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verify OTP & Collect Return
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <div
              key={order._id}
              className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden transition-all hover:shadow-md"
            >
              {/* Card Header */}
              <div className="bg-gray-50 px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Order No</span>
                  <p className="text-sm font-black text-gray-900">{order.orderNumber}</p>
                </div>
                <div>
                  <span
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${
                      order.status === 'delivered'
                        ? 'bg-green-100 text-green-800'
                        : order.status === 'out_for_delivery'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {order.status === 'delivered' ? '✓ Delivered' : order.status === 'out_for_delivery' ? '🛵 Out for Delivery' : '📦 Ready to Dispatch'}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 space-y-4">
                {/* 1. Customer Name, Email, Phone */}
                <div className="bg-green-50/50 rounded-2xl p-4 border border-green-100/60 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-900">
                    <User className="w-4 h-4 text-green-700 shrink-0" />
                    <span>Customer: {order.deliveryName}</span>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-gray-600">
                    <Mail className="w-4 h-4 text-green-700 shrink-0" />
                    <span className="truncate">{order.deliveryEmail || 'No email provided'}</span>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold text-gray-900">
                    <Phone className="w-4 h-4 text-green-700 shrink-0" />
                    <span className="tracking-wide">Phone: {order.deliveryPhone}</span>
                  </div>
                </div>

                {/* 2. Delivery Address */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700 uppercase tracking-wider">
                    <MapPin className="w-3.5 h-3.5 text-red-500" />
                    <span>Delivery Address</span>
                  </div>
                  <p className="text-xs text-gray-600 pl-5 leading-relaxed bg-gray-50 rounded-xl p-2.5 border border-gray-100">
                    {order.deliveryAddress}
                    {order.deliveryVillage ? `, ${order.deliveryVillage}` : ''}
                    {order.deliveryDistrict ? `, ${order.deliveryDistrict}` : ''}
                    {order.deliveryState ? `, ${order.deliveryState}` : ''}
                    {' — '}<strong className="text-gray-900 font-bold">{order.deliveryPincode}</strong>
                  </p>
                </div>

                {/* 3. Ordered Items */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700 uppercase tracking-wider">
                    <ShoppingBag className="w-3.5 h-3.5 text-green-700" />
                    <span>Order Items ({order.items.length})</span>
                  </div>
                  <div className="bg-gray-50 rounded-2xl p-3 border border-gray-100 space-y-2">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-gray-800 truncate">{item.productName}</p>
                          <p className="text-[10px] text-gray-400">
                            {item.packSize ? `${item.packSize} · ` : ''}Qty: {item.quantity}
                          </p>
                        </div>
                        <span className="font-bold text-gray-700">{formatPrice(item.totalPrice)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Payment Total & Collect Cash Status */}
                <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Bill Amount</span>
                    <p className="text-base font-black text-gray-900">{formatPrice(order.total)}</p>
                  </div>

                  <div>
                    {isCod ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200 shadow-2xs">
                        💵 Collect COD Cash: {formatPrice(order.total)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        ✓ Prepaid / Online Paid
                      </span>
                    )}
                  </div>
                </div>

                {/* 5. Delivery Action Buttons */}
                {order.status !== 'delivered' && (
                  <div className="pt-3 border-t border-gray-100 space-y-3">
                    {/* Step 1: Advance to Out for Delivery if status is shipped */}
                    {order.status === 'shipped' && (
                      <button
                        onClick={() => handleMarkOutForDelivery(order._id)}
                        disabled={isSubmitting}
                        className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold hover:from-blue-700 hover:to-indigo-700 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-60"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" /> Updating...
                          </>
                        ) : (
                          <>
                            <Truck className="w-4 h-4" /> Start Delivery (Mark Out for Delivery)
                          </>
                        )}
                      </button>
                    )}

                    {/* Step 2: Complete Delivery with 4-Digit Customer OTP */}
                    {order.status === 'out_for_delivery' && (
                      <div className="bg-amber-50/80 rounded-2xl p-4 border border-amber-200/80 space-y-3">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                          <KeyRound className="w-4 h-4 text-amber-700" />
                          <span>Customer Doorstep OTP Verification</span>
                        </div>
                        <p className="text-[11px] text-amber-800 leading-snug">
                          Ask the customer for the 4-digit Delivery OTP shown on their order screen/SMS to confirm handover.
                        </p>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={4}
                            value={otpInputs[order._id] || ''}
                            onChange={(e) =>
                              setOtpInputs((prev) => ({
                                ...prev,
                                [order._id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                              }))
                            }
                            placeholder="• • • •"
                            className="w-32 py-2.5 px-3 text-center text-base font-black tracking-widest bg-white border border-amber-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-600 text-gray-900"
                          />
                          <button
                            onClick={() => handleCompleteDelivery(order._id)}
                            disabled={isSubmitting || (otpInputs[order._id] || '').length !== 4}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-green-700 hover:bg-green-800 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                          >
                            {isSubmitting ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Verifying...
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" /> Verify OTP & Deliver
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Delivered Badge */}
                {order.status === 'delivered' && (
                  <div className="pt-2 text-center">
                    <p className="text-xs font-bold text-green-700 bg-green-50 py-2 rounded-xl border border-green-200 flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-green-600" />
                      Handed over safely on {new Date(order.deliveredAt || order.createdAt).toLocaleDateString('en-IN', { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </main>
    </div>
  );
}
