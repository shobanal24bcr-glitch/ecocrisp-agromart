import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, ShoppingCart, AlertTriangle, FileText, MessageSquare,
  CheckCheck, ChevronRight, X, Sparkles, Clock, UserPlus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { timeAgo } from '../../utils';
import type { Order, Product, BulkRequest } from '../../types';

interface AdminNotificationItem {
  id: string;
  type: 'order' | 'stock' | 'bulk' | 'contact' | 'customer';
  title: string;
  description: string;
  time: string;
  link: string;
  isRead: boolean;
  severity?: 'info' | 'warning' | 'urgent';
}

interface Props {
  orders: Order[];
  products: Product[];
  bulkReqs: BulkRequest[];
  contactMsgs: any[];
  customers?: any[];
  onDismissBadge?: (type: string) => void;
}

export function AdminNotificationDropdown({ orders, products, bulkReqs, contactMsgs, customers = [], onDismissBadge }: Props) {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ecocrisp_admin_read_notifs') || '[]');
    } catch {
      return [];
    }
  });
  const [filter, setFilter] = useState<'all' | 'orders' | 'stock'>('all');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Save read notification IDs
  useEffect(() => {
    localStorage.setItem('ecocrisp_admin_read_notifs', JSON.stringify(readIds));
  }, [readIds]);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  // Aggregate all notifications
  const notifications: AdminNotificationItem[] = [];

  // 1. Orders (pending or newly placed)
  orders.forEach((o) => {
    if (o.status === 'placed' || o.status === 'confirmed') {
      const isPending = o.status === 'placed';
      notifications.push({
        id: `order-${o.id}`,
        type: 'order',
        title: isPending ? `New Order #${o.order_number}` : `Order #${o.order_number} Confirmed`,
        description: `${o.delivery_name} · ₹${Number(o.total || 0).toLocaleString('en-IN')} (${o.payment_method?.toUpperCase() || 'COD'})`,
        time: o.placed_at || o.created_at,
        link: '/admin/orders',
        isRead: readIds.includes(`order-${o.id}`),
        severity: isPending ? 'urgent' : 'info',
      });
    }
  });

  // 2. Low stock products (< 10 units threshold)
  products.forEach((p) => {
    if (p.stock < 10) {
      const isOOS = p.stock === 0;
      notifications.push({
        id: `stock-${p.id}`,
        type: 'stock',
        title: isOOS ? `Out of Stock: ${p.name}` : `⚠️ Low Stock Alert: ${p.name}`,
        description: isOOS ? '0 units left in inventory. Restock required immediately!' : `Only ${p.stock} units left in stock (Below 10 threshold).`,
        time: p.updated_at || p.created_at,
        link: '/admin/inventory',
        isRead: readIds.includes(`stock-${p.id}`),
        severity: isOOS ? 'urgent' : 'warning',
      });
    }
  });

  // 3. New Customer Registrations
  customers.slice(0, 10).forEach((c) => {
    notifications.push({
      id: `customer-${c._id || c.id}`,
      type: 'customer',
      title: `New Customer: ${c.name || 'Farmer'}`,
      description: `${c.email} · Registered ${c.phone ? '· ' + c.phone : ''}`,
      time: c.createdAt || c.created_at || new Date().toISOString(),
      link: '/admin/customers',
      isRead: readIds.includes(`customer-${c._id || c.id}`),
      severity: 'info',
    });
  });

  // 3. Bulk Requests
  bulkReqs.forEach((r) => {
    if (r.status === 'pending') {
      notifications.push({
        id: `bulk-${r.id}`,
        type: 'bulk',
        title: `Bulk Request: ${r.product || 'Agri Products'}`,
        description: `Requested by ${r.contact || 'Customer'} (${r.quantity || 'Wholesale'})`,
        time: r.created_at,
        link: '/admin/bulk',
        isRead: readIds.includes(`bulk-${r.id}`),
        severity: 'warning',
      });
    }
  });

  // 4. Contact messages
  contactMsgs.forEach((m) => {
    if (m.status === 'pending') {
      notifications.push({
        id: `contact-${m._id || m.id}`,
        type: 'contact',
        title: `New Message from ${m.name || 'Farmer'}`,
        description: m.subject || m.message?.slice(0, 50) || 'Support question received.',
        time: m.createdAt || m.created_at,
        link: '/admin/contact',
        isRead: readIds.includes(`contact-${m._id || m.id}`),
        severity: 'info',
      });
    }
  });

  // Sort by newest first
  notifications.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllAsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadIds(allIds);
    if (onDismissBadge) onDismissBadge('all');
    toast.success('All notifications marked as read');
  };

  const markSingleRead = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!readIds.includes(id)) {
      setReadIds((prev) => [...prev, id]);
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'orders') return n.type === 'order';
    if (filter === 'stock') return n.type === 'stock';
    return true;
  });

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open notifications"
        className={`relative w-9 h-9 flex items-center justify-center rounded-xl transition-all ${
          open
            ? 'bg-green-100 text-green-800 ring-2 ring-green-600/30'
            : 'hover:bg-gray-100 text-gray-500 hover:text-gray-900'
        }`}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center animate-pulse border-2 border-white shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {open && (
        <div className="absolute right-0 mt-2.5 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-gray-200 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          {/* Header */}
          <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-gray-900 text-sm">Notifications</h3>
              {unreadCount > 0 && (
                <span className="bg-red-100 text-red-700 text-[11px] font-bold px-2 py-0.5 rounded-full">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="text-xs text-green-700 hover:text-green-800 font-semibold flex items-center gap-1 hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex gap-1.5 p-2.5 border-b border-gray-100 bg-white text-xs overflow-x-auto">
            {[
              { id: 'all', label: `All (${notifications.length})` },
              { id: 'orders', label: 'Orders' },
              { id: 'stock', label: 'Stock Alerts' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id as any)}
                className={`px-3 py-1 rounded-lg font-medium whitespace-nowrap transition-all ${
                  filter === tab.id
                    ? 'bg-green-700 text-white shadow-xs'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* List */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-gray-100">
            {filteredNotifications.length === 0 ? (
              <div className="p-8 text-center">
                <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-3 text-green-600">
                  <Sparkles className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-gray-800">All caught up!</p>
                <p className="text-xs text-gray-400 mt-1">No notifications in this category.</p>
              </div>
            ) : (
              filteredNotifications.map((notif) => {
                const getIcon = () => {
                  switch (notif.type) {
                    case 'order':
                      return <ShoppingCart className="w-4 h-4 text-green-700" />;
                    case 'stock':
                      return <AlertTriangle className="w-4 h-4 text-amber-600" />;
                    case 'bulk':
                      return <FileText className="w-4 h-4 text-blue-600" />;
                    case 'contact':
                      return <MessageSquare className="w-4 h-4 text-purple-600" />;
                    case 'customer':
                      return <UserPlus className="w-4 h-4 text-emerald-600" />;
                  }
                };

                const getBg = () => {
                  switch (notif.type) {
                    case 'order':
                      return 'bg-green-50 border-green-100';
                    case 'stock':
                      return 'bg-amber-50 border-amber-100';
                    case 'bulk':
                      return 'bg-blue-50 border-blue-100';
                    case 'contact':
                      return 'bg-purple-50 border-purple-100';
                    case 'customer':
                      return 'bg-emerald-50 border-emerald-100';
                  }
                };

                return (
                  <div
                    key={notif.id}
                    onClick={() => {
                      markSingleRead(notif.id);
                      setOpen(false);
                      navigate(notif.link);
                    }}
                    className={`p-3.5 flex items-start gap-3 hover:bg-gray-50/90 cursor-pointer transition-colors relative group ${
                      !notif.isRead ? 'bg-green-50/30' : 'bg-white'
                    }`}
                  >
                    {/* Unread indicator */}
                    {!notif.isRead && (
                      <span className="absolute left-1.5 top-5 w-1.5 h-1.5 rounded-full bg-green-600" />
                    )}

                    {/* Icon Box */}
                    <div className={`w-8 h-8 rounded-xl border flex items-center justify-center flex-shrink-0 mt-0.5 ${getBg()}`}>
                      {getIcon()}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0 pr-2">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <p className={`text-xs truncate ${!notif.isRead ? 'font-bold text-gray-900' : 'font-semibold text-gray-700'}`}>
                          {notif.title}
                        </p>
                        <span className="text-[10px] text-gray-400 whitespace-nowrap flex items-center gap-0.5">
                          <Clock className="w-2.5 h-2.5" /> {timeAgo(notif.time)}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">
                        {notif.description}
                      </p>
                    </div>

                    {/* Arrow action */}
                    <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-green-700 group-hover:translate-x-0.5 transition-all flex-shrink-0 mt-2" />
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-2.5 border-t border-gray-100 bg-gray-50 text-center">
            <button
              onClick={() => {
                setOpen(false);
                navigate('/admin/orders');
              }}
              className="text-xs font-semibold text-green-700 hover:text-green-800"
            >
              View Orders Management →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
