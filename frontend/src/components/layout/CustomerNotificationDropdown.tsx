import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Package, Sparkles, CheckCheck, Clock, ChevronRight } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { miscService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { timeAgo, translateNotification } from '../../utils';
import { getSocket } from '../../lib/socket';

export function CustomerNotificationDropdown() {
  const [open, setOpen] = useState(false);
  const { isAuthenticated, lang } = useAuth();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => miscService.getNotifications(),
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });

  const markAllRead = useMutation({
    mutationFn: () => miscService.markAllNotificationsRead(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markSingleRead = useMutation({
    mutationFn: (id: string) => miscService.markNotificationRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  useEffect(() => {
    const socket = getSocket();
    const handleNewNotif = () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
    };
    socket.on('notification:new', handleNewNotif);
    return () => {
      socket.off('notification:new', handleNewNotif);
    };
  }, [qc]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  if (!isAuthenticated) return null;

  const unreadCount = notifications.filter((n: any) => !n.is_read && !n.isRead).length;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open customer notifications"
        className={`relative w-9 h-9 flex items-center justify-center rounded-xl transition-all ${
          open ? 'bg-green-50 text-green-700 ring-2 ring-green-600/30' : 'hover:bg-gray-50 text-gray-500 hover:text-gray-900'
        }`}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 bg-green-700 text-white text-[10px] rounded-full flex items-center justify-center font-bold animate-pulse border-2 border-white shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-gray-100 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="p-3.5 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-gray-900 text-sm">
                {lang === 'ta' ? 'அறிவிப்புகள்' : 'Notifications'}
              </h3>
              {unreadCount > 0 && (
                <span className="bg-green-100 text-green-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {unreadCount} {lang === 'ta' ? 'புதியவை' : 'new'}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={() => markAllRead.mutate()}
                className="text-xs text-green-700 hover:text-green-800 font-semibold flex items-center gap-1 hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" /> {lang === 'ta' ? 'அனைத்தையும் படித்ததாகக் குறிக்க' : 'Mark all read'}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {notifications.length === 0 ? (
              <div className="p-8 text-center">
                <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center mx-auto mb-2 text-green-600">
                  <Sparkles className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-gray-700">
                  {lang === 'ta' ? 'அறிவிப்புகள் எதுவும் இல்லை' : 'No notifications yet'}
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {lang === 'ta' ? 'பொருட்கள் இருப்பு மற்றும் ஆர்டர் புதுப்பிப்புகள் இங்கே உங்களுக்கு அறிவிக்கப்படும்.' : "We'll alert you here when products restock or order updates occur."}
                </p>
              </div>
            ) : (
              notifications.map((n: any) => {
                const isRead = n.is_read ?? n.isRead;
                const { title: translatedTitle, message: translatedMessage } = translateNotification(n.title, n.message, lang);
                return (
                  <div
                    key={n.id || n._id}
                    onClick={() => {
                      if (!isRead) markSingleRead.mutate(n.id || n._id);
                      setOpen(false);
                      if (n.link) navigate(n.link);
                    }}
                    className={`p-3 flex items-start gap-2.5 hover:bg-gray-50 cursor-pointer transition-colors ${
                      !isRead ? 'bg-green-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-green-100 text-green-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Package className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <p className={`text-xs truncate ${!isRead ? 'font-bold text-gray-900' : 'font-medium text-gray-700'}`}>
                          {translatedTitle}
                        </p>
                        <span className="text-[10px] text-gray-400 whitespace-nowrap flex items-center gap-0.5">
                          <Clock className="w-2.5 h-2.5" /> {timeAgo(n.createdAt || n.created_at, lang)}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 line-clamp-2 leading-relaxed">
                        {translatedMessage}
                      </p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-gray-400 mt-1 flex-shrink-0" />
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
