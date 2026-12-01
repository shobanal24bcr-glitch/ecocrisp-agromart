import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ChevronLeft, Truck, RotateCcw, ShieldCheck, FileText, CreditCard, MapPin, CheckCircle2, AlertCircle } from 'lucide-react';

interface PolicyDetail {
  title: string;
  icon: React.ReactNode;
  summary: string;
  sections: { heading: string; text: string; bullets?: string[] }[];
}

const POLICIES_DATA: Record<string, PolicyDetail> = {
  'Shipping Policy': {
    title: 'Shipping & Delivery Policy',
    icon: <Truck className="w-5 h-5 text-green-700" />,
    summary: 'Fast, reliable farm doorstep delivery from our central hub in Kangayam, Tiruppur.',
    sections: [
      {
        heading: 'Local Free Delivery (Within 10 KM Radius of Kangayam)',
        text: 'We offer 100% Free Doorstep Delivery for all orders within a 10 KM radius of our central facility in Kangayam, Tiruppur District.',
        bullets: [
          'Estimated delivery time for 10 KM radius: 24 to 48 hours.',
          'Orders placed before 2:00 PM are dispatched the same business day.',
          'Includes direct farm and residence delivery around Kangayam town and nearby agricultural hamlets.',
        ],
      },
      {
        heading: 'Regional Delivery Across Tamil Nadu',
        text: 'For delivery locations beyond the 10 KM Kangayam radius (across Tiruppur, Coimbatore, Erode, Salem, Karur, Dindigul, and other Tamil Nadu districts):',
        bullets: [
          'Standard Delivery Time: 2 to 4 business days depending on the destination pincode.',
          'Deliveries operate Monday through Saturday (excluding public holidays).',
          'Heavy and bulk farm fertilizer shipments are routed through dedicated regional logistics partners.',
        ],
      },
      {
        heading: 'Real-Time Tracking & Dispatch',
        text: 'Once your order is packed and dispatched from Kangayam, you will receive real-time updates via WhatsApp, Email, and SMS with your live order tracking link.',
      },
    ],
  },
  'Return Policy': {
    title: 'Return & Replacement Policy',
    icon: <RotateCcw className="w-5 h-5 text-green-700" />,
    summary: 'Hassle-free 4-day return window for damaged, defective, or incorrect agricultural products.',
    sections: [
      {
        heading: '4-Day Return Window',
        text: 'Returns are accepted strictly within 4 days of delivery. If your fertilizer or agricultural package arrives damaged, tampered, defective, or with an incorrect product, you are eligible for an immediate replacement or full refund.',
        bullets: [
          'Return request must be raised within 4 days of receiving the delivery.',
          'Products must be unused, unadulterated, and in their original manufacturer sealed bag/bottle.',
          'Original tax invoice and product barcode tags must be intact.',
        ],
      },
      {
        heading: 'Non-Returnable Items',
        text: 'For safety and biological integrity of agricultural inputs, opened fertilizer packs, liquid bio-fertilizers with broken inner seals, or items damaged due to improper on-farm storage cannot be returned.',
      },
      {
        heading: 'How to Initiate a Return',
        text: 'To initiate a return within the 4-day window:',
        bullets: [
          'Email our support desk at ecocrisp555@gmail.com or call +91 99424 98866.',
          'Provide your Order ID (e.g. ECO-2026-XXXXX) along with clear photos or a short video showing the damaged seal/packaging.',
          'Our support team will verify and arrange reverse pickup or local inspection within 24 hours.',
        ],
      },
    ],
  },
  'Refund Policy': {
    title: 'Refund Policy',
    icon: <CreditCard className="w-5 h-5 text-green-700" />,
    summary: 'Transparent refunds processed within 3–5 business days after receiving the returned product.',
    sections: [
      {
        heading: 'Refund Timeline & Processing (After Receiving Product)',
        text: 'Refunds are initiated only after the returned product is physically received at our central warehouse in Kangayam and passes our quality inspection.',
        bullets: [
          'Inspection & Processing Time: Within 3 to 5 business days after the returned product arrives at our facility.',
          'You will receive an automated email notification once the returned package is received and verified.',
        ],
      },
      {
        heading: 'Refund Payout Methods',
        text: 'Your refund will be credited according to your original payment method:',
        bullets: [
          'Prepaid Orders (UPI / GPay / PhonePe / Debit / Credit Cards / Net Banking): Refund amount will be credited directly back to the original source bank account within 3–5 working days after product inspection.',
          'Cash on Delivery (COD) Orders: Refund will be transferred directly to your bank account via Instant UPI (VPA) or NEFT/IMPS after collecting and verifying your account details upon receiving the product.',
        ],
      },
      {
        heading: 'Order Cancellation Before Dispatch',
        text: 'If you cancel an order before it has been dispatched from our Kangayam hub, 100% full refund will be processed immediately without any deduction.',
      },
    ],
  },
  'Privacy Policy': {
    title: 'Privacy Policy',
    icon: <ShieldCheck className="w-5 h-5 text-green-700" />,
    summary: 'We respect your privacy and safeguard your agricultural business and personal details.',
    sections: [
      {
        heading: 'Information We Collect',
        text: 'We collect your name, phone number, delivery address, pincode, crop interests, and payment verification details solely to process orders, offer crop-specific advice, and provide timely customer support.',
      },
      {
        heading: 'Data Security & Protection',
        text: 'Your data is securely stored and never rented, sold, or shared with unauthorized third parties. Payment information is securely encrypted through PCI-DSS compliant payment gateways.',
      },
      {
        heading: 'Account Deletion & Data Rights',
        text: 'You may view, update, or request complete deletion of your account and personal records anytime by emailing ecocrisp555@gmail.com.',
      },
    ],
  },
  'Terms of Service': {
    title: 'Terms of Service',
    icon: <FileText className="w-5 h-5 text-green-700" />,
    summary: 'Standard terms governing the purchase of certified agricultural supplies from Velan Traders, Kangayam.',
    sections: [
      {
        heading: 'Agricultural Use & Authenticity',
        text: 'All fertilizers, bio-nutrients, and growing media sold on EcoCrisp Agromart are 100% genuine, certified, and intended strictly for legitimate agricultural and farming applications.',
      },
      {
        heading: 'Pricing & Availability',
        text: 'All product prices listed on the platform are inclusive of GST and applicable taxes. Product availability is subject to seasonal stock levels at our Kangayam warehouse.',
      },
      {
        heading: 'Manufacturer & Regulatory Compliance',
        text: 'Packed & Marketed by Velan Traders, Flat No. 38B1, Tiruppur Road, Kangayam – 638701. Licensed and governed in accordance with Tamil Nadu agricultural regulations.',
      },
    ],
  },
};

