import React, { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const SOCKET_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '')
  : 'http://localhost:5000';

export function useCustomerSocket(enabled: boolean = true) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const socketRef = useRef<Socket | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!enabled) return;

    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      if (user?.id) {
        socket.emit('user:join', user.id);
      }
    });

    // 1. Live back-in-stock broadcast to customers
    socket.on('product:back_in_stock', (data: { id: string; name: string; slug: string; stock: number }) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['product', data.slug] });

      toast(
        (t) => (
          <div
            onClick={() => {
              toast.dismiss(t.id);
              navigate(`/products/${data.slug}`);
            }}
            className="cursor-pointer"
          >
            <p className="font-bold text-sm text-green-900 flex items-center gap-1.5">
              🌱 Back in Stock!
            </p>
            <p className="text-xs text-gray-700 mt-0.5">
              <span className="font-semibold text-green-700">{data.name}</span> is available now.
            </p>
            <p className="text-[11px] text-green-600 font-semibold mt-1">
              Click to view product →
            </p>
          </div>
        ),
        {
          duration: 6000,
          position: 'bottom-right',
          style: {
            background: '#f0fdf4',
            border: '1px solid #86efac',
            padding: '12px 16px',
            borderRadius: '16px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
          },
        }
      );
    });

    // 2. Real-time categories changes (AI Assistant / Admin created or updated)
    const handleCategoryChange = () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    };
    socket.on('category:update', handleCategoryChange);

    // 3. Real-time product & stock changes
    const handleProductChange = () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['product'] });
    };
    socket.on('product:update', handleProductChange);
    socket.on('product:stock_update', handleProductChange);
    socket.on('product:delete', handleProductChange);

    // 4. Real-time news & advisories
    const handleNewsChange = () => {
      queryClient.invalidateQueries({ queryKey: ['news'] });
      queryClient.invalidateQueries({ queryKey: ['article'] });
    };
    socket.on('news:update', handleNewsChange);

    // 5. Real-time offers
    const handleOfferChange = () => {
      queryClient.invalidateQueries({ queryKey: ['offers'] });
    };
    socket.on('offer:update', handleOfferChange);

    // 6. Global admin broadcast handler
    socket.on('admin:update', (payload: any) => {
      const entity = payload?.entity;
      if (entity === 'categories') {
        queryClient.invalidateQueries({ queryKey: ['categories'] });
        queryClient.invalidateQueries({ queryKey: ['products'] });
      } else if (entity === 'products' || entity === 'inventory') {
        queryClient.invalidateQueries({ queryKey: ['products'] });
        queryClient.invalidateQueries({ queryKey: ['product'] });
      } else if (entity === 'news') {
        queryClient.invalidateQueries({ queryKey: ['news'] });
        queryClient.invalidateQueries({ queryKey: ['article'] });
      } else if (entity === 'offers') {
        queryClient.invalidateQueries({ queryKey: ['offers'] });
      } else if (entity === 'orders') {
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      } else if (entity === 'contact_messages') {
        queryClient.invalidateQueries({ queryKey: ['my-contact-messages'] });
      }
    });

    // 7. Personal in-app notification
    socket.on('notification:new', (notif: any) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success(notif.title || 'New notification received', {
        position: 'bottom-right',
      });
    });

    // 8. Live order status updates
    socket.on('order:update', () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    });

    return () => {
      if (user?.id) {
        socket.emit('user:leave', user.id);
      }
      socket.off('category:update', handleCategoryChange);
      socket.off('product:update', handleProductChange);
      socket.off('product:stock_update', handleProductChange);
      socket.off('product:delete', handleProductChange);
      socket.off('news:update', handleNewsChange);
      socket.off('offer:update', handleOfferChange);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [enabled, user?.id, queryClient, navigate]);
}
