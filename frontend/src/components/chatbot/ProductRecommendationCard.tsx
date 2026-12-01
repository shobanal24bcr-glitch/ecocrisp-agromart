import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, ShieldCheck, ExternalLink, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatPrice } from '../../utils';
import type { AiRecommendation, MatchedProduct } from './types';

export const CHATBOT_REDIRECT_KEY = 'ecocrisp_redirect_after_login';

function ProductChip({ product, onGuestBlocked }: { product: MatchedProduct; onGuestBlocked: (slug: string) => void }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const handleClick = () => {
    if (!isAuthenticated) {
      onGuestBlocked(product.slug);
      return;
    }
    navigate(`/products/${product.slug}`);
  };

  return (
    <button
      onClick={handleClick}
      className="w-full flex items-center gap-3 rounded-xl border border-green-200 bg-white hover:bg-green-50 transition-colors p-2.5 text-left"
    >
      <div className="w-11 h-11 rounded-lg bg-green-50 border border-green-100 flex items-center justify-center overflow-hidden shrink-0">
        {product.image ? (
          <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
        ) : (
          <Package className="w-5 h-5 text-green-400" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-gray-800 truncate">{product.name}</p>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="text-xs font-bold text-green-700">{formatPrice(product.price)}</span>
          {product.mrp > product.price && (
            <span className="text-[10px] text-gray-400 line-through">{formatPrice(product.mrp)}</span>
          )}
          <span className={`text-[10px] font-medium ${product.stock === 0 ? 'text-red-500' : product.stock <= 10 ? 'text-amber-600 font-semibold' : 'text-green-600'}`}>
            {product.stock === 0 ? '• Out of stock' : product.stock <= 10 ? `• Only ${product.stock} left` : '• In stock'}
          </span>
        </div>
      </div>
      <ExternalLink className="w-3.5 h-3.5 text-gray-300 shrink-0" />
    </button>
  );
}

function GuestGate({ onLogin, onRegister, onDismiss }: { onLogin: () => void; onRegister: () => void; onDismiss: () => void }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
      <p className="text-amber-800 font-medium mb-2">Please log in to view this product and continue with your purchase.</p>
      <div className="flex gap-2">
        <button onClick={onLogin} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-green-700 text-white px-3 py-1.5 font-semibold hover:bg-green-800">
          <LogIn className="w-3.5 h-3.5" /> Login
        </button>
        <button onClick={onRegister} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-green-200 text-green-700 px-3 py-1.5 font-semibold hover:bg-green-100">
          <UserPlus className="w-3.5 h-3.5" /> Register
        </button>
      </div>
      <button onClick={onDismiss} className="mt-1.5 text-[10px] text-amber-600 underline">Not now</button>
    </div>
  );
}

export function RecommendationCard({ rec }: { rec: AiRecommendation }) {
  const navigate = useNavigate();
  const [guestBlockedSlug, setGuestBlockedSlug] = useState<string | null>(null);

  const handleGuestBlocked = (slug: string) => setGuestBlockedSlug(slug);

  const goToLogin = () => {
    if (guestBlockedSlug) localStorage.setItem(CHATBOT_REDIRECT_KEY, `/products/${guestBlockedSlug}`);
    navigate('/login');
  };
  const goToRegister = () => {
    if (guestBlockedSlug) localStorage.setItem(CHATBOT_REDIRECT_KEY, `/products/${guestBlockedSlug}`);
    navigate('/register');
  };

  const isStoreProduct = Boolean(
    rec.isAvailableInStore !== false &&
    rec.matchedProducts &&
    rec.matchedProducts.length > 0
  );

  // CASE 1: Product IS available in our EcoCrisp store catalog
  if (isStoreProduct) {
    return (
      <div className="rounded-xl border border-green-200 bg-emerald-50/40 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-green-800 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-green-600 inline-block"></span>
            {rec.treatmentType}
          </p>
          <span className="text-[10px] font-semibold text-green-700 bg-green-100/90 border border-green-200 px-2 py-0.5 rounded-full">
            Available in Store
          </span>
        </div>

        {rec.reason && <p className="text-xs text-gray-600 leading-relaxed">{rec.reason}</p>}

        {(rec.dosage || rec.applicationMethod || rec.frequency) && (
          <div className="grid grid-cols-1 gap-1 text-[11px] text-gray-700 bg-white/80 rounded-lg p-2.5 border border-green-100">
            {rec.dosage && <p><span className="font-semibold text-gray-800">Dosage:</span> {rec.dosage}</p>}
            {rec.applicationMethod && <p><span className="font-semibold text-gray-800">Method:</span> {rec.applicationMethod}</p>}
            {rec.frequency && <p><span className="font-semibold text-gray-800">Frequency:</span> {rec.frequency}</p>}
            {rec.precautions && (
              <p className="flex items-start gap-1 text-amber-700 mt-0.5">
                <ShieldCheck className="w-3 h-3 mt-0.5 shrink-0" /> {rec.precautions}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5 pt-1">
          <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
            Our Store Product{rec.matchedProducts.length > 1 ? 's' : ''}
          </p>
          {rec.matchedProducts.map((p) => (
            <ProductChip key={p.id} product={p} onGuestBlocked={handleGuestBlocked} />
          ))}
        </div>

        {guestBlockedSlug && (
          <GuestGate onLogin={goToLogin} onRegister={goToRegister} onDismiss={() => setGuestBlockedSlug(null)} />
        )}
      </div>
    );
  }

  // CASE 2: Product / medicine is NOT in our EcoCrisp store:
  // USER REQUIREMENT: Show ONLY the medicine/fertilizer name!
  // No external website names, no external shop names, no dosage!
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100/90 border border-amber-200 px-2 py-0.5 rounded-md">
          Not in EcoCrisp Store
        </span>
      </div>

      <div className="bg-white rounded-xl p-3 border border-amber-200 shadow-2xs">
        <p className="text-[11px] text-gray-500 font-medium">Recommended Medicine / Fertilizer Name:</p>
        <p className="text-sm font-bold text-gray-900 mt-1 text-emerald-900 tracking-tight">
          {rec.treatmentType}
        </p>
      </div>

      {rec.reason && (
        <p className="text-xs text-gray-600 leading-relaxed px-0.5">{rec.reason}</p>
      )}

      <div className="text-[11px] text-amber-900/90 bg-amber-100/60 rounded-lg p-2.5 border border-amber-200/60 leading-relaxed">
        <p className="font-medium">
          ℹ️ This specific medicine is currently not available in our EcoCrisp store. Only the medicine name is provided above.
        </p>
      </div>
    </div>
  );
}
