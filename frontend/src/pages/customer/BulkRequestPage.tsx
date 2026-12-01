import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Package, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { bulkRequestService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { Button, Input, Textarea } from '../../components/ui';

interface BulkFormData {
  name: string;
  product: string;
  quantity: string;
  contact: string;
  email: string;
  order_amount?: string;
  delivery_district?: string;
  notes: string;
}

export default function BulkRequestPage() {
  const { user, profile, lang } = useAuth();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<BulkFormData>({
    mode: 'onTouched',
    defaultValues: {
      name: profile?.full_name ?? '',
      product: '',
      quantity: '',
      contact: profile?.phone ?? '',
      email: user?.email ?? '',
      order_amount: '',
      delivery_district: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (profile?.full_name) setValue('name', profile.full_name);
    if (profile?.phone) setValue('contact', profile.phone);
    if (user?.email) setValue('email', user.email);
  }, [profile, user, setValue]);

  const onSubmit = async (data: BulkFormData) => {
    try {
      await bulkRequestService.create({
        name: data.name.trim(),
        product: data.product.trim(),
        quantity: data.quantity.trim(),
        contact: data.contact.trim(),
        email: data.email.trim().toLowerCase(),
        order_amount: data.order_amount ? Number(data.order_amount) : undefined,
        delivery_district: data.delivery_district?.trim() || undefined,
        notes: data.notes?.trim() || '',
        user_id: user?.id ?? null,
      } as any);
      toast.success('✓ Bulk request submitted! Our team will contact you within 24 hours.');
      reset({
        name: profile?.full_name ?? '',
        product: '',
        quantity: '',
        contact: profile?.phone ?? '',
        email: user?.email ?? '',
        order_amount: '',
        delivery_district: '',
        notes: '',
      });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? 'Failed to submit request.');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-10">
          <div className="w-14 h-14 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Package className="w-7 h-7 text-green-600" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
            {lang === 'ta' ? 'மொத்த ஆர்டர் கோரிக்கை' : 'Request Bulk Order'}
          </h1>
          <p className="text-gray-500 mt-2">
            {lang === 'ta'
              ? 'கீழே உள்ள படிவத்தை நிரப்பவும். எங்கள் குழு 24 மணி நேரத்திற்குள் சிறந்த விலை விவரங்களுடன் உங்களைத் தொடர்பு கொள்ளும்.'
              : 'Fill the form below. Our team will contact you with pricing and availability within 24 hours.'}
          </p>
        </div>
        <div className="bg-white rounded-3xl border border-green-100 p-8 shadow-sm">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label={lang === 'ta' ? 'உங்கள் முழு பெயர் *' : 'Your Full Name *'}
              placeholder={lang === 'ta' ? 'எ.கா. சண்முகம்' : 'e.g. Shanmugam'}
              error={errors.name?.message}
              {...register('name', {
                required: lang === 'ta' ? 'உங்கள் பெயர் தேவை' : 'Your name is required',
                minLength: { value: 2, message: lang === 'ta' ? 'பெயர் குறைந்தது 2 எழுத்துக்கள் இருக்க வேண்டும்' : 'Name must be at least 2 characters' },
                pattern: {
                  value: /^[a-zA-Z\s\u0B80-\u0BFF]+$/,
                  message: lang === 'ta' ? 'சரியான பெயரை உள்ளிடவும்' : 'Name must contain only letters and spaces',
                },
              })}
            />
            <Input
              label={lang === 'ta' ? 'தயாரிப்பு / உரத்தின் பெயர் *' : 'Product / Fertilizer Name *'}
              placeholder={lang === 'ta' ? 'எ.கா. வேப்பம் புண்ணாக்கு, மண்புழு உரம்' : 'e.g. Neem Cake Powder, Vermicompost, Custom Blend'}
              error={errors.product?.message}
              {...register('product', { required: lang === 'ta' ? 'தயாரிப்பு பெயர் தேவை' : 'Product name is required' })}
            />
            <Input
              label={lang === 'ta' ? 'தேவையான அளவு *' : 'Quantity Required *'}
              placeholder={lang === 'ta' ? 'எ.கா. 50 பைகள் (5 கிலோ), 500 கிலோ, 1 டன்' : 'e.g. 50 bags (5kg each), 500 kg, 1 ton'}
              error={errors.quantity?.message}
              {...register('quantity', { required: lang === 'ta' ? 'அளவு தேவை' : 'Quantity is required' })}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label={lang === 'ta' ? 'தொடர்பு எண் *' : 'Contact Number *'}
                type="tel"
                placeholder="9876543210"
                error={errors.contact?.message}
                {...register('contact', {
                  required: lang === 'ta' ? 'தொடர்பு எண் தேவை' : 'Contact number is required',
                  pattern: {
                    value: /^[6-9]\d{9}$/,
                    message: lang === 'ta' ? 'சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்' : 'Enter a valid 10-digit mobile number',
                  },
                })}
              />
              <Input
                label={lang === 'ta' ? 'மின்னஞ்சல் முகவரி *' : 'Email Address *'}
                type="email"
                placeholder="your@email.com"
                error={errors.email?.message}
                {...register('email', {
                  required: lang === 'ta' ? 'மின்னஞ்சல் தேவை' : 'Email is required',
                  pattern: {
                    value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
                    message: lang === 'ta' ? 'சரியான மின்னஞ்சலை உள்ளிடவும்' : 'Please enter a valid email address',
                  },
                })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label={lang === 'ta' ? 'எதிர்பார்க்கப்படும் தொகை / பட்ஜெட் (₹ விருப்பத்தேர்வு)' : 'Estimated Order Amount / Budget (₹ Optional)'}
                type="number"
                placeholder="e.g. 25000"
                {...register('order_amount')}
              />
              <Input
                label={lang === 'ta' ? 'டெலிவரி மாவட்டம் / ஊர்' : 'Delivery District / Town'}
                placeholder={lang === 'ta' ? 'எ.கா. கங்கயம், திருப்பூர், ஈரோடு' : 'e.g. Kangayam, Tiruppur, Erode'}
                {...register('delivery_district')}
              />
            </div>
            <Textarea
              label={lang === 'ta' ? 'கூடுதல் விவரங்கள் / குறிப்புகள்' : 'Additional Notes'}
              rows={4}
              placeholder={lang === 'ta' ? 'டெலிவரி இடம், பயிர் வகை, அவசரத் தேவை அல்லது பிற தேவைகள்...' : 'Delivery location, urgency, crop type, preferred delivery schedule, or any other requirements...'}
              {...register('notes')}
            />
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 text-xs text-amber-700">
              {lang === 'ta'
                ? '💡 மொத்த ஆர்டர்களுக்கு சிறப்பு சலுகை விலைகள் வழங்கப்படும். தயாரிப்பைப் பொறுத்து குறைந்தபட்ச அளவு நிபந்தனை பொருந்தும்.'
                : '💡 Bulk orders typically receive special pricing. Minimum quantity may apply depending on the product.'}
            </div>
            <Button type="submit" fullWidth size="lg" loading={isSubmitting} icon={<ArrowRight className="w-4 h-4" />}>
              {lang === 'ta' ? 'மொத்த ஆர்டர் கோரிக்கையை சமர்ப்பிக்கவும்' : 'Submit Bulk Request'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
