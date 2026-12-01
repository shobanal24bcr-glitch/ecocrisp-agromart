import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Truck, ShieldCheck, Loader2, ArrowRight, Lock, Phone, Mail,
  KeyRound, ArrowLeft, RefreshCw, CheckCircle2, MessageSquare
} from 'lucide-react';
import toast from 'react-hot-toast';
import { deliveryService } from '../../services';

export default function DeliveryLogin() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // OTP State for First-Time Login
  const [agentId, setAgentId] = useState('');
  const [agentName, setAgentName] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    let timer: any;
    if (resendCooldown > 0) {
      timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error('Please enter your phone/email and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await deliveryService.login(identifier.trim(), password);

      // If First-Time OTP Verification is required
      if (res.requiresOtp) {
        setAgentId(res.agentId || '');
        setAgentName(res.name || 'Agent');
        setMaskedPhone(res.maskedPhone || identifier);
        setDevOtp(res.devOtp || '');
        setResendCooldown(30);
        setStep('otp');
        toast.success(res.message || 'First-time login OTP sent to your registered mobile number!');
        return;
      }

      // Direct Login (Already verified)
      if (res.agent) {
        toast.success(`Welcome back, ${res.agent.name}!`);
        navigate('/delivery', { replace: true });
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Invalid credentials. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim() || otp.trim().length < 6) {
      toast.error('Please enter the 6-digit OTP code sent via SMS.');
      return;
    }
    setOtpLoading(true);
    try {
      const res = await deliveryService.verifyFirstLoginOtp(agentId, otp.trim());
      toast.success(res.message || `Welcome to Velan Traders Delivery, ${res.agent.name}!`);
      navigate('/delivery', { replace: true });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Invalid or expired OTP. Please try again.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    try {
      const res = await deliveryService.resendFirstLoginOtp(agentId);
      toast.success(res.message || 'Fresh OTP dispatched to mobile!');
      if (res.devOtp) setDevOtp(res.devOtp);
      setResendCooldown(30);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to resend OTP.');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4">
        {/* Logo and Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-green-700 to-emerald-500 text-white shadow-lg shadow-green-700/20 mb-3">
            <Truck className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight" style={{ fontFamily: 'Georgia, serif' }}>
            EcoCrisp Agromart
          </h1>
          <p className="text-sm font-semibold text-green-700 mt-1 uppercase tracking-wider flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4" /> Delivery Partner Portal
          </p>
        </div>

        {/* Card */}
        <div className="bg-white py-8 px-6 shadow-xl shadow-gray-200/50 rounded-3xl border border-gray-100 sm:px-10">
          {step === 'credentials' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Mobile Number or Email ID
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                    {identifier.includes('@') ? <Mail className="w-4 h-4 text-green-700" /> : <Phone className="w-4 h-4 text-green-700" />}
                  </div>
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. 9842155670 or karthik@ecocrisp.com"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:border-green-600 focus:ring-2 focus:ring-green-100 outline-none text-sm transition-all bg-gray-50/50 focus:bg-white"
                    autoFocus
                  />
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  You can sign in using your registered 10-digit mobile number or email address.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your delivery password"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:border-green-600 focus:ring-2 focus:ring-green-100 outline-none text-sm transition-all bg-gray-50/50 focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-green-700 to-emerald-600 text-white font-bold text-sm hover:from-green-800 hover:to-emerald-700 shadow-md shadow-green-700/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Verifying...
                  </>
                ) : (
                  <>
                    Sign In to Dispatch <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            /* ─── STEP 2: FIRST-TIME LOGIN OTP VERIFICATION ───────────────── */
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="text-center pb-2">
                <div className="w-12 h-12 bg-amber-100 text-amber-800 rounded-2xl flex items-center justify-center mx-auto mb-3">
                  <KeyRound className="w-6 h-6 text-amber-700" />
                </div>
                <h2 className="text-base font-bold text-gray-900">
                  First-Time Mobile Verification
                </h2>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  Hi <span className="font-bold text-gray-800">{agentName}</span>, an OTP verification code has been sent via SMS to{' '}
                  <span className="font-bold text-green-700">{maskedPhone}</span>.
                </p>
              </div>

              {/* Dev OTP Helper Banner */}
              {devOtp && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>
                      Demo SMS Code: <strong className="font-mono text-sm tracking-widest bg-emerald-200/70 px-1.5 py-0.5 rounded">{devOtp}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOtp(devOtp)}
                    className="text-emerald-700 hover:text-emerald-900 font-bold underline cursor-pointer"
                  >
                    Auto-Fill
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5 text-center">
                  Enter 6-Digit SMS OTP
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="• • • • • •"
                  className="w-full text-center tracking-[12px] text-xl font-bold font-mono py-3 rounded-xl border border-gray-200 focus:border-green-600 focus:ring-2 focus:ring-green-100 outline-none transition-all bg-gray-50/50 focus:bg-white"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={otpLoading || otp.length < 6}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-green-700 to-emerald-600 text-white font-bold text-sm hover:from-green-800 hover:to-emerald-700 shadow-md shadow-green-700/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {otpLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Verifying OTP...
                  </>
                ) : (
                  <>
                    Verify & Enter Portal <CheckCircle2 className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-between pt-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStep('credentials');
                    setOtp('');
                  }}
                  className="text-gray-500 hover:text-gray-800 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Login
                </button>

                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0}
                  className="text-green-700 hover:text-green-800 font-bold flex items-center gap-1 cursor-pointer disabled:text-gray-400 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resendCooldown > 0 ? '' : 'hover:rotate-180 transition-transform'}`} />
                  {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend SMS OTP'}
                </button>
              </div>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          EcoCrisp Agromart · Verified Delivery Partner Portal
        </p>
      </div>
    </div>
  );
}
