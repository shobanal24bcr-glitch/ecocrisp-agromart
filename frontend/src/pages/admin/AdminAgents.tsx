import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Truck, Search, Plus, Trash2, KeyRound, ShieldCheck, Clock,
  Eye, EyeOff, Sparkles, Phone, Mail, CheckCircle2, AlertCircle,
  RefreshCw, X, ArrowRight, PackageCheck, ShoppingBag, Calendar,
  MapPin, HelpCircle, ExternalLink, ChevronRight
} from 'lucide-react';
import toast from 'react-hot-toast';
import { deliveryService, DeliveryAgentAdmin, DeliveryOrder } from '../../services';
import { formatDate, formatPrice } from '../../utils';
import { useAuth } from '../../context/AuthContext';
import { useAdminSocket } from '../../hooks/useAdminSocket';

export default function AdminAgents() {
  const queryClient = useQueryClient();
  const { lang } = useAuth();
  const isTa = lang === 'ta';

  // Live Socket.io synchronization for real-time order & delivery updates
  useAdminSocket(true);

  const [search, setSearch] = useState('');
  const [filterOtp, setFilterOtp] = useState<'all' | 'verified' | 'pending'>('all');
  
  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<DeliveryAgentAdmin | null>(null);

  // Pending Task & Activation Modal State
  const [activationAgent, setActivationAgent] = useState<DeliveryAgentAdmin | null>(null);
  const [isActivationModalOpen, setIsActivationModalOpen] = useState(false);
  const [activationOtp, setActivationOtp] = useState('');
  const [activeDevOtp, setActiveDevOtp] = useState<string | null>(null);
  const [isFetchingStatus, setIsFetchingStatus] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isCompletingActivation, setIsCompletingActivation] = useState(false);

  // Orders inspection drawer/modal
  const [viewingOrdersAgent, setViewingOrdersAgent] = useState<DeliveryAgentAdmin | null>(null);
  const [orderTab, setOrderTab] = useState<'all' | 'active' | 'delivered'>('all');

  // Add form fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('agent123');
  const [showPassword, setShowPassword] = useState(false);
  const [sendOtpNow, setSendOtpNow] = useState(true);

  // Reset password form fields
  const [newPassword, setNewPassword] = useState('agent123');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [requireOtpAgain, setRequireOtpAgain] = useState(true);

  // Newly created agent banner for quick testing
  const [createdAgentNotice, setCreatedAgentNotice] = useState<{
    name: string;
    phone: string;
    password: string;
    devOtp?: string;
  } | null>(null);

  // Fetch agents query
  const { data: agents = [], isLoading, refetch } = useQuery({
    queryKey: ['admin-delivery-agents'],
    queryFn: () => deliveryService.adminGetAgents(),
  });

  // Fetch specific agent orders when modal is open
  const agentIdForOrders = viewingOrdersAgent ? String(viewingOrdersAgent._id || viewingOrdersAgent.id || '') : '';
  const { data: agentOrdersRes, isLoading: agentOrdersLoading } = useQuery({
    queryKey: ['admin-agent-orders', agentIdForOrders],
    queryFn: () => deliveryService.adminGetAgentOrders(agentIdForOrders),
    enabled: !!agentIdForOrders,
  });

  const agentOrders: DeliveryOrder[] = agentOrdersRes?.data || [];

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: { name: string; phone: string; email?: string; password: string; sendOtpNow: boolean }) =>
      deliveryService.adminCreateAgent(data),
    onSuccess: (res) => {
      toast.success(res.message || 'Delivery agent created successfully!');
      queryClient.invalidateQueries({ queryKey: ['admin-delivery-agents'] });
      setCreatedAgentNotice({
        name,
        phone,
        password,
        devOtp: res.data?.devOtp,
      });
      setIsAddOpen(false);
      setName('');
      setPhone('');
      setEmail('');
      setPassword('agent123');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to create delivery agent.');
    },
  });

  // Reset password mutation
  const resetPasswordMutation = useMutation({
    mutationFn: ({ agentId, pass, requireOtp }: { agentId: string; pass: string; requireOtp: boolean }) =>
      deliveryService.adminResetPassword(agentId, pass, requireOtp),
    onSuccess: (res) => {
      toast.success(res.message || 'Password reset successfully!');
      queryClient.invalidateQueries({ queryKey: ['admin-delivery-agents'] });
      setIsResetOpen(false);
      setSelectedAgent(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to reset password.');
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (agentId: string) => deliveryService.adminDeleteAgent(agentId),
    onSuccess: () => {
      toast.success('Delivery agent removed successfully.');
      queryClient.invalidateQueries({ queryKey: ['admin-delivery-agents'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to remove delivery agent.');
    },
  });

  const generateRandomPassword = (setter: (val: string) => void) => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#';
    let res = '';
    for (let i = 0; i < 8; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setter(res);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Please enter the agent name.');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      toast.error('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!password || password.length < 6) {
      toast.error('Password must be at least 6 characters long.');
      return;
    }

    createMutation.mutate({
      name: name.trim(),
      phone: cleanPhone,
      email: email.trim() || undefined,
      password,
      sendOtpNow,
    });
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgent) return;
    if (!newPassword || newPassword.length < 6) {
      toast.error('Password must be at least 6 characters long.');
      return;
    }
    resetPasswordMutation.mutate({
      agentId: String(selectedAgent._id || selectedAgent.id || ''),
      pass: newPassword,
      requireOtp: requireOtpAgain,
    });
  };

  const handleDelete = (agent: DeliveryAgentAdmin) => {
    if (window.confirm(`Are you sure you want to remove delivery agent "${agent.name}"?`)) {
      deleteMutation.mutate(String(agent._id || agent.id || ''));
    }
  };

  const handleOpenActivationModal = async (agent: DeliveryAgentAdmin) => {
    setActivationAgent(agent);
    setActivationOtp('');
    setActiveDevOtp(agent.devOtp || null);
    setIsActivationModalOpen(true);
    setIsFetchingStatus(true);
    try {
      const res = await deliveryService.adminGetActivationStatus(String(agent._id || agent.id || ''));
      if (res.data?.activeOtp) {
        setActiveDevOtp(res.data.activeOtp);
      }
    } catch (err) {
      console.error('Failed to get activation status:', err);
    } finally {
      setIsFetchingStatus(false);
    }
  };

  const handleResendActivationOtp = async () => {
    if (!activationAgent) return;
    setIsSendingOtp(true);
    try {
      const res = await deliveryService.adminSendActivationOtp(String(activationAgent._id || activationAgent.id || ''));
      toast.success(res.message || 'Verification OTP dispatched to Mobile SMS & Email!');
      if (res.data?.devOtp) {
        setActiveDevOtp(res.data.devOtp);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to dispatch OTP.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleCompleteActivation = async (directActivate: boolean = false) => {
    if (!activationAgent) return;
    if (!directActivate && (!activationOtp.trim() || activationOtp.trim().length < 6)) {
      toast.error(isTa ? 'தயவுசெய்து 6 இலக்க OTP குறியீட்டை உள்ளிடவும்.' : 'Please enter the 6-digit OTP code.');
      return;
    }
    setIsCompletingActivation(true);
    try {
      const res = await deliveryService.adminCompleteActivation(String(activationAgent._id || activationAgent.id || ''), {
        otp: activationOtp.trim(),
        directActivate,
      });
      toast.success(res.message || (isTa ? 'ஏஜென்ட் வெற்றிகரமாக செயல்படுத்தப்பட்டார்!' : 'Agent activated successfully!'));
      queryClient.invalidateQueries({ queryKey: ['admin-delivery-agents'] });
      setIsActivationModalOpen(false);
      setActivationAgent(null);
      setActivationOtp('');
    } catch (err: any) {
      toast.error(err.response?.data?.message || (isTa ? 'சரிபார்ப்பு தோல்வியடைந்தது.' : 'Verification failed. Please check the OTP.'));
    } finally {
      setIsCompletingActivation(false);
    }
  };

  // Filtered list
  const filteredAgents = agents.filter((ag) => {
    const matchesSearch =
      ag.name.toLowerCase().includes(search.toLowerCase()) ||
      ag.phone.includes(search) ||
      (ag.email && ag.email.toLowerCase().includes(search.toLowerCase()));

    if (!matchesSearch) return false;

    if (filterOtp === 'verified') return ag.hasCompletedFirstLoginOtp === true;
    if (filterOtp === 'pending') return ag.hasCompletedFirstLoginOtp === false;
    return true;
  });

  const totalDelivered = agents.reduce((sum, a) => sum + (a.deliveredOrdersCount || 0), 0);
  const totalActiveOrders = agents.reduce((sum, a) => sum + (a.activeOrdersCount || 0), 0);
  const verifiedCount = agents.filter((a) => a.hasCompletedFirstLoginOtp).length;
  const pendingCount = agents.filter((a) => !a.hasCompletedFirstLoginOtp).length;

  const filteredAgentOrders = agentOrders.filter((o) => {
    if (orderTab === 'active') return ['shipped', 'out_for_delivery', 'processing', 'return_approved'].includes(o.status);
    if (orderTab === 'delivered') return o.status === 'delivered';
    return true;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-green-700 to-emerald-500 text-white flex items-center justify-center shadow-lg shadow-green-700/20">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-gray-900 tracking-tight">
                  {isTa ? 'டெலிவரி ஏஜெண்டுகள் மேலாண்மை' : 'Delivery Agents Management'}
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-100 text-green-800 border border-green-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-600 animate-ping" />
                  Live Sync
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                {isTa
                  ? 'டெலிவரி கூட்டாளர்கள், தொலைபேசி சரிபார்ப்பு, ஆர்டர் விவரங்கள் & நேரலை கண்காணிப்பு'
                  : 'Manage delivery partners, mobile OTP verification, delivered orders details & live sync'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="p-2.5 rounded-xl border border-gray-200 hover:bg-gray-100 text-gray-600 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-green-700' : ''}`} />
          </button>
          <button
            onClick={() => setIsAddOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-green-700 to-emerald-600 text-white font-bold text-sm rounded-xl hover:from-green-800 hover:to-emerald-700 shadow-md shadow-green-700/20 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isTa ? 'புதிய ஏஜெண்டை சேர்க்கவும்' : 'Add New Agent'}</span>
          </button>
        </div>
      </div>

      {/* Creation Notice Banner (If agent was just created) */}
      {createdAgentNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-bold text-emerald-950">
                Agent <span className="underline">{createdAgentNotice.name}</span> (+91 {createdAgentNotice.phone}) created!
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                Initial Password: <code className="bg-emerald-100 px-1.5 py-0.5 rounded font-mono font-bold text-emerald-900">{createdAgentNotice.password}</code>
                {createdAgentNotice.devOtp && (
                  <span className="ml-2">
                    | Verification OTP: <code className="bg-green-600 text-white px-2 py-0.5 rounded font-mono font-black">{createdAgentNotice.devOtp}</code> (Dispatched to mobile)
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            onClick={() => setCreatedAgentNotice(null)}
            className="text-emerald-700 hover:text-emerald-900 text-xs font-semibold px-2 py-1 rounded-lg hover:bg-emerald-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-green-50 text-green-700 flex items-center justify-center font-black">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{isTa ? 'மொத்த ஏஜெண்டுகள்' : 'Total Agents'}</p>
            <p className="text-2xl font-black text-gray-900 mt-0.5">{agents.length}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-black">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{isTa ? 'சரிபார்க்கப்பட்டவர்கள்' : 'OTP Verified'}</p>
            <p className="text-2xl font-black text-emerald-700 mt-0.5">{verifiedCount}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-black">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{isTa ? 'செயலில் உள்ள ஆர்டர்கள்' : 'Active Deliveries'}</p>
            <p className="text-2xl font-black text-amber-600 mt-0.5">{totalActiveOrders}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-black">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{isTa ? 'முடிக்கப்பட்ட டெலிவரிகள்' : 'Deliveries Done'}</p>
            <p className="text-2xl font-black text-blue-700 mt-0.5">{totalDelivered}</p>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isTa ? 'பெயர் அல்லது எண்ணைத் தேடவும்...' : 'Search agent name, phone...'}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-gray-200 focus:border-green-600 focus:ring-2 focus:ring-green-100 outline-none text-sm bg-gray-50/50 focus:bg-white transition-all"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">{isTa ? 'நிலை:' : 'Status:'}</span>
          <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs font-semibold">
            <button
              onClick={() => setFilterOtp('all')}
              className={`px-3 py-1.5 rounded-lg transition-all ${filterOtp === 'all' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'}`}
            >
              All ({agents.length})
            </button>
            <button
              onClick={() => setFilterOtp('verified')}
              className={`px-3 py-1.5 rounded-lg transition-all ${filterOtp === 'verified' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-500 hover:text-gray-900'}`}
            >
              Active ({verifiedCount})
            </button>
          </div>
        </div>
      </div>

      {/* Agents Table */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-gray-400 text-sm">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-green-700 mb-2" />
            Loading delivery agents...
          </div>
        ) : filteredAgents.length === 0 ? (
          <div className="p-12 text-center">
            <Truck className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <h3 className="text-base font-bold text-gray-700">{isTa ? 'ஏஜெண்டுகள் எதுவும் கிடைக்கவில்லை' : 'No Delivery Agents Found'}</h3>
            <p className="text-xs text-gray-400 mt-1">
              {search ? 'Try adjusting your search criteria.' : 'Click "Add New Agent" above to register your first delivery agent.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50/75 border-b border-gray-100 text-gray-400 uppercase text-[11px] font-bold tracking-wider">
                <tr>
                  <th className="px-6 py-4">{isTa ? 'ஏஜெண்ட் விவரம்' : 'Agent Details'}</th>
                  <th className="px-6 py-4">{isTa ? 'மொபைல் எண்' : 'Phone Number'}</th>
                  <th className="px-6 py-4 text-center">{isTa ? 'நிலை' : 'Status'}</th>
                  <th className="px-6 py-4 text-center">{isTa ? 'செயலில் உள்ள ஆர்டர்கள்' : 'Active Orders'}</th>
                  <th className="px-6 py-4 text-center">{isTa ? 'முடிக்கப்பட்டவை (Delivered)' : 'Completed Deliveries'}</th>
                  <th className="px-6 py-4 text-right">{isTa ? 'செயல்கள்' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredAgents.map((ag) => (
                  <tr key={ag._id || ag.id} className="hover:bg-gray-50/80 transition-colors">
                    {/* Agent details */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-green-700 to-emerald-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-xs">
                          {ag.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900 leading-tight">{ag.name}</p>
                          <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                            <Mail className="w-3 h-3" /> {ag.email || 'No email registered'}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Phone */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 font-medium text-gray-800">
                        <Phone className="w-3.5 h-3.5 text-green-700" />
                        <span>+91 {ag.phone}</span>
                      </div>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        Added {ag.createdAt ? formatDate(ag.createdAt) : 'Recently'}
                      </p>
                    </td>

                    {/* Status */}
                    <td className="px-6 py-4 text-center">
                      {ag.hasCompletedFirstLoginOtp ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{isTa ? 'செயலில் உள்ளது' : 'Active'}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenActivationModal(ag)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 hover:border-amber-400 shadow-2xs hover:shadow-xs transition-all cursor-pointer group active:scale-95"
                          title={isTa ? 'நிலுவையில் உள்ள சரிபார்ப்பு பணியை முடிக்க கிளிக் செய்க' : 'Click to complete pending activation / OTP task'}
                        >
                          <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                          <span className="underline decoration-dotted underline-offset-2">{isTa ? 'செயல்படுத்தல் நிலுவை' : 'Pending Activation'}</span>
                        </button>
                      )}
                    </td>

                    {/* Active assigned orders */}
                    <td className="px-6 py-4 text-center">
                      <button
                        onClick={() => {
                          setViewingOrdersAgent(ag);
                          setOrderTab('active');
                        }}
                        className={`inline-flex items-center justify-center px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          ag.activeOrdersCount > 0
                            ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                        title="Click to view active orders"
                      >
                        {ag.activeOrdersCount || 0} active
                      </button>
                    </td>

                    {/* Delivered count */}
                    <td className="px-6 py-4 text-center">
                      <button
                        onClick={() => {
                          setViewingOrdersAgent(ag);
                          setOrderTab('delivered');
                        }}
                        className={`inline-flex items-center justify-center px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          ag.deliveredOrdersCount > 0
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-200'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                        title="Click to view delivered orders details"
                      >
                        {ag.deliveredOrdersCount || 0} delivered
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => {
                            setViewingOrdersAgent(ag);
                            setOrderTab('all');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-gray-200 hover:border-green-300 bg-white hover:bg-green-50 text-green-800 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                          title="View Deliveries / Order History"
                        >
                          <ShoppingBag className="w-3.5 h-3.5 text-green-700" />
                          <span>{isTa ? 'ஆர்டர் விவரம்' : 'View Orders'}</span>
                        </button>

                        <button
                          onClick={() => {
                            setSelectedAgent(ag);
                            setNewPassword('agent123');
                            setIsResetOpen(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                          title="Reset Password / Re-trigger OTP"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                          <span>{isTa ? 'கடவுச்சொல்' : 'Password'}</span>
                        </button>

                        <button
                          onClick={() => handleDelete(ag)}
                          className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove Agent"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── AGENT ORDERS DETAILS MODAL ────────────────────────────────────── */}
      {viewingOrdersAgent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-6 bg-gradient-to-r from-green-800 to-emerald-700 text-white flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center font-bold text-lg">
                  {viewingOrdersAgent.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="font-bold text-lg leading-tight">
                    {viewingOrdersAgent.name}'s Delivery History & Assigned Orders
                  </h3>
                  <p className="text-xs text-green-200 flex items-center gap-2 mt-0.5">
                    <span>Phone: +91 {viewingOrdersAgent.phone}</span>
                    <span>•</span>
                    <span>Delivered: {viewingOrdersAgent.deliveredOrdersCount || 0}</span>
                    <span>•</span>
                    <span>Active: {viewingOrdersAgent.activeOrdersCount || 0}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingOrdersAgent(null)}
                className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter Tabs */}
            <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <div className="inline-flex rounded-xl bg-white p-1 border border-gray-200 text-xs font-semibold">
                <button
                  onClick={() => setOrderTab('all')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    orderTab === 'all' ? 'bg-green-700 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  All Orders ({agentOrders.length})
                </button>
                <button
                  onClick={() => setOrderTab('delivered')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    orderTab === 'delivered' ? 'bg-emerald-700 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Delivered ({agentOrders.filter((o) => o.status === 'delivered').length})
                </button>
                <button
                  onClick={() => setOrderTab('active')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    orderTab === 'active' ? 'bg-amber-600 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Active ({agentOrders.filter((o) => ['shipped', 'out_for_delivery', 'processing', 'return_approved'].includes(o.status)).length})
                </button>
              </div>

              <span className="text-xs text-gray-500">
                Live from Database
              </span>
            </div>

            {/* Content List */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {agentOrdersLoading ? (
                <div className="p-12 text-center text-gray-400 text-sm">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-green-700 mb-2" />
                  Loading assigned orders...
                </div>
              ) : filteredAgentOrders.length === 0 ? (
                <div className="p-12 text-center text-gray-400">
                  <ShoppingBag className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                  <p className="font-semibold text-gray-700">No orders found in this view</p>
                  <p className="text-xs mt-1">This agent has not delivered or been assigned orders in this category yet.</p>
                </div>
              ) : (
                filteredAgentOrders.map((ord) => (
                  <div
                    key={ord._id}
                    className="p-4 rounded-2xl border border-gray-100 bg-white hover:border-gray-200 shadow-2xs transition-all space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-green-900 bg-green-50 px-2 py-0.5 rounded-lg border border-green-200">
                          {ord.orderNumber}
                        </span>
                        <span className="text-xs text-gray-400 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {ord.createdAt ? formatDate(ord.createdAt) : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full capitalize ${
                            ord.status === 'delivered'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : ord.status === 'out_for_delivery'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : ord.status === 'returned'
                              ? 'bg-purple-100 text-purple-800 border border-purple-200'
                              : 'bg-blue-100 text-blue-800 border border-blue-200'
                          }`}
                        >
                          {ord.status.replace('_', ' ')}
                        </span>
                        <span className="font-black text-sm text-gray-900">
                          ₹{ord.total}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-600">
                      <div>
                        <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Customer Details</p>
                        <p className="font-semibold text-gray-900 mt-0.5">{ord.deliveryName}</p>
                        <p className="text-gray-500 flex items-center gap-1">
                          <Phone className="w-3 h-3 text-green-700" /> {ord.deliveryPhone}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Delivery Address</p>
                        <p className="text-gray-700 flex items-start gap-1 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-gray-400 flex-shrink-0 mt-0.5" />
                          <span>
                            {ord.deliveryAddress}, {ord.deliveryDistrict} - {ord.deliveryPincode}
                          </span>
                        </p>
                      </div>
                    </div>

                    {ord.items && ord.items.length > 0 && (
                      <div className="pt-2 border-t border-gray-50 text-xs text-gray-600 flex items-center justify-between">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-gray-500">Items:</span>
                          {ord.items.map((it, idx) => (
                            <span key={idx} className="bg-gray-100 px-2 py-0.5 rounded text-gray-800 text-[11px]">
                              {it.productName} × {it.quantity}
                            </span>
                          ))}
                        </div>
                        {ord.deliveredAt && (
                          <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Delivered {formatDate(ord.deliveredAt)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-gray-100 bg-gray-50 flex items-center justify-between text-xs text-gray-500">
              <span>Showing {filteredAgentOrders.length} orders assigned to this agent</span>
              <button
                onClick={() => setViewingOrdersAgent(null)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── ADD AGENT MODAL ──────────────────────────────────────────────── */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 bg-gradient-to-r from-green-800 to-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                  <Truck className="w-5 h-5 text-green-200" />
                </div>
                <div>
                  <h3 className="font-bold text-lg leading-tight">
                    {isTa ? 'புதிய டெலிவரி ஏஜெண்டை உருவாக்கவும்' : 'Add New Delivery Agent'}
                  </h3>
                  <p className="text-xs text-green-200">
                    {isTa ? 'மொபைல் எண் & OTP சரிபார்ப்புடன்' : 'With mobile SMS OTP verification'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddOpen(false)}
                className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  {isTa ? 'ஏஜெண்ட் முழுப்பெயர் *' : 'Agent Full Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-green-600 focus:ring-2 focus:ring-green-100 text-sm outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  {isTa ? 'மொபைல் எண் (10 இலக்கங்கள்) *' : 'Mobile Phone Number *'}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-500">
                    +91
                  </span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="9842100000"
                    className="w-full pl-12 pr-4 py-2.5 rounded-xl border border-gray-200 focus:border-green-600 focus:ring-2 focus:ring-green-100 text-sm font-semibold tracking-wide outline-none"
                  />
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  {isTa
                    ? 'முதன்மை லாகின் OTP இந்த எண்ணுக்கு SMS மூலம் அனுப்பப்படும்.'
                    : 'A verification OTP will be sent to this number for first-time login.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  {isTa ? 'மின்னஞ்சல் முகவரி (Email ID)' : 'Agent Email Address'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. ramesh.delivery@ecocrisp.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 focus:border-green-600 focus:ring-2 focus:ring-green-100 text-sm outline-none"
                  />
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  {isTa
                    ? 'வாடிக்கையாளர் அல்லது அட்மின் மின்னஞ்சல் ஐடிகளை இங்கு பயன்படுத்தக் கூடாது.'
                    : 'Must be unique. Cannot be an existing Customer or Admin email.'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    {isTa ? 'கடவுச்சொல் (Password) *' : 'Agent Password *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => generateRandomPassword(setPassword)}
                    className="text-[11px] font-bold text-green-700 hover:text-green-800 flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" /> Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter or generate password"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-gray-200 focus:border-green-600 focus:ring-2 focus:ring-green-100 text-sm font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  Admin can view or change this password anytime for security.
                </p>
              </div>

              <div className="p-3 bg-green-50 rounded-xl border border-green-200/60 flex items-center gap-2.5">
                <input
                  type="checkbox"
                  id="sendOtpCheck"
                  checked={sendOtpNow}
                  onChange={(e) => setSendOtpNow(e.target.checked)}
                  className="w-4 h-4 text-green-700 rounded border-gray-300 focus:ring-green-500 cursor-pointer"
                />
                <label htmlFor="sendOtpCheck" className="text-xs font-semibold text-green-900 cursor-pointer">
                  {isTa
                    ? 'உடனடியாக மொபைல் எண்ணுக்கு SMS & OTP அனுப்பவும்'
                    : 'Dispatch verification OTP via SMS to agent mobile phone now'}
                </label>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-semibold hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="px-5 py-2.5 bg-gradient-to-r from-green-700 to-emerald-600 text-white font-bold text-sm rounded-xl hover:from-green-800 hover:to-emerald-700 shadow-md shadow-green-700/20 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                >
                  {createMutation.isPending ? 'Creating Agent...' : 'Create & Dispatch OTP'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── RESET PASSWORD MODAL ─────────────────────────────────────────── */}
      {isResetOpen && selectedAgent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 bg-gradient-to-r from-amber-600 to-amber-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-amber-200" />
                </div>
                <div>
                  <h3 className="font-bold text-lg leading-tight">
                    {isTa ? 'கடவுச்சொல்லை மாற்றவும்' : 'Reset Agent Password'}
                  </h3>
                  <p className="text-xs text-amber-100">
                    {selectedAgent.name} (+91 {selectedAgent.phone})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsResetOpen(false)}
                className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetSubmit} className="p-6 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    {isTa ? 'புதிய கடவுச்சொல் *' : 'New Password *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => generateRandomPassword(setNewPassword)}
                    className="text-[11px] font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" /> Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-gray-200 focus:border-amber-600 focus:ring-2 focus:ring-amber-100 text-sm font-mono outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword(!showResetPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
                  >
                    {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200/60 flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="requireOtpAgainCheck"
                  checked={requireOtpAgain}
                  onChange={(e) => setRequireOtpAgain(e.target.checked)}
                  className="w-4 h-4 text-amber-700 rounded border-gray-300 focus:ring-amber-500 cursor-pointer mt-0.5"
                />
                <label htmlFor="requireOtpAgainCheck" className="text-xs font-semibold text-amber-950 cursor-pointer">
                  {isTa
                    ? 'அடுத்த லாகினின் போது மொபைல் OTP சரிபார்ப்பைக் கட்டாயமாக்கு'
                    : 'Require Mobile OTP verification on their next login (re-verify identity)'}
                </label>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsResetOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-semibold hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetPasswordMutation.isPending}
                  className="px-5 py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 text-white font-bold text-sm rounded-xl hover:from-amber-700 hover:to-amber-800 shadow-md shadow-amber-600/20 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                >
                  {resetPasswordMutation.isPending ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ─── PENDING TASK: ACTIVATION & VERIFICATION MODAL ────────────────── */}
      {isActivationModalOpen && activationAgent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-6 bg-gradient-to-r from-amber-600 via-amber-700 to-orange-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center flex-shrink-0 shadow-inner">
                  <Clock className="w-5 h-5 text-amber-100 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-lg leading-tight">
                      {isTa ? 'நிலுவையில் உள்ள பணி: செயல்படுத்தல்' : 'Pending Task: Agent Activation'}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white uppercase tracking-wider">
                      OTP Pending
                    </span>
                  </div>
                  <p className="text-xs text-amber-100 mt-0.5">
                    {activationAgent.name} • +91 {activationAgent.phone}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsActivationModalOpen(false);
                  setActivationAgent(null);
                }}
                className="text-white/80 hover:text-white p-1.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Agent Overview Card */}
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 font-bold flex items-center justify-center flex-shrink-0">
                    {activationAgent.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm text-gray-900 leading-snug">{activationAgent.name}</p>
                    <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-gray-600 mt-1">
                      <span className="inline-flex items-center gap-1 font-medium text-gray-800">
                        <Phone className="w-3 h-3 text-green-700" /> +91 {activationAgent.phone}
                      </span>
                      {activationAgent.email && (
                        <span className="inline-flex items-center gap-1 text-gray-600">
                          <Mail className="w-3 h-3 text-blue-600" /> {activationAgent.email}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-amber-200/60 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-950 leading-relaxed">
                    {isTa
                      ? 'இந்த டெலிவரி ஏஜென்ட் தனது மொபைல் அல்லது மின்னஞ்சல் OTP சரிபார்ப்பை இன்னும் முடிக்கவில்லை. சரிபார்ப்பு முடிந்த பின்னரே ஆர்டர்களை டெலிவரி செய்ய முடியும்.'
                      : 'Pending Task: First-time mobile SMS & email OTP verification. Once verified, this partner will be active and ready to accept deliveries.'}
                  </p>
                </div>
              </div>

              {/* Dev / Active OTP Quick Helper (if active OTP exists) */}
              {activeDevOtp && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-emerald-700" />
                    <div>
                      <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">
                        {isTa ? 'செயலில் உள்ள சரிபார்ப்பு OTP குறியீடு' : 'Active Verification OTP Code'}
                      </p>
                      <p className="text-base font-black font-mono text-emerald-900 tracking-widest">
                        {activeDevOtp}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivationOtp(activeDevOtp)}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    {isTa ? 'நிரப்பு' : 'Auto Fill'}
                  </button>
                </div>
              )}

              {/* Option 1: Complete with OTP Code */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    {isTa ? '6 இலக்க OTP குறியீட்டை உள்ளிடவும்' : 'Enter 6-Digit OTP Code'}
                  </label>
                  <button
                    type="button"
                    disabled={isSendingOtp}
                    onClick={handleResendActivationOtp}
                    className="text-xs font-bold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${isSendingOtp ? 'animate-spin' : ''}`} />
                    {isSendingOtp
                      ? (isTa ? 'அனுப்பப்படுகிறது...' : 'Sending...')
                      : (isTa ? 'OTP மீண்டும் அனுப்பு (SMS & Email)' : 'Resend OTP (SMS & Email)')}
                  </button>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    maxLength={6}
                    value={activationOtp}
                    onChange={(e) => setActivationOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="• • • • • •"
                    className="w-full text-center text-2xl font-mono font-bold tracking-[0.4em] py-3 px-4 rounded-xl border border-gray-200 focus:border-amber-600 focus:ring-2 focus:ring-amber-100 outline-none transition-all placeholder:text-gray-300"
                    autoFocus
                  />
                </div>

                <button
                  type="button"
                  disabled={isCompletingActivation || activationOtp.length < 6}
                  onClick={() => handleCompleteActivation(false)}
                  className="w-full py-3 px-4 bg-gradient-to-r from-green-700 to-emerald-600 text-white font-bold text-sm rounded-xl hover:from-green-800 hover:to-emerald-700 shadow-md shadow-green-700/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isCompletingActivation
                    ? (isTa ? 'செயல்படுத்தப்படுகிறது...' : 'Verifying & Activating...')
                    : (isTa ? 'OTP சரிபார்த்து செயல்படுத்தவும்' : 'Verify OTP & Complete Task')}
                </button>
              </div>

              {/* Divider */}
              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-gray-200"></div>
                <span className="flex-shrink mx-3 text-[11px] font-bold text-gray-400 uppercase tracking-widest">
                  {isTa ? 'அல்லது நேரடி அனுமதி' : 'OR DIRECT APPROVAL'}
                </span>
                <div className="flex-grow border-t border-gray-200"></div>
              </div>

              {/* Option 2: Direct Admin Verification */}
              <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-200/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-green-100 text-green-800 flex items-center justify-center flex-shrink-0">
                    <ShieldCheck className="w-4 h-4 text-green-700" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-900">
                      {isTa ? 'ஆட்மின் நேரடி செயல்படுத்தல்' : 'Instant Admin Verification'}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {isTa ? 'OTP தேவையின்றி உடனடியாக செயலில் வைக்கவும்' : 'Bypass OTP check and mark active directly'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isCompletingActivation}
                  onClick={() => handleCompleteActivation(true)}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-green-50 text-green-800 border border-green-300 hover:border-green-400 text-xs font-bold shadow-2xs transition-all cursor-pointer whitespace-nowrap active:scale-95"
                >
                  {isTa ? 'நேரடியாக செயல்படுத்து' : 'Direct Activate'}
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsActivationModalOpen(false);
                  setActivationAgent(null);
                }}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 text-xs font-semibold hover:bg-gray-100 transition-colors cursor-pointer"
              >
                {isTa ? 'மூடு' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
