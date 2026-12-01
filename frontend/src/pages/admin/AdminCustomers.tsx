import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, Search, X, Award, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { orderService, customerService } from '../../services';
import { EmptyState, Spinner, Card, CustomerTierBadge } from '../../components/ui';
import { formatPrice, formatDate, getStatusLabel, getStatusBadgeClass, getCustomerTier, CustomerTier } from '../../utils';
import { useAuth } from '../../context/AuthContext';
import type { Order } from '../../types';

export default function AdminCustomers() {
  const queryClient = useQueryClient();
  const { lang } = useAuth();
  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () => orderService.adminGetAll(),
  });
  const { data: dbUsers = [], isLoading: usersLoading } = useQuery({
    queryKey: ['admin-db-users'],
    queryFn: () => customerService.adminGetAll(),
  });
  const isLoading = ordersLoading || usersLoading;

  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | CustomerTier>('all');

  const deleteMutation = useMutation({
    mutationFn: (userId: string) => customerService.adminDelete(userId),
    onSuccess: () => {
      toast.success('Customer deleted from admin & store views (preserved safely in database)');
      queryClient.invalidateQueries({ queryKey: ['admin-db-users'] });
      setSelected(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to delete customer');
    },
  });

  const handleDeleteCustomer = (userId: string, name: string) => {
    if (window.confirm(`Are you sure you want to remove customer "${name}" from admin and customer portals? (Data will remain safe in database)`)) {
      deleteMutation.mutate(userId);
    }
  };

  // Build customer map from both registered users and orders
  const customerMap = new Map<string, {
    userId: string; name: string; email: string; phone: string;
    orders: Order[]; spent: number; lastOrder: string;
    tier: CustomerTier;
  }>();

  // 1. Populate registered database users
  dbUsers.forEach((u: any) => {
    const key = (u.email || '').trim().toLowerCase();
    if (!key) return;
    customerMap.set(key, {
      userId: u._id || u.id,
      name: u.name || 'Customer',
      email: u.email,
      phone: u.phone || '',
      orders: [],
      spent: 0,
      lastOrder: u.createdAt || '',
      tier: 'normal',
    });
  });

  // 2. Merge order history and metrics
  orders.forEach((o) => {
    const key = (o.delivery_email || '').trim().toLowerCase();
    if (!key) return;
    const ex = customerMap.get(key);
    if (ex) {
      ex.orders.push(o);
      ex.spent += Number(o.total || 0);
      if (o.placed_at > ex.lastOrder) ex.lastOrder = o.placed_at;
      ex.tier = getCustomerTier(ex.orders.length, ex.spent, ex.lastOrder);
    } else {
      const orderDate = o.placed_at ?? o.created_at;
      const spent = Number(o.total || 0);
      customerMap.set(key, {
        userId: o.user_id,
        name: o.delivery_name,
        email: o.delivery_email,
        phone: o.delivery_phone,
        orders: [o],
        spent,
        lastOrder: orderDate,
        tier: getCustomerTier(1, spent, orderDate),
      });
    }
  });

  const customers = Array.from(customerMap.values());

  const filtered = customers.filter((c) => {
    return !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search);
  });

  const selCustomer = selected ? customerMap.get(selected) : (filtered[0] ?? null);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Customer Management</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {customers.length} total customers · Normal Users
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="mb-5">
        <div className="flex items-center bg-white border border-gray-200 rounded-xl px-3 py-2 gap-2 shadow-xs max-w-md">
          <Search className="w-4 h-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name, email, phone..."
            className="flex-1 text-xs sm:text-sm focus:outline-none"
          />
          {search && (
            <button onClick={() => setSearch('')}>
              <X className="w-4 h-4 text-gray-400" />
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : customers.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="w-7 h-7" />}
            title="No Customers Yet"
            subtitle="Customer profiles are automatically created from order history."
          />
        </Card>
      ) : (
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Customer list */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between">
              <h2 className="font-bold text-gray-900 text-sm">Customers ({filtered.length})</h2>
              {tierFilter !== 'all' && (
                <span className="text-[11px] text-gray-400 capitalize">Filtered: {tierFilter}</span>
              )}
            </div>
            <div className="divide-y divide-gray-50 max-h-[620px] overflow-y-auto">
              {filtered.length === 0 ? (
                <div className="p-8 text-center text-xs text-gray-400">
                  No customers found matching this filter.
                </div>
              ) : (
                filtered.map((c) => (
                  <button
                    key={c.email}
                    onClick={() => setSelected(c.email)}
                    className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50/90 transition-colors text-left ${
                      selCustomer?.email === c.email ? 'bg-green-50/70 border-l-4 border-green-600' : ''
                    }`}
                  >
                    <div className="w-10 h-10 bg-green-50 border border-green-100 rounded-full flex items-center justify-center font-bold text-green-700 text-sm flex-shrink-0">
                      {c.name[0]?.toUpperCase() || 'C'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-semibold text-sm text-gray-900 truncate max-w-[120px]">{c.name}</p>
                        <CustomerTierBadge tier={c.tier} size="xs" />
                      </div>
                      <p className="text-xs text-gray-400 truncate mt-0.5">{c.email}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-xs font-bold text-green-700">{c.orders.length} order{c.orders.length !== 1 ? 's' : ''}</p>
                      <p className="text-xs text-gray-500 font-medium">{formatPrice(c.spent)}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Customer detail */}
          <div className="lg:col-span-2">
            {selCustomer ? (
              <div className="space-y-4">
                <Card>
                  <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-5">
                    <h2 className="font-bold text-gray-900 text-base">Customer Profile</h2>
                    <div className="flex items-center gap-2">
                      <CustomerTierBadge tier={selCustomer.tier} size="md" />
                      {selCustomer.userId && (
                        <button
                          onClick={() => handleDeleteCustomer(selCustomer.userId, selCustomer.name)}
                          disabled={deleteMutation.isPending}
                          className="flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 px-2.5 py-1 rounded-lg border border-red-200 transition-colors cursor-pointer"
                          title="Remove customer from admin and customer portals (stays safe in DB)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4 mb-6">
                    <div className="w-16 h-16 bg-green-50 border border-green-200 rounded-2xl flex items-center justify-center font-bold text-green-700 text-2xl flex-shrink-0 shadow-xs">
                      {selCustomer.name[0]?.toUpperCase() || 'C'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-lg text-gray-900">{selCustomer.name}</h3>
                        <CustomerTierBadge tier={selCustomer.tier} size="sm" />
                      </div>
                      <p className="text-xs sm:text-sm text-gray-600 mt-0.5">{selCustomer.email}</p>
                      <p className="text-xs sm:text-sm text-gray-500">{selCustomer.phone || 'No phone recorded'}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="bg-green-50/80 border border-green-100 rounded-xl p-3">
                      <p className="text-xl font-bold text-green-700">{selCustomer.orders.length}</p>
                      <p className="text-xs text-gray-500 font-medium mt-0.5">Total Orders</p>
                    </div>
                    <div className="bg-blue-50/80 border border-blue-100 rounded-xl p-3">
                      <p className="text-xl font-bold text-blue-700">{formatPrice(selCustomer.spent)}</p>
                      <p className="text-xs text-gray-500 font-medium mt-0.5">Total Spend</p>
                    </div>
                    <div className="bg-amber-50/80 border border-amber-100 rounded-xl p-3">
                      <p className="text-xs font-bold text-amber-800 truncate">{formatDate(selCustomer.lastOrder)}</p>
                      <p className="text-xs text-gray-500 font-medium mt-0.5">Last Order</p>
                    </div>
                  </div>
                </Card>

                <Card>
                  <h3 className="font-bold text-gray-900 mb-4">Order History ({selCustomer.orders.length})</h3>
                  <div className="space-y-3 max-h-[350px] overflow-y-auto">
                    {selCustomer.orders.map((o: Order) => (
                      <div key={o.id} className="flex items-center justify-between p-3.5 bg-gray-50/80 border border-gray-100 rounded-xl hover:bg-gray-50 transition-colors">
                        <div className="min-w-0 flex-1 pr-3">
                          <p className="font-mono text-xs font-bold text-green-700">{o.order_number}</p>
                          <p className="text-xs text-gray-600 mt-0.5 truncate">
                            {o.items?.map((i) => `${i.product_name} ×${i.quantity}`).join(', ')}
                          </p>
                          <p className="text-[11px] text-gray-400 mt-1">
                            {o.placed_at ? formatDate(o.placed_at) : ''} · {o.payment_method?.replace(/_/g, ' ')}
                          </p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getStatusBadgeClass(o.status)}`}>
                            {getStatusLabel(o.status, lang)}
                          </span>
                          <p className="text-xs font-bold text-green-700 mt-1.5">{formatPrice(Number(o.total))}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            ) : (
              <Card className="h-full min-h-[200px] flex items-center justify-center">
                <EmptyState
                  icon={<Users className="w-7 h-7" />}
                  title="Select a customer"
                  subtitle="Click any customer to view their profile and order history"
                />
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
