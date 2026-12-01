import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, X, FileText, ShoppingCart } from 'lucide-react';
import toast from 'react-hot-toast';
import { orderService, deliveryService, DeliveryAgent } from '../../services';
import { EmptyState, Spinner, Card, CustomerTierBadge } from '../../components/ui';
import { formatPrice, getStatusLabel, getStatusBadgeClass, formatDate, formatDateTime, getPaymentStatusBadgeClass, getPaymentStatusLabel, getCustomerTier, CustomerTier } from '../../utils';
import { generateInvoicePdf } from '../../utils/invoice';
import type { Order, OrderStatus } from '../../types';
import { ORDER_STATUS_CONFIG } from '../../constants';
import { useAuth } from '../../context/AuthContext';

const ALL_STATUSES: OrderStatus[] = ['placed','confirmed','packed','shipped','out_for_delivery','delivered','return_requested','return_approved','returned','cancelled','refunded'];
const FORWARD_FLOW: OrderStatus[] = ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'];

function isStatusDisabled(targetStatus: OrderStatus, currentStatus: OrderStatus): boolean {
  if (targetStatus === currentStatus) return false;

  const currentIdx = FORWARD_FLOW.indexOf(currentStatus);
  const targetIdx = FORWARD_FLOW.indexOf(targetStatus);

  if (currentStatus === 'refunded') return true;

  if (currentStatus === 'cancelled') {
    return targetStatus !== 'refunded';
  }

  if (currentStatus === 'returned') {
    return targetStatus !== 'refunded';
  }

  // Forward delivery sequence: previous states are strictly disabled
  if (currentIdx !== -1 && targetIdx !== -1) {
    return targetIdx < currentIdx;
  }

  // Delivered status is strictly executed by the delivery agent via customer OTP verification
  if (targetStatus === 'delivered' && currentStatus !== 'delivered') {
    return true;
  }

  // Return statuses are governed by customer request and admin approval
  if (targetStatus === 'return_approved' && currentStatus !== 'return_requested') {
    return true;
  }

  if (targetStatus === 'returned' && !['return_approved', 'delivered'].includes(currentStatus)) {
    return true;
  }

  // Cancellation is only allowed before dispatch/shipment
  if (targetStatus === 'cancelled') {
    return ['shipped', 'out_for_delivery', 'delivered', 'return_requested', 'return_approved', 'returned'].includes(currentStatus);
  }

  // Refund follows cancelled or returned orders
  if (targetStatus === 'refunded') {
    return !['cancelled', 'returned'].includes(currentStatus);
  }

  return false;
}

