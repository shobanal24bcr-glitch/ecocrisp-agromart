import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Sparkles, X, Send, Paperclip, FolderUp, Loader2, History,
  CheckCircle2, XCircle, Undo2, AlertTriangle, Download, Plus,
  MessageSquare, Trash2, ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { adminAssistantService, AdminAssistantLogEntry } from '../../services';
import { useAuth } from '../../context/AuthContext';

// ─────────────────────────────────────────────────────────────────────────
// Floating natural-language admin assistant. Lives inside AdminApp.
// Talks to /api/admin/assistant/* which is gated behind requireAuth + requireAdmin.
// ─────────────────────────────────────────────────────────────────────────

type MsgKind = 'text' | 'confirm' | 'upload-result' | 'error';

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  kind: MsgKind;
  text?: string;
  pendingAction?: { name: string; args: Record<string, unknown> };
  resolved?: 'confirmed' | 'cancelled';
  download?: { path: string; label: string };
  uploadResult?: {
    created: { name: string; slug: string }[];
    skipped: { name: string; reason: string }[];
    fileErrors: { file: string; error: string }[];
  };
}

interface AdminChatSession {
  id: string;
  title: string;
  createdAt: string;
  messages: AssistantMessage[];
}

const STORAGE_KEY_CURRENT = 'ecocrisp_admin_ai_current';
const STORAGE_KEY_SESSIONS = 'ecocrisp_admin_ai_sessions';
const STORAGE_KEY_SESSION_ID = 'ecocrisp_admin_ai_session_id';

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

const ACTION_LABELS: Record<string, string> = {
  delete_product: 'Delete product',
  delete_expired_offers: 'Delete expired offers',
  bulk_update_prices: 'Bulk price update',
  delete_category: 'Delete category',
  cancel_order: 'Cancel order',
  refund_order: 'Refund order (record only)',
};

