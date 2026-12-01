import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';
import toast from 'react-hot-toast';

const SOCKET_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '')
  : 'http://localhost:5000';

interface AdminUpdatePayload {
  entity: 'news' | 'products' | 'categories' | 'inventory' | 'orders' | 'offers' | 'bulk_requests' | 'settings' | 'contact_messages' | 'delivery_agents' | 'all';
  action: 'create' | 'update' | 'delete' | 'bulk';
  data?: unknown;
  timestamp?: string;
}

export function useAdminSocket(enabled: boolean = true) {
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });
    socketRef.current = socket;

    const invalidateCategories = () => {
      queryClient.invalidateQueries({ queryKey: ['categories-all'] });
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    };

    const invalidateProducts = () => {
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-product'] });
      queryClient.invalidateQueries({ queryKey: ['product'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['admin-product-sales-report'] });
      queryClient.invalidateQueries({ queryKey: ['admin-product-sales-comparison'] });
      queryClient.invalidateQueries({ queryKey: ['admin-product-sales-trends'] });
    };

    const invalidateOrders = () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
      queryClient.invalidateQueries({ queryKey: ['admin-db-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-product-sales-report'] });
      queryClient.invalidateQueries({ queryKey: ['admin-product-sales-comparison'] });
      queryClient.invalidateQueries({ queryKey: ['admin-product-sales-trends'] });
      queryClient.invalidateQueries({ queryKey: ['admin-delivery-agents'] });
    };

    const invalidateOffers = () => {
      queryClient.invalidateQueries({ queryKey: ['admin-offers'] });
      queryClient.invalidateQueries({ queryKey: ['offers'] });
    };

    const invalidateNews = () => {
      queryClient.invalidateQueries({ queryKey: ['admin-news'] });
      queryClient.invalidateQueries({ queryKey: ['news'] });
      queryClient.invalidateQueries({ queryKey: ['admin-article'] });
      queryClient.invalidateQueries({ queryKey: ['article'] });
    };

    const invalidateContactMessages = () => {
      queryClient.invalidateQueries({ queryKey: ['admin-contact-messages'] });
      queryClient.invalidateQueries({ queryKey: ['my-contact-messages'] });
    };

    const invalidateBulk = () => {
      queryClient.invalidateQueries({ queryKey: ['admin-bulk'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    };

    socket.on('connect', () => {
      socket.emit('admin:join');
    });

    // ── Broad Admin Updates ──────────────────────────────────────────────
    socket.on('admin:update', (payload: AdminUpdatePayload) => {
      const { entity } = payload;

      if (entity === 'categories') {
        invalidateCategories();
      } else if (entity === 'products' || entity === 'inventory') {
        invalidateProducts();
      } else if (entity === 'orders') {
        invalidateOrders();
      } else if (entity === 'delivery_agents') {
        queryClient.invalidateQueries({ queryKey: ['admin-delivery-agents'] });
      } else if (entity === 'offers') {
        invalidateOffers();
      } else if (entity === 'news') {
        invalidateNews();
      } else if (entity === 'bulk_requests') {
        invalidateBulk();
      } else if (entity === 'contact_messages') {
        invalidateContactMessages();
      } else if (entity === 'settings') {
        queryClient.invalidateQueries({ queryKey: ['admin-contact'] });
        queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      } else {
        // 'all' or fallback
        queryClient.invalidateQueries();
      }
    });

    // ── Direct Event Listeners (Universal live sync) ─────────────────────
    socket.on('category:update', invalidateCategories);
    socket.on('product:update', invalidateProducts);
    socket.on('product:stock_update', invalidateProducts);
    socket.on('product:delete', invalidateProducts);
    socket.on('order:update', invalidateOrders);
    socket.on('bulk:update', invalidateBulk);
    socket.on('offer:update', invalidateOffers);
    socket.on('news:update', invalidateNews);
    socket.on('contact:update', invalidateContactMessages);

    // ── Live Notification: New Order ─────────────────────────────────────
    socket.on('admin:new_order', (order: { id?: string; orderNumber?: string; totalAmount?: number; customerName?: string }) => {
      toast.success(
        `📦 New Order Received! ${order.orderNumber ? `#${order.orderNumber}` : ''} ${order.totalAmount ? `(₹${order.totalAmount})` : ''} ${order.customerName ? `by ${order.customerName}` : ''}`,
        {
          duration: 8000,
          style: {
            borderRadius: '16px',
            background: '#064e3b',
            color: '#ffffff',
            fontWeight: '600',
            border: '1px solid #10b981',
          },
        }
      );
      invalidateOrders();
    });

    // ── Live Notification: New Bulk Request ──────────────────────────────
    socket.on('admin:new_bulk', (bulk: { customerName?: string; productName?: string; quantity?: number; orderAmount?: number }) => {
      toast(
        `🌾 New Bulk Request: ${bulk.quantity ? `${bulk.quantity} units of ` : ''}"${bulk.productName || 'Product'}" by ${bulk.customerName || 'Customer'} ${bulk.orderAmount ? `(₹${bulk.orderAmount})` : ''}`,
        {
          icon: '📋',
          duration: 8000,
          style: {
            borderRadius: '16px',
            background: '#1e293b',
            color: '#ffffff',
            fontWeight: '600',
            border: '1px solid #38bdf8',
          },
        }
      );
      invalidateBulk();
    });

    // ── Live Notification: Order Status / Return Update ──────────────────
    socket.on('admin:order_update', (order: { orderNumber?: string; status?: string; isReturned?: boolean }) => {
      if (order.status === 'returned' || order.isReturned) {
        toast(
          `🔄 Order Return Requested: Order #${order.orderNumber || ''}`,
          {
            icon: '⚠️',
            duration: 8000,
            style: {
              borderRadius: '16px',
              background: '#78350f',
              color: '#ffffff',
              fontWeight: '600',
              border: '1px solid #f59e0b',
            },
          }
        );
      } else {
        toast(
          `🚚 Order Status: #${order.orderNumber || ''} is now ${order.status?.toUpperCase() || 'updated'}`,
          {
            icon: 'ℹ️',
            duration: 5000,
            style: {
              borderRadius: '16px',
              background: '#1e293b',
              color: '#ffffff',
              fontWeight: '600',
              border: '1px solid #94a3b8',
            },
          }
        );
      }
      invalidateOrders();
    });

    // ── Live Notification: New Customer Registration ─────────────────────
    socket.on('admin:new_customer', (customer: { id: string; name: string; email: string; phone?: string }) => {
      toast.success(
        `🎉 New Customer Registered: ${customer.name || 'Farmer'} (${customer.email})`,
        {
          duration: 7000,
          style: {
            borderRadius: '16px',
            background: '#14532d',
            color: '#ffffff',
            fontWeight: '600',
            border: '1px solid #22c55e',
          },
        }
      );
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
    });

    // ── Live Notification: Low Stock Alert (< 10 units) ──────────────────
    socket.on('admin:low_stock', (product: { id: string; name: string; stock: number }) => {
      toast.error(
        `⚠️ Low Stock Alert: "${product.name}" has only ${product.stock} units left in stock!`,
        {
          duration: 8000,
          style: {
            borderRadius: '16px',
            background: '#7f1d1d',
            color: '#ffffff',
            fontWeight: '600',
            border: '1px solid #ef4444',
          },
        }
      );
      invalidateProducts();
    });

    return () => {
      socket.emit('admin:leave');
      socket.off('category:update', invalidateCategories);
      socket.off('product:update', invalidateProducts);
      socket.off('product:stock_update', invalidateProducts);
      socket.off('product:delete', invalidateProducts);
      socket.off('order:update', invalidateOrders);
      socket.off('bulk:update', invalidateBulk);
      socket.off('offer:update', invalidateOffers);
      socket.off('news:update', invalidateNews);
      socket.off('contact:update', invalidateContactMessages);
      socket.off('admin:new_order');
      socket.off('admin:new_bulk');
      socket.off('admin:order_update');
      socket.off('admin:new_customer');
      socket.off('admin:low_stock');
      socket.disconnect();
      socketRef.current = null;
    };
  }, [enabled, queryClient]);
}
