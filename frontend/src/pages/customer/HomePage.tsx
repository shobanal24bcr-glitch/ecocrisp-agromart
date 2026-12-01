import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight, ShoppingCart, Package, Leaf, Tag, ChevronRight,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { productService, categoryService, offerService } from '../../services';
import { ProductCard } from '../../components/customer/ProductCard';
import { SectionHeader, EmptyState, Spinner, Button } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../constants';
import { formatPrice } from '../../utils';
import type { Product, Offer } from '../../types';

const ICON_MAP: Record<string, string> = {
  Leaf: '🌿', Droplets: '💧', Sprout: '🌱', Zap: '⚡',
  Microscope: '🔬', FlaskConical: '🧪',
};

const AGRI_TIPS = [
  {
    emoji: '🧪',
    title: 'Test Your Soil First',
    title_ta: 'மண் பரிசோதனை முதலில்',
    tip: 'Always test soil pH before selecting fertilizers. Optimal pH 6.0–7.0 ensures maximum nutrient absorption.',
    tip_ta: 'உரங்களை தேர்வு செய்வதற்கு முன் மண் pH பரிசோதனை செய்யுங்கள்.',
  },
  {
    emoji: '📊',
    title: 'Split Nitrogen Applications',
    title_ta: 'நைட்ரஜனை பிரித்து இடுங்கள்',
    tip: 'Apply nitrogen in 2–3 splits: 30% at planting, 40% at tillering, 30% at panicle stage.',
    tip_ta: 'நைட்ரஜனை 2–3 தவணைகளில் இடுங்கள்: நடவு 30%, கத்தை 40%, பூ 30%.',
  },
  {
    emoji: '💧',
    title: 'Drip Fertigation Works Best',
    title_ta: 'டிரிப் ஃபெர்டிகேஷன் சிறந்தது',
    tip: 'Water-soluble fertilizers in drip systems improve uptake by up to 40% while reducing leaching losses.',
    tip_ta: 'டிரிப் அமைப்பில் நீரில் கரையும் உரங்கள் உறிஞ்சுதலை 40% வரை அதிகரிக்கும்.',
  },
  {
    emoji: '🌱',
    title: 'Organic + Chemical Integration',
    title_ta: 'ஆர்கானிக் + ரசாயன இணைப்பு',
    tip: 'Combining organic matter with chemical fertilizers improves soil structure and can reduce synthetic input needs by 25–30%.',
    tip_ta: 'கரிம பொருட்களை ரசாயன உரங்களுடன் இணைப்பது மண் அமைப்பை மேம்படுத்தும்.',
  },
];