export function AdminAIAssistant() {
  const queryClient = useQueryClient();
  const { lang } = useAuth();
  const isTamil = false; // Admin AI Assistant is strictly English only

  const [open, setOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyTab, setHistoryTab] = useState<'chats' | 'actions'>('chats');
  const [actionLogs, setActionLogs] = useState<AdminAssistantLogEntry[]>([]);

  const [sessions, setSessions] = useState<AdminChatSession[]>(() => {
    try {
      const local = localStorage.getItem(STORAGE_KEY_SESSIONS);
      if (local) return JSON.parse(local);
      const session = sessionStorage.getItem(STORAGE_KEY_SESSIONS);
      if (session) {
        localStorage.setItem(STORAGE_KEY_SESSIONS, session);
        return JSON.parse(session);
      }
    } catch {
      return [];
    }
    return [];
  });

  const [currentSessionId, setCurrentSessionId] = useState<string>(() => {
    try {
      const savedId = localStorage.getItem(STORAGE_KEY_SESSION_ID);
      return savedId || uid();
    } catch {
      return uid();
    }
  });

  const [messages, setMessages] = useState<AssistantMessage[]>(() => {
    try {
      const local = localStorage.getItem(STORAGE_KEY_CURRENT);
      if (local) return JSON.parse(local);
      const session = sessionStorage.getItem(STORAGE_KEY_CURRENT);
      if (session) {
        localStorage.setItem(STORAGE_KEY_CURRENT, session);
        return JSON.parse(session);
      }
    } catch {
      return [];
    }
    return [];
  });

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const defaultGreeting = isTamil
    ? "வணக்கம்! நான் உங்கள் AI நிர்வாக உதவியாளர் 🤖 \"இந்த தயாரிப்புகளைச் சேர்\", \"தீபாவளி சலுகையை உருவாக்கு\", \"வேப்ப எண்ணெய் இருப்பை 200 ஆக மாற்று\", \"ஜூலை விற்பனை அறிக்கை காட்டு\" என்று கட்டளையிடுங்கள் அல்லது கோப்புகளைப் பதிவேற்றுங்கள்."
    : "Hi! I'm your AI Admin Assistant 🤖 Tell me what to do — \"add these products\", \"create a Diwali offer\", \"update stock for Neem Oil to 200\", \"show July sales report\" — or upload files/a folder and I'll configure things for you.";

  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([{
        id: uid(),
        role: 'assistant',
        kind: 'text',
        text: defaultGreeting,
      }]);
    }
  }, [open, defaultGreeting]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save current messages & session id to localStorage
  useEffect(() => {
    if (messages.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY_CURRENT, JSON.stringify(messages));
        localStorage.setItem(STORAGE_KEY_SESSION_ID, currentSessionId);
      } catch {}
    }
  }, [messages, currentSessionId]);

  // Sync current conversation into sessions history in localStorage
  useEffect(() => {
    if (messages.length > 1) {
      const firstUserMsg = messages.find((m) => m.role === 'user');
      const title = firstUserMsg?.text ? firstUserMsg.text.slice(0, 45) : 'Admin Task';

      setSessions((prev) => {
        const existingIdx = prev.findIndex((s) => s.id === currentSessionId);
        const updatedSession: AdminChatSession = {
          id: currentSessionId,
          title,
          createdAt: existingIdx >= 0 ? prev[existingIdx].createdAt : new Date().toISOString(),
          messages,
        };

        const next = existingIdx >= 0
          ? prev.map((s, idx) => (idx === existingIdx ? updatedSession : s))
          : [updatedSession, ...prev];

        try {
          localStorage.setItem(STORAGE_KEY_SESSIONS, JSON.stringify(next));
        } catch {}
        return next;
      });
    }
  }, [messages, currentSessionId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading, uploading]);

  const buildHistory = () =>
    messages
      .filter((m): m is AssistantMessage & { text: string } => m.kind === 'text' && !!m.text)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text! }));

  const startNewChat = () => {
    const newId = uid();
    setCurrentSessionId(newId);
    const initialGreeting: AssistantMessage[] = [{
      id: uid(),
      role: 'assistant',
      kind: 'text',
      text: defaultGreeting,
    }];
    setMessages(initialGreeting);
    try {
      localStorage.setItem(STORAGE_KEY_SESSION_ID, newId);
      localStorage.setItem(STORAGE_KEY_CURRENT, JSON.stringify(initialGreeting));
    } catch {}
    setShowHistory(false);
  };

  const loadSession = (s: AdminChatSession) => {
    setCurrentSessionId(s.id);
    setMessages(s.messages);
    try {
      localStorage.setItem(STORAGE_KEY_SESSION_ID, s.id);
      localStorage.setItem(STORAGE_KEY_CURRENT, JSON.stringify(s.messages));
    } catch {}
    setShowHistory(false);
  };

  const deleteSession = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      try {
        localStorage.setItem(STORAGE_KEY_SESSIONS, JSON.stringify(next));
      } catch {}
      return next;
    });
    if (currentSessionId === id) {
      startNewChat();
    }
  };

  const handleSend = async () => {
    if (loading || uploading) return;
    const text = input.trim();
    if (!text) return;

    setMessages((prev) => [...prev, { id: uid(), role: 'user', kind: 'text', text }]);
    const hist = buildHistory();
    setInput('');
    setLoading(true);
    try {
      const result = await adminAssistantService.sendMessage(text, hist);
      if (result.pendingAction) {
        setMessages((prev) => [...prev, {
          id: uid(), role: 'assistant', kind: 'confirm', text: result.reply, pendingAction: result.pendingAction,
        }]);
      } else {
        setMessages((prev) => [...prev, {
          id: uid(), role: 'assistant', kind: 'text', text: result.reply,
          download: result.downloadPath ? { path: result.downloadPath, label: result.downloadLabel ?? 'Download' } : undefined,
        }]);
        // Refresh admin screens immediately if any action took effect
        queryClient.invalidateQueries();
      }
    } catch (err: any) {
      setMessages((prev) => [...prev, { id: uid(), role: 'assistant', kind: 'error', text: err.message || (isTamil ? 'ஏதோ தவறு நடந்துவிட்டது. மீண்டும் முயற்சிக்கவும்.' : 'Something went wrong. Please try again.') }]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (msgId: string, decision: 'confirmed' | 'cancelled') => {
    const msg = messages.find((m) => m.id === msgId);
    if (!msg?.pendingAction) return;

    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, resolved: decision } : m)));

    if (decision === 'cancelled') {
      setMessages((prev) => [...prev, { id: uid(), role: 'assistant', kind: 'text', text: isTamil ? 'சரி, ரத்து செய்யப்பட்டது — எந்த மாற்றமும் செய்யப்படவில்லை.' : 'Okay, cancelled — no changes made.' }]);
      return;
    }

    setLoading(true);
    try {
      const result = await adminAssistantService.confirmAction(msg.pendingAction.name, msg.pendingAction.args);
      setMessages((prev) => [...prev, { id: uid(), role: 'assistant', kind: 'text', text: result.reply }]);
      queryClient.invalidateQueries();
    } catch (err: any) {
      setMessages((prev) => [...prev, { id: uid(), role: 'assistant', kind: 'error', text: err.message || (isTamil ? 'அந்த செயலை முடிக்க முடியவில்லை.' : 'Could not complete that action.') }]);
    } finally {
      setLoading(false);
    }
  };

  const handleFilesChosen = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setMessages((prev) => [...prev, { id: uid(), role: 'user', kind: 'text', text: `📎 Uploaded ${files.length} file(s): ${files.map((f) => f.name).slice(0, 5).join(', ')}${files.length > 5 ? '…' : ''}` }]);
    setUploading(true);
    try {
      const result = await adminAssistantService.uploadFiles(files);
      setMessages((prev) => [...prev, {
        id: uid(), role: 'assistant', kind: 'upload-result',
        uploadResult: { created: result.created, skipped: result.skipped, fileErrors: result.fileErrors },
      }]);
      if (result.created.length > 0) {
        toast.success(`Created ${result.created.length} product(s)`);
        queryClient.invalidateQueries();
      }
    } catch (err: any) {
      setMessages((prev) => [...prev, { id: uid(), role: 'assistant', kind: 'error', text: err.message || 'Could not process those files.' }]);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
    }
  };

  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownload = async (msgId: string, path: string, label: string) => {
    setDownloadingId(msgId);
    try {
      await adminAssistantService.downloadFile(path, label);
    } catch (err: any) {
      toast.error(err.message || 'Could not download the file.');
    } finally {
      setDownloadingId(null);
    }
  };

  const openHistory = async () => {
    setShowHistory(true);
    try {
      const logs = await adminAssistantService.getHistory();
      setActionLogs(logs);
    } catch {
      // Chat sessions history will still show
    }
  };

  const handleUndo = async (logId: string) => {
    try {
      await adminAssistantService.undo(logId);
      toast.success(isTamil ? 'செயல் ரத்து செய்யப்பட்டது (Undone).' : 'Undone.');
      setActionLogs((prev) => prev.map((h) => (h._id === logId ? { ...h, undone: true } : h)));
      queryClient.invalidateQueries();
    } catch (err: any) {
      toast.error(err.message || 'Could not undo that action.');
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
      {/* Folder upload inputs */}
      <input
        ref={fileInputRef} type="file" multiple className="hidden"
        onChange={(e) => handleFilesChosen(e.target.files)}
      />
      <input
        ref={(el) => {
          if (folderInputRef) (folderInputRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
          if (el) el.setAttribute('webkitdirectory', 'true');
        }}
        type="file" multiple className="hidden"
        onChange={(e) => handleFilesChosen(e.target.files)}
      />

      {/* Floating toggle button */}
      <motion.button
        aria-label="Open AI Admin Assistant"
        onClick={() => setOpen((o) => !o)}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        className="fixed bottom-5 right-5 z-[70] w-14 h-14 rounded-full shadow-xl flex items-center justify-center text-white cursor-pointer"
        style={{ background: 'linear-gradient(135deg, #0d2b12, #166534)' }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.span key="close" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.15 }}>
              <X className="w-6 h-6" />
            </motion.span>
          ) : (
            <motion.span key="bot" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.15 }}>
              <Sparkles className="w-6 h-6" />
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
            className="fixed z-[70] bottom-24 right-5 w-[92vw] max-w-md h-[75vh] max-h-[650px] bg-white rounded-2xl shadow-2xl border border-gray-100 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center gap-2 px-3.5 py-3 text-white shrink-0" style={{ background: 'linear-gradient(135deg, #0d2b12, #166534)' }}>
              <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold leading-tight">{isTamil ? 'AI நிர்வாக உதவியாளர்' : 'AI Admin Assistant'}</p>
                <p className="text-[11px] text-green-100 leading-tight truncate">
                  {isTamil ? 'நேரடி ஸ்டோர் மேலாண்மை' : 'Natural-language store management'}
                </p>
              </div>

              {/* History button */}
              <button
                onClick={openHistory}
                title={isTamil ? 'வரலாறு' : 'History & Logs'}
                className="p-1.5 rounded-lg text-green-100 hover:text-white hover:bg-white/10 transition-colors"
              >
                <History className="w-4 h-4" />
              </button>

              {/* New Chat button */}
              <button
                onClick={startNewChat}
                title={isTamil ? 'புதிய உரையாடல்' : 'New Chat'}
                className="p-1.5 rounded-lg text-green-100 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>

              <button onClick={() => setOpen(false)} className="p-1.5 text-green-100 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {showHistory ? (
              <div className="flex-1 overflow-y-auto flex flex-col bg-gray-50">
                {/* Tabs for Conversations and Action Logs */}
                <div className="flex items-center justify-between p-2.5 bg-white border-b border-gray-100">
                  <div className="flex gap-1">
                    <button
                      onClick={() => setHistoryTab('chats')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        historyTab === 'chats' ? 'bg-green-700 text-white' : 'text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      {isTamil ? 'உரையாடல்கள்' : 'Conversations'} ({sessions.length})
                    </button>
                    <button
                      onClick={() => setHistoryTab('actions')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        historyTab === 'actions' ? 'bg-green-700 text-white' : 'text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      {isTamil ? 'செயல் பதிவுகள்' : 'Action Logs'} ({actionLogs.length})
                    </button>
                  </div>
                  <button onClick={() => setShowHistory(false)} className="text-xs text-green-800 font-semibold hover:underline">
                    ← {isTamil ? 'திரும்பு' : 'Chat'}
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {historyTab === 'chats' && (
                    <>
                      <div className="flex items-center justify-between pb-1">
                        <span className="text-[11px] font-bold text-gray-500">{isTamil ? 'சேமிக்கப்பட்ட அரட்டைகள்' : 'Past Chat Sessions'}</span>
                        <button
                          onClick={startNewChat}
                          className="flex items-center gap-1 text-[11px] font-semibold text-green-800 bg-green-50 hover:bg-green-100 px-2 py-1 rounded-lg"
                        >
                          <Plus className="w-3 h-3" /> {isTamil ? 'புதிய அரட்டை' : 'New Chat'}
                        </button>
                      </div>

                      {sessions.length === 0 && (
                        <p className="text-xs text-gray-400 text-center py-8">{isTamil ? 'முந்தைய உரையாடல்கள் இல்லை.' : 'No saved conversations yet.'}</p>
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
                            <MessageSquare className="w-3.5 h-3.5 text-green-700 shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-gray-800 truncate">{s.title}</p>
                              <p className="text-[10px] text-gray-400 mt-0.5">
                                {new Date(s.createdAt).toLocaleDateString(isTamil ? 'ta-IN' : 'en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · {s.messages.length} messages
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={(e) => deleteSession(e, s.id)}
                            title="Delete"
                            className="text-gray-300 hover:text-red-500 p-1"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </>
                  )}

                  {historyTab === 'actions' && (
                    <>
                      {actionLogs.length === 0 && <p className="text-xs text-gray-400 text-center py-8">{isTamil ? 'செயல்கள் ஏதும் இல்லை.' : 'No recorded actions yet.'}</p>}
                      {actionLogs.map((h) => (
                        <div key={h._id} className="bg-white border border-gray-100 rounded-xl px-3 py-2.5 text-xs shadow-sm">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-gray-700 flex-1">{h.summary}</p>
                            {!h.undone && ['delete_product', 'update_product', 'create_product', 'update_stock', 'delete_offer', 'bulk_update_prices', 'update_category', 'delete_category', 'update_order_status', 'cancel_order', 'refund_order', 'update_contact_info'].includes(h.actionType) && (
                              <button onClick={() => handleUndo(h._id)} className="shrink-0 flex items-center gap-1 text-amber-600 hover:text-amber-700 font-semibold">
                                <Undo2 className="w-3 h-3" /> {isTamil ? 'ரத்துசெய்' : 'Undo'}
                              </button>
                            )}
                            {h.undone && <span className="shrink-0 text-gray-400 italic">{isTamil ? 'ரத்துசெய்யப்பட்டது' : 'Undone'}</span>}
                          </div>
                          <p className="text-gray-400 mt-1">{new Date(h.createdAt).toLocaleString(isTamil ? 'ta-IN' : 'en-IN')}</p>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Messages */}
                <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-gray-50">
                  {messages.map((m) => (
                    <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className="max-w-[88%]">
                        {m.kind === 'text' && m.role === 'user' && (
                          <div className="bg-green-800 text-white text-xs rounded-2xl rounded-br-sm px-3 py-2">{m.text}</div>
                        )}
                        {m.kind === 'text' && m.role === 'assistant' && (
                          <div className="space-y-1.5">
                            <div className="bg-white border border-gray-100 text-gray-700 text-xs rounded-2xl rounded-bl-sm px-3 py-2 shadow-sm whitespace-pre-wrap">{m.text}</div>
                            {m.download && (
                              <button
                                onClick={() => handleDownload(m.id, m.download!.path, m.download!.label)}
                                disabled={downloadingId === m.id}
                                className="flex items-center gap-1.5 bg-green-800 text-white rounded-full px-3 py-1.5 text-[11px] font-semibold hover:bg-green-900 disabled:opacity-60 cursor-pointer shadow-sm"
                              >
                                {downloadingId === m.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                                {m.download.label}
                              </button>
                            )}
                          </div>
                        )}
                        {m.kind === 'error' && (
                          <div className="bg-red-50 border border-red-100 text-red-600 text-xs rounded-2xl rounded-bl-sm px-3 py-2">{m.text}</div>
                        )}
                        {m.kind === 'confirm' && (
                          <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-2xl rounded-bl-sm px-3 py-2.5 space-y-2">
                            <div className="flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{m.text}</span>
                            </div>
                            {m.pendingAction && !m.resolved && (
                              <div className="flex items-center gap-2 pt-1">
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-500">{ACTION_LABELS[m.pendingAction.name] ?? m.pendingAction.name}</span>
                                <div className="flex-1" />
                                <button onClick={() => handleConfirm(m.id, 'confirmed')} className="flex items-center gap-1 bg-red-600 text-white rounded-full px-2.5 py-1 text-[11px] font-semibold hover:bg-red-700">
                                  <CheckCircle2 className="w-3 h-3" /> {isTamil ? 'உறுதி செய்' : 'Confirm'}
                                </button>
                                <button onClick={() => handleConfirm(m.id, 'cancelled')} className="flex items-center gap-1 bg-white border border-gray-200 text-gray-600 rounded-full px-2.5 py-1 text-[11px] font-semibold hover:bg-gray-50">
                                  <XCircle className="w-3 h-3" /> {isTamil ? 'ரத்து' : 'Cancel'}
                                </button>
                              </div>
                            )}
                            {m.resolved === 'confirmed' && <p className="text-[11px] italic text-amber-600">{isTamil ? 'உறுதி செய்யப்பட்டது ✓' : 'Confirmed ✓'}</p>}
                            {m.resolved === 'cancelled' && <p className="text-[11px] italic text-gray-400">{isTamil ? 'ரத்து செய்யப்பட்டது' : 'Cancelled'}</p>}
                          </div>
                        )}
                        {m.kind === 'upload-result' && m.uploadResult && (
                          <div className="bg-white border border-gray-100 rounded-2xl rounded-bl-sm px-3 py-2.5 shadow-sm space-y-1.5 text-xs">
                            {m.uploadResult.created.length > 0 && (
                              <p className="text-green-700 font-semibold">✔ Created {m.uploadResult.created.length}: {m.uploadResult.created.map((c) => c.name).join(', ')}</p>
                            )}
                            {m.uploadResult.skipped.length > 0 && (
                              <p className="text-gray-500">⏭ Skipped {m.uploadResult.skipped.length} duplicate(s): {m.uploadResult.skipped.map((s) => s.name).join(', ')}</p>
                            )}
                            {m.uploadResult.fileErrors.length > 0 && (
                              <p className="text-red-500">⚠ {m.uploadResult.fileErrors.length} file(s) had issues: {m.uploadResult.fileErrors.map((f) => f.file).join(', ')}</p>
                            )}
                            {m.uploadResult.created.length === 0 && m.uploadResult.skipped.length === 0 && m.uploadResult.fileErrors.length === 0 && (
                              <p className="text-gray-400">No products found in those files.</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {(loading || uploading) && (
                    <div className="flex justify-start">
                      <div className="bg-white border border-gray-100 rounded-2xl rounded-bl-sm px-3 py-2 shadow-sm flex items-center gap-1.5">
                        <span className="flex gap-0.5">
                          <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: 0 }} className="w-1.5 h-1.5 rounded-full bg-green-600" />
                          <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: 0.2 }} className="w-1.5 h-1.5 rounded-full bg-green-600" />
                          <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: 0.4 }} className="w-1.5 h-1.5 rounded-full bg-green-600" />
                        </span>
                        <span className="text-xs text-gray-500">{uploading ? (isTamil ? 'கோப்புகள் படிக்கப்படுகின்றன…' : 'Reading files…') : (isTamil ? 'சிந்திக்கிறது…' : 'Thinking…')}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Input area */}
                <div className="flex items-center gap-1.5 p-2.5 border-t border-gray-100 bg-white shrink-0">
                  <button title={isTamil ? 'கோப்புகளைப் பதிவேற்று' : 'Upload files'} onClick={() => fileInputRef.current?.click()} disabled={loading || uploading}
                    className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-green-700 hover:bg-green-50 disabled:opacity-40">
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button title={isTamil ? 'கோப்புறையைப் பதிவேற்று' : 'Upload a folder'} onClick={() => folderInputRef.current?.click()} disabled={loading || uploading}
                    className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-green-700 hover:bg-green-50 disabled:opacity-40">
                    <FolderUp className="w-4 h-4" />
                  </button>

                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={loading || uploading}
                    placeholder={isTamil ? "கட்டளையை தட்டச்சு செய்க… (எ.கா. 'வேப்ப எண்ணெய் இருப்பை 200 ஆக மாற்று')" : "Type a command… e.g. 'update stock for Neem Oil to 200'"}
                    className="flex-1 min-w-0 text-xs bg-gray-50 border border-gray-200 rounded-full px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-700/20 focus:border-green-700 disabled:opacity-60"
                  />
                  <button
                    onClick={handleSend}
                    disabled={loading || uploading || !input.trim()}
                    className="w-8 h-8 shrink-0 rounded-full bg-green-800 text-white flex items-center justify-center hover:bg-green-900 disabled:bg-green-200 disabled:cursor-not-allowed"
                  >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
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
