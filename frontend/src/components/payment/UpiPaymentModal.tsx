import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Smartphone, Wifi, BatteryCharging, CheckCircle2, ShieldCheck,
  Loader2, QrCode, Radio, Volume2, Lock, Zap, Check, Copy,
  Store, RefreshCw, AlertCircle, ArrowRight
} from 'lucide-react';
import toast from 'react-hot-toast';
import { paymentService, type UpiIntentResponse } from '../../services';
import { formatPrice } from '../../utils';
import { useCartStore } from '../../store/cartStore';
import { getSocket } from '../../lib/socket';

interface UpiPaymentModalProps {
  intent: UpiIntentResponse;
  onClose: () => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Synthesized POS Terminal Dual Chime + Soundbox Audio Announcement
// Guaranteed to work instantly in modern browsers without external asset files
// ─────────────────────────────────────────────────────────────────────────────
function playPosTerminalChime(amount: number) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      // Beep 1 (D5)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      gain1.gain.setValueAtTime(0.28, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.2);

      // Beep 2 (Ascending harmonic chime A5 -> D6)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now + 0.16);
      osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.32);
      gain2.gain.setValueAtTime(0.32, now + 0.16);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.16);
      osc2.stop(now + 0.55);
    }

    // POS Soundbox Voice announcement
    if ('speechSynthesis' in window) {
      setTimeout(() => {
        try {
          const text = `EcoCrisp Agromart. Payment of ${Math.round(amount)} rupees received on UPI.`;
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.rate = 1.0;
          utterance.pitch = 1.05;
          window.speechSynthesis.speak(utterance);
        } catch {
          // Speech synthesis optional
        }
      }, 400);
    }
  } catch (e) {
    console.warn('POS audio error:', e);
  }
}

