import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Leaf, Phone, Mail, MapPin, Clock, Facebook, Twitter, Instagram, Youtube } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../constants';

import { useQuery } from '@tanstack/react-query';
import { settingsService, PublicSettings } from '../../services';

const POLICIES = ['Privacy Policy', 'Terms of Service', 'Shipping Policy', 'Return Policy', 'Refund Policy'];

interface FooterProps {
  contactInfo?: {
    phone?: string;
    email?: string;
    whatsapp?: string;
    address?: string;
    address_ta?: string;
    hours?: string;
    hours_ta?: string;
    facebook?: string;
    twitter?: string;
    instagram?: string;
    email_notifications?: boolean;
  } | null;
  categories?: { id: string; name: string; name_ta: string }[];
}

export function Footer({ contactInfo, categories }: FooterProps) {
  const { lang } = useAuth();
  const location = useLocation();
  const isHomePage = location.pathname === '/';
  const t = T[lang];

  const { data: publicSettings } = useQuery<PublicSettings>({
    queryKey: ['public-settings'],
    queryFn: () => settingsService.getPublicSettings(),
    staleTime: 60 * 1000,
  });

  const phone = contactInfo?.phone ?? publicSettings?.phone ?? '+91 99424 98866';
  const email = contactInfo?.email ?? publicSettings?.email ?? 'ecocrisp555@gmail.com';
  const address = lang === 'ta'
    ? (contactInfo?.address_ta ?? publicSettings?.address_ta ?? 'வேலன் டிரேடர்ஸ், Flat No. 38B1, திருப்பூர் ரோடு, கங்கயம் – 638701')
    : (contactInfo?.address ?? publicSettings?.address ?? 'Velan Traders, Flat No. 38B1, Tiruppur Road, Kangayam – 638701');
  const hours = lang === 'ta'
    ? (contactInfo?.hours_ta ?? publicSettings?.hours_ta ?? 'திங்கள் – சனி, காலை 8:00 – மாலை 6:00')
    : (contactInfo?.hours ?? publicSettings?.hours ?? 'Monday – Saturday, 8:00 AM – 6:00 PM IST');

  const isEmailEnabled = contactInfo?.email_notifications ?? (publicSettings?.email_notifications !== false);

  return (
    <footer style={{ background: '#0d2b12' }} className="text-white pt-14 pb-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-10">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="bg-white rounded-xl px-3 py-2 inline-flex items-center gap-2">
                <Leaf className="w-5 h-5 text-green-700" />
                <span className="font-bold text-sm text-green-950" style={{ fontFamily: 'Georgia, serif' }}>
                  VELAN TRADERS - ECOCRISP AGROMART
                </span>
              </div>
            </div>
            <p className="text-white/50 text-sm leading-relaxed mb-5">
              {lang === 'ta'
                ? 'தமிழ்நாடு முழுவதும் உள்ள விவசாயிகளுக்கு சான்றளிக்கப்பட்ட இயற்கை உரங்கள். வேலன் டிரேடர்ஸ் - ஈகோகிரிஸ்ப் அக்ரோமார்ட், காங்கேயம்.'
                : 'Certified organic fertilizers for farmers across Tamil Nadu. Packed & Marketed by VELAN TRADERS - ECOCRISP AGROMART, Kangayam.'}
            </p>
            <div className="flex gap-2.5">
              {[
                { url: contactInfo?.facebook ?? '#', Icon: Facebook },
                { url: contactInfo?.twitter ?? '#', Icon: Twitter },
                { url: contactInfo?.instagram ?? '#', Icon: Instagram },
                { url: '#', Icon: Youtube },
              ].map(({ url, Icon }, i) => (
                <a
                  key={i}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/20 transition-colors"
                  style={{ background: 'rgba(255,255,255,0.08)' }}
                >
                  <Icon className="w-4 h-4 text-white/60" />
                </a>
              ))}
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-semibold text-sm mb-4 text-white/80">
              {lang === 'ta' ? 'விரைவு இணைப்புகள்' : 'Quick Links'}
            </h4>
            <ul className="space-y-2.5 text-sm text-white/50">
              {[
                { label: t.home, to: '/' },
                { label: t.products, to: '/products' },
                { label: t.community, to: '/community' },
                { label: t.newsTitle ?? 'Crop Advisories', to: '/news' },
                { label: t.bulkOrder, to: '/bulk-request' },
                { label: t.contact, to: '/contact' },
              ].map(({ label, to }) => (
                <li key={to}>
                  <Link to={to} className="hover:text-white transition-colors">{label}</Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Categories */}
          <div>
            <h4 className="font-semibold text-sm mb-4 text-white/80">
              {lang === 'ta' ? 'தயாரிப்பு வகைகள்' : 'Categories'}
            </h4>
            <ul className="space-y-2.5 text-sm text-white/50">
              {(categories ?? []).map((c) => (
                <li key={c.id}>
                  <Link to={`/products?category=${c.id}`} className="hover:text-white transition-colors">
                    {lang === 'ta' && c.name_ta ? c.name_ta : c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="font-semibold text-sm mb-4 text-white/80">
              {lang === 'ta' ? 'தொடர்புக்கு' : 'Contact'}
            </h4>
            <ul className="space-y-3 text-sm text-white/50">
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 mt-0.5 text-green-500 flex-shrink-0" />
                <span>{address}</span>
              </li>
              {!isHomePage && (
                <>
                  <li className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-green-500 flex-shrink-0" />
                    <a href={`tel:${phone}`} className="hover:text-white transition-colors">{phone}</a>
                  </li>
                  <li className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-green-500 flex-shrink-0" />
                    {isEmailEnabled ? (
                      <a href={`mailto:${email}`} className="hover:text-white transition-colors">{email}</a>
                    ) : (
                      <span className="text-white/40 cursor-default select-all" title="Email service disabled">{email}</span>
                    )}
                  </li>
                </>
              )}
              <li className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-green-500 flex-shrink-0" />
                <span>{hours}</span>
              </li>
            </ul>
            {/* Policy links */}
            <div className="mt-4 space-y-1.5">
              {POLICIES.map((p) => {
                const policyLabels: Record<string, string> = {
                  'Privacy Policy': 'தனியுரிமைக் கொள்கை',
                  'Terms of Service': 'சேவை விதிமுறைகள்',
                  'Shipping Policy': 'டெலிவரி கொள்கை',
                  'Return Policy': 'ரிட்டர்ன் கொள்கை',
                  'Refund Policy': 'ரீஃபண்ட் கொள்கை',
                };
                return (
                  <Link key={p} to={`/policies#${p.toLowerCase().replace(/ /g, '-')}`} className="block text-xs text-white/30 hover:text-white/60 transition-colors">
                    {lang === 'ta' && policyLabels[p] ? policyLabels[p] : p}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div
          className="border-t pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/30"
          style={{ borderColor: 'rgba(255,255,255,0.08)' }}
        >
          <span>© {new Date().getFullYear()} VELAN TRADERS - ECOCRISP AGROMART. {lang === 'ta' ? 'அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை.' : 'All rights reserved.'}</span>
          <span>VELAN TRADERS - ECOCRISP AGROMART · Kangayam – 638701 · Tamil Nadu, India</span>
        </div>
      </div>
    </footer>
  );
}