export default function AdminOrders() {
  const { lang } = useAuth();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () => orderService.adminGetAll(),
  });

  const { data: deliveryAgents = [] } = useQuery({
    queryKey: ['admin-delivery-agents'],
    queryFn: () => deliveryService.getDeliveryAgents(),
  });

  const assignAgent = useMutation({
    mutationFn: ({ orderId, agentId }: { orderId: string; agentId: string }) =>
      deliveryService.assignAgentToOrder(orderId, agentId),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      toast.success(data?.message || '✓ Delivery agent assigned & order dispatched (Shipped).');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const approveReturn = useMutation({
    mutationFn: ({ orderId, agentId }: { orderId: string; agentId: string }) =>
      orderService.approveReturn(orderId, agentId),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      toast.success(
        `✓ Return approved! Assigned pickup to ${data.pickup_agent_name || 'Agent'}. Return OTP sent to customer.`
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // Calculate customer tiers across order history
  const customerTiers = useMemo(() => {
    const map = new Map<string, { count: number; spent: number; lastOrder: string }>();
    orders.forEach((o) => {
      const email = o.delivery_email;
      const ex = map.get(email);
      const orderDate = o.placed_at ?? o.created_at;
      if (ex) {
        ex.count += 1;
        ex.spent += Number(o.total || 0);
        if (orderDate > ex.lastOrder) ex.lastOrder = orderDate;
      } else {
        map.set(email, { count: 1, spent: Number(o.total || 0), lastOrder: orderDate });
      }
    });

    const tierMap: Record<string, CustomerTier> = {};
    map.forEach((val, email) => {
      tierMap[email] = getCustomerTier(val.count, val.spent, val.lastOrder);
    });
    return tierMap;
  }, [orders]);

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) =>
      orderService.updateStatus(id, status),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      toast.success(
        lang === 'ta'
          ? `✓ ஆர்டர் நிலை மாற்றப்பட்டது → ${getStatusLabel(vars.status, 'ta')}. வாடிக்கையாளருக்கு அறிவிக்கப்பட்டது.`
          : `✓ Order updated → ${getStatusLabel(vars.status, 'en')}. Customer notified.`
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const filtered = orders.filter((o) => {
    const matchFilter = filter === 'all' || o.status === filter;
    const matchSearch = !search ||
      o.order_number.toLowerCase().includes(search.toLowerCase()) ||
      o.delivery_name.toLowerCase().includes(search.toLowerCase()) ||
      o.delivery_email.toLowerCase().includes(search.toLowerCase()) ||
      o.delivery_phone.includes(search);
    return matchFilter && matchSearch;
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {lang === 'ta' ? 'ஆர்டர் மேலாண்மை' : 'Order Management'}
          </h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {lang === 'ta'
              ? `மொத்தம் ${orders.length} ஆர்டர்கள் · ${orders.filter((o) => o.status === 'placed').length} நடவடிக்கை நிலுவையில்`
              : `${orders.length} total · ${orders.filter((o) => o.status === 'placed').length} pending action`}
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="flex items-center bg-white border border-gray-200 rounded-xl px-3 py-2.5 gap-2 shadow-sm mb-4">
        <Search className="w-4 h-4 text-gray-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={lang === 'ta' ? 'ஆர்டர் எண், பெயர், மின்னஞ்சல், தொலைபேசி மூலம் தேடுங்கள்...' : 'Search by order number, name, email, phone...'}
          className="flex-1 text-sm focus:outline-none" />
        {search && <button onClick={() => setSearch('')}><X className="w-4 h-4 text-gray-400" /></button>}
      </div>

      {/* Status filter pills */}
      <div className="flex gap-2 flex-wrap mb-5">
        <button onClick={() => setFilter('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${filter === 'all' ? 'bg-green-700 text-white border-green-700' : 'bg-white border-gray-200 text-gray-600 hover:border-green-300'}`}>
          {lang === 'ta' ? `அனைத்தும் (${orders.length})` : `All (${orders.length})`}
        </button>
        {ALL_STATUSES.map((s) => {
          const count = orders.filter((o) => o.status === s).length;
          return (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all whitespace-nowrap ${
                filter === s ? 'bg-green-700 text-white border-green-700' : 'bg-white border-gray-200 text-gray-600 hover:border-green-300'
              }`}>
              {getStatusLabel(s, lang)} {count > 0 ? `(${count})` : ''}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShoppingCart className="w-7 h-7" />}
            title={orders.length === 0 ? 'No Orders Yet' : 'No orders match this filter'}
            subtitle={orders.length === 0 ? 'Customer orders will appear here once placed from the store.' : undefined}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {[...filtered].reverse().map((o: Order) => (
            <div key={o.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    {/* Order header */}
                    <div className="flex items-center gap-3 mb-3 flex-wrap">
                      <span className="font-mono text-sm font-bold text-green-700">{o.order_number}</span>
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getStatusBadgeClass(o.status)}`}>
                        {getStatusLabel(o.status, lang)}
                      </span>
                      <span className="text-xs text-gray-400">{o.placed_at ? formatDate(o.placed_at) : ''}</span>
                    </div>
                    {/* Customer info */}
                    <div className="grid sm:grid-cols-2 gap-x-8 gap-y-1 text-sm mb-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-gray-400">{lang === 'ta' ? 'வாடிக்கையாளர்: ' : 'Customer: '}</span>
                        <span className="font-semibold text-gray-800">{o.delivery_name}</span>
                        <CustomerTierBadge tier={customerTiers[o.delivery_email] || 'silver'} size="xs" />
                      </div>
                      <div>
                        <span className="text-gray-400">{lang === 'ta' ? 'தொலைபேசி: ' : 'Phone: '}</span>
                        <span className="text-gray-700">{o.delivery_phone}</span>
                      </div>
                      <div>
                        <span className="text-gray-400">{lang === 'ta' ? 'மின்னஞ்சல்: ' : 'Email: '}</span>
                        <span className="text-gray-700 truncate">{o.delivery_email}</span>
                      </div>
                      <div>
                        <span className="text-gray-400">{lang === 'ta' ? 'முறை: ' : 'Method: '}</span>
                        <span className="text-gray-700 capitalize">{o.payment_method?.replace(/_/g, ' ')}</span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-gray-400">{lang === 'ta' ? 'டெலிவரி: ' : 'Delivery: '}</span>
                        <span className="text-gray-700">{o.delivery_address}, {o.delivery_village} {o.delivery_district} – {o.delivery_pincode}</span>
                      </div>
                    </div>
                    {/* Payment details */}
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getPaymentStatusBadgeClass(o.payment_status)}`}>
                        {lang === 'ta' ? 'கட்டணம்: ' : 'Payment: '}{getPaymentStatusLabel(o.payment_status, lang)}
                      </span>
                      {o.razorpay_payment_id && (
                        <span className="text-xs text-gray-500 font-mono bg-gray-50 border border-gray-100 rounded-lg px-2 py-0.5">
                          Txn: {o.razorpay_payment_id}
                        </span>
                      )}
                      {o.paid_at && (
                        <span className="text-xs text-gray-400">{lang === 'ta' ? 'செலுத்தப்பட்டது: ' : 'Paid: '}{formatDateTime(o.paid_at)}</span>
                      )}
                    </div>
                    {/* Items */}
                    {o.items && o.items.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {o.items.map((item, i) => (
                          <span key={i} className="text-xs bg-gray-50 border border-gray-100 rounded-lg px-2.5 py-1 text-gray-600">
                            {item.product_name} × {item.quantity}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Right: amount + status update */}
                  <div className="flex flex-col items-end gap-3 flex-shrink-0">
                    <p className="text-xl font-bold text-green-700">{formatPrice(Number(o.total))}</p>
                    <select
                      value={o.status}
                      onChange={(e) => updateStatus.mutate({ id: o.id, status: e.target.value as OrderStatus })}
                      className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500 bg-white cursor-pointer min-w-[200px]"
                    >
                      {ALL_STATUSES.map((s) => {
                        const disabled = isStatusDisabled(s, o.status);
                        const isAgentOnlyDelivered = s === 'delivered' && o.status !== 'delivered';
                        return (
                          <option
                            key={s}
                            value={s}
                            disabled={disabled}
                            className={disabled ? 'text-gray-400 bg-gray-50' : 'text-gray-900'}
                          >
                            {isAgentOnlyDelivered ? '🔒 Delivered (Agent OTP Only)' : (disabled && s !== o.status ? '🔒 ' : '') + getStatusLabel(s, 'en')}
                          </option>
                        );
                      })}
                    </select>
                    <button
                      onClick={() => { try { generateInvoicePdf(o); } catch { toast.error('Could not generate invoice.'); } }}
                      className="text-xs text-green-700 hover:underline flex items-center gap-1">
                      <FileText className="w-3 h-3" /> Generate Invoice
                    </button>
                  </div>
                </div>

                {/* Delivery Partner Assignment Section */}
                <div className="mt-4 pt-3 border-t border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/70 rounded-xl p-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center text-sm font-bold flex-shrink-0">
                      🛵
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-gray-900">Delivery Assignment</span>
                        {o.delivery_otp && (
                          <span className="font-mono bg-amber-100 text-amber-900 px-2 py-0.5 rounded text-[11px] font-bold border border-amber-200" title="Customer Delivery Verification OTP">
                            OTP: {o.delivery_otp}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {o.assigned_agent_name ? (
                          <span>Assigned to <strong className="text-emerald-800 font-semibold">{o.assigned_agent_name}</strong> {o.assigned_agent_phone ? `(${o.assigned_agent_phone})` : ''}</span>
                        ) : (
                          <span className="text-amber-700 font-medium">No delivery agent assigned. Select an agent to dispatch.</span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!['delivered', 'cancelled', 'returned', 'refunded'].includes(o.status) && (
                      <div className="flex items-center gap-1.5">
                        <select
                          value={o.assigned_agent || ''}
                          onChange={(e) => {
                            const agentId = e.target.value;
                            if (agentId) {
                              assignAgent.mutate({ orderId: o.id, agentId });
                            }
                          }}
                          disabled={assignAgent.isPending}
                          className="bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs text-gray-800 font-semibold focus:outline-none focus:border-green-600 cursor-pointer shadow-2xs"
                        >
                          <option value="">{o.assigned_agent ? 'Reassign Agent...' : 'Assign Delivery Agent...'}</option>
                          {deliveryAgents.map((ag) => (
                            <option key={ag._id} value={ag._id}>
                              {ag.name} ({ag.phone})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                {/* Return Request Review & Pickup Assignment Box */}
                {o.status === 'return_requested' && (
                  <div className="mt-3 p-3.5 rounded-xl bg-amber-50 border border-amber-300">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                            ⚠️ Customer Return Requested
                          </span>
                          <span className="text-[10px] bg-amber-200 text-amber-950 px-2 py-0.5 rounded font-bold">
                            Approval Needed
                          </span>
                        </div>
                        <p className="text-xs text-amber-900 mt-1">
                          <strong>Customer Reason:</strong> "{o.return_reason || 'Product dissatisfaction / damaged'}"
                        </p>
                        <p className="text-[11px] text-amber-700 mt-0.5">
                          Approve return and assign a pickup agent below to send an agent to the customer's address for package collection.
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          id={`return-agent-${o.id}`}
                          defaultValue=""
                          className="bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs text-gray-800 font-semibold focus:outline-none focus:border-amber-600 cursor-pointer shadow-2xs"
                        >
                          <option value="" disabled>Select Pickup Agent...</option>
                          {deliveryAgents.map((ag) => (
                            <option key={ag._id} value={ag._id}>
                              {ag.name} ({ag.phone})
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => {
                            const select = document.getElementById(`return-agent-${o.id}`) as HTMLSelectElement;
                            const agentId = select?.value;
                            if (!agentId) {
                              toast.error('Please select an agent to dispatch for return pickup.');
                              return;
                            }
                            approveReturn.mutate({ orderId: o.id, agentId });
                          }}
                          disabled={approveReturn.isPending}
                          className="px-3.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer whitespace-nowrap"
                        >
                          {approveReturn.isPending ? 'Assigning...' : 'Approve & Dispatch Pickup'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Return Approved & Pickup In-Progress Box */}
                {o.status === 'return_approved' && (
                  <div className="mt-3 p-3.5 rounded-xl bg-purple-50 border border-purple-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-purple-200 text-purple-900 flex items-center justify-center text-lg font-bold flex-shrink-0">
                        📦
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-purple-950">Return Pickup In Progress</span>
                          {o.return_otp && (
                            <span className="font-mono bg-purple-200 text-purple-950 px-2 py-0.5 rounded text-[11px] font-bold border border-purple-300">
                              Return OTP: {o.return_otp}
                            </span>
                          )}
                        </div>
                        <p className="text-purple-800 mt-0.5">
                          Assigned to <strong>{o.pickup_agent_name || o.assigned_agent_name || 'Delivery Partner'}</strong> {o.pickup_agent_phone || o.assigned_agent_phone ? `(${o.pickup_agent_phone || o.assigned_agent_phone})` : ''}
                        </p>
                        <p className="text-purple-700 text-[11px] mt-0.5">
                          {o.payment_method === 'cod'
                            ? '💵 Cash on Delivery Return: Agent will collect package and hand over cash refund to customer at doorstep.'
                            : `💳 Online Payment: Agent collects package. Refund of ₹${o.total} will be credited to customer bank account within 3-4 business days.`}
                        </p>
                      </div>
                    </div>
                    <span className="text-purple-900 font-bold bg-purple-100 border border-purple-300 px-2.5 py-1 rounded-lg self-start md:self-auto">
                      Awaiting Agent Doorstep Pickup
                    </span>
                  </div>
                )}

                {/* Returned Box */}
                {o.status === 'returned' && (
                  <div className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold">✓ Return Completed:</span>
                      <span>
                        {o.payment_method === 'cod'
                          ? `Parcel picked up by agent. ₹${o.total} cash refund handed over to customer.`
                          : `Parcel picked up by agent. ₹${o.total} online refund initiated (3-4 business days).`}
                      </span>
                    </div>
                    <span className="font-semibold text-emerald-700 text-[11px] bg-emerald-100 px-2 py-0.5 rounded">
                      Items Restocked
                    </span>
                  </div>
                )}
              </div>
              {/* Progress bar */}
              <div className="border-t border-gray-50 px-5 py-3 bg-gray-50/50">
                <div className="flex items-center gap-1 overflow-x-auto pb-1">
                  {(['placed','confirmed','packed','shipped','out_for_delivery','delivered'] as OrderStatus[]).map((s, i, arr) => {
                    const currentStep = ORDER_STATUS_CONFIG[o.status]?.step ?? -1;
                    const thisStep = ORDER_STATUS_CONFIG[s]?.step ?? 0;
                    const done = currentStep >= thisStep && o.status !== 'cancelled';
                    return (
                      <React.Fragment key={s}>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${done ? 'bg-green-600' : 'bg-gray-200'}`} />
                          <span className={`text-xs whitespace-nowrap ${done ? 'text-green-700 font-medium' : 'text-gray-400'}`}>
                            {getStatusLabel(s, lang)}
                          </span>
                        </div>
                        {i < arr.length - 1 && (
                          <div className={`w-4 h-0.5 flex-shrink-0 ${done && currentStep > thisStep ? 'bg-green-500' : 'bg-gray-200'}`} />
                        )}
                      </React.Fragment>
                    );
                  })}
                  {['cancelled','returned','refunded'].includes(o.status) && (
                    <span className="text-xs text-red-500 font-medium ml-2">⊘ {getStatusLabel(o.status, lang)}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
