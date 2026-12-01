import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, X, Send, ImagePlus, Camera, Loader2, History, Plus, MessageSquare, Trash2, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import toast from 'react-hot-toast';
import { chatbotService } from '../../services';
import { DiagnosisCard } from './DiagnosisCard';
import { RecommendationCard } from './ProductRecommendationCard';
import { useAuth } from '../../context/AuthContext';
import type { ChatMessage } from './types';

const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_SIZE = 8 * 1024 * 1024; // 8MB
const STORAGE_KEY_CURRENT = 'ecocrisp_plant_doctor_current';
const STORAGE_KEY_HISTORY = 'ecocrisp_plant_doctor_sessions';
const STORAGE_KEY_SESSION_ID = 'ecocrisp_plant_doctor_session_id';

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  messages: ChatMessage[];
}

export function PlantDoctorWidget() {
  const { lang, user, isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const isTamil = lang === 'ta';

  const defaultGreeting = isTamil
    ? "வணக்கம்! நான் உங்கள் AI தாவர மருத்துவர் 🌿 செடியின் இலை புகைப்படத்தை பதிவேற்றுங்கள், நோய்களைக் கண்டறிந்து சிகிச்சைகளை பரிந்துரைப்பேன் — அல்லது ஏதேனும் விவசாய கேள்விகளை கேளுங்கள்."
    : "Hi! I'm your AI Plant Doctor 🌿 Upload a photo of a plant leaf and I'll identify diseases and suggest treatments — or just ask me any farming question.";

  // Scoped key helpers: chats are strictly private to the authenticated user's ID
  const userKey = isAuthenticated && user?.id ? user.id : null;
  const currStorageKey = userKey ? `ecocrisp_chat_${userKey}_current` : null;
  const histStorageKey = userKey ? `ecocrisp_chat_${userKey}_sessions` : null;
  const sessStorageKey = userKey ? `ecocrisp_chat_${userKey}_session_id` : null;

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>(() => uid());
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // When user logs in, logs out, or switches accounts, load the corresponding state
  useEffect(() => {
    // Clear obsolete un-scoped global keys from old runs
    try {
      localStorage.removeItem(STORAGE_KEY_CURRENT);
      localStorage.removeItem(STORAGE_KEY_HISTORY);
      localStorage.removeItem(STORAGE_KEY_SESSION_ID);
      sessionStorage.removeItem(STORAGE_KEY_CURRENT);
      sessionStorage.removeItem(STORAGE_KEY_HISTORY);
      sessionStorage.removeItem(STORAGE_KEY_SESSION_ID);
    } catch {}

    if (isAuthenticated && user?.id) {
      try {
        const savedHist = localStorage.getItem(`ecocrisp_chat_${user.id}_sessions`);
        const parsedHist = savedHist ? JSON.parse(savedHist) : [];
        setSessions(Array.isArray(parsedHist) ? parsedHist : []);

        const savedCurr = localStorage.getItem(`ecocrisp_chat_${user.id}_current`);
        const parsedCurr = savedCurr ? JSON.parse(savedCurr) : [];
        if (Array.isArray(parsedCurr) && parsedCurr.length > 0) {
          setMessages(parsedCurr);
        } else {
          setMessages([{
            id: uid(),
            role: 'assistant',
            kind: 'text',
            text: defaultGreeting,
          }]);
        }

        const savedSess = localStorage.getItem(`ecocrisp_chat_${user.id}_session_id`);
        setCurrentSessionId(savedSess || uid());
      } catch {
        setSessions([]);
        setMessages([{
          id: uid(),
          role: 'assistant',
          kind: 'text',
          text: defaultGreeting,
        }]);
      }
    } else {
      // Guest or logged out: completely fresh, clean and empty
      setSessions([]);
      setCurrentSessionId(uid());
      setMessages([{
        id: uid(),
        role: 'assistant',
        kind: 'text',
        text: defaultGreeting,
      }]);
    }
  }, [isAuthenticated, user?.id, defaultGreeting]);

  const [input, setInput] = useState('');
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Initialize first greeting if empty when widget is opened
  useEffect(() => {
    if (open && messages.length === 0) {
      const initialMsg: ChatMessage = {
        id: uid(),
        role: 'assistant',
        kind: 'text',
        text: defaultGreeting,
      };
      setMessages([initialMsg]);
    }
  }, [open, defaultGreeting]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save current messages & session id to localStorage (ONLY for authenticated user)
  useEffect(() => {
    if (!isAuthenticated || !currStorageKey || !sessStorageKey) return;
    if (messages.length > 0) {
      try {
        localStorage.setItem(currStorageKey, JSON.stringify(messages));
        localStorage.setItem(sessStorageKey, currentSessionId);
      } catch {}
    }
  }, [messages, currentSessionId, isAuthenticated, currStorageKey, sessStorageKey]);

  // Sync current conversation into sessions history in localStorage (ONLY for authenticated user)
  useEffect(() => {
    if (!isAuthenticated || !histStorageKey) return;
    if (messages.length > 1) {
      const firstUserMsg = messages.find((m) => m.role === 'user');
      const title = firstUserMsg
        ? (firstUserMsg.kind === 'text' ? firstUserMsg.text : (firstUserMsg.kind === 'image' ? (firstUserMsg.note || 'Plant photo diagnosis') : 'Plant Query'))
        : 'New Consultation';

      setSessions((prev) => {
        const existingIdx = prev.findIndex((s) => s.id === currentSessionId);
        const updatedSession: ChatSession = {
          id: currentSessionId,
          title: title.slice(0, 40),
          createdAt: existingIdx >= 0 ? prev[existingIdx].createdAt : new Date().toISOString(),
          messages,
        };

        const next = existingIdx >= 0
          ? prev.map((s, idx) => (idx === existingIdx ? updatedSession : s))
          : [updatedSession, ...prev];

        try {
          localStorage.setItem(histStorageKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    }
  }, [messages, currentSessionId, isAuthenticated, histStorageKey]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const handleFileChosen = (file: File | null) => {
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error(isTamil ? 'தயவுசெய்து JPG, PNG, அல்லது WEBP படத்தை தேர்ந்தெடுக்கவும்.' : 'Please choose a JPG, PNG, or WEBP image.');
      return;
    }
    if (file.size > MAX_SIZE) {
      toast.error(isTamil ? 'படம் அளவில் பெரியது (8MB-க்கு குறைவாக இருக்க வேண்டும்).' : 'Image is too large. Please choose one under 8MB.');
      return;
    }
    setPendingImage(file);
    setPendingPreview(URL.createObjectURL(file));
  };

  const clearPendingImage = () => {
    setPendingImage(null);
    setPendingPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const buildHistory = () =>
    messages
      .filter((m): m is Extract<ChatMessage, { kind: 'text' }> => m.kind === 'text')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

  const startNewChat = () => {
    const newId = uid();
    setCurrentSessionId(newId);
    const initialGreeting: ChatMessage[] = [{
      id: uid(),
      role: 'assistant',
      kind: 'text',
      text: defaultGreeting,
    }];
    setMessages(initialGreeting);
    if (currStorageKey && sessStorageKey) {
      try {
        localStorage.setItem(sessStorageKey, newId);
        localStorage.setItem(currStorageKey, JSON.stringify(initialGreeting));
      } catch {}
    }
    setShowHistory(false);
    clearPendingImage();
  };

  const loadSession = (s: ChatSession) => {
    setCurrentSessionId(s.id);
    setMessages(s.messages);
    if (currStorageKey && sessStorageKey) {
      try {
        localStorage.setItem(sessStorageKey, s.id);
        localStorage.setItem(currStorageKey, JSON.stringify(s.messages));
      } catch {}
    }
    setShowHistory(false);
  };

  const deleteSession = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (histStorageKey) {
        try {
          localStorage.setItem(histStorageKey, JSON.stringify(next));
        } catch {}
      }
      return next;
    });
    if (currentSessionId === id) {
      startNewChat();
    }
  };

  const startVoiceInput = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error(isTamil ? 'உங்கள் பிரவுசரில் வாய்ஸ் வசதி கிடைக்கவில்லை.' : 'Voice recognition is not supported in this browser.');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = isTamil ? 'ta-IN' : 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((result: any) => (result as any)[0].transcript)
          .join('');
        setInput(transcript);
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          toast.error(isTamil ? 'மைக்ரோஃபோன் அனுமதி தேவை (Allow microphone).' : 'Microphone permission denied.');
        } else if (event.error !== 'no-speech') {
          toast.error(isTamil ? 'குரலை அடையாளம் காண முடியவில்லை.' : 'Could not recognize speech.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('Error starting speech recognition:', err);
      setIsListening(false);
    }
  };

  const speakText = (msgId: string, textToSpeak: string) => {
    if (!('speechSynthesis' in window)) {
      toast.error(isTamil ? 'ஆடியோ வசதி கிடைக்கவில்லை.' : 'Text-to-speech is not supported.');
      return;
    }

    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = isTamil ? 'ta-IN' : 'en-IN';
    utterance.rate = 0.95;

    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);

    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const handleSend = async () => {
    if (loading) return;
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
    const text = input.trim();
    if (!text && !pendingImage) return;

    if (pendingImage) {
      const previewUrl = pendingPreview!;
      const note = text || undefined;
      setMessages((prev) => [...prev, { id: uid(), role: 'user', kind: 'image', imagePreviewUrl: previewUrl, note }]);
      setInput('');
      const fileToSend = pendingImage;
      clearPendingImage();
      setLoading(true);
      try {
        const diagnosis = await chatbotService.diagnoseImage(fileToSend, note, lang);
        setMessages((prev) => [...prev, { id: uid(), role: 'assistant', kind: 'diagnosis', diagnosis }]);
      } catch (err: any) {
        setMessages((prev) => [...prev, {
          id: uid(),
          role: 'assistant',
          kind: 'error',
          text: err.message || (isTamil ? 'மன்னிக்கவும், படத்தை பகுப்பாய்வு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.' : "Sorry, I couldn't analyse that image. Please try again."),
        }]);
      } finally {
        setLoading(false);
      }
      return;
    }

    setMessages((prev) => [...prev, { id: uid(), role: 'user', kind: 'text', text }]);
    const history = buildHistory();
    setInput('');
    setLoading(true);
    try {
      const result = await chatbotService.sendMessage(text, history, lang);
      setMessages((prev) => [...prev, { id: uid(), role: 'assistant', kind: 'text', text: result.reply, recommendations: result.recommendations }]);
    } catch (err: any) {
      setMessages((prev) => [...prev, {
        id: uid(),
        role: 'assistant',
        kind: 'error',
        text: err.message || (isTamil ? 'ஏதோ தவறு நடந்துவிட்டது. மீண்டும் முயற்சிக்கவும்.' : 'Something went wrong. Please try again.'),
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* Floating toggle button */}
      <motion.button
        aria-label="Open AI Plant Doctor chatbot"
        onClick={() => setOpen((o) => !o)}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        className="fixed bottom-3.5 right-3.5 sm:bottom-5 sm:right-5 z-[45] w-11 h-11 sm:w-14 sm:h-14 rounded-full shadow-lg flex items-center justify-center text-white cursor-pointer"
        style={{ background: 'linear-gradient(135deg, #166534, #15803d)' }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.span key="close" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.15 }}>
              <X className="w-5 h-5 sm:w-6 sm:h-6" />
            </motion.span>
          ) : (
            <motion.span key="bot" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.15 }}>
              <Bot className="w-5 h-5 sm:w-6 sm:h-6" />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      {/* Chat panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="fixed z-[60] bottom-24 right-5 w-[92vw] max-w-sm h-[70vh] max-h-[600px] bg-white rounded-2xl shadow-2xl border border-gray-100 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center gap-2 px-3.5 py-3 text-white shrink-0" style={{ background: 'linear-gradient(135deg, #166534, #15803d)' }}>
              <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold leading-tight">{isTamil ? 'AI தாவர மருத்துவர்' : 'AI Plant Doctor'}</p>
                <p className="text-[11px] text-green-100 leading-tight truncate">
                  {isTamil ? 'நோய் கண்டறிதல் மற்றும் ஆலோசனைகள்' : 'Disease detection & farming advice'}
                </p>
              </div>

              {/* History button */}
              <button
                onClick={() => setShowHistory((h) => !h)}
                title={isTamil ? 'முந்தைய உரையாடல்கள்' : 'Chat history'}
                className="p-1.5 rounded-lg text-green-100 hover:text-white hover:bg-white/10 transition-colors"
              >
                <History className="w-4 h-4" />
              </button>

              {/* New Chat button */}
              <button
                onClick={startNewChat}
                title={isTamil ? 'புதிய உரையாடல்' : 'New chat'}
                className="p-1.5 rounded-lg text-green-100 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>

              <button onClick={() => setOpen(false)} className="p-1.5 text-green-100 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* History View */}
            {showHistory ? (
              <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-gray-50">
                <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                  <span className="text-xs font-bold text-gray-700">{isTamil ? 'உரையாடல் வரலாறு' : 'Consultation History'}</span>
                  <button
                    onClick={startNewChat}
                    className="flex items-center gap-1 text-[11px] font-semibold text-green-700 bg-green-50 hover:bg-green-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> {isTamil ? 'புதிய உரையாடல்' : 'New Chat'}
                  </button>
                </div>

                {!isAuthenticated && (
                  <div className="text-center py-6 px-4 bg-amber-50 border border-amber-200 rounded-xl my-2">
                    <p className="text-xs text-amber-900 font-bold mb-1">
                      {isTamil ? 'வரலாறை சேமிக்க உள்நுழையவும்' : 'Sign in to view saved consultations'}
                    </p>
                    <p className="text-[11px] text-amber-800/90 leading-relaxed">
                      {isTamil
                        ? 'உங்கள் மின்னஞ்சல் மூலம் உள்நுழைந்தால் மட்டுமே உங்கள் முந்தைய தாவர நோய் ஆலோசனைகள் சேமிக்கப்படும்.'
                        : 'Past consultations are private and saved only when logged in with your account.'}
                    </p>
                  </div>
                )}

                {isAuthenticated && sessions.length === 0 && (
                  <div className="text-center py-8 text-xs text-gray-400">
                    {isTamil ? 'முந்தைய உரையாடல்கள் ஏதும் இல்லை.' : 'No past consultations yet for this account.'}
                  </div>
                )}

                {sessions.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => loadSession(s)}
                    className={`p-2.5 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-2 ${
                      s.id === currentSessionId ? 'bg-green-50/80 border-green-200 shadow-sm' : 'bg-white border-gray-100 hover:border-green-200'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <MessageSquare className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-gray-800 truncate">{s.title}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          {new Date(s.createdAt).toLocaleDateString(isTamil ? 'ta-IN' : 'en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · {s.messages.length} msgs
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={(e) => deleteSession(e, s.id)}
                      title={isTamil ? 'நீக்கு' : 'Delete'}
                      className="text-gray-300 hover:text-red-500 p-1 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* Messages */}
                <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-gray-50">
                  {messages.map((m) => (
                    <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] ${m.role === 'user' ? 'order-1' : ''}`}>
                        {m.kind === 'text' && m.role === 'user' && (
                          <div className="bg-green-700 text-white text-xs rounded-2xl rounded-br-sm px-3 py-2">{m.text}</div>
                        )}
                        {m.kind === 'text' && m.role === 'assistant' && (
                          <div className="space-y-2">
                            <div className="bg-white border border-gray-100 text-gray-700 text-xs rounded-2xl rounded-bl-sm p-3 shadow-sm whitespace-pre-wrap">
                              <div className="flex items-start justify-between gap-2 mb-1.5">
                                <span className="text-[10px] font-bold text-green-800 uppercase tracking-wide flex items-center gap-1">
                                  🌿 {isTamil ? 'தாவர மருத்துவர்' : 'Plant Doctor'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => speakText(m.id, m.text)}
                                  title={speakingMsgId === m.id ? (isTamil ? 'நிறுத்து' : 'Stop audio') : (isTamil ? 'குரல் மூலம் கேளுங்கள் (Listen)' : 'Listen with audio')}
                                  className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full transition-all ${
                                    speakingMsgId === m.id
                                      ? 'bg-green-100 text-green-800 font-bold animate-pulse ring-1 ring-green-400'
                                      : 'text-gray-400 hover:text-green-700 hover:bg-green-50'
                                  }`}
                                >
                                  {speakingMsgId === m.id ? <VolumeX className="w-3 h-3 text-green-700" /> : <Volume2 className="w-3 h-3" />}
                                  <span>{speakingMsgId === m.id ? (isTamil ? 'ஒலிக்கிறது…' : 'Speaking…') : (isTamil ? 'கேளுங்கள்' : 'Listen')}</span>
                                </button>
                              </div>
                              <p className="leading-relaxed">{m.text}</p>
                            </div>
                            {m.recommendations && m.recommendations.length > 0 && (
                              <div className="space-y-2">
                                {m.recommendations.slice(0, 1).map((rec, i) => <RecommendationCard key={i} rec={rec} />)}
                              </div>
                            )}
                          </div>
                        )}
                        {m.kind === 'image' && (
                          <div className="space-y-1">
                            <img src={m.imagePreviewUrl} alt="Uploaded plant" className="w-40 h-40 object-cover rounded-2xl rounded-br-sm border border-green-200" />
                            {m.note && <div className="bg-green-700 text-white text-xs rounded-2xl rounded-br-sm px-3 py-1.5">{m.note}</div>}
                          </div>
                        )}
                        {m.kind === 'diagnosis' && <DiagnosisCard diagnosis={m.diagnosis} onSpeak={(text) => speakText(m.id, text)} isSpeaking={speakingMsgId === m.id} />}
                        {m.kind === 'error' && (
                          <div className="bg-red-50 border border-red-100 text-red-600 text-xs rounded-2xl rounded-bl-sm px-3 py-2">{m.text}</div>
                        )}
                      </div>
                    </div>
                  ))}

                  {loading && (
                    <div className="flex justify-start">
                      <div className="bg-white border border-gray-100 rounded-2xl rounded-bl-sm px-3 py-2 shadow-sm flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 text-green-600 animate-spin" />
                        <span className="text-xs text-gray-500">{isTamil ? 'ஆராய்கிறது…' : 'Analysing…'}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Pending image preview */}
                {pendingPreview && (
                  <div className="px-3 pt-2 shrink-0">
                    <div className="relative inline-block">
                      <img src={pendingPreview} alt="Selected" className="w-14 h-14 object-cover rounded-lg border border-green-200" />
                      <button onClick={clearPendingImage} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-white border border-gray-200 flex items-center justify-center shadow-sm">
                        <X className="w-3 h-3 text-gray-500" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Input area */}
                <div className="flex items-center gap-1.5 p-2.5 border-t border-gray-100 bg-white shrink-0">
                  <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                    onChange={(e) => handleFileChosen(e.target.files?.[0] ?? null)} />
                  <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden"
                    onChange={(e) => handleFileChosen(e.target.files?.[0] ?? null)} />

                  <button title={isTamil ? 'இலை புகைப்படத்தை பதிவேற்று' : 'Upload leaf image'} onClick={() => fileInputRef.current?.click()} disabled={loading}
                    className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-green-700 hover:bg-green-50 disabled:opacity-40">
                    <ImagePlus className="w-4 h-4" />
                  </button>
                  <button title={isTamil ? 'கேமரா மூலம் படம் எடு' : 'Capture with camera'} onClick={() => cameraInputRef.current?.click()} disabled={loading}
                    className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-green-700 hover:bg-green-50 disabled:opacity-40">
                    <Camera className="w-4 h-4" />
                  </button>

                  {/* Microphone / Voice Input Button */}
                  <button
                    type="button"
                    title={isListening ? (isTamil ? 'பேசுவதை நிறுத்து' : 'Stop voice input') : (isTamil ? 'குரல் மூலம் பேசுங்கள் (Speak with Voice)' : 'Speak with voice')}
                    onClick={startVoiceInput}
                    disabled={loading}
                    className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center transition-all ${
                      isListening
                        ? 'bg-red-600 text-white animate-pulse shadow-md shadow-red-300 ring-2 ring-red-400 scale-105'
                        : 'text-green-700 hover:bg-green-50'
                    }`}
                  >
                    {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>

                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={loading}
                    placeholder={
                      isListening
                        ? (isTamil ? '🎤 இப்போது பேசுங்கள்...' : '🎤 Listening… Please speak now...')
                        : (pendingImage
                          ? (isTamil ? 'குறிப்பு சேர்க்கவும் (விருப்பத்தேர்வு)…' : 'Add a note (optional)…')
                          : (isTamil ? 'பேச மைக்-ஐ அழுத்தவும் அல்லது தட்டச்சு செய்யவும்…' : 'Tap mic to speak or type question…'))
                    }
                    className={`flex-1 min-w-0 text-xs border rounded-full px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-600/20 focus:border-green-600 disabled:opacity-60 transition-colors ${
                      isListening ? 'bg-red-50/70 border-red-300 text-red-900 placeholder:text-red-500' : 'bg-gray-50 border-gray-200'
                    }`}
                  />
                  <button
                    onClick={handleSend}
                    disabled={loading || (!input.trim() && !pendingImage)}
                    className="w-8 h-8 shrink-0 rounded-full bg-green-700 text-white flex items-center justify-center hover:bg-green-800 disabled:bg-green-200 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
