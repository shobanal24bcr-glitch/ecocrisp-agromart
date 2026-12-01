import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingCart, ArrowRight, Shield, Truck, ChevronLeft, Check } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useCartStore } from '../../store/cartStore';
import { offerService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../constants';
import { formatPrice, calcDeliveryCharge } from '../../utils';
import { Button, EmptyState } from '../../components/ui';
import type { CartItem, Offer } from '../../types';

export default function CartPage() {
  const { lang } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const { items, removeItem, updateQty, subtotal, clearCart } = useCartStore();
  const [promoCode, setPromoCode] = useState('');
  const [appliedOffer, setAppliedOffer] = useState<Offer | null>(null);
  const [promoError, setPromoError] = useState('');

  const { data: offers = [] } = useQuery({
    queryKey: ['offers', 'active'],
    queryFn: () => offerService.getActive(),
  });

  const sub = subtotal();
  const delivery = calcDeliveryCharge(sub);
  const discount = appliedOffer
    ? appliedOffer.discount_type === 'percentage'
      ? Math.round(sub * appliedOffer.discount / 100)
      : appliedOffer.discount
    : 0;
  const total = sub + delivery - discount;

  const applyCode = () => {
    setPromoError('');
    const offer = offers.find((o) => o.code.toUpperCase() === promoCode.toUpperCase() && o.is_active && sub >= o.min_order);
    if (offer) {
      setAppliedOffer(offer);
    } else {
      setPromoError('Invalid code or minimum order amount not met.');
    }
  };

  if (items.length === 0) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <EmptyState
        icon={<ShoppingCart className="w-8 h-8" />}
        title={t.cartEmpty}
        subtitle={lang === 'ta' ? 'தொடங்க உங்கள் கார்ட்டில் உரங்களைச் சேர்க்கவும்.' : 'Add fertilizers to your cart to get started.'}
        action={<Button onClick={() => navigate('/products')} icon={<ArrowRight className="w-4 h-4" />}>{lang === 'ta' ? 'தயாரிப்புகளைக் காண்க' : 'Browse Products'}</Button>}
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
          <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
            {t.cart} <span className="text-gray-400 font-normal text-lg">({items.length})</span>
          </h1>
          {items.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm(lang === 'ta' ? 'உங்கள் கார்ட்டிலிருந்து அனைத்துப் பொருட்களையும் நீக்க விரும்புகிறீர்களா?' : 'Are you sure you want to clear all items from your cart?')) {
                  clearCart();
                }
              }}
              className="text-xs text-red-600 hover:text-red-700 font-semibold bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> {lang === 'ta' ? 'கார்ட்டை காலி செய்' : 'Clear Cart'}
            </button>
          )}
        </div>
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Cart items */}
          <div className="lg:col-span-2 space-y-3">
            {items.map((item: CartItem) => (
              <div key={item.product_id} className="bg-white rounded-2xl border border-green-100 p-4 flex gap-4 items-start shadow-sm">
                <img
                  src={item.image || 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=200&h=200&fit=crop'}
                  alt={item.name}
                  className="w-20 h-20 rounded-xl object-cover flex-shrink-0 bg-gray-50 border border-gray-100"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-gray-800 leading-snug">
                    {lang === 'ta' && item.name_ta ? item.name_ta : item.name}
                  </p>
                  {item.pack_size && <p className="text-xs text-gray-400 mt-0.5">{item.pack_size}</p>}
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="font-bold text-green-700">
                      {item.price > 0 ? formatPrice(item.price) : (lang === 'ta' ? 'விலைக்கு தொடர்பு கொள்க' : 'Contact for Price')}
                    </span>
                    {item.mrp > item.price && item.price > 0 && (
                      <span className="text-xs text-gray-400 line-through">{formatPrice(item.mrp)}</span>
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-3 flex-shrink-0">
                  <button onClick={() => removeItem(item.product_id)} className="text-red-400 hover:text-red-600 transition-colors cursor-pointer" title="Remove item">
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden bg-white">
                    <button onClick={() => updateQty(item.product_id, item.quantity - 1)} className="w-8 h-8 flex items-center justify-center hover:bg-gray-50 transition-colors cursor-pointer">
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-10 text-center text-sm font-semibold">{item.quantity}</span>
                    <button onClick={() => updateQty(item.product_id, item.quantity + 1)} className="w-8 h-8 flex items-center justify-center hover:bg-gray-50 transition-colors cursor-pointer">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {item.price > 0 && (
                    <p className="font-bold text-sm text-gray-800">{formatPrice(item.price * item.quantity)}</p>
                  )}
                </div>
              </div>
            ))}
            <Link to="/products" className="flex items-center gap-1.5 text-green-700 text-sm font-medium hover:underline mt-2 ml-1">
              <ChevronLeft className="w-4 h-4" /> {lang === 'ta' ? 'தொடர்ந்து வாங்க' : 'Continue Shopping'}
            </Link>
          </div>

          {/* Order summary */}
          <div>
            <div className="bg-white rounded-2xl border border-green-100 p-6 sticky top-24 shadow-sm space-y-4">
              <h2 className="font-bold text-lg text-gray-900">{lang === 'ta' ? 'ஆர்டர் சுருக்கம்' : 'Order Summary'}</h2>

              {/* Direct Farm Supply Guarantee */}
              <div className="bg-emerald-50 text-emerald-900 text-xs p-2.5 rounded-xl border border-emerald-200 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>
                  {lang === 'ta' ? (
                    <>100% நேரடி <b>பண்ணை சப்ளை</b> & விரைவான பார்சல் டெலிவரி.</>
                  ) : (
                    <>100% Direct <b>Farm Supply</b> & Fast Courier Dispatch.</>
                  )}
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">
                    {lang === 'ta'
                      ? `துணை மொத்தம் (${items.reduce((s, i) => s + i.quantity, 0)} பொருட்கள்)`
                      : `Subtotal (${items.reduce((s, i) => s + i.quantity, 0)} items)`}
                  </span>
                  <span className="font-medium">{formatPrice(sub)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">{lang === 'ta' ? 'கூப்பன் தள்ளுபடி' : 'Promo Discount'}</span>
                    <span className="text-green-600 font-semibold">-{formatPrice(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-gray-500">{lang === 'ta' ? 'டெலிவரி' : 'Delivery'}</span>
                  <span className="text-green-600 font-semibold">{lang === 'ta' ? 'இலவசம்' : 'FREE'}</span>
                </div>
                <div className="border-t border-gray-100 pt-3 flex justify-between font-bold text-base">
                  <span>{t.orderTotal}</span>
                  <span className="text-green-700">{formatPrice(total)}</span>
                </div>
              </div>

              {/* Promo code */}
              <div className="flex gap-2">
                <input
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder={lang === 'ta' ? 'கூப்பன் குறியீடு' : 'Promo code'}
                  className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-400 bg-white"
                />
                <button onClick={applyCode} className="bg-green-50 hover:bg-green-100 border border-green-200 text-green-700 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer">
                  {lang === 'ta' ? 'பயன்படுத்து' : 'Apply'}
                </button>
              </div>
              {appliedOffer && (
                <div className="bg-green-50 border border-green-200 rounded-xl px-3 py-2 text-xs text-green-700 font-semibold flex items-center gap-2">
                  <Check className="w-3.5 h-3.5" /> {appliedOffer.title} {lang === 'ta' ? 'சேர்க்கப்பட்டது!' : 'applied!'}
                </div>
              )}
              {promoError && <p className="text-xs text-red-500">{promoError}</p>}

              <Button
                fullWidth
                size="lg"
                onClick={() => navigate('/checkout')}
                className="!bg-amber-400 hover:!bg-amber-500 !text-gray-900 !border-amber-400 font-bold shadow-xs hover:shadow transition-all"
                icon={<ArrowRight className="w-4 h-4" />}
              >
                {lang === 'ta'
                  ? `வாங்க தொடரவும் (${items.reduce((s, i) => s + i.quantity, 0)} பொருட்கள்)`
                  : `Proceed to Buy (${items.reduce((s, i) => s + i.quantity, 0)} item${items.length !== 1 ? 's' : ''})`}
              </Button>
              <div className="flex items-center justify-center gap-4 text-xs text-gray-400">
                <span className="flex items-center gap-1"><Shield className="w-3 h-3 text-green-600" /> {lang === 'ta' ? 'பாதுகாப்பான பரிவர்த்தனை' : 'Secure Transaction'}</span>
                <span className="flex items-center gap-1"><Truck className="w-3 h-3 text-green-600" /> {lang === 'ta' ? 'காங்கேயம் மையம்' : 'Kangayam Hub'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
