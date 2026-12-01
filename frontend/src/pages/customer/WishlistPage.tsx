import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { useWishlistStore } from '../../store/wishlistStore';
import { productService } from '../../services';
import { ProductCard } from '../../components/customer/ProductCard';
import { EmptyState, Spinner, Button } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../constants';

export default function WishlistPage() {
  const { lang } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const wishlistIds = useWishlistStore((s) => s.ids);

  const { data: allProducts = [], isLoading } = useQuery({
    queryKey: ['products', 'all'],
    queryFn: () => productService.getAll(),
    enabled: wishlistIds.length > 0,
  });

  const wishlistProducts = allProducts.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-8" style={{ fontFamily: 'Georgia,serif' }}>
          {t.wishlist}
          <span className="text-gray-400 font-normal text-lg ml-2">({wishlistProducts.length})</span>
        </h1>
        {isLoading ? (
          <div className="flex justify-center py-16"><Spinner size="lg" /></div>
        ) : wishlistProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-green-100">
            <EmptyState
              icon={<Heart className="w-7 h-7" />}
              title={t.wishlistEmpty}
              subtitle={t.noWishlistYet ?? 'Save fertilizers you\'re interested in.'}
              action={<Button onClick={() => navigate('/products')}>{t.shopNow || (lang === 'ta' ? 'பொருட்களை காண்க' : 'Browse Products')}</Button>}
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
            {wishlistProducts.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </div>
    </div>
  );
}