export default function PoliciesPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const getInitialPolicy = (): string => {
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab') || location.hash.replace('#', '');
    if (!tab) return 'Shipping Policy';
    const clean = tab.toLowerCase().replace(/_/g, '-');
    if (clean.includes('term')) return 'Terms of Service';
    if (clean.includes('privac')) return 'Privacy Policy';
    if (clean.includes('ship') || clean.includes('deliver')) return 'Shipping Policy';
    if (clean.includes('return')) return 'Return Policy';
    if (clean.includes('refund')) return 'Refund Policy';
    return 'Shipping Policy';
  };

  const [active, setActive] = useState<string>(getInitialPolicy);
  const currentPolicy = POLICIES_DATA[active] || POLICIES_DATA['Shipping Policy'];

  // Keep active tab in sync if query/hash changes
  React.useEffect(() => {
    const updated = getInitialPolicy();
    setActive(updated);
  }, [location.search, location.hash]);

  const handleBack = () => {
    if (location.state?.from) {
      navigate(location.state.from);
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/register');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-gray-500 hover:text-green-700 text-sm font-medium transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Back
          </button>
          <Link to="/" className="text-xs text-gray-400 hover:text-green-700 transition-colors">
            Home
          </Link>
        </div>

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
            Legal & Policies
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Official delivery, return, and customer service guidelines for EcoCrisp Agromart (Velan Traders, Kangayam)
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {/* Policy Navigation Sidebar */}
          <div className="space-y-1.5 md:col-span-1">
            {Object.keys(POLICIES_DATA).map((p) => {
              const item = POLICIES_DATA[p];
              const isSelected = active === p;
              return (
                <button
                  key={p}
                  onClick={() => setActive(p)}
                  className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition-all text-left ${
                    isSelected
                      ? 'bg-green-700 text-white shadow-sm font-semibold'
                      : 'text-gray-700 bg-white border border-gray-100 hover:bg-gray-100/80 hover:text-gray-900'
                  }`}
                >
                  <span className={isSelected ? 'text-white' : 'text-green-700'}>{item.icon}</span>
                  <span>{p}</span>
                </button>
              );
            })}

            {/* Quick Contact Box in Sidebar */}
            <div className="mt-6 p-4 rounded-2xl bg-green-50 border border-green-200">
              <div className="flex items-center gap-2 text-green-900 font-bold text-xs mb-1">
                <MapPin className="w-4 h-4 text-green-700" /> Kangayam Hub
              </div>
              <p className="text-[11px] text-green-800 leading-relaxed">
                Velan Traders, Flat No. 38B1, Tiruppur Road, Kangayam – 638701
              </p>
              <p className="text-[11px] text-green-800 mt-2 font-medium">
                📞 +91 99424 98866<br />
                ✉️ ecocrisp555@gmail.com
              </p>
            </div>
          </div>

          {/* Policy Content Body */}
          <div className="md:col-span-3 bg-white rounded-2xl border border-gray-200/80 p-6 sm:p-8 shadow-xs">
            <div className="flex items-center gap-3 pb-4 border-b border-gray-100 mb-6">
              <div className="w-10 h-10 rounded-xl bg-green-100 text-green-800 flex items-center justify-center">
                {currentPolicy.icon}
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">{currentPolicy.title}</h2>
                <p className="text-xs text-gray-500 mt-0.5">{currentPolicy.summary}</p>
              </div>
            </div>

            <div className="space-y-6">
              {currentPolicy.sections.map((sec, idx) => (
                <div key={idx} className="space-y-2">
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-600"></span>
                    {sec.heading}
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">{sec.text}</p>
                  {sec.bullets && (
                    <ul className="space-y-1.5 pl-4 mt-2">
                      {sec.bullets.map((b, bIdx) => (
                        <li key={bIdx} className="text-xs sm:text-sm text-gray-600 flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-green-600 mt-0.5 shrink-0" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-8 pt-5 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-gray-400 gap-2">
              <p>Last updated: June 2025 · EcoCrisp Agromart, Kangayam – 638701</p>
              <p className="text-green-700 font-medium">Official Velan Traders Policy</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
