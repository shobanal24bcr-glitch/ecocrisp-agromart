import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw, CheckCircle, ChevronLeft, Eye, EyeOff, Lock, Mail, Globe, Leaf } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Button, Input, PasswordStrengthMeter } from '../../components/ui';

type Step = 'email' | 'otp' | 'reset' | 'done';

export default function ForgotPasswordPage() {
  const { lang, setLang } = useAuth();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const isTa = lang === 'ta';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const handleSendOtp = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      toast.error(isTa ? 'உங்கள் பதிவு செய்த மின்னஞ்சல் முகவரியை உள்ளிடவும்.' : 'Please enter your registered email address.');
      return;
    }
    if (!emailRegex.test(trimmedEmail)) {
      toast.error(isTa ? 'சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்.' : 'Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: trimmedEmail });
      toast.success(
        isTa
          ? 'சரிபார்ப்பு OTP அனுப்பப்பட்டது! உங்கள் Inbox அல்லது Spam கோப்புறையைச் சரிபார்க்கவும்.'
          : (data.message || 'OTP sent! Please check your Inbox or Spam folder.'),
        { duration: 6000 }
      );
      setStep('otp');
    } catch (err: any) {
      toast.error(
        err.response?.data?.message ||
        (isTa ? 'OTP அனுப்ப முடியவில்லை. மீண்டும் முயற்சிக்கவும்.' : 'Failed to send OTP.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.trim().length < 6) {
      toast.error(isTa ? 'முழுமையான 6-இலக்க OTP-யை உள்ளிடவும்.' : 'Please enter the complete 6-digit OTP.');
      return;
    }
    setStep('reset');
  };

  const handleReset = async () => {
    if (!newPass || !confirmPass) {
      toast.error(isTa ? 'இரண்டு கடவுச்சொல் புலங்களையும் நிரப்பவும்.' : 'Please fill in both password fields.');
      return;
    }
    if (newPass.length < 8) {
      toast.error(isTa ? 'கடவுச்சொல் குறைந்தது 8 எழுத்துகள் நீளமாக இருக்க வேண்டும்.' : 'Password must be at least 8 characters long.');
      return;
    }
    if (newPass !== confirmPass) {
      toast.error(isTa ? 'புதிய கடவுச்சொல்லும் உறுதிப்படுத்தல் கடவுச்சொல்லும் பொருந்தவில்லை.' : 'New password and confirm password do not match.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post('/auth/reset-password', {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        newPassword: newPass,
      });
      toast.success(isTa ? 'கடவுச்சொல் வெற்றிகரமாக புதுப்பிக்கப்பட்டது!' : (data.message || 'Password reset successfully!'));
      setStep('done');
    } catch (err: any) {
      toast.error(
        err.response?.data?.message ||
        (isTa ? 'கடவுச்சொல்லை மாற்ற முடியவில்லை. OTP-யை சரிபார்க்கவும்.' : 'Failed to reset password.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-gray-50">
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 sm:p-8 w-full max-w-sm">
        {/* Top Header: Back button + Language Switcher */}
        <div className="flex items-center justify-between mb-6">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-gray-500 hover:text-gray-900 text-xs sm:text-sm font-medium transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            {isTa ? 'உள்நுழைவுக்குத் திரும்பு' : 'Back to Login'}
          </Link>

          <button
            type="button"
            onClick={() => setLang(isTa ? 'en' : 'ta')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-gray-200 hover:border-green-300 bg-white text-xs font-bold text-gray-700 hover:text-green-800 transition-all shadow-2xs cursor-pointer"
            title="Change Language / மொழியை மாற்ற"
          >
            <Globe className="w-3.5 h-3.5 text-green-700" />
            <span>{isTa ? 'English' : 'தமிழ்'}</span>
          </button>
        </div>

        {/* Brand Accent */}
        <div className="flex items-center gap-2 mb-4">
          <div className="w-7 h-7 bg-green-700 rounded-lg flex items-center justify-center">
            <Leaf className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="font-bold text-xs text-green-900 leading-tight" style={{ fontFamily: 'Georgia,serif' }}>
              VELAN TRADERS
            </div>
            <div className="text-[9px] text-green-600 font-semibold">ECOCRISP AGROMART</div>
          </div>
        </div>

        {step !== 'done' && (
          <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center mb-5">
            <RotateCcw className="w-6 h-6 text-green-600" />
          </div>
        )}

        {/* ── STEP 1: Enter Registered Email ── */}
        {step === 'email' && (
          <>
            <h1 className="text-xl font-bold text-gray-900 mb-1">
              {isTa ? 'கடவுச்சொல் மறந்தீர்களா?' : 'Forgot Password?'}
            </h1>
            <p className="text-gray-500 text-sm mb-6 leading-relaxed">
              {isTa
                ? 'சரிபார்ப்பு OTP பெற உங்கள் பதிவுசெய்த மின்னஞ்சல் முகவரியை உள்ளிடவும்.'
                : 'Enter your registered email address to receive a verification OTP.'}
            </p>
            <div className="space-y-4">
              <Input
                label={isTa ? 'மின்னஞ்சல் முகவரி *' : 'Email Address *'}
                type="email"
                value={email}
                onChange={(e) => setEmail((e.target as HTMLInputElement).value)}
                placeholder="senthil@gmail.com"
                leftIcon={<Mail className="w-4 h-4 text-gray-400" />}
                hint={isTa ? 'உங்கள் கணக்கில் பதிவுசெய்த மின்னஞ்சல்' : 'Registered email address'}
              />
              <Button fullWidth size="lg" loading={loading} onClick={handleSendOtp}>
                {isTa ? 'மின்னஞ்சல் OTP அனுப்புக' : 'Send Email OTP'}
              </Button>
            </div>
          </>
        )}

        {/* ── STEP 2: Enter OTP Code from Email ── */}
        {step === 'otp' && (
          <>
            <h1 className="text-xl font-bold text-gray-900 mb-1">
              {isTa ? 'OTP-யை உள்ளிடவும்' : 'Enter OTP'}
            </h1>
            <p className="text-gray-500 text-sm mb-6">
              {isTa ? (
                <>
                  <strong className="text-gray-800">{email}</strong> முகவரிக்கு அனுப்பப்பட்ட 6 இலக்கக் குறியீட்டை உள்ளிடவும்.
                  <span className="block text-xs text-green-600 mt-1 font-medium">உங்கள் Inbox அல்லது Spam கோப்புறையைச் சரிபார்க்கவும்.</span>
                </>
              ) : (
                <>
                  Enter the 6-digit code sent to <strong className="text-gray-800">{email}</strong>.
                  <span className="block text-xs text-green-600 mt-1 font-medium">Please check your Inbox or Spam folder.</span>
                </>
              )}
            </p>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5 text-center">
                  {isTa ? '6-இலக்க மின்னஞ்சல் OTP' : '6-Digit Email OTP'}
                </label>
                <input
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  type="text"
                  placeholder="• • • • • •"
                  maxLength={6}
                  autoFocus
                  className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-base text-center tracking-[0.4em] font-bold focus:outline-none focus:border-green-600 bg-white font-mono"
                />
              </div>
              <Button fullWidth size="lg" onClick={handleVerifyOtp} disabled={otp.trim().length < 6}>
                {isTa ? 'OTP சரிபார்க்கவும்' : 'Verify OTP'}
              </Button>

              <button
                type="button"
                onClick={() => setStep('email')}
                className="w-full text-center text-xs text-gray-500 hover:text-gray-800 cursor-pointer pt-1"
              >
                {isTa ? '← மின்னஞ்சலை மாற்றுக' : '← Change Email Address'}
              </button>
            </div>
          </>
        )}

        {/* ── STEP 3: Reset Password ── */}
        {step === 'reset' && (
          <>
            <h1 className="text-xl font-bold text-gray-900 mb-1">
              {isTa ? 'புதிய கடவுச்சொல் அமைக்கவும்' : 'Reset Password'}
            </h1>
            <p className="text-gray-500 text-sm mb-6">
              {isTa ? 'உங்கள் கணக்கிற்கு ஒரு புதிய வலுவான கடவுச்சொல்லை உருவாக்கவும்.' : 'Create a strong new password for your account.'}
            </p>
            <div className="space-y-4">
              <div>
                <Input
                  label={isTa ? 'புதிய கடவுச்சொல் *' : 'New Password *'}
                  type={showNewPass ? 'text' : 'password'}
                  value={newPass}
                  onChange={(e) => setNewPass((e.target as HTMLInputElement).value)}
                  placeholder={isTa ? 'குறைந்தது 8 எழுத்துகள்' : 'Min 8 chars'}
                  leftIcon={<Lock className="w-4 h-4 text-gray-400" />}
                  rightIcon={
                    <button type="button" onClick={() => setShowNewPass(!showNewPass)} tabIndex={-1} className="text-gray-400 hover:text-gray-600">
                      {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  }
                />
                <PasswordStrengthMeter password={newPass} lang={lang} />
              </div>
              <Input
                label={isTa ? 'புதிய கடவுச்சொல்லை உறுதிப்படுத்தவும் *' : 'Confirm New Password *'}
                type={showConfirmPass ? 'text' : 'password'}
                value={confirmPass}
                onChange={(e) => setConfirmPass((e.target as HTMLInputElement).value)}
                placeholder={isTa ? 'கடவுச்சொல்லை மீண்டும் உள்ளிடவும்' : 'Repeat new password'}
                leftIcon={<Lock className="w-4 h-4 text-gray-400" />}
                rightIcon={
                  <button type="button" onClick={() => setShowConfirmPass(!showConfirmPass)} tabIndex={-1} className="text-gray-400 hover:text-gray-600">
                    {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />
              <Button fullWidth size="lg" loading={loading} onClick={handleReset}>
                {isTa ? 'கடவுச்சொல்லை புதுப்பிக்கவும்' : 'Reset Password'}
              </Button>
            </div>
          </>
        )}

        {/* ── STEP 4: Reset Success ── */}
        {step === 'done' && (
          <div className="text-center">
            <div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">
              {isTa ? 'கடவுச்சொல் மாற்றப்பட்டது!' : 'Password Reset!'}
            </h1>
            <p className="text-gray-500 text-sm mb-6 leading-relaxed">
              {isTa
                ? 'உங்கள் கடவுச்சொல் வெற்றிகரமாக புதுப்பிக்கப்பட்டது. இப்போது உங்கள் புதிய கடவுச்சொல் மூலம் உள்நுழையலாம்.'
                : 'Your password has been updated successfully. You can now sign in with your email address.'}
            </p>
            <Link to="/login">
              <Button fullWidth size="lg">
                {isTa ? 'இப்போதே உள்நுழைக' : 'Sign In Now'}
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
