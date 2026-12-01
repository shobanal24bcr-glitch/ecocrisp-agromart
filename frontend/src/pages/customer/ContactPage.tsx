import React from 'react';
import { Phone, Mail, MapPin, Clock, MessageSquare } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../constants';
import { settingsService, PublicSettings } from '../../services';

export default function ContactPage() {
  const { lang } = useAuth();
  const t = T[lang];
  const isTamil = lang === 'ta';

  const { data: settings } = useQuery<PublicSettings>({
    queryKey: ['public-settings'],
    queryFn: () => settingsService.getPublicSettings(),
    staleTime: 60 * 1000,
  });

  const phone = settings?.phone || '+91 99424 98866';
  const email = settings?.email || 'ecocrisp555@gmail.com';
  const whatsapp = settings?.whatsapp || '+91 99424 98866';
  const hours = isTamil
    ? (settings?.hours_ta || 'திங்கள் – சனி, காலை 8:00 – மாலை 6:00')
    : (settings?.hours || 'Monday – Saturday, 8:00 AM – 6:00 PM IST');
  const address = isTamil
    ? (settings?.address_ta || 'வேலன் டிரேடர்ஸ், Flat No. 38B1, திருப்பூர் ரோடு, கங்கயம் – 638701')
    : (settings?.address || 'Velan Traders, Flat No. 38B1, Tiruppur Road, Kangayam – 638701, Tamil Nadu');

  const isEmailEnabled = settings?.email_notifications !== false;

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-12">
          <p className="text-green-700 text-xs font-bold uppercase tracking-widest mb-2">
            {isTamil ? 'எங்களை தொடர்பு கொள்ள' : 'Get in Touch'}
          </p>
          <h1 className="text-3xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
            {t.contact}
          </h1>
          <p className="text-sm text-gray-500 mt-2 max-w-md mx-auto">
            {isTamil
              ? 'விவசாய பொருட்கள், ஆர்டர்கள் அல்லது விசாரணைகளுக்கு எங்களை தொடர்பு கொள்ளவும்.'
              : 'Have questions about fertilizers, crop care, or your orders? Our agri-experts are here to help.'}
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-5 max-w-3xl mx-auto">
          {[
            {
              icon: Phone,
              title: isTamil ? 'தொலைபேசி' : 'Phone',
              value: phone,
              sub: hours,
              href: `tel:${phone}`,
            },
            {
              icon: Mail,
              title: isTamil ? 'மின்னஞ்சல்' : 'Email',
              value: email,
              sub: isEmailEnabled
                ? (isTamil ? 'மின்னஞ்சல் வழியாக தொடர்பு கொள்ள' : 'Contact via email')
                : (isTamil ? 'மின்னஞ்சல் சேவை முடக்கப்பட்டுள்ளது (Disabled)' : 'Email service temporarily disabled'),
              href: isEmailEnabled ? `mailto:${email}` : undefined,
              disabled: !isEmailEnabled,
            },
            {
              icon: MessageSquare,
              title: 'WhatsApp',
              value: whatsapp,
              sub: isTamil ? 'திங்கள் - சனி நேரடி அரட்டை' : 'Direct chat Mon–Sat',
              href: `https://wa.me/${whatsapp.replace(/\D/g, '')}`,
            },
            {
              icon: Clock,
              title: isTamil ? 'வேலை நேரம்' : 'Working Hours',
              value: hours,
              sub: '',
            },
            {
              icon: MapPin,
              title: isTamil ? 'முகவரி' : 'Address',
              value: address,
              sub: '',
              fullWidth: true,
            },
          ].map(({ icon: Icon, title, value, sub, href, fullWidth, disabled }) => (
            <div
              key={title}
              className={`bg-white rounded-2xl border p-6 flex gap-4 shadow-sm transition-all ${
                disabled ? 'border-gray-200 opacity-80' : 'border-green-100 hover:shadow-md'
              } ${fullWidth ? 'sm:col-span-2' : ''}`}
            >
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  disabled ? 'bg-gray-100 border border-gray-200 text-gray-400' : 'bg-green-50 border border-green-100 text-green-700'
                }`}
              >
                <Icon className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-gray-800 text-sm mb-1">{title}</h3>
                  {disabled && (
                    <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold">
                      {isTamil ? 'முடக்கப்பட்டுள்ளது' : 'Disabled'}
                    </span>
                  )}
                </div>
                {href ? (
                  <a href={href} className="text-green-800 font-medium text-sm hover:underline block truncate">
                    {value}
                  </a>
                ) : (
                  <span className="text-gray-600 font-medium text-sm block truncate cursor-default select-all">
                    {value}
                  </span>
                )}
                {sub && (
                  <p className={`text-xs mt-1 ${disabled ? 'text-red-600 font-medium' : 'text-gray-400'}`}>
                    {sub}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
