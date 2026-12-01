import React, { useMemo, useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Search, X, SlidersHorizontal } from 'lucide-react';
import { productService, categoryService } from '../../services';
import { ProductCard } from '../../components/customer/ProductCard';
import { EmptyState, Spinner, SectionHeader, Button } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { T, CROP_LIST } from '../../constants';
import { getSocket } from '../../lib/socket';
import type { ProductFilters, Product } from '../../types';
import { Package } from 'lucide-react';

export default function ProductsPage() {
  const { lang } = useAuth();
  const t = T[lang];
  const [searchParams, setSearchParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const qc = useQueryClient();

  const [filters, setFilters] = useState<ProductFilters>({
    search: searchParams.get('search') ?? '',
    category_id: searchParams.get('category') ?? '',
    crop: '',
    min_price: 0,
    max_price: 350,
    in_stock_only: false,
    sort: 'relevance',
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => categoryService.getAll(),
  });

  const { data: allProducts = [] } = useQuery({
    queryKey: ['products-all-for-price'],
    queryFn: () => productService.getAll({}),
  });

  const dynamicMaxPrice = useMemo(() => {
    if (!allProducts || allProducts.length === 0) return 350;
    const maxVal = Math.max(...allProducts.map((p) => Number(p.price) || 0));
    return maxVal > 0 ? maxVal : 350;
  }, [allProducts]);

  useEffect(() => {
    if (dynamicMaxPrice && (filters.max_price === 5000 || filters.max_price === 350)) {
      setFilters((prev) => ({ ...prev, max_price: dynamicMaxPrice }));
    }
  }, [dynamicMaxPrice]);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['products', filters],
    queryFn: () => productService.getAll(filters),
  });

  // Sync filters whenever searchParams in the URL change (e.g. from homepage category click)
  useEffect(() => {
    const categoryParam = searchParams.get('category') ?? '';
    const searchParam = searchParams.get('search') ?? '';
    setFilters((prev) => {
      if (prev.category_id === categoryParam && prev.search === searchParam) return prev;
      return {
        ...prev,
        category_id: categoryParam,
        search: searchParam,
      };
    });
  }, [searchParams]);

  // Real-time live stock and product updates via Socket.io
  useEffect(() => {
    const socket = getSocket();

    const handleProductChange = (updatedProduct: any) => {
      qc.invalidateQueries({ queryKey: ['products'] });
    };

    const handleStockChange = ({ id, stock }: { id: string; stock: number }) => {
      qc.setQueriesData({ queryKey: ['products'] }, (old: any) => {
        if (!Array.isArray(old)) return old;
        return old.map((p: Product) => (p.id === id ? { ...p, stock } : p));
      });
      qc.invalidateQueries({ queryKey: ['products'] });
    };

    socket.on('product:update', handleProductChange);
    socket.on('product:stock_update', handleStockChange);
    socket.on('product:delete', handleProductChange);
    socket.on('admin:update', (event: any) => {
      if (event?.entity === 'products' || event?.entity === 'inventory') {
        qc.invalidateQueries({ queryKey: ['products'] });
      }
    });

    return () => {
      socket.off('product:update', handleProductChange);
      socket.off('product:stock_update', handleStockChange);
      socket.off('product:delete', handleProductChange);
    };
  }, [qc]);


  const setFilter = <K extends keyof ProductFilters>(key: K, value: ProductFilters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
  };

  const handleCategorySelect = (categoryId: string) => {
    setFilter('category_id', categoryId);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (categoryId) next.set('category', categoryId);
      else next.delete('category');
      return next;
    });
  };

  const clearFilters = () => {
    setFilters({ search: '', category_id: '', crop: '', min_price: 0, max_price: dynamicMaxPrice, in_stock_only: false, sort: 'relevance' });
    setSearchParams({});
  };

  const hasActiveFilters = filters.search || filters.category_id || filters.crop ||
    filters.in_stock_only || (filters.max_price < dynamicMaxPrice);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-green-100 py-4 sm:py-5 px-3 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
            {t.allFertilizers || 'All Fertilizers'}
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-0.5">
            {products.length} {lang === 'ta' ? 'தயாரிப்புகள் கிடைக்கின்றன' : `product${products.length !== 1 ? 's' : ''} available`}
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
        {/* Search + Sort + Filter toggle */}
        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 mb-3 sm:mb-4">
          <div className="flex-1 flex items-center bg-white border border-green-100 rounded-xl px-3.5 py-2.5 gap-2 shadow-xs focus-within:border-green-400 transition-all">
            <Search className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <input
              value={filters.search}
              onChange={(e) => setFilter('search', e.target.value)}
              placeholder={t.searchPlaceholder}
              className="flex-1 bg-transparent focus:outline-none text-xs sm:text-sm text-gray-700 min-w-0"
            />
            {filters.search && (
              <button onClick={() => setFilter('search', '')}><X className="w-4 h-4 text-gray-400" /></button>
            )}
          </div>
          <div className="flex gap-2">
            <select
              value={filters.sort}
              onChange={(e) => setFilter('sort', e.target.value as ProductFilters['sort'])}
              className="flex-1 sm:flex-none bg-white border border-green-100 rounded-xl px-3 py-2.5 text-xs sm:text-sm text-gray-700 focus:outline-none shadow-xs"
            >
              <option value="relevance">{t.sortRelevance || 'Sort: Relevance'}</option>
              <option value="price_asc">{t.sortPriceAsc || 'Price: Low → High'}</option>
              <option value="price_desc">{t.sortPriceDesc || 'Price: High → Low'}</option>
              <option value="name_asc">{t.sortNameAsc || 'Name: A → Z'}</option>
              <option value="newest">{t.sortNewest || 'Newest First'}</option>
            </select>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all shadow-xs shrink-0 ${
                hasActiveFilters ? 'bg-green-700 text-white border-green-700' : 'bg-white border-gray-200 text-gray-600 hover:border-green-300'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t.filters || 'Filters'} {hasActiveFilters ? '•' : ''}</span>
            </button>
          </div>
        </div>

        {/* Category pills */}
        <div className="flex gap-1.5 sm:gap-2 flex-wrap mb-3 sm:mb-4">
          <button onClick={() => handleCategorySelect('')}
            className={`px-3 py-1 rounded-full text-xs sm:text-sm font-medium border transition-all ${!filters.category_id ? 'bg-green-700 text-white border-green-700 shadow-xs' : 'bg-white border-gray-200 text-gray-600 hover:border-green-300'}`}>
            {t.allCategories || 'All'}
          </button>
          {categories.map((c) => (
            <button key={c.id} onClick={() => handleCategorySelect(c.id)}
              className={`px-3 py-1 rounded-full text-xs sm:text-sm font-medium border transition-all ${filters.category_id === c.id ? 'bg-green-700 text-white border-green-700 shadow-xs' : 'bg-white border-gray-200 text-gray-600 hover:border-green-300'}`}>
              {lang === 'ta' && c.name_ta ? c.name_ta : c.name}
            </button>
          ))}
        </div>

        {/* Expanded filters */}
        {showFilters && (
          <div className="bg-white rounded-2xl border border-green-100 p-5 mb-5 shadow-sm">
            <div className="grid sm:grid-cols-3 gap-5">
              {/* Crop filter */}
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-2">{t.suitableCrop || 'Suitable Crop'}</label>
                <select value={filters.crop} onChange={(e) => setFilter('crop', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500 bg-white">
                  <option value="">{t.allCrops || 'All Crops'}</option>
                  {CROP_LIST.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              {/* Price range */}
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-2">{t.maxPrice || 'Max Price'}: ₹{filters.max_price}</label>
                <input
                  type="range"
                  min={0}
                  max={dynamicMaxPrice}
                  step={10}
                  value={Math.min(filters.max_price, dynamicMaxPrice)}
                  onChange={(e) => setFilter('max_price', Number(e.target.value))}
                  className="w-full accent-green-700"
                />
                <div className="flex justify-between text-xs text-gray-400 mt-1"><span>₹0</span><span>₹{dynamicMaxPrice}</span></div>
              </div>
              {/* In stock */}
              <div className="flex items-center gap-3 pt-6">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={filters.in_stock_only}
                    onChange={(e) => setFilter('in_stock_only', e.target.checked)} className="sr-only peer" />
                  <div className="w-11 h-6 bg-gray-200 peer-checked:bg-green-600 rounded-full peer-checked:after:translate-x-full after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all" />
                </label>
                <span className="text-sm text-gray-700">{t.inStockOnly || 'In Stock Only'}</span>
              </div>
            </div>
            {hasActiveFilters && (
              <button onClick={clearFilters} className="mt-4 text-sm text-red-600 hover:underline">
                {t.clearFilters || 'Clear all filters'}
              </button>
            )}
          </div>
        )}

        {/* Products grid */}
        {isLoading ? (
          <div className="flex justify-center py-16"><Spinner size="lg" /></div>
        ) : products.length === 0 ? (
          <div className="bg-white rounded-2xl border border-green-100">
            <EmptyState
              icon={<Package className="w-7 h-7" />}
              title={hasActiveFilters ? (lang === 'ta' ? 'வடிகட்டிகளுக்கு பொருந்தும் தயாரிப்புகள் எதுவும் இல்லை' : 'No products match your filters') : t.noProductsYet}
              subtitle={hasActiveFilters ? (lang === 'ta' ? 'வடிகட்டிகளை மாற்றி அல்லது நீக்கி பார்க்கவும்.' : 'Try adjusting or clearing your filters.') : (lang === 'ta' ? 'தயாரிப்புகள் விரைவில் கிடைக்கும்.' : 'Products will be available soon.')}
              action={hasActiveFilters ? <Button variant="outline" onClick={clearFilters}>{lang === 'ta' ? 'வடிகட்டிகளை அழிக்க' : 'Clear Filters'}</Button> : undefined}
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </div>
    </div>
  );
}
