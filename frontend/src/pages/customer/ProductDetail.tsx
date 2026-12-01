import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, ShoppingCart, ChevronRight, Minus, Plus, Bell, Shield, Star, Info, CheckCircle, AlertCircle, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { productService, offerService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { useCartStore } from '../../store/cartStore';
import { useWishlistStore } from '../../store/wishlistStore';
import { T, BADGE_STYLES } from '../../constants';
import { formatPrice, discountPercent, formatDate } from '../../utils';
import { ProductCard } from '../../components/customer/ProductCard';
import { Button, Spinner, EmptyState, Badge, Card } from '../../components/ui';
import { getSocket } from '../../lib/socket';
import type { Product, Review, Offer } from '../../types';

const TABS = [
  { id: 'description', label: 'Description' },
  { id: 'benefits',    label: 'Benefits'     },
  { id: 'usage',       label: 'How to Use'   },
  { id: 'specs',       label: 'Specifications'},
  { id: 'safety',      label: 'Safety'        },
  { id: 'reviews',     label: 'Reviews'       },
];

export default function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { lang, user, isAuthenticated } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState('description');
  const [activeImg, setActiveImg] = useState<string | null>(null);
  const [notifyEmail, setNotifyEmail] = useState('');
  const [notified, setNotified] = useState(false);

  // Review form states
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const addItem = useCartStore((s) => s.addItem);
  const isInCart = useCartStore((s) => slug ? s.isInCart(slug) : false);
  const isInWishlist = useWishlistStore((s) => s.isInWishlist(slug ?? ''));
  const toggleWishlist = useWishlistStore((s) => s.toggle);

  const { data: product, isLoading, error } = useQuery({
    queryKey: ['product', slug],
    queryFn: () => productService.getBySlug(slug!),
    enabled: Boolean(slug),
  });

  const { data: allProducts = [] } = useQuery({
    queryKey: ['products', 'all'],
    queryFn: () => productService.getAll(),
    enabled: Boolean(product),
  });

  const { data: offers = [] } = useQuery({
    queryKey: ['offers', 'active'],
    queryFn: () => offerService.getActive(),
  });

  const { data: reviewsData, isLoading: loadingReviews } = useQuery({
    queryKey: ['product-reviews', product?.id],
    queryFn: () => productService.getReviews(product!.id),
    enabled: Boolean(product?.id),
  });

  const { data: canReviewData } = useQuery({
    queryKey: ['product-can-review', product?.id, user?.id],
    queryFn: () => productService.canReview(product!.id),
    enabled: Boolean(product?.id && user?.id),
  });

  // Real-time stock & product updates via Socket.io
  useEffect(() => {
    const socket = getSocket();

    const handleProductChange = (updated: any) => {
      if (updated?.slug === slug || String(updated?._id || updated?.id) === String(product?.id)) {
        qc.invalidateQueries({ queryKey: ['product', slug] });
      }
      qc.invalidateQueries({ queryKey: ['products'] });
    };

    const handleStockChange = ({ id, stock }: { id: string; stock: number }) => {
      if (product && String(product.id) === String(id)) {
        qc.setQueryData(['product', slug], (old: any) => old ? { ...old, stock } : old);
        qc.invalidateQueries({ queryKey: ['product', slug] });
      }
      qc.invalidateQueries({ queryKey: ['products'] });
    };

    socket.on('product:update', handleProductChange);
    socket.on('product:stock_update', handleStockChange);
    socket.on('admin:update', (event: any) => {
      if (event?.entity === 'products' || event?.entity === 'inventory') {
        qc.invalidateQueries({ queryKey: ['product', slug] });
        qc.invalidateQueries({ queryKey: ['products'] });
      }
    });

    return () => {
      socket.off('product:update', handleProductChange);
      socket.off('product:stock_update', handleStockChange);
    };
  }, [slug, product?.id, qc]);


  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><Spinner size="lg" /></div>;
  if (!product) return (
    <div className="min-h-screen flex items-center justify-center">
      <EmptyState icon={<AlertCircle className="w-7 h-7" />} title="Product not found"
        action={<Button onClick={() => navigate('/products')}>Browse Products</Button>} />
    </div>
  );

  const pName = lang === 'ta' && product.name_ta ? product.name_ta : product.name;
  const pDesc = lang === 'ta' && product.description_ta ? product.description_ta : product.description;
  const pBenefits = product.benefits;
  const pUsage = product.usage_guidelines;
  const primaryImage = product.images?.find((i) => i.is_primary)?.url ?? product.images?.[0]?.url;
  const currentImg = activeImg ?? primaryImage ?? 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=600&h=500&fit=crop';
  const discount = discountPercent(product.price, product.mrp);
  const isOOS = product.stock === 0;
  const related = allProducts.filter((p) => p.category_id === product.category_id && p.id !== product.id).slice(0, 4);

  const productOffer = offers.find((o) => (o.product === product.id || (product as any)._id === o.product || o.productName === product.name) && o.is_active);
  const offerPercent = productOffer?.percentage || 0;
  const effectivePrice = offerPercent > 0
    ? Math.max(0, Math.round(product.price * (1 - offerPercent / 100)))
    : product.price;

  const handleAddToCart = () => {
    const itemToAdd = offerPercent > 0 ? { ...product, price: effectivePrice } : product;
    addItem(itemToAdd, qty);
    toast.success(`${pName} added to cart!`);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-gray-400 mb-7 flex-wrap">
          <Link to="/" className="hover:text-green-700">{t.home}</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link to="/products" className="hover:text-green-700">{t.products}</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-gray-600 truncate max-w-[200px]">{pName}</span>
        </nav>

        <div className="grid lg:grid-cols-2 gap-10 mb-12">
          {/* Image gallery */}
          <div className="space-y-3">
            <div className="bg-white rounded-3xl overflow-hidden border border-green-100 shadow-sm" style={{ maxHeight: 450 }}>
              <img src={currentImg} alt={pName} className="w-full h-full object-contain" style={{ maxHeight: 450, minHeight: 280 }} />
            </div>
            {product.images && product.images.length > 1 && (
              <div className="grid grid-cols-4 gap-2">
                {product.images.map((img, i) => (
                  <button key={i} onClick={() => setActiveImg(img.url)}
                    className={`rounded-xl overflow-hidden border-2 transition-all aspect-square ${currentImg === img.url ? 'border-green-500' : 'border-transparent hover:border-green-300'}`}>
                    <img src={img.url} alt={`${pName} ${i + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product info */}
          <div>
            {product.badge && (
              <span className={`inline-block text-xs font-bold px-3 py-1 rounded-full mb-3 ${BADGE_STYLES[product.badge] ?? 'bg-green-100 text-green-700'}`}>
                {product.badge}
              </span>
            )}
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1" style={{ fontFamily: 'Georgia,serif' }}>{pName}</h1>
            <p className="text-sm text-green-600 font-medium mb-1">
              {(lang === 'ta' && product.category?.name_ta) ? product.category.name_ta : product.category?.name}
            </p>
            {product.manufacturer && (
              <p className="text-xs text-gray-400 mb-2">
                {lang === 'ta' ? 'உற்பத்தியாளர்:' : 'by'} {product.manufacturer}
              </p>
            )}

            {/* Dynamic Product Rating - Starts at 0 */}
            <div className="flex items-center gap-2 mb-4 text-sm">
              {(product.reviews_count ?? 0) > 0 ? (
                <>
                  <div className="flex items-center text-amber-400">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <span key={i} className={i < Math.round(product.rating ?? 0) ? 'text-amber-400' : 'text-gray-200'}>
                        ★
                      </span>
                    ))}
                  </div>
                  <span className="font-bold text-gray-800">{Number(product.rating ?? 0).toFixed(1)}</span>
                  <span className="text-xs text-gray-400">
                    ({product.reviews_count} {lang === 'ta' ? 'சரிபார்க்கப்பட்ட மதிப்புரைகள்' : 'verified reviews'})
                  </span>
                </>
              ) : (
                <span className="text-xs text-gray-400 flex items-center gap-1">
                  <span className="text-gray-300">★</span> 0.0 ({lang === 'ta' ? 'மதிப்புரைகள் இல்லை' : 'No reviews yet'})
                </span>
              )}
            </div>

            {/* Product-Specific Offer Banner & Dynamic Pricing */}
            {productOffer && offerPercent > 0 ? (
              <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 shadow-2xs">
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-900 mb-2">
                  <span>🎁</span>
                  <span>{offerPercent}% Offer – Due to {productOffer.title || productOffer.reason || 'Special Season'}</span>
                </div>
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-bold text-green-700">{formatPrice(effectivePrice)}</span>
                  <span className="text-xl text-gray-400 line-through">{formatPrice(product.price)}</span>
                  <span className="bg-amber-100 text-amber-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
                    {offerPercent}% SPECIAL DISCOUNT
                  </span>
                </div>
              </div>
            ) : (
              /* Standard Price */
              <div className="flex items-baseline gap-3 mb-6">
                {product.price > 0 ? (
                  <>
                    <span className="text-3xl font-bold text-green-700">{formatPrice(product.price)}</span>
                    {product.mrp > product.price && (
                      <>
                        <span className="text-xl text-gray-400 line-through">{formatPrice(product.mrp)}</span>
                        <span className="bg-green-100 text-green-700 text-sm font-bold px-2.5 py-0.5 rounded-full">{discount}% OFF</span>
                      </>
                    )}
                  </>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className="text-green-700 font-bold text-lg bg-green-50 border border-green-200 rounded-xl px-4 py-2.5">
                      {t.contactForPrice}
                    </span>
                    <span className="text-xs text-gray-400">
                      {lang === 'ta' ? 'விலைக்கு அழைக்கவும் அல்லது வாட்ஸ்அப் செய்யவும்' : 'Call or WhatsApp us for pricing'}
                    </span>
                  </div>
                )}
              </div>
            )}

            <p className="text-sm leading-relaxed text-gray-600 mb-6">{pDesc}</p>

            {/* Quick info grid without delivery estimate */}
            <div className="grid grid-cols-2 gap-3 mb-6">
              {[
                ['📦', lang === 'ta' ? 'இருப்பு நிலை' : 'Stock', isOOS ? (lang === 'ta' ? 'கையிருப்பில் இல்லை' : 'Out of Stock') : (product.stock <= 10 ? (lang === 'ta' ? `குறைந்த இருப்பு (${product.stock} மட்டுமே)` : `Low Stock (Only ${product.stock} left)`) : (lang === 'ta' ? 'கையிருப்பில் உள்ளது' : 'In Stock'))],
                ['📐', lang === 'ta' ? 'பேக் அளவு' : 'Pack Size', product.pack_size || (lang === 'ta' ? 'வழக்கமான அளவு' : 'Standard')],
                ['🔄', lang === 'ta' ? 'ரிட்டர்ன் வசதி' : 'Returns', lang === 'ta' ? '7-நாள் திரும்பப்பெறும் கொள்கை' : '7-day policy after delivery'],
                ['🌿', lang === 'ta' ? 'தரம்' : 'Quality', lang === 'ta' ? '100% சான்றளிக்கப்பட்ட இயற்கை உரம்' : '100% Certified Genuine'],
              ].map(([icon, label, val]) => (
                <div key={label} className="flex items-start gap-2.5 p-3 bg-green-50 border border-green-100 rounded-xl">
                  <span className="text-lg">{icon}</span>
                  <div>
                    <div className="text-xs text-gray-500">{label}</div>
                    <div className="text-sm font-semibold text-gray-800">{val}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Suitable crops */}
            {product.suitable_crops && product.suitable_crops.length > 0 && (
              <div className="mb-6">
                <p className="text-sm font-medium text-gray-700 mb-2">
                  {lang === 'ta' ? 'பொருத்தமான பயிர்கள்:' : 'Suitable Crops:'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.suitable_crops.map((c) => (
                    <span key={c} className="text-xs bg-amber-50 text-amber-700 border border-amber-100 px-2.5 py-1 rounded-full">{c}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            {isOOS ? (
              !notified ? (
                <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4">
                  <p className="text-sm font-medium text-gray-700 mb-3">{t.notifyMe}</p>
                  <div className="flex gap-2">
                    <input value={notifyEmail} onChange={(e) => setNotifyEmail(e.target.value)}
                      type="email" placeholder="your@email.com"
                      className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500 bg-white" />
                    <Button onClick={() => { if (notifyEmail) setNotified(true); }} size="sm">Notify</Button>
                  </div>
                </div>
              ) : (
                <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-center gap-2 text-green-700 text-sm">
                  <CheckCircle className="w-4 h-4" /> You'll be notified when back in stock.
                </div>
              )
            ) : (
              <>
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden bg-white">
                    <button onClick={() => setQty(Math.max(1, qty - 1))} className="w-10 h-11 flex items-center justify-center hover:bg-gray-50 transition-colors"><Minus className="w-4 h-4" /></button>
                    <span className="w-12 text-center font-bold text-gray-800">{qty}</span>
                    <button onClick={() => setQty(Math.min(product.stock, qty + 1))} className="w-10 h-11 flex items-center justify-center hover:bg-gray-50 transition-colors"><Plus className="w-4 h-4" /></button>
                  </div>
                  <Button onClick={() => {
                    if (!product || isOOS) return;
                    const itemToAdd = productOffer && offerPercent > 0
                      ? { ...product, price: effectivePrice }
                      : product;
                    addItem(itemToAdd, qty);
                    toast.success(`${qty}x ${pName} added to cart!`, { duration: 2000 });
                  }} className="flex-1" icon={<ShoppingCart className="w-4 h-4" />}>
                    {t.addToCart}
                  </Button>
                  <button onClick={() => toggleWishlist(product.id, user?.id)}
                    className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-all ${isInWishlist ? 'bg-red-50 border-red-200' : 'border-gray-200 hover:bg-gray-50'}`}>
                    <Heart className={`w-5 h-5 ${isInWishlist ? 'fill-red-500 text-red-500' : 'text-gray-400'}`} />
                  </button>
                </div>
                <Button
                  fullWidth
                  size="lg"
                  className="!bg-amber-500 hover:!bg-amber-600 !text-white !border-amber-500 font-bold shadow-xs hover:shadow transition-all"
                  onClick={() => {
                    const itemToAdd = productOffer && offerPercent > 0
                      ? { ...product, price: effectivePrice }
                      : product;
                    addItem(itemToAdd, qty);
                    navigate('/checkout');
                  }}
                  icon={<Zap className="w-4 h-4 fill-white" />}
                >
                  {t.buyNow}
                </Button>
              </>
            )}

            {/* Price note for 0-price products */}
            {product.price === 0 && (
              <p className="text-xs text-gray-400 mt-3 text-center">
                📞 Contact us at {' '}
                <a href="tel:+919942498866" className="text-green-700 hover:underline">+91 99424 98866</a>
                {' '} or WhatsApp for pricing and availability.
              </p>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-2xl border border-green-100 overflow-hidden mb-10 shadow-sm">
          <div className="flex border-b border-gray-100 overflow-x-auto">
            {TABS.map((tab) => {
              const tabLabel = lang === 'ta' ? {
                description: 'விளக்கம்',
                benefits: 'நன்மைகள்',
                usage: 'பயன்படுத்தும் முறை',
                specs: 'விவரக்குறிப்புகள்',
                safety: 'பாதுகாப்பு',
                reviews: 'மதிப்புரைகள்',
              }[tab.id] || tab.label : tab.label;
              return (
                <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                  className={`px-5 py-4 text-sm font-semibold whitespace-nowrap transition-colors border-b-2 ${activeTab === tab.id ? 'border-green-600 text-green-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                  {tabLabel}
                </button>
              );
            })}
          </div>
          <div className="p-6">
            {activeTab === 'description' && (
              <div className="space-y-4 text-sm text-gray-600 leading-relaxed">
                <p className="text-base">{pDesc}</p>
                {product.manufacturer && (
                  <div className="mt-4 p-4 bg-green-50 border border-green-100 rounded-xl">
                    <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-1">
                      {lang === 'ta' ? 'தயாரிப்பாளர் & சந்தைப்படுத்துபவர்' : 'Packed & Marketed By'}
                    </p>
                    <p className="font-semibold text-gray-800">{product.manufacturer}</p>
                  </div>
                )}
              </div>
            )}
            {activeTab === 'benefits' && (
              <div className="space-y-2 text-sm text-gray-700">
                {pBenefits ? pBenefits.split('\n').map((line, i) => (
                  <div key={i} className={i < pBenefits.split('\n').length - 1 ? 'border-b border-gray-50 pb-2.5' : ''}>
                    {line.startsWith('•') ? (
                      <p className="flex items-start gap-2"><span className="text-green-600 flex-shrink-0 mt-0.5">✓</span><span>{line.slice(1).trim()}</span></p>
                    ) : <p className="font-semibold text-gray-800">{line}</p>}
                  </div>
                )) : <EmptyState icon={<Info className="w-6 h-6" />} title={lang === 'ta' ? 'நன்மைகள் இன்னும் சேர்க்கப்படவில்லை.' : 'Benefits not added yet.'} />}
              </div>
            )}
            {activeTab === 'usage' && (
              <div className="space-y-3 text-sm text-gray-600">
                {pUsage ? pUsage.split('\n').map((line, i) => {
                  const match = line.match(/^(\d+)\.\s*(.*)/);
                  return match ? (
                    <div key={i} className="flex gap-4 py-3 border-b border-gray-50">
                      <div className="w-8 h-8 bg-green-600 text-white rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0">{match[1]}</div>
                      <p className="text-gray-700 leading-relaxed pt-0.5">{match[2]}</p>
                    </div>
                  ) : <p key={i} className="text-gray-600 py-1 leading-relaxed">{line}</p>;
                }) : <EmptyState icon={<Info className="w-6 h-6" />} title={lang === 'ta' ? 'பயன்படுத்தும் முறைகள் இன்னும் சேர்க்கப்படவில்லை.' : 'Usage guidelines not added yet.'} />}
                {product.dosage && (
                  <div className="mt-4 p-4 bg-amber-50 border border-amber-100 rounded-xl">
                    <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-1">
                      {lang === 'ta' ? 'பரிந்துரைக்கப்படும் அளவு' : 'Recommended Dosage'}
                    </p>
                    <p className="text-sm text-gray-700">{product.dosage}</p>
                  </div>
                )}
              </div>
            )}
            {activeTab === 'specs' && (
              product.manufacturer || product.pack_size || product.mfg_date ? (
                <div className="divide-y divide-gray-50">
                  {[
                    [lang === 'ta' ? 'தயாரிப்பு பெயர்' : 'Product Name', pName],
                    [lang === 'ta' ? 'பேக் அளவு' : 'Pack Size', product.pack_size],
                    [lang === 'ta' ? 'உற்பத்தியாளர்' : 'Manufacturer', product.manufacturer],
                    [lang === 'ta' ? 'உற்பத்தி தேதி' : 'Manufacturing Date', product.mfg_date],
                    [lang === 'ta' ? 'காலாவதி தேதி' : 'Expiry Date', product.exp_date ? (lang === 'ta' ? 'பேக்கிங் தேதியிலிருந்து 3 ஆண்டுகள்' : '3 Years from date of packing') : undefined],
                    [lang === 'ta' ? 'சான்றிதழ்' : 'Certification', product.badge],
                  ].filter(([, v]) => v).map(([k, v]) => (
                    <div key={k as string} className="flex items-center py-3">
                      <span className="text-sm text-gray-500 w-44 flex-shrink-0 font-medium">{k}</span>
                      <span className="text-sm font-semibold text-gray-800">{v}</span>
                    </div>
                  ))}
                </div>
              ) : <EmptyState icon={<Info className="w-6 h-6" />} title={lang === 'ta' ? 'விவரக்குறிப்புகள் இன்னும் சேர்க்கப்படவில்லை.' : 'Specifications not added yet.'} />
            )}
            {activeTab === 'safety' && (
              product.safety_info ? (
                <div className="flex items-start gap-3 p-4 bg-green-50 border border-green-100 rounded-xl text-sm">
                  <Shield className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                  <p className="text-gray-700 leading-relaxed">{product.safety_info}</p>
                </div>
              ) : <EmptyState icon={<Shield className="w-6 h-6" />} title="Safety information not added yet." />
            )}
            {activeTab === 'reviews' && (
              <div className="space-y-6">
                {/* Rating Overview */}
                <div className="p-5 rounded-2xl bg-amber-50/50 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="text-center sm:text-left">
                      <div className="text-4xl font-extrabold text-gray-900 leading-none">
                        {(product.reviews_count ?? 0) > 0 ? Number(product.rating ?? 0).toFixed(1) : '0.0'}
                      </div>
                      <div className="flex items-center text-amber-400 text-sm mt-1 justify-center sm:justify-start">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <span key={i} className={i < Math.round(product.rating ?? 0) ? 'text-amber-400' : 'text-gray-200'}>
                            ★
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="border-l border-amber-200 pl-4 text-xs text-gray-600">
                      <p className="font-semibold text-gray-800">
                        {product.reviews_count ?? 0} {lang === 'ta' ? 'வாடிக்கையாளர் மதிப்புரைகள்' : (product.reviews_count === 1 ? 'Customer Review' : 'Customer Reviews')}
                      </p>
                      <p className="text-gray-500 mt-0.5">
                        {lang === 'ta' ? 'உண்மையான வாங்குபவர்களின் பதிவுகளிலிருந்து கணக்கிடப்பட்டது' : 'Calculated dynamically from verified buyer purchases'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Returned item notice */}
                {canReviewData?.isReturned && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                    <p className="text-xs text-amber-900 font-medium">
                      {lang === 'ta'
                        ? 'இந்த தயாரிப்பு திருப்பித் தரப்பட்டதால் (Returned) மதிப்பாய்வு எழுத இயலாது.'
                        : 'Reviews cannot be submitted for returned products.'}
                    </p>
                  </div>
                )}

                {/* Submit Review Form (Only for verified purchasers who have not returned the item) */}
                {canReviewData?.canReview && !canReviewData?.isReturned ? (
                  <div className="p-6 bg-white border border-green-200 rounded-2xl shadow-xs space-y-4">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <h4 className="font-bold text-gray-900 text-sm">
                        {lang === 'ta' ? 'சரிபார்க்கப்பட்ட கொள்முதல்: உங்கள் மதிப்பாய்வை பகிருங்கள்' : 'Verified Purchase: Leave Your Review'}
                      </h4>
                    </div>
                    <p className="text-xs text-gray-500">
                      {lang === 'ta'
                        ? `ஆர்டர் #${canReviewData.orderNumber || ''}-ல் இந்த தயாரிப்பை நீங்கள் வாங்கியுள்ளீர்கள். உங்கள் அனுபவத்தை சக விவசாயிகளுடன் பகிருங்கள்!`
                        : `You purchased this product in Order #${canReviewData.orderNumber || ''}. Share your experience with fellow farmers!`}
                    </p>
                    <form onSubmit={async (e) => {
                      e.preventDefault();
                      if (!product?.id) return;
                      setSubmittingReview(true);
                      try {
                        await productService.submitReview(product.id, {
                          rating: reviewRating,
                          comment: reviewComment.trim(),
                        });
                        toast.success(lang === 'ta' ? '✓ உங்கள் மதிப்பாய்வு சமர்ப்பிக்கப்பட்டது!' : '✓ Your review has been submitted!');
                        setReviewComment('');
                        qc.invalidateQueries({ queryKey: ['product-reviews', product.id] });
                        qc.invalidateQueries({ queryKey: ['product-can-review', product.id] });
                        qc.invalidateQueries({ queryKey: ['product', slug] });
                        qc.invalidateQueries({ queryKey: ['products'] });
                      } catch (err: any) {
                        toast.error(err.response?.data?.message || err.message || (lang === 'ta' ? 'மதிப்பாய்வு தோல்வியடைந்தது.' : 'Failed to submit review.'));
                      } finally {
                        setSubmittingReview(false);
                      }
                    }} className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          {lang === 'ta' ? 'உங்கள் மதிப்பீடு *' : 'Your Rating *'}
                        </label>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setReviewRating(s)}
                              className={`text-2xl transition-transform hover:scale-110 ${s <= reviewRating ? 'text-amber-400' : 'text-gray-200'}`}
                            >
                              ★
                            </button>
                          ))}
                          <span className="text-xs font-bold text-gray-700 ml-2">
                            {reviewRating} {lang === 'ta' ? '/ 5 நட்சத்திரங்கள்' : 'out of 5 stars'}
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          {lang === 'ta' ? 'உங்கள் கருத்து (விருப்பத்தேர்வு)' : 'Your Review Feedback (Optional)'}
                        </label>
                        <textarea
                          rows={3}
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder={lang === 'ta' ? 'இந்த உரம் உங்கள் பயிர்களில் எவ்வாறு செயல்பட்டது? உங்கள் முடிவுகளைப் பகிரவும்...' : 'How did this fertilizer perform on your crops? Share your results...'}
                          className="w-full border border-gray-200 rounded-xl p-3 text-xs focus:outline-none focus:border-green-600 bg-white"
                        />
                      </div>

                      <Button type="submit" size="sm" loading={submittingReview} icon={<Star className="w-3.5 h-3.5" />}>
                        {lang === 'ta' ? 'மதிப்பாய்வைச் சமர்ப்பிக்கவும்' : 'Submit Verified Review'}
                      </Button>
                    </form>
                  </div>
                ) : (
                  <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-600 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-green-700 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-gray-800">
                        {lang === 'ta' ? 'சரிபார்க்கப்பட்ட கொள்முதல் தேவை' : 'Verified Purchase Required'}
                      </p>
                      <p className="text-gray-500 mt-0.5">
                        {isAuthenticated
                          ? (lang === 'ta'
                              ? 'உண்மையான வாடிக்கையாளர் கருத்துக்களை உறுதிப்படுத்த, இந்த தயாரிப்பை வாங்கிய வாடிக்கையாளர்கள் மட்டுமே மதிப்பாய்வைச் சமர்ப்பிக்க முடியும்.'
                              : 'To ensure genuine customer feedback, only customers who have purchased this product can submit a review.')
                          : (lang === 'ta'
                              ? 'மதிப்பாய்வைச் சமர்ப்பிக்க உள்நுழைந்து இந்தத் தயாரிப்பை வாங்கவும்.'
                              : 'Please log in and purchase this product to submit a verified review.')}
                      </p>
                    </div>
                  </div>
                )}

                {/* Reviews List */}
                <div className="space-y-3 pt-2">
                  <h4 className="font-bold text-gray-900 text-sm">
                    {lang === 'ta' ? 'வாடிக்கையாளர் கருத்துக்கள்' : 'Customer Feedback'}
                  </h4>
                  {loadingReviews ? (
                    <div className="flex justify-center py-6"><Spinner size="md" /></div>
                  ) : (reviewsData || []).length === 0 ? (
                    <p className="text-xs text-gray-400 italic">
                      {lang === 'ta' ? 'மதிப்புரைகள் எதுவும் இன்னும் எழுதப்படவில்லை. முதல் மதிப்பாய்வாளராக இருங்கள்!' : 'No reviews written yet. Be the first verified buyer to review!'}
                    </p>
                  ) : (
                    (reviewsData || []).map((r: Review) => (
                      <div key={r.id} className="p-4 rounded-xl border border-gray-100 bg-white shadow-2xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-gray-800">
                              {r.user_name || (lang === 'ta' ? 'விவசாயி' : 'Verified Farmer')}
                            </span>
                            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              {lang === 'ta' ? '✓ சரிபார்க்கப்பட்ட வாங்குபவர்' : '✓ Verified Purchase'}
                            </span>
                          </div>
                          <span className="text-[11px] text-gray-400">{formatDate(r.created_at)}</span>
                        </div>
                        <div className="flex items-center text-amber-400 text-xs">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <span key={i} className={i < r.rating ? 'text-amber-400' : 'text-gray-200'}>
                              ★
                            </span>
                          ))}
                        </div>
                        {r.comment && (
                          <p className="text-xs text-gray-700 leading-relaxed pt-0.5">{r.comment}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Related products */}
        {related.length > 0 && (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-6" style={{ fontFamily: 'Georgia,serif' }}>
              {lang === 'ta' ? 'தொடர்புடைய தயாரிப்புகள்' : 'Related Products'}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
              {related.map((p: Product) => <ProductCard key={p.id} product={p} />)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