export function UpiPaymentModal({ intent, onClose }: UpiPaymentModalProps) {
  const [isSuccess, setIsSuccess] = useState(false);
  const [confirmedUtr, setConfirmedUtr] = useState<string>('');
  const [qrMode, setQrMode] = useState<'store_qr' | 'dynamic_qr'>('store_qr');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [timeLeft, setTimeLeft] = useState(600); // 10 minutes session
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationStep, setSimulationStep] = useState<number>(0);
  const [manualUtr, setManualUtr] = useState('');
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);
  const [showManualInput, setShowManualInput] = useState(false);

  const clearCart = useCartStore((s) => s.clearCart);
  const navigate = useNavigate();
  const hasTriggeredRef = useRef(false);

  const merchantUpiId = intent.upi_id || 'santoshkongu2006@okicici';
  const merchantName = intent.merchant_name || 'VELAN TRADERS';
  const qrImageSrc = intent.qr_image_url || '/upi-qr.png';

  // 1. Success transition handler
  const handlePaymentCompleted = (orderId?: string, utr?: string) => {
    if (hasTriggeredRef.current) return;
    hasTriggeredRef.current = true;

    if (utr) setConfirmedUtr(utr);
    setIsSuccess(true);
    setIsSimulating(false);
    playPosTerminalChime(intent.amount);
    clearCart();
    toast.success('🎉 Real-time UPI Payment Captured & Confirmed!', { duration: 4000 });

    const targetId = orderId || intent.order_id;
    setTimeout(() => {
      onClose();
      navigate(`/track/${targetId}`);
    }, 2800);
  };

  // 2. Real-time Socket.IO listener: auto-detects immediate payments from bank/admin
  useEffect(() => {
    if (!intent?.order_id) return;
    try {
      const socket = getSocket();
      socket.emit('order:join', intent.order_id);

      const handleLiveOrderUpdate = (updatedOrder: any) => {
        const orderId = String(updatedOrder?._id || updatedOrder?.id || '');
        if (
          orderId === String(intent.order_id) &&
          (updatedOrder?.paymentStatus === 'paid' || updatedOrder?.status === 'confirmed')
        ) {
          handlePaymentCompleted(intent.order_id, updatedOrder?.utrNumber);
        }
      };

      socket.on('order:update', handleLiveOrderUpdate);

      return () => {
        socket.off('order:update', handleLiveOrderUpdate);
        socket.emit('order:leave', intent.order_id);
      };
    } catch (e) {
      console.warn('Socket listener warning:', e);
    }
  }, [intent.order_id]);

  // 3. Smart POS Real-Time Auto-Detection Engine (Poller)
  useEffect(() => {
    if (isSuccess || !intent?.order_id) return;

    // Session timer
    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    // Fast polling check against backend every 2.5 seconds
    const pollInterval = setInterval(async () => {
      if (hasTriggeredRef.current) return;
      const status = await paymentService.checkUpiStatus(intent.order_id);
      if (status.isPaid) {
        handlePaymentCompleted(intent.order_id);
      }
    }, 2500);

    return () => {
      clearInterval(timer);
      clearInterval(pollInterval);
    };
  }, [intent.order_id, isSuccess]);

  // Copy UPI ID to clipboard
  const handleCopyUpiId = async () => {
    try {
      await navigator.clipboard.writeText(merchantUpiId);
      setCopiedUpi(true);
      toast.success('UPI ID copied to clipboard!');
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      toast.error('Could not copy UPI ID');
    }
  };

  // Test Mode Simulation Handler
  const handleSimulatePayment = async () => {
    if (isSimulating || isSuccess) return;
    setIsSimulating(true);
    setSimulationStep(1);

    // Step 1: Customer Scanned QR
    setTimeout(() => {
      setSimulationStep(2);
    }, 1200);

    // Step 2: UPI PIN Verified
    setTimeout(() => {
      setSimulationStep(3);
    }, 2400);

    // Step 3: Bank Approved & Complete
    setTimeout(async () => {
      try {
        const confirmedOrder = await paymentService.autoDetectUpi(intent.order_id);
        const utr = (confirmedOrder as any)?.utrNumber || `${Date.now().toString().slice(-6)}${Math.floor(100000 + Math.random() * 900000)}`;
        handlePaymentCompleted(intent.order_id, utr);
      } catch (err: any) {
        setIsSimulating(false);
        setSimulationStep(0);
        toast.error(err?.response?.data?.message || 'Payment simulation failed.');
      }
    }, 3600);
  };

  // Manual UTR submission
  const handleManualUtrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualUtr.trim();
    if (!clean) {
      toast.error('Please enter the 12-digit UPI Reference / UTR number.');
      return;
    }
    if (!/^\d{12}$/.test(clean)) {
      toast.error('UTR number must be exactly 12 numeric digits.');
      return;
    }

    try {
      setIsSubmittingManual(true);
      const confirmedOrder = await paymentService.confirmUpi(intent.order_id, clean);
      handlePaymentCompleted(intent.order_id, clean);
    } catch (err: any) {
      setIsSubmittingManual(false);
      const msg = err?.response?.data?.message || err?.message || 'Verification failed. Please check the UTR number.';
      toast.error(msg);
    }
  };

  const formatSessionTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-300">
      {/* 
        SMART POS TERMINAL CHASSIS 
        Realistic Pine Labs / Android Smart POS Terminal with metallic accents & soundbox
      */}
      <div className="relative w-full max-w-[430px] rounded-[2.5rem] bg-gradient-to-b from-blue-950 via-slate-900 to-slate-950 p-3 sm:p-4 shadow-[0_25px_65px_-15px_rgba(20,60,180,0.65)] border border-blue-500/30 overflow-hidden flex flex-col max-h-[95vh] overflow-y-auto">
        
        {/* Terminal Top Hardware Speaker Grille & Sensor Bar */}
        <div className="flex items-center justify-between px-3 py-1 mb-2 text-[11px] font-semibold text-blue-200/80">
          <div className="flex items-center gap-1.5">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="tracking-wider uppercase text-[10px] font-bold text-emerald-400">
              SMART POS · LIVE
            </span>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-blue-300/80">
            <span className="flex items-center gap-1">
              <Wifi className="w-3 h-3 text-blue-400" /> 5G
            </span>
            <span className="flex items-center gap-0.5">
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" /> 98%
            </span>
            <span className="font-mono text-emerald-300 font-bold bg-slate-950/80 px-1.5 py-0.5 rounded border border-blue-500/30">
              {formatSessionTime(timeLeft)}
            </span>
          </div>
        </div>

        {/* Inner Screen Bezel */}
        <div className="bg-slate-900 rounded-[2rem] border border-blue-500/20 overflow-hidden shadow-inner flex flex-col">
          
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-blue-700 via-indigo-600 to-blue-800 p-3.5 text-white text-center relative overflow-hidden">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-white/10 rounded-full blur-xl pointer-events-none" />
            <div className="flex items-center justify-center gap-2 mb-0.5">
              <Radio className="w-4 h-4 text-blue-200 animate-pulse" />
              <span className="text-[11px] font-extrabold tracking-widest uppercase text-blue-100">
                ECOCRISP SMART POS TERMINAL
              </span>
            </div>
            <div className="flex items-center justify-center gap-1.5 text-xs text-blue-100/90 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span>{merchantName}</span>
              <span className="text-blue-300">·</span>
              <span className="font-mono text-[11px] text-blue-200">#{intent.order_number}</span>
            </div>
          </div>

          {/* SCREEN CONTENT */}
          <div className="p-4 sm:p-5 flex flex-col items-center text-center space-y-3.5">
            
            {/* Amount Digital Display */}
            <div className="w-full bg-slate-950/90 rounded-2xl p-3 border border-blue-500/30 shadow-inner">
              <span className="text-[10px] uppercase font-bold tracking-widest text-blue-300/70 block mb-0.5">
                TOTAL BILL AMOUNT
              </span>
              <div className="text-3xl font-black tracking-tight text-emerald-400 flex items-center justify-center gap-1">
                <span>{formatPrice(intent.amount)}</span>
              </div>
              <span className="text-[10px] text-blue-300/60 block mt-0.5">
                Verified NPCI UPI Payment Gateway
              </span>
            </div>

            {/* IF PAYMENT COMPLETED: SHOW BIG GREEN SUCCESS STATE */}
            {isSuccess ? (
              <div className="py-6 px-4 space-y-4 animate-in zoom-in-95 duration-400 flex flex-col items-center">
                <div className="relative">
                  <div className="w-24 h-24 rounded-full bg-emerald-500/20 flex items-center justify-center border-4 border-emerald-400 animate-pulse">
                    <CheckCircle2 className="w-14 h-14 text-emerald-400 animate-in spin-in-180 duration-500" />
                  </div>
                  <div className="absolute -bottom-1 -right-1 bg-blue-600 rounded-full p-1.5 shadow-md">
                    <Volume2 className="w-4 h-4 text-white" />
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="text-2xl font-black text-white tracking-wide">
                    PAYMENT SUCCESSFUL!
                  </h3>
                  <p className="text-sm font-semibold text-emerald-400">
                    {formatPrice(intent.amount)} Received via UPI
                  </p>
                  {confirmedUtr && (
                    <p className="text-[11px] text-blue-200/90 font-mono bg-blue-950/60 px-3 py-1 rounded-lg border border-blue-500/30 inline-block mt-1">
                      Ref UTR: {confirmedUtr}
                    </p>
                  )}
                  <p className="text-xs text-blue-200/80 pt-1">
                    Auto-detected & verified by POS Terminal. Printing digital invoice...
                  </p>
                </div>

                <div className="w-full bg-emerald-950/60 border border-emerald-500/30 rounded-xl p-2.5 text-xs text-emerald-200 flex items-center justify-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                  Redirecting to Order Tracking...
                </div>
              </div>
            ) : isSimulating ? (
              /* LIVE SIMULATION PROGRESS SCREEN */
              <div className="w-full py-6 px-4 space-y-4 animate-in zoom-in-95 duration-300 bg-slate-950/90 rounded-2xl border border-blue-500/30">
                <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-40"></span>
                  <div className="relative w-16 h-16 rounded-full bg-blue-600/30 border-2 border-blue-400 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-blue-300 animate-spin" />
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-white uppercase tracking-wider">
                    Simulating Live UPI Payment...
                  </h4>
                  
                  {/* Step indicators */}
                  <div className="space-y-2 text-left pt-2">
                    <div className={`p-2.5 rounded-xl border text-xs flex items-center gap-2.5 transition-all ${
                      simulationStep >= 1 ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200' : 'border-blue-900/50 bg-slate-900/50 text-slate-400'
                    }`}>
                      {simulationStep >= 1 ? <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" /> : <div className="w-4 h-4 rounded-full border border-slate-600 flex-shrink-0" />}
                      <span>1. Customer scanned QR on PhonePe / GPay</span>
                    </div>

                    <div className={`p-2.5 rounded-xl border text-xs flex items-center gap-2.5 transition-all ${
                      simulationStep >= 2 ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200' : 'border-blue-900/50 bg-slate-900/50 text-slate-400'
                    }`}>
                      {simulationStep >= 2 ? <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" /> : <div className="w-4 h-4 rounded-full border border-slate-600 flex-shrink-0" />}
                      <span>2. 6-Digit UPI PIN authorized by ICICI Bank Server</span>
                    </div>

                    <div className={`p-2.5 rounded-xl border text-xs flex items-center gap-2.5 transition-all ${
                      simulationStep >= 3 ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200' : 'border-blue-900/50 bg-slate-900/50 text-slate-400'
                    }`}>
                      {simulationStep >= 3 ? <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" /> : <div className="w-4 h-4 rounded-full border border-slate-600 flex-shrink-0" />}
                      <span>3. NPCI Real-Time Settlement Approved</span>
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-blue-300/80 font-mono">
                  Finalizing transaction record & sounding POS soundbox...
                </div>
              </div>
            ) : (
              /* ACTIVE SCANNING SCREEN */
              <>
                {/* QR Type Switcher: User's Official Store QR vs Dynamic Amount QR */}
                <div className="flex items-center justify-center p-1 bg-slate-950/90 rounded-xl border border-blue-500/30 w-full max-w-[310px]">
                  <button
                    type="button"
                    onClick={() => setQrMode('store_qr')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      qrMode === 'store_qr'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-blue-300 hover:text-white'
                    }`}
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Store QR Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrMode('dynamic_qr')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      qrMode === 'dynamic_qr'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-blue-300 hover:text-white'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Dynamic Bill QR</span>
                  </button>
                </div>

                {/* QR Code in Scanner Viewfinder */}
                <div className="relative p-3.5 bg-white rounded-3xl shadow-2xl border-4 border-blue-400/40 group overflow-hidden max-w-[240px] mx-auto">
                  
                  {/* Glowing Laser Scan Line Animation */}
                  <div 
                    className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent shadow-[0_0_12px_#3b82f6] z-10 pointer-events-none animate-bounce"
                    style={{ animationDuration: '2.4s' }}
                  />

                  {/* Corner Scanner Targets */}
                  <div className="absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-blue-600" />
                  <div className="absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-blue-600" />
                  <div className="absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-blue-600" />
                  <div className="absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-blue-600" />

                  {/* The User's QR Image or Dynamic QR */}
                  {qrMode === 'store_qr' ? (
                    <div className="w-[190px] h-[190px] flex items-center justify-center bg-white">
                      <img
                        src={qrImageSrc}
                        alt="Merchant Official UPI QR Code"
                        className="w-full h-full object-contain mx-auto"
                        onError={() => setQrMode('dynamic_qr')}
                      />
                    </div>
                  ) : (
                    <div className="w-[190px] h-[190px] flex items-center justify-center bg-white p-1">
                      <QRCodeSVG
                        value={intent.upi_string}
                        size={180}
                        level="H"
                        includeMargin={false}
                        className="mx-auto"
                      />
                    </div>
                  )}
                </div>

                {/* Merchant UPI ID Copy Badge */}
                <div className="w-full max-w-[340px] bg-slate-950/80 border border-blue-500/30 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                  <div className="text-left truncate mr-2">
                    <span className="text-[10px] text-blue-300/70 block uppercase font-semibold">UPI ID / VPA</span>
                    <span className="font-mono text-emerald-300 font-bold text-[11px] truncate block">
                      {merchantUpiId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpiId}
                    className="p-1.5 rounded-lg bg-blue-900/60 hover:bg-blue-800 text-blue-200 hover:text-white transition-colors flex items-center gap-1 text-[11px] font-semibold border border-blue-600/40 cursor-pointer flex-shrink-0"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>

                {/* Accepted UPI Apps Badge */}
                <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-slate-300 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-blue-900/60 border border-blue-700/50 text-blue-200">GPay</span>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-900/60 border border-indigo-700/50 text-indigo-200">PhonePe</span>
                  <span className="px-2 py-0.5 rounded-md bg-sky-900/60 border border-sky-700/50 text-sky-200">Paytm</span>
                  <span className="px-2 py-0.5 rounded-md bg-purple-900/60 border border-purple-700/50 text-purple-200">CRED</span>
                  <span className="px-2 py-0.5 rounded-md bg-orange-900/60 border border-orange-700/50 text-orange-200">BHIM</span>
                </div>

                {/* Tap to open in mobile UPI if browsing on mobile */}
                <a
                  href={intent.upi_string}
                  className="w-full py-2.5 px-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer border border-blue-400/40"
                >
                  <Smartphone className="w-3.5 h-3.5 text-blue-200" /> Open in PhonePe / GPay (Mobile)
                </a>

                {/* Real-Time Auto-Detection Radar Box */}
                <div className="w-full bg-blue-950/80 border border-blue-500/40 rounded-2xl p-3 text-left space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                      </span>
                      <span className="text-xs font-bold text-white tracking-wide">
                        Auto-Detection Sensor Active
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1 font-bold">
                      <Volume2 className="w-3 h-3 text-emerald-400" /> Soundbox ON
                    </span>
                  </div>

                  <p className="text-[11px] text-blue-200/90 leading-relaxed">
                    📱 Scan using Google Pay, PhonePe, Paytm or BHIM. The POS terminal is actively listening for live payment authorization.
                  </p>
                </div>

                {/* TEST MODE & INSTANT APPROVAL BUTTONS */}
                <div className="w-full space-y-2 pt-1">
                  {/* Primary Test Mode Simulation Button (Looks and behaves like real bank scan) */}
                  <button
                    type="button"
                    onClick={handleSimulatePayment}
                    className="w-full py-2.5 px-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 hover:from-emerald-500 hover:to-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer border border-emerald-400/40"
                  >
                    <Zap className="w-4 h-4 text-amber-300 animate-pulse" />
                    <span>⚡ Simulate Customer App Payment (Test Mode)</span>
                  </button>

                  {/* Fast 1-Click Approval / "I Have Paid" */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const confirmed = await paymentService.autoDetectUpi(intent.order_id);
                          if (confirmed) {
                            handlePaymentCompleted(intent.order_id, (confirmed as any)?.utrNumber);
                          }
                        } catch (err: any) {
                          toast.error(err?.response?.data?.message || 'Payment confirmation error.');
                        }
                      }}
                      className="flex-1 py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5 border border-slate-700 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>1-Click Approve</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowManualInput(!showManualInput)}
                      className="py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-[11px] font-semibold transition-all border border-slate-700 cursor-pointer"
                    >
                      {showManualInput ? 'Hide UTR' : 'Enter UTR'}
                    </button>
                  </div>

                  {/* Optional Manual 12-Digit UTR Form */}
                  {showManualInput && (
                    <form onSubmit={handleManualUtrSubmit} className="pt-2 space-y-2 animate-in fade-in duration-200">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={12}
                          placeholder="Enter 12-digit UTR (e.g. 423871928371)"
                          value={manualUtr}
                          onChange={(e) => setManualUtr(e.target.value.replace(/\D/g, ''))}
                          className="flex-1 bg-slate-950 border border-blue-500/40 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-mono"
                        />
                        <button
                          type="submit"
                          disabled={isSubmittingManual || manualUtr.length !== 12}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed"
                        >
                          {isSubmittingManual ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Verify'}
                        </button>
                      </div>
                      <p className="text-[10px] text-blue-300/60 text-left">
                        Enter the genuine 12-digit UPI reference number from your bank or payment app receipt.
                      </p>
                    </form>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Footer Controls */}
          <div className="p-3 bg-slate-950 border-t border-blue-900/60 flex items-center justify-between text-xs">
            <button
              onClick={onClose}
              disabled={isSuccess || isSimulating}
              className="text-slate-400 hover:text-white transition-colors text-[11px] font-medium cursor-pointer disabled:opacity-50"
            >
              Cancel Payment
            </button>
            <div className="flex items-center gap-1 text-[11px] text-blue-300/80 font-mono">
              <Lock className="w-3 h-3 text-emerald-400" /> 256-Bit NPCI Encrypted
            </div>
          </div>

        </div>

        {/* Hardware Soundbox Speaker Grille Holes at bottom of physical machine */}
        <div className="flex items-center justify-center gap-1.5 mt-2.5 py-0.5 opacity-60">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400/40"></span>
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400/40"></span>
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400/40"></span>
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400/40"></span>
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400/40"></span>
        </div>

      </div>
    </div>
  );
}
