import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Shield, CheckCircle, AlertCircle, Check, Sparkles, QrCode, ShoppingCart, MapPin, Plus, CreditCard } from 'lucide-react';
import toast from 'react-hot-toast';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useCartStore } from '../../store/cartStore';
import { orderService, offerService, paymentService, addressService, settingsService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { T, TN_DISTRICTS } from '../../constants';
import { formatPrice, calcDeliveryCharge } from '../../utils';
import { Button, Input, EmptyState } from '../../components/ui';
import type { CheckoutForm, ServicePincode, Address } from '../../types';

// Ensure Razorpay SDK is loaded dynamically if not yet ready on window
const ensureRazorpayLoaded = (): Promise<boolean> => {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && (window as any).Razorpay) {
      return resolve(true);
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

export default function CheckoutPage() {
  const { lang, user, profile } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const { items, subtotal, clearCart } = useCartStore();
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [saveAddress, setSaveAddress] = useState(false);
  const [pincodeResult, setPincodeResult] = useState<ServicePincode | null | 'checking' | 'not-found'>(null);
  const [appliedOffer, setAppliedOffer] = useState<{ discount: number; title: string } | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [promoError, setPromoError] = useState('');

  const sub = subtotal();
  const delivery = calcDeliveryCharge(sub);

  const promoDiscount = appliedOffer?.discount ?? 0;
  const total = Math.max(0, sub + delivery - promoDiscount);

  const { data: offers = [] } = useQuery({
    queryKey: ['offers', 'active'],
    queryFn: () => offerService.getActive(),
  });

  const { data: addresses = [] } = useQuery({
    queryKey: ['addresses'],
    queryFn: () => addressService.getAll(),
    enabled: !!user,
  });

  const { data: servicePincodes = [] } = useQuery({
    queryKey: ['service-pincodes'],
    queryFn: () => orderService.getAllPincodes(),
  });

  const { data: storeSettings } = useQuery({
    queryKey: ['public-settings'],
    queryFn: () => settingsService.getPublicSettings(),
  });

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<CheckoutForm>({
    mode: 'onTouched',
    defaultValues: {
      use_profile: false,
      full_name: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      email: user?.email ?? '',
      address_line: '',
      village: '',
      district: 'Tiruppur',
      state: 'Tamil Nadu',
      pincode: '',
      payment_method: 'razorpay',
      promo_code: '',
    },
  });

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key) || e.ctrlKey || e.metaKey) {
      return;
    }
    if (!/^[a-zA-Z\s]$/.test(e.key)) {
      e.preventDefault();
    }
  };

  const handlePhoneKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key) || e.ctrlKey || e.metaKey) {
      return;
    }
    if (!/^\d$/.test(e.key)) {
      e.preventDefault();
    }
  };

  // Pre-fill profile & default address on load
  useEffect(() => {
    if (profile) {
      if (profile.full_name) setValue('full_name', profile.full_name);
      if (profile.phone) setValue('phone', profile.phone);
    }
    if (user?.email && !user.email.endsWith('@ecocrisp.local')) {
      setValue('email', user.email);
    }
  }, [profile, user, setValue]);

  useEffect(() => {
    if (addresses.length > 0 && selectedAddressId === null) {
      const defaultAddr = addresses.find((a) => a.is_default) || addresses[0];
      if (defaultAddr) {
        applyAddress(defaultAddr);
      }
    }
  }, [addresses, selectedAddressId]);

  const applyAddress = (addr: Address) => {
    setSelectedAddressId(addr.id);
    setValue('full_name', addr.full_name || profile?.full_name || '');
    setValue('phone', addr.phone || profile?.phone || '');
    setValue('address_line', addr.address_line);
    setValue('village', addr.village || '');
    setValue('district', addr.district || 'Tiruppur');
    setValue('state', addr.state || 'Tamil Nadu');
    setValue('pincode', addr.pincode);
    if (addr.pincode) {
      checkPincodeDirect(addr.pincode);
    }
  };

  const watchPincode = watch('pincode');
  const watchPayment = watch('payment_method');
  const isCodEnabled = storeSettings ? storeSettings.cod_enabled !== false : true;

  useEffect(() => {
    if (!isCodEnabled && watchPayment === 'cod') {
      setValue('payment_method', 'razorpay');
    }
  }, [isCodEnabled, watchPayment, setValue]);

  const checkPincodeDirect = async (code: string) => {
    if (!code || code.length < 6) return;
    setPincodeResult('checking');
    const result = await orderService.validatePincode(code);
    setPincodeResult(result ?? 'not-found');
  };

  const checkPincode = async () => {
    checkPincodeDirect(watchPincode);
  };

  const applyPromo = () => {
    setPromoError('');
    const offer = offers.find((o) => o.code.toUpperCase() === promoCode.toUpperCase() && o.is_active && sub >= o.min_order);
    if (offer) {
      const disc = offer.discount_type === 'percentage' ? Math.round((sub * offer.discount) / 100) : offer.discount;
      setAppliedOffer({ discount: disc, title: offer.title });
      toast.success(`Coupon ${offer.code} applied!`);
    } else {
      setPromoError('Invalid code or minimum order not met.');
    }
  };

  const buildOrderPayload = (formData: CheckoutForm) => ({
    delivery_name: formData.full_name,
    delivery_phone: formData.phone,
    delivery_email: formData.email,
    delivery_address: formData.address_line,
    delivery_village: formData.village,
    delivery_district: formData.district,
    delivery_state: formData.state,
    delivery_pincode: formData.pincode,
    subtotal: sub,
    discount: promoDiscount,
    delivery_charge: delivery,
    total,
    promo_code: appliedOffer ? promoCode : null,
    payment_method: formData.payment_method,
    items: items.map((i) => ({
      product_id: i.product_id,
      productName: i.name,
      productImage: i.image,
      packSize: i.pack_size,
      quantity: i.quantity,
      unitPrice: i.price,
      totalPrice: i.price * i.quantity,
    })),
  });

  const handleSaveAddressIfRequested = async (formData: CheckoutForm) => {
    if (saveAddress && user) {
      try {
        await addressService.create({
          full_name: formData.full_name,
          phone: formData.phone,
          address_line: formData.address_line,
          village: formData.village,
          district: formData.district,
          state: formData.state,
          pincode: formData.pincode,
          label: 'Home',
          is_default: addresses.length === 0,
        });
      } catch (err) {
        console.error('Failed to auto-save address:', err);
      }
    }
  };

  // Cash on Delivery
  const placeCodOrder = useMutation({
    mutationFn: async (formData: CheckoutForm) => {
      await handleSaveAddressIfRequested(formData);
      return orderService.createCod({
        ...buildOrderPayload(formData),
        status: 'placed',
        payment_status: 'pending',
      });
    },
    onSuccess: (order: any) => {
      clearCart();
      toast.success('🎉 Order placed successfully! (Cash on Delivery)');
      navigate(`/track/${order.id || order._id || ''}`);
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to place order.'),
  });

  // Razorpay Payment Gateway (Cards, UPI QR Scanner, Netbanking, Wallets)
  const startRazorpayPayment = useMutation({
    mutationFn: async (formData: CheckoutForm) => {
      const loaded = await ensureRazorpayLoaded();
      if (!loaded && !(window as any).Razorpay) {
        throw new Error('Razorpay payment gateway could not be loaded. Please check your internet connection.');
      }
      await handleSaveAddressIfRequested(formData);
      const payload = {
        ...buildOrderPayload(formData),
        amount: total,
      };
      const res = await paymentService.createOrder(payload);
      return { res, formData };
    },
    onSuccess: ({ res, formData }: { res: any; formData: CheckoutForm }) => {
      if (typeof window === 'undefined' || !(window as any).Razorpay) {
        toast.error('Razorpay SDK failed to load. Please refresh and try again.');
        return;
      }

      const keyId = res.key_id || res.data?.key_id || 'rzp_test_ThX24OVz3SMoZi';
      const orderAmount = res.amount || res.data?.amount || Math.round(total * 100);
      const rzpOrderId = res.razorpay_order_id || res.data?.razorpay_order_id || res.order_id;

      const rzpOptions = {
        key: keyId,
        amount: orderAmount,
        currency: res.currency || 'INR',
        name: 'Velan Traders - EcoCrisp',
        description: `Order ${res.order_number || res.data?.order_number || ''}`,
        image: '/favicon.png',
        order_id: rzpOrderId,
        handler: async function (response: any) {
          try {
            const verified = await paymentService.verify({
              order_id: res.order_id || res.data?.order_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            clearCart();
            toast.success('🎉 Payment successful! Order placed.');
            navigate(`/track/${verified.id || (verified as any)._id}`);
          } catch (vErr: any) {
            toast.error(vErr?.response?.data?.message || vErr?.message || 'Payment verification failed.');
          }
        },
        prefill: {
          name: formData.full_name,
          email: formData.email,
          contact: formData.phone,
        },
        theme: {
          color: '#15803d',
        },
        modal: {
          ondismiss: function () {
            toast('Payment cancelled or closed.', { icon: 'ℹ️' });
          },
        },
      };

      const rzp = new (window as any).Razorpay(rzpOptions);
      rzp.on('payment.failed', function (resp: any) {
        toast.error(resp?.error?.description || 'Payment failed. Please try again.');
      });
      rzp.open();
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || 'Could not initialize Razorpay payment.';
      toast.error(msg);
    },
  });

  const onFormError = (formErrors: any) => {
    const errorKeys = Object.keys(formErrors);
    if (errorKeys.length > 0) {
      const firstKey = errorKeys[0];
      const message = formErrors[firstKey]?.message || 'Please complete the required delivery information';
      toast.error(`⚠️ ${message}`, { id: 'checkout-field-error' });
      const el = document.querySelector(`[name="${firstKey}"]`) as HTMLElement;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    }
  };

  const onSubmit = (formData: CheckoutForm) => {
    if (formData.payment_method === 'cod') {
      placeCodOrder.mutate(formData);
    } else {
      // Default: Razorpay (Cards, UPI QR Scanner, Netbanking, Wallets)
      startRazorpayPayment.mutate(formData);
    }
  };

  if (items.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <EmptyState
          icon={<ShoppingCart className="w-7 h-7" />}
          title="Your cart is empty"
          action={<Button onClick={() => navigate('/products')}>Browse Products</Button>}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        {/* Page Title & Loyalty Tier Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
              {lang === 'ta' ? 'செக்அவுட்' : 'Checkout'}
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              {lang === 'ta'
                ? 'UPI QR ஸ்கேனர், கார்டுகள் அல்லது கேஷ் ஆன் டெலிவரி மூலம் பாதுகாப்பாக உங்கள் ஆர்டரை முடிக்கவும்'
                : 'Complete your order with secure UPI QR Scanner, Cards or Cash on Delivery'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit, onFormError)}>
          <div className="grid lg:grid-cols-5 gap-8">
            <div className="lg:col-span-3 space-y-5">
              {/* Delivery address */}
              <div className="bg-white rounded-2xl border border-green-100 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bold text-gray-900 text-base flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-green-600" /> {lang === 'ta' ? 'டெலிவரி முகவரி' : 'Delivery Address'}
                  </h2>
                </div>

                {/* Saved Addresses quick-chips */}
                {addresses.length > 0 && (
                  <div className="mb-5 pb-4 border-b border-gray-100">
                    <label className="text-xs font-semibold text-gray-500 block mb-2 uppercase tracking-wider">
                      {lang === 'ta' ? 'சேமிக்கப்பட்ட முகவரிகள்' : 'Saved Addresses'}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {addresses.map((addr) => (
                        <div
                          key={addr.id}
                          onClick={() => applyAddress(addr)}
                          className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                            selectedAddressId === addr.id
                              ? 'border-green-600 bg-green-50/70 shadow-xs'
                              : 'border-gray-200 hover:border-green-300 bg-gray-50/50'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-gray-900">{addr.label}</span>
                            {selectedAddressId === addr.id && <Check className="w-3.5 h-3.5 text-green-700" />}
                          </div>
                          <p className="text-xs text-gray-600 mt-1 truncate">{addr.address_line}</p>
                          <p className="text-[11px] text-gray-400">
                            {addr.district}, {addr.pincode}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(() => {
                    const { onChange: onFullNameChange, ...restFullName } = register('full_name', {
                      required: lang === 'ta' ? 'பெயர் தேவை' : 'Name is required',
                      minLength: { value: 2, message: lang === 'ta' ? 'பெயர் குறைந்தது 2 எழுத்துக்கள் இருக்க வேண்டும்' : 'Name must be at least 2 characters' },
                      pattern: {
                        value: /^[a-zA-Z\s]+$/,
                        message: lang === 'ta' ? 'பெயரில் எழுத்துக்கள் மட்டுமே இருக்க வேண்டும்' : 'Name must contain only letters and spaces',
                      },
                    });
                    return (
                      <Input
                        label={lang === 'ta' ? 'முழு பெயர் *' : 'Full Name *'}
                        placeholder={lang === 'ta' ? 'உங்கள் பெயர்' : 'Your name'}
                        error={errors.full_name?.message}
                        {...restFullName}
                        onKeyDown={handleNameKeyDown}
                        onChange={(e) => {
                          e.target.value = e.target.value.replace(/[^a-zA-Z\s]/g, '');
                          onFullNameChange(e);
                        }}
                        onPaste={(e) => {
                          e.preventDefault();
                          const text = e.clipboardData.getData('text').replace(/[^a-zA-Z\s]/g, '');
                          const input = e.target as HTMLInputElement;
                          const start = input.selectionStart || 0;
                          const end = input.selectionEnd || 0;
                          const updated = input.value.slice(0, start) + text + input.value.slice(end);
                          input.value = updated;
                          setValue('full_name', updated, { shouldValidate: true });
                        }}
                      />
                    );
                  })()}
                  {(() => {
                    const { onChange: onPhoneChange, ...restPhone } = register('phone', {
                      required: lang === 'ta' ? 'மொபைல் எண் தேவை' : 'Mobile number is required',
                      pattern: {
                        value: /^[6-9]\d{9}$/,
                        message: lang === 'ta' ? 'சரியான 10-இலக்க மொபைல் எண்ணை உள்ளிடவும்' : 'Please enter a valid 10-digit mobile number',
                      },
                    });
                    return (
                      <Input
                        label={lang === 'ta' ? 'மொபைல் எண் *' : 'Mobile Number *'}
                        placeholder="9876543210"
                        maxLength={10}
                        error={errors.phone?.message}
                        {...restPhone}
                        onKeyDown={handlePhoneKeyDown}
                        onChange={(e) => {
                          e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                          onPhoneChange(e);
                        }}
                        onPaste={(e) => {
                          e.preventDefault();
                          const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 10);
                          const input = e.target as HTMLInputElement;
                          input.value = text;
                          setValue('phone', text, { shouldValidate: true });
                        }}
                      />
                    );
                  })()}
                  <div className="sm:col-span-2">
                    <Input
                      label={lang === 'ta' ? 'மின்னஞ்சல் முகவரி (ஆர்டர் உறுதிப்படுத்தல் & ரசீது பெற)' : 'Email Address (For Instant Order Confirmation & Tax Invoice)'}
                      type="email"
                      placeholder="customer@example.com"
                      error={errors.email?.message}
                      {...register('email', {
                        pattern: {
                          value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
                          message: lang === 'ta' ? 'சரியான மின்னஞ்சலை உள்ளிடவும்' : 'Please enter a valid email address if provided',
                        },
                      })}
                    />
                    <p className="text-[11px] text-green-700 mt-1 flex items-center gap-1 font-medium">
                      <span>📩</span>
                      <span>
                        {lang === 'ta'
                          ? 'ஆர்டர் செய்த உடனே இந்த மின்னஞ்சலுக்கு உறுதிப்படுத்தல் & ரசீது அனுப்பப்படும்.'
                          : 'Instant order confirmation and GST tax invoice will be sent to this email upon order placement.'}
                      </span>
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label={lang === 'ta' ? 'முகவரி (தெரு / கதவு எண்) *' : 'Address Line *'}
                      placeholder={lang === 'ta' ? 'தெரு, பகுதி, கதவு எண்' : 'Street, Colony, House No.'}
                      error={errors.address_line?.message}
                      {...register('address_line', {
                        required: lang === 'ta' ? 'தெரு / கதவு எண் முகவரி தேவை' : 'Address (Street / House No.) is required',
                        minLength: { value: 3, message: lang === 'ta' ? 'முழுமையான முகவரியை உள்ளிடவும்' : 'Please provide a street or house address' },
                      })}
                    />
                  </div>
                  <Input label={lang === 'ta' ? 'கிராமம் / நகரம்' : 'Village / City'} placeholder={lang === 'ta' ? 'கிராமம் அல்லது நகரம்' : 'Village or City'} {...register('village')} />
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">{lang === 'ta' ? 'மாவட்டம்' : 'District'}</label>
                    <select
                      {...register('district')}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white"
                    >
                      {TN_DISTRICTS.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                  <Input label={lang === 'ta' ? 'மாநிலம்' : 'State'} {...register('state')} />
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      {lang === 'ta' ? 'டெலிவரி பின்கோட் / பகுதி *' : 'Serviceable Pincode / Area *'}
                    </label>

                    {/* Serviceable Pincodes Recommendations Dropdown */}
                    {servicePincodes.length > 0 && (
                      <div className="mb-2">
                        <select
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val) {
                              const found = servicePincodes.find((sp) => sp.pincode === val);
                              if (found) {
                                setValue('pincode', found.pincode, { shouldValidate: true });
                                if (found.district) setValue('district', found.district, { shouldValidate: true });
                                if (found.area_name) setValue('village', found.area_name, { shouldValidate: true });
                                const curAddr = watch('address_line');
                                if (!curAddr?.trim() && found.area_name) {
                                  setValue('address_line', found.area_name, { shouldValidate: true });
                                }
                                checkPincodeDirect(found.pincode);
                              }
                            }
                          }}
                          className="w-full border border-green-200 bg-green-50/60 rounded-xl px-3 py-2 text-xs font-semibold text-green-900 focus:outline-none focus:border-green-600 cursor-pointer mb-1.5"
                        >
                          <option value="">{lang === 'ta' ? '-- கிடைக்கும் டெலிவரி இடத்தைத் தேர்ந்தெடுக்கவும் --' : '-- Choose from available delivery locations --'}</option>
                          {servicePincodes.map((sp) => (
                            <option key={sp.pincode} value={sp.pincode}>
                              📍 {sp.pincode} - {sp.area_name} ({sp.district}) · {sp.delivery_days} {lang === 'ta' ? 'நாள் டெலிவரி' : `Day${sp.delivery_days > 1 ? 's' : ''} Delivery`}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        {...register('pincode', {
                          required: lang === 'ta' ? 'பின்கோட் தேவை' : 'Pincode is required',
                          pattern: {
                            value: /^\d{6}$/,
                            message: lang === 'ta' ? 'பின்கோட் 6 இலக்கமாக இருக்க வேண்டும்' : 'Pincode must be a 6-digit number',
                          },
                        })}
                        placeholder="641001"
                        maxLength={6}
                        onChange={(e) => {
                          register('pincode').onChange(e);
                          setPincodeResult(null);
                        }}
                        className="flex-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white"
                      />
                      <button
                        type="button"
                        onClick={checkPincode}
                        className="bg-green-50 border border-green-200 text-green-700 rounded-xl px-3 text-xs font-semibold hover:bg-green-100 whitespace-nowrap cursor-pointer"
                      >
                        {lang === 'ta' ? 'சரிபார்' : 'Check'}
                      </button>
                    </div>
                    {errors.pincode && <p className="text-xs text-red-600 mt-1">{errors.pincode.message}</p>}
                    {pincodeResult === 'checking' && <p className="text-xs text-gray-400 mt-1">{lang === 'ta' ? 'சரிபார்க்கிறது...' : 'Checking...'}</p>}
                    {pincodeResult && typeof pincodeResult === 'object' && (
                      <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                        <CheckCircle className="w-3 h-3" /> {lang === 'ta' ? `${pincodeResult.delivery_days} நாட்களில் டெலிவரி கிடைக்கும்` : `Delivery available in ${pincodeResult.delivery_days} day${pincodeResult.delivery_days !== 1 ? 's' : ''}`}
                      </p>
                    )}
                    {pincodeResult === 'not-found' && (
                      <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> {lang === 'ta' ? 'இந்த பின்கோட்டுக்கு டெலிவரி வசதி இல்லை' : 'Delivery not available for this pincode'}
                      </p>
                    )}
                  </div>
                </div>

                {user && (
                  <div className="mt-4 pt-3 border-t border-gray-100">
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-600">
                      <input
                        type="checkbox"
                        checked={saveAddress}
                        onChange={(e) => setSaveAddress(e.target.checked)}
                        className="rounded border-gray-300 text-green-600 focus:ring-green-500"
                      />
                      <span>{lang === 'ta' ? 'எதிர்கால ஆர்டர்களுக்காக இந்த முகவரியைச் சேமிக்கவும்' : 'Save this address for future orders'}</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Payment Method */}
              <div className="bg-white rounded-2xl border border-green-100 p-6 shadow-sm">
                <h2 className="font-bold text-gray-900 mb-5">{lang === 'ta' ? 'பணம் செலுத்தும் முறை' : 'Payment Method'}</h2>
                <div className="space-y-3">
                  {/* Razorpay Option (Cards, UPI QR Scanner, Netbanking, Wallets) */}
                  <label
                    className={`flex items-start sm:items-center gap-3 p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      watchPayment === 'razorpay'
                        ? 'border-green-600 bg-green-50/70 shadow-xs'
                        : 'border-gray-100 hover:border-green-200'
                    }`}
                  >
                    <input
                      type="radio"
                      value="razorpay"
                      {...register('payment_method')}
                      className="accent-green-700 w-4 h-4 mt-1 sm:mt-0"
                    />
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-gray-900">
                          {lang === 'ta' ? 'ரேஸர்பே ஆன்லைன் பேமெண்ட் & UPI QR ஸ்கேனர்' : 'Razorpay Secure Checkout & UPI QR Scanner'}
                        </span>
                        <span className="text-[10px] bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Check className="w-3 h-3 text-green-700" /> {lang === 'ta' ? 'உடனடி & பாதுகாப்பானது' : 'Instant & Safe'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 mt-0.5">
                        {lang === 'ta'
                          ? 'UPI QR கோட் ஸ்கேனர் (GPay, PhonePe, Paytm), கார்டுகள் (டெபிட்/கிரெடிட்) & நெட்பேங்கிங்'
                          : 'UPI QR Scanner (Scan with GPay, PhonePe, Paytm), Debit/Credit Cards, NetBanking & Wallets'}
                      </p>
                    </div>
                    {watchPayment === 'razorpay' && <Check className="w-5 h-5 text-green-700 flex-shrink-0 mt-1 sm:mt-0" />}
                  </label>

                  {/* Cash on Delivery Option */}
                  <label
                    className={`flex items-start sm:items-center gap-3 p-4 rounded-2xl border-2 transition-all ${
                      !isCodEnabled
                        ? 'opacity-55 cursor-not-allowed bg-gray-50 border-gray-200'
                        : watchPayment === 'cod'
                        ? 'border-green-600 bg-green-50/70 shadow-xs cursor-pointer'
                        : 'border-gray-100 hover:border-green-200 cursor-pointer'
                    }`}
                  >
                    <input
                      type="radio"
                      value="cod"
                      disabled={!isCodEnabled}
                      {...register('payment_method')}
                      className="accent-green-700 w-4 h-4 mt-1 sm:mt-0 disabled:opacity-50"
                    />
                    <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0">
                      <span className="text-base">💵</span>
                    </div>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-gray-900">
                          {lang === 'ta' ? 'கேஷ் ஆன் டெலிவரி (COD)' : 'Cash on Delivery (COD)'}
                        </span>
                        {!isCodEnabled && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">
                            {lang === 'ta' ? 'தற்காலிகமாக முடக்கப்பட்டுள்ளது' : 'Currently Unavailable'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {!isCodEnabled
                          ? (lang === 'ta' ? 'நிர்வாகத்தால் கேஷ் ஆன் டெலிவரி தற்காலிகமாக முடக்கப்பட்டுள்ளது. ஆன்லைன் பேமெண்ட்டைத் தேர்ந்தெடுக்கவும்.' : 'Cash on Delivery is currently disabled by store admin. Please choose online payment.')
                          : (lang === 'ta' ? 'பொருட்கள் வரும்போது பணம் செலுத்துங்கள்' : 'Pay in cash or UPI when your parcel arrives')}
                      </p>
                    </div>
                    {isCodEnabled && watchPayment === 'cod' && <Check className="w-5 h-5 text-green-700 flex-shrink-0 mt-1 sm:mt-0" />}
                  </label>
                </div>

                {watchPayment === 'razorpay' && (
                  <div className="mt-4 bg-green-50/80 border border-green-200 rounded-xl p-3 text-xs text-green-800 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-green-600 flex-shrink-0" />
                    {lang === 'ta'
                      ? 'உடனடி UPI QR ஸ்கேனர், Google Pay, PhonePe, கார்டுகள் மற்றும் நெட்பேங்கிங் மூலம் எளிதாக பணம் செலுத்தலாம்.'
                      : 'Pay instantly via UPI QR Code Scanner, Google Pay, PhonePe, Paytm, Debit/Credit Cards, or NetBanking.'}
                  </div>
                )}
              </div>
            </div>

            {/* Order summary */}
            <div className="lg:col-span-2">
              <div className="bg-white rounded-2xl border border-green-100 p-6 sticky top-24 shadow-sm space-y-4">
                <h2 className="font-bold text-gray-900">{lang === 'ta' ? 'ஆர்டர் சுருக்கம்' : 'Order Summary'}</h2>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {items.map((i) => (
                    <div key={i.product_id} className="flex justify-between text-sm">
                      <span className="text-gray-500 truncate mr-2">
                        {lang === 'ta' && (i as any).name_ta ? (i as any).name_ta : i.name} ×{i.quantity}
                      </span>
                      <span className="font-medium">{i.price > 0 ? formatPrice(i.price * i.quantity) : (lang === 'ta' ? 'விலைக்கு தொடர்பு கொள்க' : 'Contact')}</span>
                    </div>
                  ))}
                </div>

                {/* Promo Code Input */}
                <div className="flex gap-2">
                  <input
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder={lang === 'ta' ? 'கூப்பன் குறியீடு' : 'Promo code'}
                    className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-400 bg-white"
                  />
                  <button
                    type="button"
                    onClick={applyPromo}
                    className="bg-green-50 border border-green-200 text-green-700 px-3 py-2 rounded-xl text-sm font-medium hover:bg-green-100 cursor-pointer"
                  >
                    {lang === 'ta' ? 'பயன்படுத்து' : 'Apply'}
                  </button>
                </div>
                {appliedOffer && (
                  <div className="bg-green-50 border border-green-200 rounded-xl px-3 py-2 text-xs text-green-700 font-semibold flex items-center gap-2">
                    <Check className="w-3 h-3" /> {appliedOffer.title} {lang === 'ta' ? 'சேர்க்கப்பட்டது!' : 'applied!'}
                  </div>
                )}
                {promoError && <p className="text-xs text-red-500">{promoError}</p>}

                {/* Price Breakdown */}
                <div className="border-t border-gray-100 pt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">{lang === 'ta' ? 'துணை மொத்தம்' : 'Subtotal'}</span>
                    <span>{formatPrice(sub)}</span>
                  </div>

                  {promoDiscount > 0 && (
                    <div className="flex justify-between text-green-600 font-medium">
                      <span className="text-xs">{lang === 'ta' ? 'கூப்பன் தள்ளுபடி:' : 'Coupon Discount:'}</span>
                      <span>-{formatPrice(promoDiscount)}</span>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <span className="text-gray-500">{lang === 'ta' ? 'டெலிவரி' : 'Delivery'}</span>
                    <span className={delivery === 0 ? 'text-green-600 font-medium' : ''}>
                      {delivery === 0 ? (lang === 'ta' ? 'இலவசம்' : 'FREE') : formatPrice(delivery)}
                    </span>
                  </div>

                  <div className="flex justify-between font-bold text-base border-t border-gray-100 pt-2">
                    <span>{t.orderTotal}</span>
                    <span className="text-green-700">{formatPrice(total)}</span>
                  </div>
                </div>

                <Button
                  type="submit"
                  fullWidth
                  size="lg"
                  loading={placeCodOrder.isPending || startRazorpayPayment.isPending}
                  className="!bg-green-700 hover:!bg-green-800 !text-white font-bold shadow-xs hover:shadow transition-all"
                  icon={<CheckCircle className="w-4 h-4" />}
                >
                  {watchPayment === 'cod'
                    ? (lang === 'ta' ? 'ஆர்டரை உறுதிப்படுத்துக (COD)' : 'Place Your Order (COD)')
                    : (lang === 'ta' ? `ரேஸர்பே மூலம் பணம் செலுத்துக · ${formatPrice(total)}` : `Pay with Razorpay · ${formatPrice(total)}`)}
                </Button>

                <p className="text-xs text-gray-400 text-center flex items-center justify-center gap-1">
                  <Shield className="w-3 h-3 text-green-600" /> {lang === 'ta' ? 'பாதுகாப்பான கட்டணம் & உத்தரவாதம்' : 'Secure Payment & Order Protection'}
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
