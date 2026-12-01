import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Save, Phone, Mail, Clock, MapPin, Globe, Share2, Sparkles, Building2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Input, Textarea, Card, Spinner } from '../../components/ui';
import { settingsService, AdminSettingsData } from '../../services';
import { useAuth } from '../../context/AuthContext';

interface ContactFormValues {
  phone: string;
  email: string;
  whatsapp: string;
  hours: string;
  hours_ta: string;
  address: string;
  address_ta: string;
  facebook: string;
  twitter: string;
  instagram: string;
}

export default function AdminContact() {
  const queryClient = useQueryClient();
  const { lang } = useAuth();
  const isTa = lang === 'ta';

  const { data: settings, isLoading } = useQuery<AdminSettingsData>({
    queryKey: ['admin-settings'],
    queryFn: () => settingsService.getAdminSettings(),
  });

  const { register, handleSubmit, reset, formState: { isSubmitting, isDirty } } = useForm<ContactFormValues>({
    defaultValues: {
      phone: '',
      email: '',
      whatsapp: '',
      hours: '',
      hours_ta: '',
      address: '',
      address_ta: '',
      facebook: '',
      twitter: '',
      instagram: '',
    },
  });

  useEffect(() => {
    if (settings) {
      reset({
        phone: settings.phone || '+91 99424 98866',
        email: settings.email || 'ecocrisp555@gmail.com',
        whatsapp: settings.whatsapp || '+91 99424 98866',
        hours: settings.hours || 'Monday – Saturday, 8:00 AM – 6:00 PM IST',
        hours_ta: settings.hours_ta || 'திங்கள் – சனி, காலை 8:00 – மாலை 6:00',
        address: settings.address || 'Velan Traders, Flat No. 38B1, Tiruppur Road, Kangayam – 638701, Tamil Nadu',
        address_ta: settings.address_ta || 'வேலன் டிரேடர்ஸ், Flat No. 38B1, திருப்பூர் ரோடு, கங்கயம் – 638701',
        facebook: settings.facebook || 'https://facebook.com/ecocrisp',
        twitter: settings.twitter || 'https://twitter.com/ecocrisp',
        instagram: settings.instagram || 'https://instagram.com/ecocrisp',
      });
    }
  }, [settings, reset]);

  const updateMutation = useMutation({
    mutationFn: (formData: ContactFormValues) => settingsService.updateSettings(formData),
    onSuccess: (updated) => {
      queryClient.setQueryData(['admin-settings'], updated);
      queryClient.invalidateQueries({ queryKey: ['public-settings'] });
      toast.success(isTa ? 'கடை தொடர்பு தகவல் வெற்றிகரமாக சேமிக்கப்பட்டது!' : 'Store contact information saved successfully!');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || (isTa ? 'சேமிக்க முடியவில்லை.' : 'Failed to save contact info.'));
    },
  });

  const onSubmit = (data: ContactFormValues) => {
    updateMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="py-24 text-center">
        <Spinner size="lg" />
        <p className="text-sm text-gray-500 mt-3">
          {isTa ? 'தொடர்பு தகவல் ஏற்றப்படுகிறது...' : 'Loading store contact details...'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
            {isTa ? 'கடை தொடர்பு தகவல் (Store Contact)' : 'Store Contact Information'}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {isTa
              ? 'வாடிக்கையாளர் வலைத்தளத்தின் அடிக்குறிப்பு (Footer) மற்றும் தொடர்பு பக்கத்தில் தோன்றும் நேரடி விவரங்களை இங்கே நிர்வகிக்கவும்.'
              : 'Manage live customer-facing contact phone, WhatsApp, email, store timings, and address displayed on the customer site.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
            <Sparkles className="w-3.5 h-3.5" />
            {isTa ? 'நேரலை ஒத்திசைவு (Live Sync)' : 'Live Site Sync'}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Card 1: Direct Communication Channels */}
          <Card className="border border-gray-200 shadow-sm rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100">
              <div className="p-2 bg-green-50 text-green-700 rounded-xl">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-gray-900 text-base">
                  {isTa ? 'நேரடி தொடர்பு எண்கள்' : 'Customer Helpline & WhatsApp'}
                </h2>
                <p className="text-xs text-gray-500">
                  {isTa ? 'வாடிக்கையாளர்கள் தொடர்பு கொள்ளும் எண்கள்' : 'Phone numbers displayed for customer calls and WhatsApp chats'}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <Input
                label={isTa ? 'தொலைபேசி எண் (Calling Number)' : 'Primary Helpline Number'}
                placeholder="+91 99424 98866"
                {...register('phone', { required: true })}
              />

              <Input
                label={isTa ? 'வாட்ஸ்அப் எண் (WhatsApp Number)' : 'WhatsApp Chat Number'}
                placeholder="+91 99424 98866"
                {...register('whatsapp', { required: true })}
              />

              <Input
                label={isTa ? 'உதவி மின்னஞ்சல் (Support Email)' : 'Official Support Email'}
                type="email"
                placeholder="ecocrisp555@gmail.com"
                {...register('email', { required: true })}
              />
            </div>
          </Card>

          {/* Card 2: Operating Hours */}
          <Card className="border border-gray-200 shadow-sm rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100">
              <div className="p-2 bg-blue-50 text-blue-700 rounded-xl">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-gray-900 text-base">
                  {isTa ? 'வேலை நேரம் (Operating Hours)' : 'Business Hours'}
                </h2>
                <p className="text-xs text-gray-500">
                  {isTa ? 'கடை இயங்கும் நேர விவரங்கள்' : 'Store open hours displayed in English and Tamil'}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <Input
                label={isTa ? 'வேலை நேரம் (ஆங்கிலம்)' : 'Business Hours (English)'}
                placeholder="Monday – Saturday, 8:00 AM – 6:00 PM IST"
                {...register('hours')}
              />

              <Input
                label={isTa ? 'வேலை நேரம் (தமிழ்)' : 'Business Hours (Tamil)'}
                placeholder="திங்கள் – சனி, காலை 8:00 – மாலை 6:00"
                {...register('hours_ta')}
              />
            </div>
          </Card>

          {/* Card 3: Business Address (Bilingual) */}
          <Card className="border border-gray-200 shadow-sm rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100">
              <div className="p-2 bg-amber-50 text-amber-700 rounded-xl">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-gray-900 text-base">
                  {isTa ? 'கடை முகவரி (Store Address)' : 'Official Business Address'}
                </h2>
                <p className="text-xs text-gray-500">
                  {isTa ? 'விலாச விவரங்கள்' : 'Physical store/godown address for customer pickups and invoices'}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <Textarea
                label={isTa ? 'முகவரி (ஆங்கிலம்)' : 'Full Address (English)'}
                rows={3}
                placeholder="Velan Traders, Flat No. 38B1, Tiruppur Road, Kangayam – 638701, Tamil Nadu"
                {...register('address', { required: true })}
              />

              <Textarea
                label={isTa ? 'முகவரி (தமிழ்)' : 'Full Address (Tamil)'}
                rows={3}
                placeholder="வேலன் டிரேடர்ஸ், Flat No. 38B1, திருப்பூர் ரோடு, கங்கயம் – 638701"
                {...register('address_ta')}
              />
            </div>
          </Card>

          {/* Card 4: Social Media Links */}
          <Card className="border border-gray-200 shadow-sm rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100">
              <div className="p-2 bg-purple-50 text-purple-700 rounded-xl">
                <Share2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-gray-900 text-base">
                  {isTa ? 'சமூக ஊடக இணைப்புகள்' : 'Social Media Links'}
                </h2>
                <p className="text-xs text-gray-500">
                  {isTa ? 'வாடிக்கையாளர் வலைத்தளத்தில் தோன்றும் இணைப்புகள்' : 'Social media icons and links for footer and contact page'}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <Input
                label="Facebook URL"
                placeholder="https://facebook.com/ecocrisp"
                {...register('facebook')}
              />

              <Input
                label="Twitter / X URL"
                placeholder="https://twitter.com/ecocrisp"
                {...register('twitter')}
              />

              <Input
                label="Instagram URL"
                placeholder="https://instagram.com/ecocrisp"
                {...register('instagram')}
              />
            </div>
          </Card>
        </div>

        {/* Floating / Sticky Save Bar */}
        <div className="flex items-center justify-between bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Building2 className="w-4 h-4 text-green-700" />
            <span>
              {isTa
                ? 'மாற்றங்களை சேமித்தவுடன் வாடிக்கையாளர் தளத்தில் உடனடியாக பிரதிபலிக்கும்.'
                : 'Saving will update the public contact channels and footer instantly for all visitors.'}
            </span>
          </div>

          <Button
            type="submit"
            size="lg"
            loading={isSubmitting || updateMutation.isPending}
            icon={<Save className="w-4 h-4" />}
          >
            {isTa ? 'அனைத்து விவரங்களையும் சேமிக்கவும்' : 'Save Contact Information'}
          </Button>
        </div>
      </form>
    </div>
  );
}