export default function HomePage() {
  const { lang } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();

  const { data: featured = [], isLoading: loadingFeatured } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => productService.getFeatured(),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => categoryService.getAll(),
  });

  const { data: offers = [] } = useQuery({
    queryKey: ['offers', 'active'],
    queryFn: () => offerService.getActive(),
  });

  const { data: allProducts = [] } = useQuery({
    queryKey: ['products', 'all'],
    queryFn: () => productService.getAll(),
  });

  const nonFeatured = allProducts.filter((p) => !p.is_featured).slice(0, 4);

  return (
    <div className="min-h-screen">
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden" style={{ minHeight: 540 }}>
        <img
          src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1600&h=700&fit=crop"
          alt="Farm"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0" style={{
          background: 'linear-gradient(to right, rgba(10,35,15,0.93) 0%, rgba(15,50,20,0.75) 50%, rgba(20,60,25,0.30) 100%)',
        }} />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-24 flex items-center" style={{ minHeight: 540 }}>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-xl"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold mb-5"
              style={{ background: 'rgba(74,222,128,0.12)', color: '#86efac', border: '1px solid rgba(74,222,128,0.25)' }}>
              <Leaf className="w-3 h-3" /> {lang === 'ta' ? 'சான்றளிக்கப்பட்ட உரம் தளம் · தமிழ்நாடு' : 'Certified Fertilizer Platform · Tamil Nadu'}
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight mb-5"
              style={{ fontFamily: 'Georgia, serif' }}>
              {t.heroTitle ?? 'Premium Fertilizers for Exceptional Harvests'}
            </h1>
            <p className="text-green-100/80 text-base sm:text-lg mb-8 leading-relaxed">
              {t.heroSub ?? 'Sourced from certified manufacturers. Delivered to your farm.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button size="lg" onClick={() => navigate('/products')} icon={<ShoppingCart className="w-4 h-4" />}>
                {t.shopNow}
              </Button>
              <Button size="lg" variant="outline"
                className="!bg-white/10 !border-white/30 !text-white hover:!bg-white/20"
                onClick={() => navigate('/bulk-request')}
                icon={<ChevronRight className="w-4 h-4" />}
              >
                {t.bulkOrder}
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Trust bar ─────────────────────────────────────────────────────── */}
      <div className="bg-green-700 py-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-sm text-green-100">
          {[
            ['🚜', lang === 'ta' ? 'நேரடி பண்ணை சப்ளை' : 'Direct Farm Supply'],
            ['✅', lang === 'ta' ? '100% அசல் பொருட்கள்' : '100% Genuine Products'],
            ['🔒', lang === 'ta' ? 'பாதுகாப்பான பரிவர்த்தனை' : 'Secure Payment'],
            ['📞', lang === 'ta' ? 'விவசாய நிபுணர் உதவி' : 'Expert Farm Support'],
            ['🌿', lang === 'ta' ? 'சான்றளிக்கப்பட்ட தேர்வுகள்' : 'NPOP Certified Options'],
          ].map(([icon, text]) => (
            <span key={text} className="flex items-center gap-2">
              <span>{icon}</span>{text}
            </span>
          ))}
        </div>
      </div>

      {/* ── Categories ────────────────────────────────────────────────────── */}
      {categories.length > 0 && (
        <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6">
          <SectionHeader
            eyebrow={lang === 'ta' ? 'வகைகள்' : 'Browse'}
            title={t.shopByCategory}
            action={
              <Link to="/products" className="flex items-center gap-1.5 text-green-700 font-semibold text-sm hover:gap-2.5 transition-all whitespace-nowrap">
                {t.viewAll} <ArrowRight className="w-4 h-4" />
              </Link>
            }
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {categories.map((c) => (
              <Link
                key={c.id}
                to={`/products?category=${c.id}`}
                className="bg-white rounded-2xl p-5 border border-green-100 hover:border-green-300 hover:shadow-md transition-all text-left group"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 text-xl border ${c.color_class}`}>
                  {ICON_MAP[c.icon] ?? '🌿'}
                </div>
                <div className="font-semibold text-sm text-gray-800 leading-tight">
                  {lang === 'ta' && c.name_ta ? c.name_ta : c.name}
                </div>
                <div className="text-xs text-gray-400 mt-1">
                  {lang === 'ta' && c.desc_ta ? c.desc_ta : c.description}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── Featured Products ─────────────────────────────────────────────── */}
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <SectionHeader
            eyebrow={lang === 'ta' ? 'சிறப்பு' : 'Featured'}
            title={lang === 'ta' ? 'சிறப்பு உரங்கள்' : 'Featured Fertilizers'}
            subtitle={lang === 'ta' ? 'அனைத்து பயிர்களுக்கும் பருவத்திற்குமான தரமான பொருட்கள்' : 'Quality products for every crop and season'}
            action={
              <Link to="/products" className="flex items-center gap-1.5 text-green-700 font-semibold text-sm hover:gap-2.5 transition-all whitespace-nowrap">
                {t.viewAll} <ArrowRight className="w-4 h-4" />
              </Link>
            }
          />
          {loadingFeatured ? (
            <div className="flex justify-center py-16"><Spinner size="lg" /></div>
          ) : featured.length === 0 ? (
            <div className="border-2 border-dashed border-gray-200 rounded-3xl">
              <EmptyState
                icon={<Package className="w-7 h-7" />}
                title={t.noProductsYet}
                subtitle="The administrator will publish products soon."
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
              {featured.map((p: Product) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Active Offers ─────────────────────────────────────────────────── */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeader eyebrow={lang === 'ta' ? 'சேமிப்பு' : 'Savings'} title={lang === 'ta' ? 'சிறப்பு சலுகைகள்' : 'Special Offers'} />
        {offers.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-gray-200">
            <EmptyState
              icon={<Tag className="w-7 h-7" />}
              title="No Active Offers"
              subtitle={t.noOffersYet}
            />
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-5">
            {offers.map((o: Offer) => (
              <div
                key={o.id}
                className="rounded-2xl p-6 flex items-center gap-5"
                style={{ background: 'linear-gradient(135deg,#0d2b12,#1a5c2a)' }}
              >
                <div className="w-16 h-16 bg-green-500/20 rounded-2xl flex items-center justify-center flex-shrink-0 text-3xl">
                  🎁
                </div>
                <div className="flex-1">
                  <h3 className="font-bold text-white mb-1">{o.title}</h3>
                  <p className="text-green-300 text-sm mb-2">
                    {o.discount_type === 'percentage' ? `${o.discount}% OFF` : `${formatPrice(o.discount)} OFF`}
                    {o.min_order > 0 ? ` on orders above ${formatPrice(o.min_order)}` : ''}
                  </p>
                  <div className="inline-flex bg-white/10 rounded-lg px-3 py-1.5">
                    <span className="font-mono font-bold text-white text-sm tracking-wider">{o.code}</span>
                  </div>
                </div>
                <div className="text-right text-xs text-green-400 flex-shrink-0">
                  <p>Valid until</p>
                  <p className="font-semibold">{o.valid_until}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── More Products ─────────────────────────────────────────────────── */}
      {nonFeatured.length > 0 && (
        <section className="py-16 bg-gray-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <SectionHeader
              eyebrow={lang === 'ta' ? 'ஆராய்ச்சி' : 'Explore'}
              title={lang === 'ta' ? 'மேலும் உரங்கள்' : 'More Fertilizers'}
              action={
                <Link to="/products" className="flex items-center gap-1.5 text-green-700 font-semibold text-sm hover:gap-2.5 transition-all whitespace-nowrap">
                  {t.viewAll} <ArrowRight className="w-4 h-4" />
                </Link>
              }
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {nonFeatured.map((p: Product) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Agricultural Tips ─────────────────────────────────────────────── */}
      <section className="py-16" style={{ background: 'linear-gradient(135deg,#0d2b12 0%,#1a4721 100%)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <SectionHeader
            eyebrow={lang === 'ta' ? 'விவசாய அறிவு' : 'Knowledge'}
            title={lang === 'ta' ? 'விவசாய குறிப்புகள்' : 'Agricultural Tips'}
            subtitle={lang === 'ta' ? 'நமது வேளாண் நிபுணர்களின் வழிகாட்டுதல்' : 'Expert guidance from our agronomists'}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {AGRI_TIPS.map((tip, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="rounded-2xl p-6"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}
              >
                <div className="text-3xl mb-3">{tip.emoji}</div>
                <h3 className="font-bold text-white mb-2">
                  {lang === 'ta' ? tip.title_ta : tip.title}
                </h3>
                <p className="text-green-300/70 text-sm leading-relaxed">
                  {lang === 'ta' ? tip.tip_ta : tip.tip}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────────────── */}
      <section className="py-14 bg-green-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3" style={{ fontFamily: 'Georgia, serif' }}>
            {lang === 'ta' ? 'உங்கள் விளைச்சலை பெருக்க தயாரா?' : 'Ready to Boost Your Harvest?'}
          </h2>
          <p className="text-green-100/80 mb-7">
            {lang === 'ta' ? 'உத்தரவாதமான தரத்துடன் எங்கள் சான்றளிக்கப்பட்ட உரங்களை இப்போதே ஆர்டர் செய்யுங்கள்.' : 'Browse our complete range of certified fertilizers with guaranteed quality.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button size="lg" className="!bg-white !text-green-700 hover:!bg-green-50 shadow-lg" onClick={() => navigate('/products')} icon={<ArrowRight className="w-4 h-4" />}>
              {t.shopNow}
            </Button>
            <Button size="lg" variant="outline" className="!border-white/30 !text-white hover:!bg-white/10" onClick={() => navigate('/bulk-request')}>
              {t.bulkOrder}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
