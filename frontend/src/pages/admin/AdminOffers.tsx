import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Trash2, Tag, Save, ToggleLeft, ToggleRight, Clock, Package, AlertTriangle, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { offerService, productService } from '../../services';
import { Button, Input, Toggle, EmptyState, Spinner, Card } from '../../components/ui';
import { formatPrice } from '../../utils';
import type { Offer, Product } from '../../types';

type OfferForm = {
  title: string;
  reason: string;
  code: string;
  product_id: string;
  discount: number;
  valid_until: string;
  is_active: boolean;
};

function getDefaultTomorrowDateTime(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminOffers() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);

  const { data: offers = [], isLoading } = useQuery({
    queryKey: ['admin-offers'],
    queryFn: () => offerService.adminGetAll(),
    refetchInterval: 30000, // Auto-refresh every 30s to keep live validity statuses current
  });

  const { data: products = [] } = useQuery({
    queryKey: ['admin-products-for-offers'],
    queryFn: () => productService.getAll(),
  });

  const { register, handleSubmit, watch, setValue, reset, formState: { errors, isSubmitting } } = useForm<OfferForm>({
    mode: 'onTouched',
    defaultValues: {
      title: '',
      reason: '',
      code: '',
      product_id: '',
      discount: 10,
      valid_until: getDefaultTomorrowDateTime(),
      is_active: true,
    },
  });
  const watchActive = watch('is_active');

  const createMutation = useMutation({
    mutationFn: (data: OfferForm) => {
      const selectedProd = products.find((p) => p.id === data.product_id);
      return offerService.create({
        title: data.title.trim(),
        reason: (data.reason || data.title).trim(),
        code: data.code.trim().toUpperCase(),
        discount_type: 'percentage',
        discount: Number(data.discount),
        product: data.product_id,
        product_id: data.product_id,
        product_name: selectedProd?.name || '',
        min_order: 0,
        valid_until: new Date(data.valid_until).toISOString(),
        valid_from: new Date().toISOString(),
        is_active: data.is_active,
      } as any);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-offers'] });
      qc.invalidateQueries({ queryKey: ['offers'] });
      toast.success('✓ Product-specific offer created with validity time!');
      setShowForm(false);
      reset({
        title: '',
        reason: '',
        code: '',
        product_id: '',
        discount: 10,
        valid_until: getDefaultTomorrowDateTime(),
        is_active: true,
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, val, isExpired }: { id: string; val: boolean; isExpired?: boolean }) => {
      if (val && isExpired) {
        throw new Error('This offer has already expired! Please extend its validity time before activating.');
      }
      return offerService.update(id, { is_active: val });
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['admin-offers'] });
      qc.invalidateQueries({ queryKey: ['offers'] });
      toast.success(vars.val ? '✓ Offer activated!' : 'Offer deactivated.');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => offerService.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-offers'] });
      qc.invalidateQueries({ queryKey: ['offers'] });
      toast.success('Offer deleted.');
    },
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Product Offers & Promotions</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Auto-disables when validity time expires · Live customer ending notifications
          </p>
        </div>
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : 'Create Product Offer'}
        </Button>
      </div>

      {showForm && (
        <Card className="mb-6">
          <h2 className="font-bold text-gray-900 mb-1">New Product-Specific Offer</h2>
          <p className="text-xs text-gray-500 mb-5">
            Set discount percentage and exact validity expiry time. Offers automatically disable when expired.
          </p>
          <form onSubmit={handleSubmit((d) => createMutation.mutate(d))}>
            <div className="grid sm:grid-cols-2 gap-4 mb-4">
              {/* Product Selection */}
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">Target Product *</label>
                <select
                  {...register('product_id', { required: 'Please select a specific product' })}
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white"
                >
                  <option value="">-- Choose a Product --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatPrice(p.price)})
                    </option>
                  ))}
                </select>
                {errors.product_id && <p className="text-xs text-red-500 mt-1">{errors.product_id.message}</p>}
              </div>

              {/* Offer Reason / Title */}
              <Input
                label="Offer Reason / Festival Title *"
                placeholder="e.g. Summer Harvest Festival, Monsoon Special"
                error={errors.title?.message}
                {...register('title', { required: 'Offer title / reason is required' })}
              />

              {/* Discount Percentage */}
              <Input
                label="Discount Percentage (%) *"
                type="number"
                placeholder="e.g. 25"
                error={errors.discount?.message}
                {...register('discount', {
                  required: 'Discount percentage is required',
                  min: { value: 1, message: 'Discount must be at least 1%' },
                  max: { value: 99, message: 'Discount cannot exceed 99%' },
                })}
              />

              {/* Promo Code */}
              <Input
                label="Promo Code *"
                placeholder="e.g. HARVEST25"
                error={errors.code?.message}
                {...register('code', { required: 'Promo code is required' })}
                onChange={(e) => {
                  const el = e.target as HTMLInputElement;
                  el.value = el.value.toUpperCase().replace(/\s/g, '');
                }}
              />

              {/* Valid Until Date & Time */}
              <div className="sm:col-span-2">
                <label className="text-sm font-medium text-gray-700 block mb-1.5">
                  Validity Expiry (Date & Exact Time) *
                </label>
                <input
                  type="datetime-local"
                  {...register('valid_until', { required: 'Validity expiry date and time is required' })}
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Once this time is reached, the offer will automatically become disabled and hidden from customers.
                </p>
                {errors.valid_until && <p className="text-xs text-red-500 mt-1">{errors.valid_until.message}</p>}
              </div>
            </div>

            <div className="mb-5">
              <Toggle
                value={watchActive}
                onChange={() => setValue('is_active', !watchActive)}
                label="Active immediately"
                description="Visible on product card and checkout if within validity period"
              />
            </div>

            <div className="flex gap-3">
              <Button type="submit" loading={isSubmitting} icon={<Save className="w-4 h-4" />}>
                Save Product Offer
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : offers.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Tag className="w-7 h-7" />}
            title="No Offers Yet"
            subtitle="Create promotional discount codes to attract customers."
          />
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {offers.map((o: Offer) => {
            const now = new Date();
            const validUntilDate = o.valid_until ? new Date(o.valid_until) : null;
            const isExpired = Boolean(o.is_expired || (validUntilDate && validUntilDate <= now));
            const timeRemainingMs = validUntilDate ? validUntilDate.getTime() - now.getTime() : null;
            const isExpiringSoon = Boolean(
              !isExpired && timeRemainingMs !== null && timeRemainingMs > 0 && timeRemainingMs <= 2 * 3600 * 1000
            );

            const formattedExpiry = validUntilDate && !isNaN(validUntilDate.getTime())
              ? validUntilDate.toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : o.valid_until || '—';

            return (
              <div
                key={o.id}
                className={`rounded-2xl border p-5 shadow-sm transition-all ${
                  isExpired
                    ? 'bg-red-50/20 border-red-200/80 opacity-90'
                    : isExpiringSoon
                    ? 'bg-amber-50/25 border-amber-300 shadow-amber-50'
                    : 'bg-white border-gray-100'
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    {o.product_name ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-green-800 bg-green-50 px-2.5 py-0.5 rounded-lg border border-green-200 mb-1.5">
                        <Package className="w-3.5 h-3.5 text-green-700" />
                        {o.product_name}
                      </div>
                    ) : (
                      <div className="text-xs text-gray-400 mb-1">General Store Offer</div>
                    )}
                    <h3 className="font-bold text-gray-900">{o.title}</h3>
                    {o.reason && o.reason !== o.title && (
                      <p className="text-xs text-gray-500 mt-0.5">Due to {o.reason}</p>
                    )}
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="font-mono text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-lg tracking-wide font-bold">
                        {o.code}
                      </span>
                      <span className="text-xs font-semibold text-green-700">{o.discount}% Discount</span>
                    </div>
                  </div>
                  <span className="text-2xl font-black text-green-700">
                    {o.discount}%
                  </span>
                </div>

                {/* Status Badges */}
                <div className="mb-3 flex items-center gap-2 flex-wrap">
                  {isExpired ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-200">
                      🔴 Offer Expired (Disabled)
                    </span>
                  ) : isExpiringSoon ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 animate-pulse">
                      ⚡ Ending Soon (&lt; 2 hrs)
                    </span>
                  ) : o.is_active ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      🟢 Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-700 border border-gray-200">
                      ⚪ Deactivated
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs text-center mb-3">
                  <div className="bg-gray-50 rounded-lg p-2">
                    <p className="font-bold text-gray-800">{o.used_count}</p>
                    <p className="text-gray-400">Used</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-2">
                    <p className="font-bold text-gray-800">{o.min_order > 0 ? `₹${o.min_order}` : 'None'}</p>
                    <p className="text-gray-400">Min Order</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-2">
                    <p className={`font-bold ${isExpired ? 'text-red-500' : o.is_active ? 'text-green-600' : 'text-gray-500'}`}>
                      {isExpired ? 'Expired' : o.is_active ? 'Active' : 'Off'}
                    </p>
                    <p className="text-gray-400">Status</p>
                  </div>
                </div>

                <p className={`text-xs mb-4 flex items-center gap-1.5 ${isExpired ? 'text-red-600 font-medium' : isExpiringSoon ? 'text-amber-800 font-semibold' : 'text-gray-500'}`}>
                  <Clock className="w-3.5 h-3.5" />
                  <span>Valid until: <strong>{formattedExpiry}</strong></span>
                </p>

                <div className="flex gap-2">
                  <button
                    onClick={() => toggleActive.mutate({ id: o.id, val: !o.is_active, isExpired })}
                    disabled={isExpired && !o.is_active}
                    className={`flex-1 rounded-xl py-2 text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors ${
                      isExpired
                        ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                        : o.is_active
                        ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                        : 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                    }`}
                  >
                    {o.is_active && !isExpired ? <ToggleRight className="w-3.5 h-3.5" /> : <ToggleLeft className="w-3.5 h-3.5" />}
                    {isExpired ? 'Expired' : o.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    onClick={() => {
                      if (window.confirm('Delete this offer?')) deleteMutation.mutate(o.id);
                    }}
                    className="w-8 h-8 flex items-center justify-center rounded-xl border border-gray-200 hover:bg-red-50 hover:text-red-500 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
