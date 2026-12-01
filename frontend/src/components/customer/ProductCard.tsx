import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, ShoppingCart, Bell, CheckCircle2, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { motion } from 'framer-motion';
import type { Product } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useCartStore } from '../../store/cartStore';
import { useWishlistStore } from '../../store/wishlistStore';
import { T, BADGE_STYLES } from '../../constants';
import { formatPrice, discountPercent } from '../../utils';
import { Img } from '../ui';

interface ProductCardProps {
  product: Product;
  onNotify?: (product: Product) => void;
}

export function ProductCard({ product, onNotify }: ProductCardProps) {
  const { lang, user } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const addItem = useCartStore((s) => s.addItem);
  const isInCart = useCartStore((s) => s.isInCart(product.id));
  const isInWishlist = useWishlistStore((s) => s.isInWishlist(product.id));
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const [notified, setNotified] = useState(false);

  const pName = lang === 'ta' && product.name_ta ? product.name_ta : product.name;
  const primaryImage = product.images?.find((img) => img.is_primary)?.url
    || product.images?.[0]?.url
    || 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=300&fit=crop';
  const discount = discountPercent(product.price, product.mrp);
  const isOOS = product.stock === 0;
  const isLowStock = product.stock > 0 && product.stock <= 10;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOOS) return;
    addItem(product);
    toast.success(`${pName} added to cart!`, { duration: 2000 });
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOOS) return;
    addItem(product);
    navigate('/checkout');
  };

  const handleNotify = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onNotify) {
      onNotify(product);
    } else {
      setNotified(true);
      toast.success(
        lang === 'ta'
          ? `கையிருப்பு வந்ததும் உங்களுக்கு அறிவிக்கப்படும்!`
          : `✓ You will be notified when ${product.name} is back in stock!`
      );
    }
  };

  const handleWishlist = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await toggleWishlist(product.id, user?.id);
    toast(
      isInWishlist
        ? (lang === 'ta' ? 'விருப்பப்பட்டியலில் இருந்து நீக்கப்பட்டது' : 'Removed from wishlist')
        : (lang === 'ta' ? 'விருப்பப்பட்டியலில் சேமிக்கப்பட்டது!' : 'Saved to wishlist!'),
      {
        icon: isInWishlist ? '💔' : '❤️',
        duration: 1500,
      }
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-xl sm:rounded-2xl border border-green-100 overflow-hidden hover:shadow-md sm:hover:shadow-lg hover:border-green-200 transition-all duration-200 group flex flex-col h-full"
    >
      {/* Image */}
      <div
        className="relative overflow-hidden bg-green-50/40 h-36 sm:h-44 flex-shrink-0 cursor-pointer"
        onClick={() => navigate(`/products/${product.slug}`)}
      >
        <Img
          src={primaryImage}
          alt={pName}
          className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${isOOS ? 'opacity-60' : ''}`}
        />

        {/* Badge */}
        {product.badge && (
          <span className={`absolute top-2 left-2 text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-full shadow-xs ${BADGE_STYLES[product.badge] ?? 'bg-green-600 text-white'}`}>
            {product.badge}
          </span>
        )}

        {/* Out of stock overlay */}
        {isOOS && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center p-2">
            <span className="bg-black/75 text-white text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-lg">
              {t.outOfStock}
            </span>
          </div>
        )}

        {/* Wishlist button */}
        <button
          onClick={handleWishlist}
          aria-label="Wishlist"
          className={`absolute top-2 right-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-xs transition-all ${
            isInWishlist ? 'bg-red-500 text-white' : 'bg-white/95 text-gray-400 hover:text-red-500 hover:bg-white'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isInWishlist ? 'fill-current' : ''}`} />
        </button>

        {/* Discount badge */}
        {!isOOS && discount > 0 && (
          <span className="absolute bottom-2 right-2 bg-green-700/90 text-white text-[10px] sm:text-xs font-bold px-1.5 py-0.5 rounded-md">
            -{discount}%
          </span>
        )}
      </div>

      {/* Content */}
      <div className="p-2.5 sm:p-3.5 flex flex-col flex-1 justify-between gap-1.5">
        <div>
          {/* Category & Pack size */}
          <div className="flex items-center justify-between text-[11px] text-gray-500 mb-0.5">
            <span className="text-green-700 font-semibold uppercase tracking-wider truncate max-w-[65%]">
              {(lang === 'ta' && product.category?.name_ta) ? product.category.name_ta : (product.category?.name ?? (lang === 'ta' ? 'இயற்கை உரம்' : 'Organic Fertilizer'))}
            </span>
            {product.pack_size && (
              <span className="text-gray-400 font-medium truncate shrink-0">
                {product.pack_size}
              </span>
            )}
          </div>

          {/* Title */}
          <h3
            className="font-semibold text-xs sm:text-sm text-gray-900 line-clamp-1 sm:line-clamp-2 hover:text-green-700 transition-colors cursor-pointer leading-tight mb-1"
            onClick={() => navigate(`/products/${product.slug}`)}
            title={pName}
          >
            {pName}
          </h3>

          {/* Reviews Rating */}
          <div className="flex items-center gap-1 mb-1 text-[11px]">
            {(product.reviews_count ?? 0) > 0 ? (
              <>
                <span className="text-amber-500 font-bold flex items-center gap-0.5">
                  ★ {Number(product.rating ?? 0).toFixed(1)}
                </span>
                <span className="text-gray-400 text-[10px]">({product.reviews_count})</span>
              </>
            ) : (
              <span className="text-gray-400 text-[10px] flex items-center gap-0.5">
                <span className="text-gray-300">★</span> 0.0 ({lang === 'ta' ? 'மதிப்புரைகள் இல்லை' : 'No reviews'})
              </span>
            )}
          </div>

          {/* Price */}
          <div className="flex items-baseline gap-1.5 flex-wrap">
            {product.price > 0 ? (
              <>
                <span className="text-sm sm:text-base font-bold text-gray-900">{formatPrice(product.price)}</span>
                {product.mrp > product.price && (
                  <>
                    <span className="text-[11px] text-gray-400 line-through">{formatPrice(product.mrp)}</span>
                    <span className="text-[10px] font-bold text-green-700">
                      ({discount}% {lang === 'ta' ? 'தள்ளுபடி' : 'off'})
                    </span>
                  </>
                )}
              </>
            ) : (
              <span className="text-xs font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded">
                {t.contactForPrice}
              </span>
            )}
          </div>

          {/* Delivery & Stock compact info */}
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] mt-1 pt-1 border-t border-gray-50">
            <span className={isOOS ? 'text-red-500 font-semibold' : isLowStock ? 'text-amber-600 font-medium' : 'text-emerald-600 font-medium'}>
              {isOOS
                ? t.outOfStock
                : isLowStock
                ? (lang === 'ta' ? `${product.stock} மீதமுள்ளது` : `${product.stock} left`)
                : (lang === 'ta' ? '● கையிருப்பில் உள்ளது' : '● In Stock')}
            </span>
            <span className="text-gray-400">{lang === 'ta' ? 'விரைவு டெலிவரி' : 'Fast Delivery'}</span>
          </div>
        </div>

        {/* Buy & Cart Actions */}
        <div className="pt-2 mt-auto">
          {isOOS ? (
            <button
              onClick={handleNotify}
              disabled={notified}
              className={`w-full rounded-lg py-2 text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                notified
                  ? 'bg-green-50 text-green-700 border border-green-200'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {notified ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> : <Bell className="w-3.5 h-3.5" />}
              <span>{notified ? (lang === 'ta' ? 'அறிவிக்கப்படும்' : 'Notified ✓') : t.notifyMe}</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {/* Add to Cart */}
              <button
                onClick={handleAddToCart}
                className={`rounded-lg py-2 px-1 text-xs font-semibold flex items-center justify-center gap-1 transition-all ${
                  isInCart
                    ? 'bg-green-100 text-green-800 border border-green-300 font-bold'
                    : 'bg-green-50 hover:bg-green-100 text-green-800 border border-green-200'
                }`}
                title={isInCart ? (lang === 'ta' ? 'கார்ட்டில் உள்ளது' : 'In Cart') : t.addToCart}
              >
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isInCart ? (lang === 'ta' ? 'கார்ட்டில் உள்ளது' : 'In Cart') : t.addToCart}</span>
              </button>

              {/* Buy Now */}
              <button
                onClick={handleBuyNow}
                className="rounded-lg py-2 px-1 text-xs font-bold bg-amber-500 hover:bg-amber-600 active:scale-95 text-white flex items-center justify-center gap-1 shadow-xs transition-all"
                title={t.buyNow}
              >
                <Zap className="w-3.5 h-3.5 fill-white shrink-0" />
                <span className="truncate">{t.buyNow}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
