import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Package, Search, Truck, RotateCcw, FileText, ChevronDown,
  ChevronUp, CheckCircle, Clock, AlertTriangle, X, ArrowRight,
  ExternalLink, Calendar, MapPin, Copy, Check, ShoppingBag,
  ShieldCheck, AlertCircle, Sparkles, Filter, Star,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { orderService, productService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { useCartStore } from '../../store/cartStore';
import { T, ORDER_STATUS_CONFIG } from '../../constants';
import {
  formatPrice, formatDate, getStatusLabel, getStatusBadgeClass,
  getPaymentStatusBadgeClass, getPaymentStatusLabel, maskOrderId,
} from '../../utils';
import { generateInvoicePdf } from '../../utils/invoice';
import { EmptyState, Spinner, Button, Modal } from '../../components/ui';
import { getSocket } from '../../lib/socket';
import type { Order, OrderItem, OrderStatus } from '../../types';

type OrderTab = 'all' | 'active' | 'delivered' | 'cancelled';
type TimeFilter = 'all' | '30days' | '3months' | '2026';

export default function OrdersPage() {
  const { lang, user } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const addItemFromOrder = useCartStore((s) => s.addItemFromOrder);

  // States
  const [activeTab, setActiveTab] = useState<OrderTab>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

  // Cancel order modal
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('Found a better price / changed mind');

  // Return order modal (7-day delivery return policy)
  const [returningOrder, setReturningOrder] = useState<Order | null>(null);
  const [returnReason, setReturnReason] = useState('Damaged or defective product');

  // Rate & Review modal
  const [reviewingItem, setReviewingItem] = useState<{
    productId: string;
    productName: string;
    productImage?: string;
    orderId: string;
    orderNumber: string;
  } | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewHoverRating, setReviewHoverRating] = useState<number>(0);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['my-orders', user?.id],
    queryFn: () => orderService.getMyOrders(user!.id),
    enabled: Boolean(user?.id),
  });

  // Real-time live synchronization via Socket.io across split tabs
  useEffect(() => {
    const socket = getSocket();
    const handleOrderChange = () => {
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    };
    socket.on('order:update', handleOrderChange);
    socket.on('admin:order_update', handleOrderChange);
    return () => {
      socket.off('order:update', handleOrderChange);
      socket.off('admin:order_update', handleOrderChange);
    };
  }, [queryClient]);

  const cancelMutation = useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason: string }) =>
      orderService.cancelOrder(orderId, reason),
    onSuccess: (updatedOrder) => {
      queryClient.invalidateQueries({ queryKey: ['my-orders', user?.id] });
      toast.success(`Order #${updatedOrder.order_number} has been cancelled.`);
      setCancellingOrder(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || err.message || 'Failed to cancel order.');
    },
  });

  const returnMutation = useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason: string }) =>
      orderService.returnOrder(orderId, reason),
    onSuccess: (updatedOrder) => {
      queryClient.invalidateQueries({ queryKey: ['my-orders', user?.id] });
      toast.success(`Return request for Order #${updatedOrder.order_number} submitted successfully!`);
      setReturningOrder(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || err.message || 'Failed to process return.');
    },
  });

  // Calculate 7-day return window from deliveredAt (or fallback date)
  const getReturnStatus = (deliveredAt?: string | null, fallbackDate?: string | null) => {
    const timeRef = deliveredAt || fallbackDate;
    if (!timeRef) {
      return { isDelivered: false, eligible: false, text: '' };
    }
    const deliveredTime = new Date(timeRef).getTime();
    if (isNaN(deliveredTime)) {
      return { isDelivered: false, eligible: false, text: '' };
    }
    const now = Date.now();
    const returnWindowMs = 7 * 24 * 60 * 60 * 1000;
    const diff = now - deliveredTime;
    const remainingMs = returnWindowMs - diff;

    if (remainingMs <= 0) {
      return {
        isDelivered: true,
        eligible: false,
        text: lang === 'ta' ? 'ரிட்டர்ன் காலம் முடிந்தது (7 நாட்கள்)' : 'Return window closed (7 days expired)',
      };
    }

    const remainingDays = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
    const remainingHours = Math.floor((remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));

    let timeText = '';
    if (lang === 'ta') {
      if (remainingDays > 0) {
        timeText = `ரிட்டர்ன் செய்ய இன்னும் ${remainingDays} நாள் ${remainingHours} மணிநேரம்`;
      } else {
        timeText = `ரிட்டர்ன் செய்ய இன்னும் ${remainingHours} மணிநேரம்`;
      }
    } else {
      if (remainingDays > 0) {
        timeText = `${remainingDays}d ${remainingHours}h left to return`;
      } else {
        timeText = `${remainingHours}h left to return`;
      }
    }

    return {
      isDelivered: true,
      eligible: true,
      text: timeText,
    };
  };

  // Filter Active vs Past
  const activeOrders = useMemo(() => {
    const activeStatuses: OrderStatus[] = ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery'];
    return orders.filter((o) => activeStatuses.includes(o.status));
  }, [orders]);

  const deliveredOrders = useMemo(() => {
    return orders.filter((o) => o.status === 'delivered');
  }, [orders]);

  const cancelledOrders = useMemo(() => {
    const cancelStatuses: OrderStatus[] = ['cancelled', 'returned', 'refunded'];
    return orders.filter((o) => cancelStatuses.includes(o.status));
  }, [orders]);

  // Tab filtering + Search + Time filter
  const filteredOrders = useMemo(() => {
    let list: Order[] = [];
    if (activeTab === 'all') list = [...orders];
    else if (activeTab === 'active') list = [...activeOrders];
    else if (activeTab === 'delivered') list = [...deliveredOrders];
    else if (activeTab === 'cancelled') list = [...cancelledOrders];

    // Time filter
    const now = new Date().getTime();
    if (timeFilter === '30days') {
      const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
      list = list.filter((o) => new Date(o.placed_at || o.created_at).getTime() >= thirtyDaysAgo);
    } else if (timeFilter === '3months') {
      const ninetyDaysAgo = now - 90 * 24 * 60 * 60 * 1000;
      list = list.filter((o) => new Date(o.placed_at || o.created_at).getTime() >= ninetyDaysAgo);
    } else if (timeFilter === '2026') {
      list = list.filter((o) => new Date(o.placed_at || o.created_at).getFullYear() === 2026);
    }

    // Search query (order number, product names, delivery person)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((o) => {
        const matchNum = o.order_number?.toLowerCase().includes(q);
        const matchItem = o.items?.some((item) => item.product_name?.toLowerCase().includes(q));
        const matchName = o.delivery_name?.toLowerCase().includes(q);
        return matchNum || matchItem || matchName;
      });
    }

    return list;
  }, [orders, activeTab, timeFilter, searchQuery, activeOrders, deliveredOrders, cancelledOrders]);

  const toggleExpand = (id: string) => {
    setExpandedOrders((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyOrderNumber = (orderNum: string) => {
    navigator.clipboard.writeText(orderNum);
    setCopiedOrderId(orderNum);
    toast.success('Order number copied to clipboard');
    setTimeout(() => setCopiedOrderId(null), 2000);
  };

  const handleBuyAgain = (item: OrderItem) => {
    addItemFromOrder({
      product_id: item.product_id,
      product_name: item.product_name,
      product_image: item.product_image,
      pack_size: item.pack_size,
      unit_price: item.unit_price,
    }, 1);
    toast.success(
      (tInstance) => (
        <div className="flex items-center gap-3">
          <span>✓ Added <b>{item.product_name}</b> to cart!</span>
          <button
            onClick={() => {
              toast.dismiss(tInstance.id);
              navigate('/cart');
            }}
            className="bg-white text-green-900 px-2 py-0.5 rounded text-xs font-bold hover:bg-gray-100 transition-colors"
          >
            View Cart
          </button>
        </div>
      ),
      { duration: 3500 }
    );
  };

  const handleDownloadInvoice = (order: Order) => {
    if (order.status === 'cancelled' || order.status === 'returned' || order.status === 'refunded') {
      toast.error('Tax invoice cannot be generated for cancelled orders.');
      return;
    }
    try {
      generateInvoicePdf(order);
      toast.success('✓ Tax invoice generated & downloaded!');
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || 'Could not generate invoice. Please try again.');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3">
        <Spinner size="lg" />
        <p className="text-sm text-gray-500 font-medium">Loading your orders...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50/70 py-6 sm:py-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">

        {/* Amazon-Style Page Breadcrumb / Top Bar */}
        <div className="flex items-center gap-2 text-xs text-gray-500 mb-4">
          <Link to="/profile" className="hover:text-green-700 transition-colors">{t.profile || 'Your Account'}</Link>
          <span>›</span>
          <span className="font-semibold text-gray-800">{t.orderHistory || 'Your Orders'}</span>
        </div>

        {/* Main Header with Title & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900" style={{ fontFamily: 'Georgia, serif' }}>
              {t.orderHistory || 'Your Orders'}
            </h1>
            <p className="text-xs text-gray-500 mt-1">
              {lang === 'ta' ? 'நடப்பு ஆர்டர்களைக் கண்காணிக்கவும் மற்றும் முந்தைய வாங்குதல்களை நிர்வகிக்கவும்.' : 'Track present shipments, reorder favorites, and manage past purchases.'}
            </p>
          </div>

          {/* Search Your Orders */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchOrders || 'Search all orders or products...'}
              className="w-full bg-white border border-gray-300 rounded-xl pl-10 pr-9 py-2 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 transition-all shadow-xs"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Amazon Quick Pill Tabs & Period Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 pb-3 mb-6">
          {/* Navigation Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-green-800 text-white shadow-xs'
                  : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {lang === 'ta' ? `அனைத்து ஆர்டர்கள் (${orders.length})` : `All Orders (${orders.length})`}
            </button>

            <button
              onClick={() => setActiveTab('active')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'active'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white border border-gray-300 text-amber-800 hover:bg-amber-50/50'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              {lang === 'ta' ? `நடப்பு ஆர்டர்கள் (${activeOrders.length})` : `Active Orders (${activeOrders.length})`}
            </button>

            <button
              onClick={() => setActiveTab('delivered')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'delivered'
                  ? 'bg-green-700 text-white shadow-xs'
                  : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              <CheckCircle className="w-3.5 h-3.5 text-green-600" />
              {lang === 'ta' ? `டெலிவரி ஆனவை (${deliveredOrders.length})` : `Delivered (${deliveredOrders.length})`}
            </button>

            <button
              onClick={() => setActiveTab('cancelled')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'cancelled'
                  ? 'bg-red-700 text-white shadow-xs'
                  : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {lang === 'ta' ? `ரத்து செய்யப்பட்டவை (${cancelledOrders.length})` : `Cancelled (${cancelledOrders.length})`}
            </button>
          </div>

          {/* Time Filter Select */}
          <div className="flex items-center gap-2 text-xs text-gray-500 self-end sm:self-auto">
            <span className="hidden sm:inline">Filter by:</span>
            <select
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value as TimeFilter)}
              className="bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:outline-none focus:border-green-600 cursor-pointer shadow-2xs"
            >
              <option value="all">{lang === 'ta' ? 'அனைத்து காலமும்' : 'All Time'}</option>
              <option value="30days">{lang === 'ta' ? 'கடந்த 30 நாட்கள்' : 'Past 30 Days'}</option>
              <option value="3months">{lang === 'ta' ? 'கடந்த 3 மாதங்கள்' : 'Past 3 Months'}</option>
              <option value="2026">{lang === 'ta' ? 'ஆண்டு 2026' : 'Year 2026'}</option>
            </select>
          </div>
        </div>

        {/* Empty State */}
        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 sm:p-12 text-center shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-green-50 text-green-700 flex items-center justify-center mx-auto mb-4">
              <Package className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-1">
              {searchQuery
                ? (lang === 'ta' ? `"${searchQuery}" க்கு ஆர்டர்கள் எதுவும் இல்லை` : `No orders matching "${searchQuery}"`)
                : activeTab === 'active'
                ? (lang === 'ta' ? 'நடப்பில் ஆர்டர்கள் எதுவும் இல்லை' : 'No active orders in progress')
                : activeTab === 'delivered'
                ? (lang === 'ta' ? 'டெலிவரி செய்யப்பட்ட ஆர்டர்கள் எதுவும் இல்லை' : 'No past delivered orders')
                : (lang === 'ta' ? 'ஆர்டர்கள் எதுவும் இன்னும் இல்லை' : 'No orders placed yet')}
            </h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto mb-6">
              {searchQuery
                ? (lang === 'ta' ? 'எழுத்துப் பிழையைச் சரிபார்க்கவும் அல்லது ஆர்டர் எண் கொண்டு தேடவும்.' : 'Try checking for typos or searching by order number or product name.')
                : activeTab === 'active'
                ? (lang === 'ta' ? 'உங்கள் முந்தைய ஆர்டர்கள் அனைத்தும் பாதுகாப்பாக உங்களை அடைந்துவிட்டன.' : 'All your previous orders have already reached you safely.')
                : (lang === 'ta' ? 'தரமான இயற்கை விவசாய உரங்கள் மற்றும் பொருட்களை கண்டறியுங்கள்.' : 'Discover fresh organic agricultural inputs, cold-pressed oils, and farm supplies.')}
            </p>
            <div className="flex items-center justify-center gap-3">
              {searchQuery && (
                <Button variant="outline" size="sm" onClick={() => setSearchQuery('')}>
                  {lang === 'ta' ? 'தேடலை அழிக்க' : 'Clear Search'}
                </Button>
              )}
              <Button size="sm" onClick={() => navigate('/products')}>
                {lang === 'ta' ? 'தயாரிப்புகளைக் காண்க' : 'Explore Products'}
              </Button>
            </div>
          </div>
        ) : (
          /* Order Cards List (Amazon Style) */
          <div className="space-y-5">
            {filteredOrders.map((o: Order) => {
              const isExpanded = Boolean(expandedOrders[o.id]);
              const currentStep = ORDER_STATUS_CONFIG[o.status]?.step ?? 0;
              const steps = ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'] as const;
              const isDelivered = o.status === 'delivered';
              const isReturnRequested = o.status === 'return_requested';
              const isReturnApproved = o.status === 'return_approved';
              const isReturned = o.status === 'returned';
              const isRefunded = o.status === 'refunded';
              const isCancelled = o.status === 'cancelled';
              const isClosed = isCancelled || isReturned || isRefunded;
              const isActive = !isDelivered && !isClosed && !isReturnRequested && !isReturnApproved;
              const canCancel = o.status === 'placed' || o.status === 'confirmed';

              return (
                <div
                  key={o.id}
                  className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden transition-all hover:border-gray-300"
                >
                  {/* Top Amazon Card Strip */}
                  <div className="bg-gray-50/90 border-b border-gray-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-y-3 text-xs text-gray-600">
                    <div className="flex items-center gap-6 sm:gap-8 flex-wrap">
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-gray-400 tracking-wider">
                          {lang === 'ta' ? 'ஆர்டர் தேதி' : 'Order Placed'}
                        </span>
                        <span className="font-medium text-gray-800">
                          {o.placed_at ? formatDate(o.placed_at) : (lang === 'ta' ? 'சமீபத்தில்' : 'Recently')}
                        </span>
                      </div>

                      <div>
                        <span className="block text-[10px] uppercase font-bold text-gray-400 tracking-wider">
                          {lang === 'ta' ? 'மொத்த தொகை' : 'Total Amount'}
                        </span>
                        <span className="font-bold text-gray-900">
                          {formatPrice(Number(o.total))}
                        </span>
                      </div>

                      <div>
                        <span className="block text-[10px] uppercase font-bold text-gray-400 tracking-wider">
                          {lang === 'ta' ? 'டெலிவரி பெறுபவர்' : 'Ship To'}
                        </span>
                        <span className="font-medium text-green-800 flex items-center gap-1 group relative cursor-pointer">
                          {o.delivery_name}
                          <ChevronDown className="w-3 h-3 text-gray-400 group-hover:text-green-700" />
                          {/* Ship to address popover */}
                          <div className="hidden group-hover:block absolute left-0 top-full mt-1 bg-gray-900 text-white p-3 rounded-xl shadow-xl w-60 z-30 text-[11px] leading-relaxed">
                            <p className="font-bold text-white mb-0.5">{o.delivery_name}</p>
                            <p className="text-gray-300">{o.delivery_address}</p>
                            {o.delivery_village && <p className="text-gray-300">{o.delivery_village}</p>}
                            <p className="text-gray-300">{o.delivery_district}, {o.delivery_state} - {o.delivery_pincode}</p>
                            <p className="text-green-300 mt-1">📞 {o.delivery_phone}</p>
                          </div>
                        </span>
                      </div>
                    </div>

                    {/* Right side: Order Number & Invoice */}
                    <div className="flex items-center gap-3 sm:gap-4 ml-auto">
                      <div className="text-right">
                        <span className="block text-[10px] uppercase font-bold text-gray-400 tracking-wider">
                          {lang === 'ta' ? 'ஆர்டர் எண்' : 'Order #'} {isDelivered ? maskOrderId(o.order_number) : o.order_number}
                        </span>
                        {!isDelivered && (
                          <button
                            onClick={() => handleCopyOrderNumber(o.order_number)}
                            className="text-[11px] text-green-700 hover:text-green-900 font-semibold flex items-center gap-1 cursor-pointer"
                            title="Copy order number"
                          >
                            {copiedOrderId === o.order_number ? (
                              <>
                                <Check className="w-3 h-3 text-green-600" /> {t.copied || 'Copied'}
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> {t.copyId || 'Copy ID'}
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <div className="h-6 w-px bg-gray-200 hidden sm:block" />

                      {!isCancelled ? (
                        <button
                          onClick={() => handleDownloadInvoice(o)}
                          className="text-xs font-semibold text-gray-700 hover:text-green-700 flex items-center gap-1.5 bg-white border border-gray-200 rounded-lg px-2.5 py-1 hover:border-green-300 transition-colors cursor-pointer"
                          title="Download Tax Invoice PDF"
                        >
                          <FileText className="w-3.5 h-3.5 text-green-700" />
                          <span>{lang === 'ta' ? 'ஜிஎஸ்டி ரசீது' : 'Tax Invoice'}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 text-red-500" />
                          {lang === 'ta' ? 'ரத்து செய்யப்பட்டது · ரசீது இல்லை' : 'Cancelled · No Invoice'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Order Status Highlight Banner */}
                  <div className="px-4 sm:px-6 py-4 border-b border-gray-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        {isActive ? (
                          <div className="flex items-center gap-2">
                            <span className="relative flex h-3 w-3">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
                            </span>
                            <span className="font-bold text-base sm:text-lg text-amber-800">
                              {o.status === 'out_for_delivery'
                                ? (lang === 'ta' ? 'டெலிவரிக்கு புறப்பட்டது — இன்று வரும்' : 'Out for Delivery — Arriving Today')
                                : o.status === 'shipped'
                                ? (lang === 'ta' ? 'வழியில் உள்ளது — விரைவில் டெலிவரி' : 'In Transit — Expected Delivery Soon')
                                : o.status === 'packed'
                                ? (lang === 'ta' ? 'பேக் செய்யப்பட்டு அனுப்புவதற்கு தயார்' : 'Order Packed & Preparing for Dispatch')
                                : (lang === 'ta' ? 'ஆர்டர் உறுதி செய்யப்பட்டது' : 'Order Placed & Confirmed')}
                            </span>
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${getStatusBadgeClass(o.status)}`}>
                              {getStatusLabel(o.status, lang)}
                            </span>
                          </div>
                        ) : isDelivered ? (
                          <div className="flex items-center gap-2">
                            <CheckCircle className="w-5 h-5 text-green-600" />
                            <span className="font-bold text-base sm:text-lg text-green-900">
                              {lang === 'ta' ? `டெலிவரி செய்யப்பட்டது ${o.delivered_at ? formatDate(o.delivered_at) : ''}` : `Delivered ${o.delivered_at ? formatDate(o.delivered_at) : ''}`}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full border bg-green-50 text-green-800 border-green-200">
                              {lang === 'ta' ? 'உறுதிப்படுத்தப்பட்ட டெலிவரி' : 'Verified Delivery'}
                            </span>
                          </div>
                        ) : isReturned ? (
                          <div className="flex items-center gap-2">
                            <RotateCcw className="w-5 h-5 text-purple-600" />
                            <span className="font-bold text-base sm:text-lg text-purple-900">
                              {lang === 'ta' ? 'பொருள் திரும்பப் பெறப்பட்டது (Return Successful)' : 'Product Return Received & Successful'}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full border bg-purple-50 text-purple-800 border-purple-200">
                              {lang === 'ta' ? 'ரிட்டர்ன் ஏற்கப்பட்டது' : 'Return Accepted'}
                            </span>
                          </div>
                        ) : isRefunded ? (
                          <div className="flex items-center gap-2">
                            <CheckCircle className="w-5 h-5 text-indigo-600" />
                            <span className="font-bold text-base sm:text-lg text-indigo-900">
                              {lang === 'ta' ? 'பணம் திரும்ப வழங்கப்பட்டது (Refunded)' : 'Refund Completed'}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full border bg-indigo-50 text-indigo-800 border-indigo-200">
                              {lang === 'ta' ? 'ரீஃபண்ட் முடிந்தது' : 'Refunded'}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <AlertCircle className="w-5 h-5 text-red-600" />
                            <span className="font-bold text-base sm:text-lg text-red-800">
                              {lang === 'ta' ? 'ஆர்டர் ரத்து செய்யப்பட்டது' : 'Order Cancelled'}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full border bg-red-50 text-red-700 border-red-200">
                              {lang === 'ta' ? 'ரத்து செய்யப்பட்டது' : 'Cancelled'}
                            </span>
                          </div>
                        )}

                        <p className="text-xs text-gray-500 mt-1">
                          {lang === 'ta' ? 'கட்டணம் செலுத்திய முறை:' : 'Paid via'} <span className="capitalize font-semibold text-gray-700">{o.payment_method?.replace(/_/g, ' ')}</span>
                          {o.razorpay_payment_id && ` (${o.razorpay_payment_id})`}
                        </p>
                      </div>

                      {/* Top Action Buttons (Track, Cancel, Return & Details) */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {isActive && (
                          <Button
                            size="sm"
                            onClick={() => navigate(`/track/${o.id}`)}
                            className="bg-amber-600 hover:bg-amber-700 text-white font-semibold shadow-xs"
                            icon={<Truck className="w-3.5 h-3.5" />}
                          >
                            {lang === 'ta' ? 'நேரலை கண்காணிப்பு' : 'Live Tracking'}
                          </Button>
                        )}

                        {canCancel && (
                          <button
                            onClick={() => setCancellingOrder(o)}
                            className="px-3 py-1.5 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            {lang === 'ta' ? 'ஆர்டரை ரத்து செய்' : 'Cancel Order'}
                          </button>
                        )}

                        {/* 7-Day Return Rule Enforced Dynamically From Delivered Date or fallback date */}
                        {isDelivered && o.status === 'delivered' && (() => {
                          const ret = getReturnStatus(o.delivered_at, o.updated_at || o.created_at);
                          return ret.eligible ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                                ⏱ {ret.text}
                              </span>
                              <button
                                onClick={() => setReturningOrder(o)}
                                className="px-3 py-1.5 rounded-xl border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                              >
                                {lang === 'ta' ? 'பொருளைத் திருப்பி அனுப்பு (7 Days Return)' : 'Return Order (7 Days Return)'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs font-medium text-gray-400 bg-gray-50 border border-gray-200 px-2.5 py-1 rounded-lg">
                              {ret.text || (lang === 'ta' ? 'ரிட்டர்ன் காலம் முடிந்தது (7 நாட்கள்)' : 'Return window closed (7 days expired)')}
                            </span>
                          );
                        })()}

                        {isReturned && (
                          <span className="text-xs font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-lg flex items-center gap-1">
                            <Check className="w-3.5 h-3.5 text-purple-600" />
                            {lang === 'ta' ? '✓ பொருள் திரும்பப் பெறப்பட்டது' : '✓ Product Return Received'}
                          </span>
                        )}

                        {isReturnRequested && (
                          <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-lg flex items-center gap-1">
                            ⏳ {lang === 'ta' ? 'ரிட்டர்ன் கோரப்பட்டது (அட்மின் பரிசீலனை)' : 'Return Requested (Admin Review)'}
                          </span>
                        )}

                        {isReturnApproved && (
                          <span className="text-xs font-bold text-purple-800 bg-purple-100 border border-purple-300 px-2.5 py-1 rounded-lg flex items-center gap-1">
                            🛵 {lang === 'ta' ? 'பிக்அப் ஒதுக்கப்பட்டது' : 'Pickup Scheduled'}
                          </span>
                        )}

                        <button
                          onClick={() => toggleExpand(o.id)}
                          className="px-3 py-1.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          {isExpanded ? (lang === 'ta' ? 'விவரங்களை மறை' : 'Hide Breakdown') : (lang === 'ta' ? 'ஆர்டர் விவரங்கள்' : 'Order Breakdown')}
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* Active Order Progress Stepper */}
                    {!isCancelled && !isReturned && !isRefunded && !isReturnRequested && !isReturnApproved && (
                      <div className="mt-4 pt-4 border-t border-gray-100">
                        <div className="flex items-center justify-between gap-1 overflow-x-auto pb-1 scrollbar-none">
                          {steps.map((s, idx) => {
                            const stepCfg = ORDER_STATUS_CONFIG[s];
                            const done = currentStep >= (stepCfg?.step ?? 0);
                            const isCurrent = currentStep === (stepCfg?.step ?? 0);
                            return (
                              <React.Fragment key={s}>
                                <div className="flex flex-col items-center flex-shrink-0 min-w-[70px]">
                                  <div
                                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                                      done
                                        ? 'bg-green-600 text-white shadow-xs'
                                        : 'bg-gray-100 text-gray-400 border border-gray-200'
                                    } ${isCurrent ? 'ring-2 ring-green-300 scale-105' : ''}`}
                                  >
                                    {done ? '✓' : idx + 1}
                                  </div>
                                  <span
                                    className={`text-[11px] mt-1 text-center font-medium ${
                                      done ? 'text-green-800' : 'text-gray-400'
                                    }`}
                                  >
                                    {getStatusLabel(s, lang)}
                                  </span>
                                </div>
                                <div
                                  className={`h-0.5 flex-1 min-w-[20px] mx-1 transition-all ${
                                    done && currentStep > (stepCfg?.step ?? 0) ? 'bg-green-500' : 'bg-gray-200'
                                  }`}
                                />
                              </React.Fragment>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Return Requested In-Review Notice Box */}
                    {isReturnRequested && (
                      <div className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-full bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-800 font-bold flex-shrink-0 mt-0.5">
                            ⏳
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-amber-950 text-sm">
                                {lang === 'ta' ? 'ரிட்டர்ன் கோரிக்கை சமர்ப்பிக்கப்பட்டது · அட்மின் ஒப்புதல் நிலுவையில் உள்ளது' : 'Return Requested · Awaiting Admin Approval'}
                              </p>
                              <span className="bg-amber-200 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                {lang === 'ta' ? 'பரிசீலனை' : 'In Review'}
                              </span>
                            </div>
                            <p className="text-amber-900">
                              {lang === 'ta'
                                ? `உங்கள் கோரிக்கை பதிவு செய்யப்பட்டுள்ளது (காரணம்: "${o.return_reason || 'பொருள் குறைபாடு'}"). அட்மின் ஒப்புதல் அளித்ததும் டெலிவரி ஏஜென்ட் பிக்அப் செய்ய ஒதுக்கப்படுவார்.`
                                : `Your return request has been submitted (Reason: "${o.return_reason || 'Product dissatisfaction'}"). Once approved by admin, our delivery partner will be dispatched for pickup.`}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Return Approved & Pickup Scheduled Notice Box */}
                    {isReturnApproved && (
                      <div className="mt-4 p-4 rounded-xl bg-purple-50 border border-purple-200 text-xs space-y-3">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-full bg-purple-200 text-purple-900 flex items-center justify-center text-base font-bold flex-shrink-0 mt-0.5">
                            🛵
                          </div>
                          <div className="flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-bold text-purple-950 text-sm">
                                {lang === 'ta' ? 'ரிட்டர்ன் அங்கீகரிக்கப்பட்டது · பிக்அப் பார்ட்னர் ஒதுக்கப்பட்டார்' : 'Return Approved · Pickup Partner Assigned'}
                              </p>
                              <span className="bg-purple-200 text-purple-900 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                {lang === 'ta' ? 'பிக்அப் தயார்' : 'Pickup Ready'}
                              </span>
                            </div>
                            <p className="text-purple-800">
                              {lang === 'ta' ? 'ஒதுக்கப்பட்ட டெலிவரி பார்ட்னர்:' : 'Assigned Delivery Partner:'}{' '}
                              <strong>{o.pickup_agent_name || o.assigned_agent_name || 'Delivery Partner'}</strong>{' '}
                              {o.pickup_agent_phone && `(📞 ${o.pickup_agent_phone})`}
                            </p>
                          </div>
                        </div>

                        {/* OTP Box */}
                        {o.return_otp && (
                          <div className="bg-white border-2 border-purple-300 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-lg">🔑</span>
                              <div>
                                <span className="font-bold text-purple-950 block">
                                  {lang === 'ta' ? 'ரிட்டர்ன் சரிபார்ப்பு OTP' : 'Return Pickup Verification OTP'}
                                </span>
                                <span className="text-[11px] text-gray-500">
                                  {lang === 'ta' ? 'பொருளைக் கொடுக்கும்போது இந்த OTP-ஐ ஏஜென்டிடம் பகிரவும்.' : 'Share this 4-digit code with our pickup agent.'}
                                </span>
                              </div>
                            </div>
                            <div className="bg-purple-50 border border-purple-300 px-3 py-1 rounded-lg text-center self-start sm:self-auto">
                              <span className="font-mono text-lg font-black text-purple-900 tracking-widest">{o.return_otp}</span>
                            </div>
                          </div>
                        )}

                        {/* Refund Notice */}
                        <div className="bg-purple-100/70 border border-purple-200 rounded-xl p-3 text-purple-900 text-[11px]">
                          <p className="font-bold">
                            {o.payment_method === 'cod'
                              ? (lang === 'ta' ? '💵 கேஷ் ஆன் டெலிவரி பணம் திரும்பப் பெறுதல்:' : '💵 Cash on Delivery Handover:')
                              : (lang === 'ta' ? '💳 ஆன்லைன் கட்டணம் திரும்பப் பெறுதல் (3-4 வேலை நாட்கள்):' : '💳 Online Payment Refund (3-4 Business Days):')}
                          </p>
                          <p className="mt-0.5 text-purple-800">
                            {o.payment_method === 'cod'
                              ? (lang === 'ta'
                                  ? `பொருளை ஒப்படைக்கும்போது எங்கள் ஏஜென்ட் ₹${o.total} ரொக்கப் பணத்தை உங்கள் கையில் நேரடியாக தருவார்.`
                                  : `Our delivery partner will collect the package and hand over ₹${o.total} cash directly to you at your doorstep.`)
                              : (lang === 'ta'
                                  ? `பொருட்கள் பிக்அப் செய்யப்பட்டதும் ₹${o.total} உங்கள் மூல வங்கிக் கணக்கிற்கு அனுப்பப்பட்டு 3-4 வேலை நாட்களில் வரவு வைக்கப்படும்.`
                                  : `Upon package pickup, your refund of ₹${o.total} will be initiated and credited to your original payment source within 3-4 business days.`)}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Amazon-Style Returned Notice Box */}
                    {isReturned && (
                      <div className="mt-4 p-4 rounded-xl bg-purple-50/80 border border-purple-200 text-xs">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-full bg-purple-100 border border-purple-200 flex items-center justify-center text-purple-700 flex-shrink-0 mt-0.5">
                            <RotateCcw className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-purple-900 text-sm">
                                {lang === 'ta' ? 'பொருள் திரும்பப் பெறப்பட்டது · வெற்றிகரமான ரிட்டர்ன்' : 'Product Return Received · Return Successful'}
                              </p>
                              <span className="bg-purple-200 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                {lang === 'ta' ? 'முடிக்கப்பட்டது' : 'Completed'}
                              </span>
                            </div>
                            <p className="text-purple-800">
                              {o.payment_method === 'cod'
                                ? (lang === 'ta'
                                    ? `பொருட்கள் ஏஜென்டால் பெறப்பட்டுவிட்டது. ₹${o.total} ரொக்கப் பணம் உங்கள் கையில் வழங்கப்பட்டுவிட்டது.`
                                    : `Items have been collected by our delivery partner. ₹${o.total} cash refund has been handed over to you at your doorstep.`)
                                : (lang === 'ta'
                                    ? `பொருட்கள் ஏஜென்டால் பெறப்பட்டுவிட்டது. ₹${o.total} பணம் உங்கள் கணக்கிற்கு திரும்ப அனுப்பும் செயல்முறை தொடங்கப்பட்டுள்ளது. 3-4 வேலை நாட்களில் உங்கள் வங்கிக் கணக்கில் வரவு வைக்கப்படும்.`
                                    : `Items have been collected. Your refund of ₹${o.total} has been initiated and will be credited to your bank account / source within 3-4 business days.`)}
                            </p>
                            <p className="text-gray-600 text-[11px]">
                              {lang === 'ta'
                                ? 'இந்த பொருளை மறுபடியும் ஆர்டர் செய்ய விரும்பினால் கீழே உள்ள "Buy it again" பொத்தானை அழுத்தவும். புதிய ஆர்டர் புதிதாக (Step 1) ஆரம்பமாகும்.'
                                : 'If you wish to purchase this item again, click "Buy it again" below. Your new order will be created fresh from Step 1.'}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Amazon-Style Cancelled Notice Box */}
                    {isCancelled && (
                      <div className="mt-4 p-3.5 rounded-xl bg-red-50/70 border border-red-200/80 text-xs">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
                          <div className="space-y-1">
                            <p className="font-bold text-red-900">
                              Order Cancelled {o.cancelled_at ? `on ${formatDate(o.cancelled_at)}` : ''}
                            </p>
                            <p className="text-red-700">
                              {o.status_history?.find((h) => h.status === 'cancelled')?.note
                                ? `Reason: ${o.status_history.find((h) => h.status === 'cancelled')?.note}`
                                : 'This order was cancelled before dispatch.'}
                            </p>
                            <p className="text-gray-600 text-[11px]">
                              {o.payment_method === 'cod'
                                ? 'No amount was charged (Cash on Delivery).'
                                : 'Online payment refund will be credited back to your original payment method within 5-7 business days.'}
                              {' '}Tax invoice is voided and not generated. Items have been restored to inventory.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Items List Rows */}
                  <div className="p-4 sm:p-6 divide-y divide-gray-100">
                    {o.items?.map((item, idx) => (
                      <div key={idx} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          {/* Product Thumbnail */}
                          <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gray-50 border border-gray-200 rounded-xl p-1.5 flex items-center justify-center flex-shrink-0 overflow-hidden">
                            {item.product_image ? (
                              <img
                                src={item.product_image}
                                alt={item.product_name}
                                className="w-full h-full object-contain"
                                onError={(e) => {
                                  // Fallback placeholder
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              <Package className="w-8 h-8 text-green-600 opacity-60" />
                            )}
                          </div>

                          {/* Product Info */}
                          <div>
                            <h4 className="font-semibold text-gray-900 text-sm sm:text-base hover:text-green-700 transition-colors">
                              {item.product_name}
                            </h4>
                            <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                              {item.pack_size && (
                                <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md font-medium">
                                  {item.pack_size}
                                </span>
                              )}
                              <span>Qty: <b className="text-gray-800">{item.quantity}</b></span>
                              <span>·</span>
                              <span className="font-bold text-gray-900">{formatPrice(Number(item.total_price))}</span>
                              <span className="text-[11px] text-gray-400">({formatPrice(Number(item.unit_price))} / unit)</span>
                            </div>
                          </div>
                        </div>

                        {/* Action Buttons: Rate & Review & Buy Again */}
                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
                          {/* Rate & Review Button (Blocked if order was returned) */}
                          {o.status === 'returned' || o.status === 'refunded' || o.status === 'return_requested' || o.status === 'return_approved' || (o as any).returnStatus === 'completed' || (o as any).return_status === 'completed' ? (
                            <span
                              className="px-3 py-1.5 bg-gray-100 text-gray-500 border border-gray-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                              title={lang === 'ta' ? 'இந்த தயாரிப்பு திருப்பித் தரப்பட்டதால் மதிப்பாய்வு எழுத இயலாது' : 'Reviews are not permitted for returned items'}
                            >
                              <AlertCircle className="w-3.5 h-3.5 text-gray-400" />
                              {lang === 'ta' ? 'திரும்பப் பெறப்பட்டது · மதிப்பாய்வு இல்லை' : 'Returned · Review Disabled'}
                            </span>
                          ) : (
                            <button
                              onClick={() => {
                                setReviewingItem({
                                  productId: item.product_id || '',
                                  productName: item.product_name,
                                  productImage: item.product_image,
                                  orderId: o.id,
                                  orderNumber: o.order_number,
                                });
                                setReviewRating(5);
                                setReviewHoverRating(0);
                                setReviewComment('');
                              }}
                              className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                              title="Rate & Review this product (1 to 5 stars)"
                            >
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              Rate & Review
                            </button>
                          )}

                          <button
                            onClick={() => handleBuyAgain(item)}
                            className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                            title="Re-order this item immediately"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                            Buy it again
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Expanded Breakdown & Financial Details */}
                  {isExpanded && (
                    <div className="bg-gray-50/70 border-t border-gray-200 p-4 sm:p-6 text-xs text-gray-700">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Delivery address info */}
                        <div className="bg-white p-4 rounded-xl border border-gray-200">
                          <h5 className="font-bold text-gray-900 mb-2 flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 text-green-700" /> Delivery Address
                          </h5>
                          <p className="font-semibold text-gray-800">{o.delivery_name}</p>
                          <p className="text-gray-600 mt-0.5">{o.delivery_address}</p>
                          {o.delivery_village && <p className="text-gray-500">{o.delivery_village}</p>}
                          <p className="text-gray-600">{o.delivery_district}, {o.delivery_state} - {o.delivery_pincode}</p>
                          <p className="text-gray-600 mt-1">Phone: {o.delivery_phone}</p>
                          {o.delivery_email && <p className="text-gray-500">Email: {o.delivery_email}</p>}
                        </div>

                        {/* Payment & Order Summary */}
                        <div className="bg-white p-4 rounded-xl border border-gray-200 space-y-2">
                          <h5 className="font-bold text-gray-900 mb-2 flex items-center justify-between">
                            <span>Payment Summary</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getPaymentStatusBadgeClass(o.payment_status)}`}>
                              {getPaymentStatusLabel(o.payment_status)}
                            </span>
                          </h5>
                          <div className="flex justify-between text-gray-600">
                            <span>Items Subtotal:</span>
                            <span>{formatPrice(Number(o.subtotal))}</span>
                          </div>
                          {Number(o.discount) > 0 && (
                            <div className="flex justify-between text-green-700 font-medium">
                              <span>Promo / Tier Savings:</span>
                              <span>- {formatPrice(Number(o.discount))}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-gray-600">
                            <span>Delivery Fee:</span>
                            <span>{Number(o.delivery_charge) === 0 ? 'FREE' : formatPrice(Number(o.delivery_charge))}</span>
                          </div>
                          <div className="pt-2 border-t border-gray-100 flex justify-between font-bold text-gray-900 text-sm">
                            <span>Grand Total:</span>
                            <span className="text-green-800">{formatPrice(Number(o.total))}</span>
                          </div>
                        </div>
                      </div>

                      {/* Download bill action or Cancelled state */}
                      <div className="mt-4 pt-3 border-t border-gray-200 flex justify-end">
                        {!isCancelled ? (
                          <button
                            onClick={() => handleDownloadInvoice(o)}
                            className="text-green-700 hover:text-green-900 font-bold flex items-center gap-1.5 cursor-pointer text-xs"
                          >
                            <FileText className="w-4 h-4" /> Download Official PDF Bill
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs text-red-600 font-semibold bg-red-50 px-3 py-1.5 rounded-lg border border-red-200">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Tax invoice is voided and not available for cancelled orders.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* Cancel Order Confirmation Modal */}
      <Modal
        open={Boolean(cancellingOrder)}
        onClose={() => setCancellingOrder(null)}
        title="Cancel Your Order"
      >
        {cancellingOrder && (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-xs text-amber-900">
              <p className="font-bold">Are you sure you want to cancel Order #{cancellingOrder.order_number}?</p>
              <p className="mt-1">The items will be restocked to inventory. If you paid online, our team will initiate your refund.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Reason for cancellation
              </label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-800 focus:outline-none focus:border-green-600"
              >
                <option value="Found a better price / changed mind">Found a better price / changed mind</option>
                <option value="Ordered by mistake">Ordered by mistake</option>
                <option value="Delivery time is too long">Delivery time is too long</option>
                <option value="Need to change shipping address">Need to change shipping address</option>
                <option value="Other reason">Other reason</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCancellingOrder(null)}
              >
                Keep Order
              </Button>
              <Button
                size="sm"
                className="bg-red-600 hover:bg-red-700 text-white"
                loading={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate({ orderId: cancellingOrder.id, reason: cancelReason })}
              >
                Confirm Cancellation
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Return Order Modal (7-Day Policy) */}
      <Modal
        open={Boolean(returningOrder)}
        onClose={() => setReturningOrder(null)}
        title={lang === 'ta' ? 'டெலிவரி செய்யப்பட்ட ஆர்டரை திரும்ப அனுப்புதல் (7 நாட்கள் பாலிசி)' : 'Return Delivered Order (7-Day Policy)'}
      >
        {returningOrder && (
          <div className="space-y-4">
            <div className="bg-green-50 border border-green-200 p-3 rounded-xl text-xs text-green-900">
              <p className="font-bold">
                {lang === 'ta' ? 'ஆர்டர் எண்' : 'Return Order'} #{returningOrder.order_number}
              </p>
              <p className="mt-1">
                {lang === 'ta'
                  ? `டெலிவரி செய்யப்பட்ட தேதி: ${returningOrder.delivered_at ? formatDate(returningOrder.delivered_at) : 'சமீபத்தில்'}. உங்கள் ஆர்டர் 7 நாட்களுக்குள் திரும்ப அனுப்பும் காலக்கெடுவுக்குள் உள்ளது. எங்கள் பிக்அப் ஏஜென்ட் பொருட்களை உங்களிடமிருந்து பெற்றுக்கொள்வார்.`
                  : `Delivered on ${returningOrder.delivered_at ? formatDate(returningOrder.delivered_at) : 'recently'}. Your order is within the 7-day return window. Our pickup agent will collect the items.`}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {lang === 'ta' ? 'திரும்ப அனுப்புவதற்கான காரணம் *' : 'Reason for return *'}
              </label>
              <select
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-800 focus:outline-none focus:border-green-600"
              >
                <option value="Damaged or defective product">
                  {lang === 'ta' ? 'பொருள் சேதமடைந்துள்ளது அல்லது குறைபாடு உள்ளது' : 'Damaged or defective product'}
                </option>
                <option value="Incorrect item received">
                  {lang === 'ta' ? 'தவறான பொருள் வழங்கப்பட்டுள்ளது' : 'Incorrect item received'}
                </option>
                <option value="Quality not as expected">
                  {lang === 'ta' ? 'தரம் திருப்திகரமாக இல்லை' : 'Quality not as expected'}
                </option>
                <option value="Packaging seal was broken">
                  {lang === 'ta' ? 'பேக்கேஜிங் சீல் உடைக்கப்பட்டிருந்தது' : 'Packaging seal was broken'}
                </option>
                <option value="Other reason">
                  {lang === 'ta' ? 'மற்ற காரணங்கள்' : 'Other reason'}
                </option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setReturningOrder(null)}
              >
                {lang === 'ta' ? 'ஆர்டரை வைத்திருக்கவும்' : 'Keep Order'}
              </Button>
              <Button
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white"
                loading={returnMutation.isPending}
                onClick={() => returnMutation.mutate({ orderId: returningOrder.id, reason: returnReason })}
              >
                {lang === 'ta' ? 'ரிட்டர்ன் கோரிக்கையை அனுப்பு' : 'Submit Return Request'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
      {/* Rate & Review Purchased Product Modal */}
      <Modal
        open={Boolean(reviewingItem)}
        onClose={() => setReviewingItem(null)}
        title="Rate & Review Purchased Product"
      >
        {reviewingItem && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!reviewingItem.productId) {
                toast.error('Product details not found.');
                return;
              }
              if (!reviewComment.trim()) {
                toast.error('Please write a brief comment describing your experience.');
                return;
              }
              setSubmittingReview(true);
              try {
                await productService.submitReview(reviewingItem.productId, {
                  rating: reviewRating,
                  comment: reviewComment.trim(),
                  productName: reviewingItem.productName,
                });
                toast.success(`⭐ Thank you! Your ${reviewRating}-star review for "${reviewingItem.productName}" has been submitted!`);
                queryClient.invalidateQueries({ queryKey: ['product'] });
                queryClient.invalidateQueries({ queryKey: ['products'] });
                queryClient.invalidateQueries({ queryKey: ['product-reviews', reviewingItem.productId] });
                queryClient.invalidateQueries({ queryKey: ['my-orders'] });
                queryClient.invalidateQueries({ queryKey: ['orders'] });
                setReviewingItem(null);
              } catch (err: any) {
                toast.error(err.response?.data?.message || err.message || 'Failed to submit review.');
              } finally {
                setSubmittingReview(false);
              }
            }}
            className="space-y-4"
          >
            {/* Product summary card */}
            <div className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-xl">
              <div className="w-12 h-12 bg-white rounded-lg border border-gray-200 p-1 flex items-center justify-center flex-shrink-0 overflow-hidden">
                {reviewingItem.productImage ? (
                  <img
                    src={reviewingItem.productImage}
                    alt={reviewingItem.productName}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <Package className="w-6 h-6 text-green-600 opacity-60" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-bold text-gray-900 text-sm truncate">{reviewingItem.productName}</h4>
                <p className="text-xs text-gray-500">Order #{reviewingItem.orderNumber} · Verified Purchase</p>
              </div>
            </div>

            {/* 5-Star Rating Selector */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-2">
                Overall Rating (out of 5) <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= (reviewHoverRating || reviewRating);
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        onMouseEnter={() => setReviewHoverRating(star)}
                        onMouseLeave={() => setReviewHoverRating(0)}
                        className="p-1 text-2xl transition-transform hover:scale-115 focus:outline-none cursor-pointer"
                        title={`${star} Star${star > 1 ? 's' : ''}`}
                      >
                        <span className={active ? 'text-amber-400' : 'text-gray-200'}>
                          ★
                        </span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs font-bold text-gray-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                  {reviewRating === 5 && '🌟 5 Stars – Excellent'}
                  {reviewRating === 4 && '😊 4 Stars – Very Good'}
                  {reviewRating === 3 && '🙂 3 Stars – Good'}
                  {reviewRating === 2 && '😐 2 Stars – Fair'}
                  {reviewRating === 1 && '😞 1 Star – Poor'}
                </span>
              </div>
            </div>

            {/* Review Comment Textarea */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Your Review & Performance Feedback <span className="text-red-500">*</span>
              </label>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={4}
                required
                placeholder="Share your experience: How did this product perform on your crop, soil quality, or yield?"
                className="w-full bg-white border border-gray-200 rounded-xl p-3 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 shadow-2xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReviewingItem(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-green-700 hover:bg-green-800 text-white font-semibold"
                loading={submittingReview}
              >
                Submit Review
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
