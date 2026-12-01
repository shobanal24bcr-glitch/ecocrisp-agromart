import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShoppingCart, Heart, Search, User, Menu, X, Leaf,
  Globe, ChevronDown, LogOut, Package, Bell, Truck,
  MessageSquare, Newspaper, Home, Grid, RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCartStore } from '../../store/cartStore';
import { useWishlistStore } from '../../store/wishlistStore';
import { T } from '../../constants';
import { CustomerNotificationDropdown } from './CustomerNotificationDropdown';

export function Navbar() {
  const { profile, isAuthenticated, signOut, lang, setLang, isAdmin } = useAuth();
  const cartCount = useCartStore((s) => s.itemCount());
  const wishlistCount = useWishlistStore((s) => s.ids.length);
  const t = T[lang];
  const navigate = useNavigate();
  const location = useLocation();
  const isHomePage = location.pathname === '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const { contact } = useStoreContact();

  // Close profile dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
      setSearchOpen(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
    setProfileOpen(false);
  };

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  const navLinks = [
    { to: '/', label: t.home, icon: Home },
    { to: '/products', label: t.products, icon: Grid },
    { to: '/community', label: t.community, icon: MessageSquare },
    { to: '/contact', label: t.contact, icon: null },
  ];

  return (
    <>
      {/* Top strip */}
      <div className="bg-green-800 text-white text-xs py-1.5 hidden md:block">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
          <span className="font-semibold text-green-200">VELAN TRADERS - ECOCRISP AGROMART</span>
          <div className="flex items-center gap-4 text-green-300">
            <button
              onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}
              className="flex items-center gap-1 hover:text-white transition-colors"
            >
              <Globe className="w-3 h-3" />
              {lang === 'en' ? 'தமிழ்' : 'English'}
            </button>
          </div>
        </div>
      </div>

      {/* Main navbar */}
      <nav className="sticky top-0 z-40 bg-white border-b border-green-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6">
          <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 h-16">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2 flex-shrink-0 group">
              <div className="w-8 h-8 sm:w-9 sm:h-9 bg-green-700 rounded-xl flex items-center justify-center shadow-xs group-hover:bg-green-800 transition-colors">
                <Leaf className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-sm sm:text-base lg:text-lg text-green-900 tracking-tight leading-tight" style={{ fontFamily: 'Georgia,serif' }}>
                  VELAN TRADERS <span className="hidden sm:inline">- ECOCRISP AGROMART</span>
                </span>
                <span className="text-[9px] sm:text-[10px] text-green-600 font-medium tracking-wide">
                  {t.tagline} · Kangayam
                </span>
              </div>
            </Link>

            {/* Desktop search - hidden on homepage */}
            {!isHomePage ? (
              <form onSubmit={handleSearch} className="flex-1 max-w-xs lg:max-w-sm xl:max-w-md hidden lg:flex items-center bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 gap-2 focus-within:border-green-400 focus-within:bg-white transition-all">
                <Search className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="bg-transparent text-sm flex-1 focus:outline-none placeholder:text-gray-400 min-w-0"
                />
              </form>
            ) : (
              <div className="flex-1" />
            )}

            {/* Desktop nav links */}
            <div className="hidden xl:flex items-center gap-0.5 ml-1">
              {navLinks.map(({ to, label }) => (
                <Link
                  key={to}
                  to={to}
                  className={`px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive(to)
                      ? 'bg-green-50 text-green-700'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                  }`}
                >
                  {label}
                </Link>
              ))}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-1 sm:gap-1.5 ml-auto flex-shrink-0">
              {/* Search toggle (mobile & split tab) - hidden on homepage */}
              {!isHomePage && (
                <button
                  onClick={() => setSearchOpen(!searchOpen)}
                  className="lg:hidden w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl hover:bg-gray-50"
                  aria-label="Search"
                >
                  <Search className="w-4 h-4 sm:w-5 sm:h-5 text-gray-600" />
                </button>
              )}

              {/* Wishlist */}
              <Link to="/wishlist" className="relative w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl hover:bg-gray-50 transition-colors" aria-label="Wishlist">
                <Heart className="w-4 h-4 sm:w-5 sm:h-5 text-gray-600" />
                {wishlistCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                    {wishlistCount > 9 ? '9+' : wishlistCount}
                  </span>
                )}
              </Link>

              {/* Customer Notification Dropdown */}
              <CustomerNotificationDropdown />

              {/* Cart */}
              <Link to="/cart" className="relative w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl hover:bg-gray-50 transition-colors" aria-label="Cart">
                <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5 text-gray-600" />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-green-700 text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                    {cartCount > 9 ? '9+' : cartCount}
                  </span>
                )}
              </Link>

              {/* Profile dropdown */}
              {isAuthenticated ? (
                <div className="relative" ref={profileRef}>
                  <button
                    onClick={() => setProfileOpen(!profileOpen)}
                    className="flex items-center gap-1 px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-xl hover:bg-gray-50 text-sm text-gray-600 font-medium transition-colors"
                  >
                    <div className="w-7 h-7 bg-green-50 border border-green-200 rounded-full flex items-center justify-center text-green-700 font-bold text-xs">
                      {profile?.full_name?.[0]?.toUpperCase() ?? 'U'}
                    </div>
                    <ChevronDown className="w-3 h-3 hidden sm:block" />
                  </button>
                  {profileOpen && (
                    <div className="absolute right-0 top-full mt-1 bg-white rounded-2xl shadow-xl border border-gray-100 w-52 py-2 z-50">
                      <div className="px-4 py-2 border-b border-gray-50 mb-1">
                        <p className="font-semibold text-sm text-gray-800 truncate">{profile?.full_name}</p>
                        <p className="text-xs text-gray-400 truncate">{profile?.role}</p>
                      </div>
                      {[
                        { label: t.profile, to: '/profile', icon: User },
                        { label: t.orders, to: '/orders', icon: Package },
                        { label: t.buyAgain, to: '/profile?tab=buy-again', icon: RotateCcw },
                        { label: t.wishlist, to: '/wishlist', icon: Heart },
                        { label: t.bulkOrder, to: '/bulk-request', icon: Package },
                      ].map(({ label, to, icon: Icon }) => (
                        <Link
                          key={to}
                          to={to}
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-gray-50 text-gray-700 transition-colors"
                        >
                          <Icon className="w-4 h-4 text-gray-400" />{label}
                        </Link>
                      ))}
                      {isAdmin && (
                        <>
                          <div className="border-t border-gray-100 my-1" />
                          <Link
                            to="/admin"
                            onClick={() => setProfileOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-green-50 text-green-700 font-semibold transition-colors"
                          >
                            <Grid className="w-4 h-4" /> Admin Dashboard
                          </Link>
                        </>
                      )}
                      {profile?.role === 'delivery_agent' && (
                        <>
                          <div className="border-t border-gray-100 my-1" />
                          <Link
                            to="/delivery"
                            onClick={() => setProfileOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-blue-50 text-blue-700 font-semibold transition-colors"
                          >
                            <Truck className="w-4 h-4" /> Delivery Portal
                          </Link>
                        </>
                      )}
                      <div className="border-t border-gray-100 my-1" />
                      <button
                        onClick={handleSignOut}
                        className="flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50 w-full transition-colors"
                      >
                        <LogOut className="w-4 h-4" />{t.logout}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  to="/login"
                  className="flex items-center gap-1 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-green-700 text-white text-xs sm:text-sm font-semibold hover:bg-green-800 transition-colors"
                >
                  <User className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="hidden xs:inline">{t.login}</span>
                </Link>
              )}

              {/* Hamburger button for navigation */}
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="xl:hidden w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl hover:bg-gray-50"
                aria-label="Toggle menu"
              >
                {mobileOpen ? <X className="w-5 h-5 text-gray-700" /> : <Menu className="w-5 h-5 text-gray-700" />}
              </button>
            </div>
          </div>

          {/* Mobile search */}
          {!isHomePage && searchOpen && (
            <form onSubmit={handleSearch} className="md:hidden pb-3">
              <div className="flex items-center bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 gap-2">
                <Search className="w-4 h-4 text-gray-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  autoFocus
                  className="bg-transparent text-sm flex-1 focus:outline-none"
                />
                {searchQuery && (
                  <button type="button" onClick={() => setSearchQuery('')}>
                    <X className="w-4 h-4 text-gray-400" />
                  </button>
                )}
              </div>
            </form>
          )}

              {/* Mobile menu */}
              {mobileOpen && (
                <div className="md:hidden border-t border-gray-100 py-3 pb-4 space-y-1">
                  {navLinks.map(({ to, label, icon: Icon }) => (
                    <Link
                      key={to}
                      to={to}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                        isActive(to) ? 'bg-green-50 text-green-700 font-medium' : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {Icon && <Icon className="w-4 h-4" />}{label}
                    </Link>
                  ))}
                  <div className="border-t border-gray-100 my-2" />
                  
                  {/* Language switch button - available for all users */}
                  <button
                    onClick={() => {
                      setLang(lang === 'en' ? 'ta' : 'en');
                      setMobileOpen(false);
                    }}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-green-800 bg-green-50 hover:bg-green-100 w-full transition-colors cursor-pointer"
                  >
                    <Globe className="w-4 h-4 text-green-700" />
                    <span>{lang === 'en' ? 'தமிழுக்கு மாறவும் (Switch to Tamil)' : 'Switch to English (ஆங்கிலம்)'}</span>
                  </button>

                  <div className="border-t border-gray-100 my-2" />

                  {isAuthenticated ? (
                    <>
                      {[
                        { label: t.profile, to: '/profile' },
                        { label: t.orders, to: '/orders' },
                        { label: t.buyAgain, to: '/profile?tab=buy-again' },
                        { label: t.wishlist, to: '/wishlist' },
                        { label: t.bulkOrder, to: '/bulk-request' },
                      ].map(({ label, to }) => (
                        <Link key={to} to={to} onClick={() => setMobileOpen(false)} className="block px-3 py-2.5 rounded-xl text-sm text-gray-700 hover:bg-gray-50">{label}</Link>
                      ))}
                      {isAdmin && (
                        <Link to="/admin" onClick={() => setMobileOpen(false)} className="block px-3 py-2.5 rounded-xl text-sm font-bold text-green-700 bg-green-50">
                          🛡️ Admin Dashboard
                        </Link>
                      )}
                      {profile?.role === 'delivery_agent' && (
                        <Link to="/delivery" onClick={() => setMobileOpen(false)} className="block px-3 py-2.5 rounded-xl text-sm font-bold text-blue-700 bg-blue-50">
                          🚚 Delivery Portal
                        </Link>
                      )}
                      <button
                        onClick={() => { handleSignOut(); setMobileOpen(false); }}
                        className="block w-full text-left px-3 py-2.5 rounded-xl text-sm text-red-600 hover:bg-red-50"
                      >
                        {t.logout}
                      </button>
                    </>
                  ) : (
                    <Link to="/login" onClick={() => setMobileOpen(false)} className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-green-700 bg-green-50">
                      {t.login} / {t.signup}
                    </Link>
                  )}
                </div>
              )}
        </div>
      </nav>
    </>
  );
}

// Local hook to get contact info from store (avoids circular dep)
function useStoreContact() {
  const [contact, setContact] = useState<{ phone: string; email: string } | null>(null);
  useEffect(() => {
    import('../../services').then(({ categoryService: _ }) => {
      // Contact info comes from the store context in the real app
      // Placeholder for now
    });
  }, []);
  return { contact };
}
