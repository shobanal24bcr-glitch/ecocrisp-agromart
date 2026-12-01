import React, { useState, useEffect } from 'react';
import { Save, CheckCircle2, ShieldCheck, Mail, Truck, Store } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Button, Input, Card, Toggle, Spinner } from '../../components/ui';
import { settingsService, AdminSettingsData } from '../../services';
import { useAuth } from '../../context/AuthContext';

export default function AdminSettings() {
  const { lang } = useAuth();
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery<AdminSettingsData>({
    queryKey: ['admin-settings'],
    queryFn: () => settingsService.getAdminSettings(),
  });

  const [freeDeliveryAbove, setFreeDeliveryAbove] = useState('2000');
  const [deliveryCharge, setDeliveryCharge] = useState('0');
  const [codEnabled, setCodEnabled] = useState(true);
  const [emailNotif, setEmailNotif] = useState(true);
  const [whatsappNotif, setWhatsappNotif] = useState(true);
  const [storeName, setStoreName] = useState('EcoCrisp Agromart');
  const [gstNumber, setGstNumber] = useState('');
  const [fssaiLicense, setFssaiLicense] = useState('');
  const [businessCategory, setBusinessCategory] = useState('Agricultural Fertilizers');

  useEffect(() => {
    if (settings) {
      setFreeDeliveryAbove(String(settings.free_delivery_above ?? 2000));
      setDeliveryCharge(String(settings.delivery_charge ?? 0));
      setCodEnabled(settings.cod_enabled !== false);
      setEmailNotif(settings.email_notifications !== false);
      setWhatsappNotif(settings.whatsapp_notifications !== false);
      setStoreName(settings.store_name || 'EcoCrisp Agromart');
      setGstNumber(settings.gst_number || '');
      setFssaiLicense(settings.fssai_license || '');
      setBusinessCategory(settings.business_category || 'Agricultural Fertilizers');
    }
  }, [settings]);

  const updateMutation = useMutation({
    mutationFn: (updates: Partial<AdminSettingsData>) => settingsService.updateSettings(updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      queryClient.invalidateQueries({ queryKey: ['public-settings'] });
      toast.success(lang === 'ta' ? '✓ அமைப்புகள் வெற்றிகரமாக சேமிக்கப்பட்டன!' : '✓ Settings saved successfully and live!');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || err.message || 'Failed to save settings.');
    },
  });

  const saveDelivery = () => {
    updateMutation.mutate({
      free_delivery_above: Number(freeDeliveryAbove) || 0,
      delivery_charge: Number(deliveryCharge) || 0,
      cod_enabled: codEnabled,
    });
  };

  const saveNotifications = () => {
    updateMutation.mutate({
      email_notifications: emailNotif,
      whatsapp_notifications: whatsappNotif,
    });
  };

  const saveStoreConfig = () => {
    updateMutation.mutate({
      store_name: storeName.trim(),
      gst_number: gstNumber.trim(),
      fssai_license: fssaiLicense.trim(),
      business_category: businessCategory.trim(),
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3">
        <Spinner size="lg" />
        <p className="text-sm text-gray-500 font-medium">{lang === 'ta' ? 'அமைப்புகள் ஏற்றப்படுகின்றன...' : 'Loading settings...'}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
          {lang === 'ta' ? 'கடை அமைப்புகள்' : 'Store Settings'}
        </h1>
        <p className="text-xs text-gray-500 mt-0.5">
          {lang === 'ta'
            ? 'கேஷ் ஆன் டெலிவரி, அறிவிப்புகள் மற்றும் வணிக விவரங்களை நிர்வகிக்கவும்.'
            : 'Manage payment methods (COD), customer order notifications, and business settings.'}
        </p>
      </div>

      <div className="space-y-6">
        {/* Delivery & Payment Settings */}
        <Card>
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
            <Truck className="w-5 h-5 text-green-700" />
            <h2 className="font-bold text-gray-900 text-base">
              {lang === 'ta' ? 'டெலிவரி & கட்டண முறைகள்' : 'Delivery & Payment Settings'}
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mb-4">
            <Input
              label={lang === 'ta' ? 'இலவச டெலிவரிக்கு குறைந்தபட்ச தொகை (₹)' : 'Free Delivery Above (₹)'}
              value={freeDeliveryAbove}
              onChange={(e) => setFreeDeliveryAbove((e.target as HTMLInputElement).value)}
              type="number"
              placeholder="2000"
            />
            <Input
              label={lang === 'ta' ? 'வழக்கமான டெலிவரி கட்டணம் (₹)' : 'Standard Delivery Charge (₹)'}
              value={deliveryCharge}
              onChange={(e) => setDeliveryCharge((e.target as HTMLInputElement).value)}
              type="number"
              placeholder="99"
            />
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 mb-4">
            <Toggle
              value={codEnabled}
              onChange={() => setCodEnabled(!codEnabled)}
              label={lang === 'ta' ? 'கேஷ் ஆன் டெலிவரி (COD) இயக்கவும்' : 'Cash on Delivery (COD) Enabled'}
              description={
                lang === 'ta'
                  ? 'இதை முடக்கினால், வாடிக்கையாளர்களின் செக்அவுட் பக்கத்தில் கேஷ் ஆன் டெலிவரி முறை உடனடியாக முடக்கப்படும்.'
                  : 'When disabled, Cash on Delivery is immediately disabled on customer checkout. Customers must pay online.'
              }
            />
            {!codEnabled && (
              <p className="mt-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 p-2 rounded-lg">
                ⚠️ {lang === 'ta' ? 'தற்போது வாடிக்கையாளர்கள் ஆன்லைன் பேமெண்ட் (UPI / கார்டுகள்) மூலம் மட்டுமே ஆர்டர் செய்ய முடியும்.' : 'COD is currently turned OFF. Customers can only checkout using online payment methods.'}
              </p>
            )}
          </div>

          <Button
            icon={<Save className="w-4 h-4" />}
            loading={updateMutation.isPending}
            onClick={saveDelivery}
          >
            {lang === 'ta' ? 'டெலிவரி அமைப்புகளை சேமிக்க' : 'Save Delivery & COD Settings'}
          </Button>
        </Card>

        {/* Notifications */}
        <Card>
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
            <Mail className="w-5 h-5 text-green-700" />
            <h2 className="font-bold text-gray-900 text-base">
              {lang === 'ta' ? 'அறிவிப்பு அமைப்புகள் (மின்னஞ்சல் & வாட்ஸ்அப்)' : 'Notification Settings (Email & WhatsApp)'}
            </h2>
          </div>

          <div className="space-y-4 mb-4">
            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60">
              <Toggle
                value={emailNotif}
                onChange={() => setEmailNotif(!emailNotif)}
                label={lang === 'ta' ? 'வாடிக்கையாளர் மின்னஞ்சல் அறிவிப்புகள்' : 'Customer Email Notifications'}
                description={
                  lang === 'ta'
                    ? 'வாடிக்கையாளர் ஆர்டர் செய்தவுடன் மற்றும் நிலை மாறும் போது மின்னஞ்சல் அனுப்பப்படும். இதை முடக்கினால் மின்னஞ்சல் சேவைகள் முற்றிலும் நிறுத்தப்படும்.'
                    : 'Send customer instant order placed confirmation & tracking status emails. Disabling this blocks all email services.'
                }
              />
              {!emailNotif && (
                <p className="mt-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 p-2 rounded-lg">
                  🚫 {lang === 'ta' ? 'மின்னஞ்சல் சேவைகள் முடக்கப்பட்டுள்ளன (Email Services Blocked).' : 'Email notification service is blocked. No emails will be dispatched to customers.'}
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60">
              <Toggle
                value={whatsappNotif}
                onChange={() => setWhatsappNotif(!whatsappNotif)}
                label={lang === 'ta' ? 'வாட்ஸ்அப் வணிக அறிவிப்புகள்' : 'WhatsApp Notifications'}
                description={
                  lang === 'ta'
                    ? 'ஆர்டர் புதுப்பிப்புகளை வாடிக்கையாளரின் தொலைபேசிக்கு வாட்ஸ்அப் மூலம் அனுப்பவும்.'
                    : 'Send order confirmation and live delivery tracking links via WhatsApp.'
                }
              />
            </div>
          </div>

          <Button
            icon={<Save className="w-4 h-4" />}
            loading={updateMutation.isPending}
            onClick={saveNotifications}
          >
            {lang === 'ta' ? 'அறிவிப்பு அமைப்புகளை சேமிக்க' : 'Save Notification Settings'}
          </Button>
        </Card>

        {/* Store Configuration */}
        <Card>
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
            <Store className="w-5 h-5 text-green-700" />
            <h2 className="font-bold text-gray-900 text-base">
              {lang === 'ta' ? 'கடை வணிக விவரங்கள்' : 'Store Configuration'}
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mb-4">
            <Input
              label={lang === 'ta' ? 'கடை பெயர்' : 'Store Name'}
              value={storeName}
              onChange={(e) => setStoreName((e.target as HTMLInputElement).value)}
              placeholder="EcoCrisp Agromart"
            />
            <Input
              label={lang === 'ta' ? 'ஜிஎஸ்டி எண்' : 'GST Number'}
              value={gstNumber}
              onChange={(e) => setGstNumber((e.target as HTMLInputElement).value)}
              placeholder="33AAAAA0000A1Z5"
            />
            <Input
              label={lang === 'ta' ? 'FSSAI உரிமம்' : 'FSSAI License'}
              value={fssaiLicense}
              onChange={(e) => setFssaiLicense((e.target as HTMLInputElement).value)}
              placeholder="12345678901234"
            />
            <Input
              label={lang === 'ta' ? 'வணிக பிரிவு' : 'Business Category'}
              value={businessCategory}
              onChange={(e) => setBusinessCategory((e.target as HTMLInputElement).value)}
              placeholder="Agricultural Fertilizers"
            />
          </div>

          <Button
            icon={<Save className="w-4 h-4" />}
            loading={updateMutation.isPending}
            onClick={saveStoreConfig}
          >
            {lang === 'ta' ? 'வணிக விவரங்களை சேமிக்க' : 'Save Store Configuration'}
          </Button>
        </Card>
      </div>
    </div>
  );
}
