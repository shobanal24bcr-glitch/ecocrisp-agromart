import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import {
  Save, User, MapPin, Plus, Trash2, Lock, Check,
  Settings, Bell, Globe, Package, ArrowRight,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, Input, Toggle, Card, Modal, Spinner, CustomerTierBadge, PasswordStrengthMeter } from '../../components/ui';
import { addressService } from '../../services';
import api from '../../lib/api';
import { TN_DISTRICTS, T } from '../../constants';

type ProfileTab = 'profile' | 'addresses' | 'password' | 'notifications';
const VALID_TABS: ProfileTab[] = ['profile', 'addresses', 'password', 'notifications'];

export default function ProfilePage() {
  const { profile, user, updateProfile, lang, setLang } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  // Tab state (defaulting to 'profile')
  const tabParam = searchParams.get('tab') as ProfileTab;
  const [tab, setTab] = useState<ProfileTab>(
    VALID_TABS.includes(tabParam) ? tabParam : 'profile'
  );

  useEffect(() => {
    if (tabParam && VALID_TABS.includes(tabParam)) {
      setTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (newTab: ProfileTab) => {
    setTab(newTab);
    setSearchParams({ tab: newTab });
  };

  // 1. Profile Details Form
  const {
    register: regProfile,
    handleSubmit: handleProfileSubmit,
    setValue: setProfileValue,
    formState: { isSubmitting: isProfileSubmitting },
  } = useForm({
    defaultValues: {
      full_name: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
    },
  });

  const onSaveProfile = async (data: { full_name: string; phone: string }) => {
    try {
      await updateProfile({ full_name: data.full_name, phone: data.phone });
      toast.success('✓ Profile updated successfully!');
    } catch (err: unknown) {
      toast.error((err as Error).message);
    }
  };

  // 2. Change Password Form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPass, setIsChangingPass] = useState(false);

  const onChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error('Please fill in all password fields.');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirm password do not match.');
      return;
    }

    setIsChangingPass(true);
    try {
      const { data } = await api.post('/auth/change-password', { currentPassword, newPassword });
      toast.success(data.message || 'Password changed successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Failed to change password.');
    } finally {
      setIsChangingPass(false);
    }
  };

  // 3. Addresses Management
  const { data: addresses = [], isLoading: isLoadingAddresses } = useQuery({
    queryKey: ['addresses'],
    queryFn: () => addressService.getAll(),
    enabled: !!user,
  });

  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const {
    register: regAddress,
    handleSubmit: handleAddressSubmit,
    setValue: setAddressValue,
    reset: resetAddress,
    formState: { errors: addrErrors, isSubmitting: isAddressSubmitting },
  } = useForm({
    mode: 'onTouched',
    defaultValues: {
      label: 'Home',
      full_name: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      address_line: '',
      village: '',
      district: 'Tiruppur',
      state: 'Tamil Nadu',
      pincode: '',
      is_default: false,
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

  const createAddressMutation = useMutation({
    mutationFn: (data: any) => addressService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      toast.success('Address added successfully!');
      setAddressModalOpen(false);
      resetAddress();
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to add address.'),
  });

  const deleteAddressMutation = useMutation({
    mutationFn: (id: string) => addressService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      toast.success('Address deleted.');
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to delete address.'),
  });

  const setDefaultAddressMutation = useMutation({
    mutationFn: (id: string) => addressService.update(id, { is_default: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['addresses'] });
      toast.success('Default address updated.');
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to set default address.'),
  });

  // 4. Notification Preferences
  const [notifEmail, setNotifEmail] = useState(profile?.notify_email ?? true);
  const [notifWA, setNotifWA] = useState(profile?.notify_whatsapp ?? true);
  const [notifPromo, setNotifPromo] = useState(profile?.notify_promo ?? true);

  const saveNotifPrefs = async () => {
    try {
      await updateProfile({ notify_email: notifEmail, notify_whatsapp: notifWA, notify_promo: notifPromo });
      toast.success('✓ Notification preferences saved!');
    } catch (err: unknown) {
      toast.error((err as Error).message);
    }
  };

  const rawUserName = profile?.full_name || 'Customer';
  const userName = rawUserName.replace(/\s*\([sS]\)\s*/g, '').trim();

  return (
    <div className="min-h-screen bg-gray-50/70 py-6 sm:py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">

        {/* ─── PROFILE HEADER ─── */}
        <div className="bg-white rounded-3xl p-5 sm:p-7 border border-gray-200/90 shadow-xs mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Greeting with Avatar */}
            <div className="flex items-center gap-3.5">
              <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-green-700 to-emerald-500 text-white flex items-center justify-center text-xl font-bold shadow-xs">
                <User className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
                    {lang === 'ta' ? 'வணக்கம்' : 'Hello'}, {userName}
                  </h1>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {profile?.phone ? `+91 ${profile.phone}` : (user?.email || 'Customer')}
                </p>
              </div>
            </div>

            {/* Quick Actions Header Icons */}
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                onClick={() => handleTabChange('profile')}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors border ${
                  tab === 'profile' ? 'bg-green-50 text-green-700 border-green-300' : 'bg-gray-50 hover:bg-gray-100 text-gray-600 border-gray-200'
                }`}
                title="Account Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleTabChange('notifications')}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors border ${
                  tab === 'notifications' ? 'bg-green-50 text-green-700 border-green-300' : 'bg-gray-50 hover:bg-gray-100 text-gray-600 border-gray-200'
                }`}
                title="Notification Settings"
              >
                <Bell className="w-4 h-4" />
              </button>
              <button
                onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}
                className="px-2.5 h-9 rounded-xl bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs font-bold flex items-center gap-1 transition-colors border border-gray-200"
                title="Change Language"
              >
                <Globe className="w-3.5 h-3.5 text-green-700" />
                {lang === 'en' ? 'IN · தமிழ்' : 'IN · English'}
              </button>
            </div>
          </div>
        </div>

        {/* ─── TAB NAVIGATION BAR ─── */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-6 scrollbar-none items-center">
          <Link
            to="/orders"
            className="px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border bg-green-50 border-green-200 text-green-800 hover:bg-green-100 flex items-center gap-1.5 transition-all shadow-xs"
          >
            <Package className="w-3.5 h-3.5 text-green-700" />
            {t.orders || 'My Orders'}
          </Link>
          {[
            { id: 'profile', label: lang === 'ta' ? 'சுயவிவரம்' : 'Profile Details' },
            { id: 'addresses', label: lang === 'ta' ? `சேமிக்கப்பட்ட முகவரிகள் (${addresses.length})` : `Saved Addresses (${addresses.length})` },
            { id: 'password', label: lang === 'ta' ? 'கடவுச்சொல் மாற்று' : 'Change Password' },
            { id: 'notifications', label: lang === 'ta' ? 'அறிவிப்புகள் மற்றும் மொழி' : 'Notifications & Language' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => handleTabChange(t.id as ProfileTab)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all cursor-pointer ${
                tab === t.id
                  ? 'bg-green-700 text-white border-green-700 shadow-xs'
                  : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ─── TAB CONTENT: PROFILE FORM ─── */}
        {tab === 'profile' && (
          <Card>
            {/* Quick access to My Orders */}
            <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-700 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-900">{t.orders || 'My Orders'}</h3>
                  <p className="text-xs text-gray-500">
                    {lang === 'ta' ? 'ஷிப்மென்ட்களை கண்காணிக்கவும், ஜிஎஸ்டி ரசீதை பதிவிறக்கவும்' : 'Track shipments, download tax invoice bills, and access 7-day returns'}
                  </p>
                </div>
              </div>
              <Button onClick={() => navigate('/orders')} size="sm" icon={<ArrowRight className="w-3.5 h-3.5" />}>
                {lang === 'ta' ? 'என் ஆர்டர்களைக் காண்க' : 'View My Orders'}
              </Button>
            </div>
            <div className="flex items-center gap-5 mb-8">
              <div className="w-20 h-20 bg-green-50 border border-green-100 rounded-2xl flex items-center justify-center text-green-700 text-3xl font-bold shadow-xs">
                <User className="w-9 h-9" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-gray-900">{userName || (lang === 'ta' ? 'உங்கள் கணக்கு' : 'Your Account')}</h2>
                </div>
                <p className="text-gray-500 text-sm">{profile?.phone ? `+91 ${profile.phone}` : (user?.email || 'Customer')}</p>
                <p className="text-xs text-gray-400 mt-0.5 capitalize">{profile?.role ?? 'Customer'}</p>
              </div>
            </div>

            <form onSubmit={handleProfileSubmit(onSaveProfile)}>
              <div className="grid sm:grid-cols-2 gap-4 mb-6">
                {(() => {
                  const { onChange: onNameChange, ...restName } = regProfile('full_name');
                  return (
                    <Input
                      label="Full Name"
                      placeholder="Your full name"
                      {...restName}
                      onKeyDown={handleNameKeyDown}
                      onChange={(e) => {
                        e.target.value = e.target.value.replace(/[^a-zA-Z\s]/g, '');
                        onNameChange(e);
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const text = e.clipboardData.getData('text').replace(/[^a-zA-Z\s]/g, '');
                        const input = e.target as HTMLInputElement;
                        const start = input.selectionStart || 0;
                        const end = input.selectionEnd || 0;
                        const updated = input.value.slice(0, start) + text + input.value.slice(end);
                        input.value = updated;
                        setProfileValue('full_name', updated);
                      }}
                    />
                  );
                })()}

                {(() => {
                  const { onChange: onPhoneChange, ...restPhone } = regProfile('phone');
                  return (
                    <Input
                      label="Mobile Number"
                      placeholder="9876543210"
                      maxLength={10}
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
                        setProfileValue('phone', text);
                      }}
                    />
                  );
                })()}
              </div>
              <Button type="submit" loading={isProfileSubmitting} icon={<Save className="w-4 h-4" />}>
                Save Changes
              </Button>
            </form>
          </Card>
        )}

        {/* ─── TAB CONTENT: SAVED ADDRESSES ─── */}
        {tab === 'addresses' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="font-bold text-gray-900 text-lg">Saved Delivery Addresses</h2>
                <p className="text-xs text-gray-500">Manage delivery addresses for checkout</p>
              </div>
              <Button size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setAddressModalOpen(true)}>
                Add New Address
              </Button>
            </div>

            {isLoadingAddresses ? (
              <div className="py-12 flex justify-center"><Spinner size="lg" /></div>
            ) : addresses.length === 0 ? (
              <Card>
                <div className="text-center py-10">
                  <div className="w-12 h-12 rounded-2xl bg-green-50 text-green-600 flex items-center justify-center mx-auto mb-3">
                    <MapPin className="w-6 h-6" />
                  </div>
                  <h3 className="font-bold text-gray-900">No saved addresses yet</h3>
                  <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
                    Add your delivery addresses here to speed up your order checkout.
                  </p>
                  <Button size="sm" className="mt-4" onClick={() => setAddressModalOpen(true)}>
                    Add First Address
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map((addr: any) => (
                  <Card key={addr.id} className="relative">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-gray-900">{addr.label}</span>
                        {addr.is_default && (
                          <span className="text-[10px] bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded-full">
                            Default
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteAddressMutation.mutate(addr.id)}
                        className="text-gray-400 hover:text-red-600 transition-colors p-1 cursor-pointer"
                        title="Delete Address"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs font-semibold text-gray-800">{addr.full_name}</p>
                    <p className="text-xs text-gray-600 mt-1">{addr.address_line}</p>
                    {addr.village && <p className="text-xs text-gray-500">{addr.village}</p>}
                    <p className="text-xs text-gray-500">
                      {addr.district}, {addr.state} - <span className="font-mono font-bold">{addr.pincode}</span>
                    </p>
                    <p className="text-xs text-gray-600 mt-1 font-medium">📞 {addr.phone}</p>

                    {!addr.is_default && (
                      <div className="mt-4 pt-3 border-t border-gray-100 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setDefaultAddressMutation.mutate(addr.id)}
                          className="text-xs text-green-700 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Set as Default
                        </button>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}

            {/* Add Address Modal */}
            <Modal open={addressModalOpen} onClose={() => setAddressModalOpen(false)} title="Add Delivery Address">
              <form onSubmit={handleAddressSubmit((data) => createAddressMutation.mutate(data))} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Address Label</label>
                    <select
                      {...regAddress('label')}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-green-600 bg-white"
                    >
                      <option value="Home">Home</option>
                      <option value="Farm / Land">Farm / Land</option>
                      <option value="Work / Office">Work / Office</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  {(() => {
                    const { onChange: onAddrNameChange, ...restAddrName } = regAddress('full_name', {
                      required: 'Name is required',
                      minLength: { value: 2, message: 'Name must be at least 2 characters' },
                      pattern: {
                        value: /^[a-zA-Z\s]+$/,
                        message: 'Name must contain only letters and spaces',
                      },
                    });
                    return (
                      <Input
                        label="Recipient Full Name *"
                        placeholder="Your name"
                        error={addrErrors.full_name?.message as string}
                        {...restAddrName}
                        onKeyDown={handleNameKeyDown}
                        onChange={(e) => {
                          e.target.value = e.target.value.replace(/[^a-zA-Z\s]/g, '');
                          onAddrNameChange(e);
                        }}
                        onPaste={(e) => {
                          e.preventDefault();
                          const text = e.clipboardData.getData('text').replace(/[^a-zA-Z\s]/g, '');
                          const input = e.target as HTMLInputElement;
                          const start = input.selectionStart || 0;
                          const end = input.selectionEnd || 0;
                          const updated = input.value.slice(0, start) + text + input.value.slice(end);
                          input.value = updated;
                          setAddressValue('full_name', updated, { shouldValidate: true });
                        }}
                      />
                    );
                  })()}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(() => {
                    const { onChange: onAddrPhoneChange, ...restAddrPhone } = regAddress('phone', {
                      required: 'Phone is required',
                      pattern: {
                        value: /^[6-9]\d{9}$/,
                        message: 'Enter a valid 10-digit mobile number',
                      },
                    });
                    return (
                      <Input
                        label="Contact Phone *"
                        placeholder="9876543210"
                        maxLength={10}
                        error={addrErrors.phone?.message as string}
                        {...restAddrPhone}
                        onKeyDown={handlePhoneKeyDown}
                        onChange={(e) => {
                          e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                          onAddrPhoneChange(e);
                        }}
                        onPaste={(e) => {
                          e.preventDefault();
                          const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 10);
                          const input = e.target as HTMLInputElement;
                          input.value = text;
                          setAddressValue('phone', text, { shouldValidate: true });
                        }}
                      />
                    );
                  })()}
                  <Input
                    label="Pincode *"
                    placeholder="641001"
                    maxLength={6}
                    error={addrErrors.pincode?.message as string}
                    {...regAddress('pincode', {
                      required: 'Pincode is required',
                      pattern: {
                        value: /^\d{6}$/,
                        message: 'Enter a 6-digit pincode',
                      },
                    })}
                  />
                </div>

                <Input
                  label="Address Line (Street/House) *"
                  placeholder="Door no, Street name"
                  error={addrErrors.address_line?.message as string}
                  {...regAddress('address_line', {
                    required: 'Address is required',
                    minLength: { value: 5, message: 'Please provide full street/door details' },
                  })}
                />
                <Input label="Village / Area" placeholder="Village / Area" {...regAddress('village')} />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">District</label>
                    <select
                      {...regAddress('district')}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-green-600 bg-white"
                    >
                      {TN_DISTRICTS.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                  <Input label="State" {...regAddress('state')} />
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-700 pt-1">
                  <input type="checkbox" {...regAddress('is_default')} className="rounded border-gray-300 text-green-600 focus:ring-green-500" />
                  <span>Set as default address</span>
                </label>

                <div className="pt-2 flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setAddressModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" loading={isAddressSubmitting || createAddressMutation.isPending}>
                    Save Address
                  </Button>
                </div>
              </form>
            </Modal>
          </div>
        )}

        {/* ─── TAB CONTENT: CHANGE PASSWORD ─── */}
        {tab === 'password' && (
          <Card>
            <h2 className="font-bold text-gray-900 mb-1 flex items-center gap-2">
              <Lock className="w-5 h-5 text-green-700" /> Change Your Password
            </h2>
            <p className="text-xs text-gray-500 mb-6">Keep your account safe by using a strong password.</p>

            <form onSubmit={onChangePassword} className="space-y-4 max-w-md">
              <Input
                label="Current Password *"
                type="password"
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
              <div>
                <Input
                  label="New Password *"
                  type="password"
                  placeholder="At least 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <PasswordStrengthMeter password={newPassword} lang={lang} />
              </div>
              <Input
                label="Confirm New Password *"
                type="password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
              <Button type="submit" loading={isChangingPass} icon={<Save className="w-4 h-4" />}>
                Update Password
              </Button>
            </form>
          </Card>
        )}

        {/* ─── TAB CONTENT: NOTIFICATIONS & LANGUAGE ─── */}
        {tab === 'notifications' && (
          <Card>
            <h2 className="font-bold text-gray-900 mb-6">Notification & Language Preferences</h2>
            
            <div className="mb-6 pb-6 border-b border-gray-100">
              <label className="text-sm font-semibold text-gray-800 block mb-2">Display Language</label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    lang === 'en'
                      ? 'bg-green-700 text-white border-green-700 shadow-xs'
                      : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                  }`}
                >
                  English (Default)
                </button>
                <button
                  type="button"
                  onClick={() => setLang('ta')}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    lang === 'ta'
                      ? 'bg-green-700 text-white border-green-700 shadow-xs'
                      : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                  }`}
                >
                  தமிழ் (Tamil)
                </button>
              </div>
            </div>

            <div className="space-y-5">
              <Toggle
                value={notifEmail}
                onChange={() => setNotifEmail(!notifEmail)}
                label="Order Update Emails"
                description="Receive emails for confirmations and status changes"
              />
              <Toggle
                value={notifWA}
                onChange={() => setNotifWA(!notifWA)}
                label="WhatsApp Order Notifications"
                description="Get order updates via WhatsApp"
              />
              <Toggle
                value={notifPromo}
                onChange={() => setNotifPromo(!notifPromo)}
                label="Promotional Emails"
                description="Special updates and new product launches"
              />
            </div>
            <Button className="mt-6" icon={<Save className="w-4 h-4" />} onClick={saveNotifPrefs}>
              Save Preferences
            </Button>
          </Card>
        )}

      </div>
    </div>
  );
}
