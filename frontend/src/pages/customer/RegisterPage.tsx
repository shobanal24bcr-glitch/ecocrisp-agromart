import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Leaf, CheckCircle, Eye, EyeOff, Mail, Phone, Lock, User, RefreshCw, ArrowLeft, Inbox, Globe } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { Button, Input, PasswordStrengthMeter } from '../../components/ui';
import api from '../../lib/api';
import type { RegisterForm } from '../../types';

export default function RegisterPage() {
  const { signUp, sendRegistrationOtp, lang, setLang } = useAuth();
  const navigate = useNavigate();
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [isResending, setIsResending] = useState(false);

  const isTa = lang === 'ta';

  const getSavedDraft = (): RegisterForm => {
    try {
      const saved = sessionStorage.getItem('velan_reg_draft');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      full_name: '',
      email: '',
      phone: '',
      password: '',
      confirm_password: '',
      notify_email: true,
      agree_terms: false,
    };
  };

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    mode: 'onTouched',
    defaultValues: getSavedDraft(),
  });

  const formValues = watch();
  const password = watch('password');
  const email = watch('email');

  useEffect(() => {
    try {
      sessionStorage.setItem('velan_reg_draft', JSON.stringify(formValues));
    } catch {}
  }, [formValues]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (otpSent && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [otpSent, resendTimer]);

  const handleSendOtp = async (data: RegisterForm) => {
    try {
      // 1. Verify that email is unique first
      await api.post('/auth/check-email', { email: data.email });

      // 2. Dispatch real-time Email OTP
      const res: any = await sendRegistrationOtp({
        name: data.full_name,
        email: data.email,
        phone: data.phone,
        password: data.password,
      });

      setOtpSent(true);
      setResendTimer(60);
      toast.success(
        isTa
          ? `சரிபார்ப்பு OTP ${data.email} முகவரிக்கு அனுப்பப்பட்டது! Inbox/Spam சரிபார்க்கவும்.`
          : (res?.message || `Verification OTP sent to ${data.email}! Check Inbox/Spam.`),
        { duration: 6000 }
      );
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || (isTa ? 'OTP அனுப்ப முடியவில்லை. மின்னஞ்சல் முகவரியைச் சரிபார்க்கவும்.' : 'Failed to send OTP. Please check your email address.');
      toast.error(msg);
    }
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0 || isResending) return;
    setIsResending(true);
    try {
      const data = getValues();
      await sendRegistrationOtp({
        name: data.full_name,
        email: data.email,
        phone: data.phone,
        password: data.password,
      });

      setResendTimer(60);
      toast.success(isTa ? 'புதிய சரிபார்ப்பு OTP உங்கள் மின்னஞ்சலுக்கு அனுப்பப்பட்டது!' : 'A new verification OTP has been sent to your email!', { duration: 6000 });
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || (isTa ? 'OTP மீண்டும் அனுப்ப முடியவில்லை.' : 'Failed to resend OTP.');
      toast.error(msg);
    } finally {
      setIsResending(false);
    }
  };

  const handleVerifyAndRegister = async (data: RegisterForm) => {
    if (otp.length < 6) {
      toast.error(isTa ? 'முழுமையான 6-இலக்க OTP குறியீட்டை உள்ளிடவும்.' : 'Please enter the complete 6-digit OTP code.');
      return;
    }
    try {
      await signUp(data.email, data.password, data.full_name, {
        phone: data.phone,
        otp,
        notify_email: data.notify_email,
        language: lang,
      });
      sessionStorage.removeItem('velan_reg_draft');
      toast.success(isTa ? 'கணக்கு வெற்றிகரமாக உருவாக்கப்பட்டது! வேலன் டிரேடர்ஸுக்கு நல்வரவு.' : 'Account created successfully! Welcome to Velan Traders.');
      navigate('/');
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || (isTa ? 'பதிவு தோல்வியடைந்தது. OTP-யை சரிபார்க்கவும்.' : 'Registration failed. Please check OTP or try again.');
      toast.error(msg);
    }
  };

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

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-gray-50">
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 sm:p-8 w-full max-w-md">
        {/* Top bar: Brand + Language Switcher */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-green-700 rounded-xl flex items-center justify-center shadow-xs">
              <Leaf className="w-6 h-6 text-white" />
            </div>
            <div>
              <span className="font-bold text-xl text-green-800 tracking-tight" style={{ fontFamily: 'Georgia,serif' }}>
                VELAN TRADERS
              </span>
              <div className="text-[11px] text-green-600 font-medium">ECOCRISP AGROMART · KANGAYAM</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLang(isTa ? 'en' : 'ta')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 hover:border-green-300 bg-white text-xs font-bold text-gray-700 hover:text-green-800 transition-all shadow-2xs cursor-pointer"
            title="Change Language / மொழியை மாற்ற"
          >
            <Globe className="w-3.5 h-3.5 text-green-700" />
            <span>{isTa ? 'English' : 'தமிழ்'}</span>
          </button>
        </div>

        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          {isTa ? 'வாடிக்கையாளர் கணக்கு உருவாக்கவும்' : 'Create Customer Account'}
        </h1>
        <p className="text-gray-500 text-sm mb-6">
          {isTa
            ? 'விரைவான ஆர்டர் மற்றும் தகவல்களுக்கு உங்கள் மின்னஞ்சல் மூலம் பதிவு செய்யுங்கள்.'
            : 'Register using your email address for fast checkout & updates.'}
        </p>

        {!otpSent ? (
          <form onSubmit={handleSubmit(handleSendOtp)} className="space-y-4" noValidate>
            {/* Full Name */}
            {(() => {
              const { onChange: onFullNameChange, ...restFullName } = register('full_name', {
                required: isTa ? 'முழு பெயர் தேவை' : 'Full name is required',
                minLength: { value: 2, message: isTa ? 'பெயர் குறைந்தது 2 எழுத்துகள் இருக்க வேண்டும்' : 'Name must be at least 2 characters' },
                maxLength: { value: 50, message: isTa ? 'பெயர் 50 எழுத்துகளுக்கு மிகாமல் இருக்க வேண்டும்' : 'Name cannot exceed 50 characters' },
                pattern: {
                  value: /^[a-zA-Z\s]+$/,
                  message: isTa ? 'பெயரில் எழுத்துக்கள் மற்றும் இடைவெளிகள் மட்டுமே இருக்க வேண்டும்' : 'Full name must contain only letters and spaces',
                },
              });
              return (
                <Input
                  label={isTa ? 'முழு பெயர் *' : 'Full Name *'}
                  placeholder={isTa ? 'எ.கா: செந்தில் குமார்' : 'e.g. Senthil Kumar'}
                  leftIcon={<User className="w-4 h-4 text-gray-400" />}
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
                    const current = input.value;
                    const updated = current.slice(0, start) + text + current.slice(end);
                    input.value = updated;
                    setValue('full_name', updated, { shouldValidate: true });
                  }}
                />
              );
            })()}

            {/* Email Address */}
            <Input
              label={isTa ? 'மின்னஞ்சல் முகவரி *' : 'Email Address *'}
              type="email"
              placeholder="senthil@gmail.com"
              leftIcon={<Mail className="w-4 h-4 text-gray-400" />}
              hint={isTa ? 'இந்த மின்னஞ்சலுக்கு 6-இலக்க சரிபார்ப்புக் குறியீடு அனுப்பப்படும்' : 'We will send a 6-digit verification code to this email'}
              error={errors.email?.message}
              {...register('email', {
                required: isTa ? 'மின்னஞ்சல் முகவரி தேவை' : 'Email address is required',
                pattern: {
                  value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                  message: isTa ? 'சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்' : 'Please enter a valid email address',
                },
              })}
            />

            {/* Mobile Number */}
            {(() => {
              const { onChange: onPhoneChange, ...restPhone } = register('phone', {
                pattern: {
                  value: /^[6-9]\d{9}$/,
                  message: isTa ? 'சரியான 10-இலக்க இந்திய மொபைல் எண்ணை உள்ளிடவும்' : 'Please enter a valid 10-digit Indian mobile number',
                },
              });
              return (
                <Input
                  label={isTa ? 'மொபைல் எண் (விருப்பத்தேர்வு)' : 'Mobile Number (Optional)'}
                  type="tel"
                  placeholder="9876543210"
                  maxLength={10}
                  leftIcon={<Phone className="w-4 h-4 text-gray-400" />}
                  hint={isTa ? 'விருப்பத்தேர்வு: ஆர்டர் டெலிவரி மற்றும் கூரியர் விவரங்களுக்கு' : 'Optional: For order delivery and courier updates'}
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

            {/* Password */}
            <div>
              <Input
                label={isTa ? 'கடவுச்சொல்லை உருவாக்கவும் *' : 'Create Password *'}
                type={showPassword ? 'text' : 'password'}
                placeholder={isTa ? 'குறைந்தது 8 எழுத்துகள் (எழுத்துக்கள் + எண்கள்)' : 'Min 8 characters (letters + numbers)'}
                leftIcon={<Lock className="w-4 h-4 text-gray-400" />}
                rightIcon={
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-gray-400 hover:text-gray-600 focus:outline-none"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
                error={errors.password?.message}
                {...register('password', {
                  required: isTa ? 'கடவுச்சொல் தேவை' : 'Password is required',
                  minLength: { value: 8, message: isTa ? 'கடவுச்சொல் குறைந்தது 8 எழுத்துகள் இருக்க வேண்டும்' : 'Password must be at least 8 characters long' },
                })}
              />

              {/* Real-time Password Strength Meter */}
              <PasswordStrengthMeter password={password} lang={lang} />
            </div>

            {/* Confirm Password */}
            <Input
              label={isTa ? 'கடவுச்சொல்லை உறுதிப்படுத்தவும் *' : 'Confirm Password *'}
              type={showConfirmPassword ? 'text' : 'password'}
              placeholder={isTa ? 'கடவுச்சொல்லை மீண்டும் உள்ளிடவும்' : 'Re-enter your password'}
              leftIcon={<Lock className="w-4 h-4 text-gray-400" />}
              rightIcon={
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="text-gray-400 hover:text-gray-600 focus:outline-none"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
              error={errors.confirm_password?.message}
              {...register('confirm_password', {
                required: isTa ? 'கடவுச்சொல்லை உறுதிப்படுத்தவும்' : 'Please confirm your password',
                validate: (v) => v === password || (isTa ? 'கடவுச்சொற்கள் பொருந்தவில்லை' : 'Passwords do not match'),
              })}
            />

            {/* Checkboxes */}
            <div className="space-y-2.5 text-sm text-gray-600 pt-1">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('agree_terms', {
                    required: isTa ? 'தொடர நீங்கள் விதிமுறைகளை ஏற்க வேண்டும்' : 'You must accept the terms and conditions to proceed',
                  })}
                  className="mt-0.5 accent-green-700 h-4 w-4 rounded border-gray-300"
                />
                <span className="text-xs sm:text-sm">
                  {isTa ? 'நான் ' : 'I agree to the '}
                  <Link
                    to="/policies?tab=terms"
                    state={{ from: '/register' }}
                    className="text-green-700 font-semibold hover:underline"
                  >
                    {isTa ? 'விதிமுறைகள் & நிபந்தனைகள்' : 'Terms & Conditions'}
                  </Link>
                  {isTa ? ' மற்றும் ' : ' and '}
                  <Link
                    to="/policies?tab=privacy"
                    state={{ from: '/register' }}
                    className="text-green-700 font-semibold hover:underline"
                  >
                    {isTa ? 'தனியுரிமைக் கொள்கையை' : 'Privacy Policy'}
                  </Link>
                  {isTa ? ' ஏற்கிறேன்.' : '.'}
                </span>
              </label>
              {errors.agree_terms && <p className="text-xs text-red-600 pl-6">{errors.agree_terms.message}</p>}
            </div>

            <Button type="submit" fullWidth size="lg" loading={isSubmitting}>
              {isTa ? 'மின்னஞ்சல் OTP சரிபார்ப்பு அனுப்புக' : 'Send Email OTP Verification'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleSubmit(handleVerifyAndRegister)} className="space-y-5" noValidate>
            <div className="bg-green-50 border border-green-200 rounded-2xl p-4 text-sm text-green-800 flex items-start gap-2.5">
              <CheckCircle className="w-5 h-5 flex-shrink-0 text-green-600 mt-0.5" />
              <div>
                <p className="font-semibold text-green-900">
                  {isTa ? 'மின்னஞ்சலுக்கு OTP அனுப்பப்பட்டது!' : 'OTP Sent to Email!'}
                </p>
                <p className="text-xs text-green-700 mt-0.5">
                  {isTa ? (
                    <>6-இலக்க சரிபார்ப்புக் குறியீடு <strong className="text-green-900">{email}</strong> முகவரிக்கு அனுப்பப்பட்டது.</>
                  ) : (
                    <>We sent a 6-digit verification code to <strong className="text-green-900">{email}</strong>.</>
                  )}
                </p>
                <p className="text-[11px] text-green-600 mt-1 flex items-center gap-1 font-medium">
                  <Inbox className="w-3.5 h-3.5" />
                  {isTa ? 'உங்கள் Inbox அல்லது Spam கோப்புறையைச் சரிபார்க்கவும்.' : 'Please check your Inbox or Spam folder.'}
                </p>
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5 text-center">
                {isTa ? '6-இலக்க மின்னஞ்சல் OTP உள்ளிடவும்' : 'Enter 6-Digit Email OTP'}
              </label>
              <input
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                type="text"
                placeholder="• • • • • •"
                maxLength={6}
                autoFocus
                className="w-full border-2 border-gray-200 rounded-2xl px-4 py-3.5 text-lg text-center tracking-[0.5em] font-bold focus:outline-none focus:border-green-600 focus:ring-4 focus:ring-green-600/10 bg-white transition-all font-mono"
              />
            </div>

            <Button type="submit" fullWidth size="lg" loading={isSubmitting} disabled={otp.length < 6}>
              {isTa ? 'சரிபார்த்து கணக்கை உருவாக்கவும்' : 'Verify & Complete Registration'}
            </Button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-gray-500 hover:text-gray-800 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                {isTa ? 'விவரங்களை மாற்றுக' : 'Edit Details'}
              </button>

              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendTimer > 0 || isResending}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-green-700 disabled:text-gray-400 hover:underline disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                {resendTimer > 0
                  ? (isTa ? `${resendTimer} வினாடிகளில் மீண்டும் அனுப்பலாம்` : `Resend in ${resendTimer}s`)
                  : (isTa ? 'மீண்டும் OTP அனுப்புக' : 'Resend OTP')}
              </button>
            </div>
          </form>
        )}

        <p className="text-center text-sm text-gray-500 mt-6 pt-4 border-t border-gray-100">
          {isTa ? 'ஏற்கனவே கணக்கு உள்ளதா? ' : 'Already have an account? '}
          <Link to="/login" className="text-green-700 font-semibold hover:underline">
            {isTa ? 'உள்நுழையவும்' : 'Sign In'}
          </Link>
        </p>
      </div>
    </div>
  );
}
