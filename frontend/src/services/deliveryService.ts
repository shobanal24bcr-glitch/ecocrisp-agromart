import api from '../lib/api';

export interface DeliveryAgent {
  _id: string;
  id?: string;
  name: string;
  phone: string;
  email: string;
  hasCompletedFirstLoginOtp?: boolean;
}

export interface DeliveryAgentAdmin extends DeliveryAgent {
  hasCompletedFirstLoginOtp: boolean;
  createdAt?: string;
  activeOrdersCount: number;
  deliveredOrdersCount: number;
  devOtp?: string;
  smsDispatched?: boolean;
}

export interface DeliveryOrderItem {
  productName: string;
  packSize?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface DeliveryOrder {
  _id: string;
  orderNumber: string;
  status: 'placed' | 'confirmed' | 'packed' | 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled' | 'return_requested' | 'return_approved' | 'returned';
  paymentMethod: string;
  paymentStatus: string;
  total: number;
  deliveryName: string;
  deliveryPhone: string;
  deliveryEmail: string;
  deliveryAddress: string;
  deliveryVillage?: string;
  deliveryDistrict: string;
  deliveryState: string;
  deliveryPincode: string;
  items: DeliveryOrderItem[];
  deliveredAt?: string;
  returnReason?: string;
  returnOtp?: string;
  returnStatus?: string;
  returnRequestedAt?: string;
  returnApprovedAt?: string;
  createdAt: string;
}

const DELIVERY_TOKEN_KEY = 'ecocrisp_delivery_token';
const DELIVERY_AGENT_KEY = 'ecocrisp_delivery_agent';

export const deliveryService = {
  getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return (
      sessionStorage.getItem(DELIVERY_TOKEN_KEY) ||
      sessionStorage.getItem('ecocrisp_token') ||
      localStorage.getItem(DELIVERY_TOKEN_KEY) ||
      localStorage.getItem('ecocrisp_token') ||
      null
    );
  },

  getStoredAgent(): DeliveryAgent | null {
    try {
      const data = sessionStorage.getItem(DELIVERY_AGENT_KEY) || localStorage.getItem(DELIVERY_AGENT_KEY);
      if (data) return JSON.parse(data);
      return null;
    } catch {
      return null;
    }
  },

  async login(identifier: string, password: string): Promise<{
    success: boolean;
    requiresOtp?: boolean;
    token?: string;
    agent?: DeliveryAgent;
    agentId?: string;
    name?: string;
    maskedPhone?: string;
    message?: string;
    devOtp?: string;
  }> {
    const res = await api.post('/delivery/login', { identifier, password });
    if (res.data.token && !res.data.requiresOtp) {
      sessionStorage.setItem(DELIVERY_TOKEN_KEY, res.data.token);
      sessionStorage.setItem(DELIVERY_AGENT_KEY, JSON.stringify(res.data.agent));
    }
    return res.data;
  },

  async verifyFirstLoginOtp(agentId: string, otp: string): Promise<{ token: string; agent: DeliveryAgent; message: string }> {
    const res = await api.post('/delivery/verify-first-login-otp', { agentId, otp });
    if (res.data.token) {
      sessionStorage.setItem(DELIVERY_TOKEN_KEY, res.data.token);
      sessionStorage.setItem(DELIVERY_AGENT_KEY, JSON.stringify(res.data.agent));
    }
    return res.data;
  },

  async resendFirstLoginOtp(agentId: string): Promise<{ success: boolean; message: string; devOtp?: string }> {
    const res = await api.post('/delivery/resend-first-login-otp', { agentId });
    return res.data;
  },

  logout() {
    sessionStorage.removeItem(DELIVERY_TOKEN_KEY);
    sessionStorage.removeItem(DELIVERY_AGENT_KEY);
    sessionStorage.removeItem('ecocrisp_token');
    localStorage.removeItem(DELIVERY_TOKEN_KEY);
    localStorage.removeItem(DELIVERY_AGENT_KEY);
  },

  async getAssignedOrders(): Promise<DeliveryOrder[]> {
    const token = this.getToken();
    const res = await api.get('/delivery/orders', {
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.data.data || [];
  },

  async markOutForDelivery(orderId: string): Promise<DeliveryOrder> {
    const token = this.getToken();
    const res = await api.post(`/delivery/orders/${orderId}/out-for-delivery`, {}, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.data.data;
  },

  async completeDelivery(orderId: string, otp: string): Promise<DeliveryOrder> {
    const token = this.getToken();
    const res = await api.post(`/delivery/orders/${orderId}/complete`, { otp }, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.data.data;
  },

  async getAssignedReturns(): Promise<DeliveryOrder[]> {
    const token = this.getToken();
    const res = await api.get('/delivery/returns', {
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.data.data || [];
  },

  async completeReturnPickup(orderId: string, otp: string): Promise<DeliveryOrder> {
    const token = this.getToken();
    const res = await api.post(`/delivery/returns/${orderId}/complete`, { otp }, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.data.data;
  },

  // Admin endpoints
  async getDeliveryAgents(): Promise<DeliveryAgent[]> {
    const res = await api.get('/orders/delivery-agents');
    return res.data.data || [];
  },

  async adminGetAgents(): Promise<DeliveryAgentAdmin[]> {
    const res = await api.get('/delivery/admin/agents');
    return res.data.data || [];
  },

  async adminCreateAgent(data: {
    name: string;
    phone: string;
    email?: string;
    password: string;
    sendOtpNow?: boolean;
  }): Promise<{ success: boolean; message: string; data: DeliveryAgentAdmin }> {
    const res = await api.post('/delivery/admin/agents', data);
    return res.data;
  },

  async adminResetPassword(agentId: string, newPassword: string, requireOtpAgain: boolean = true): Promise<any> {
    const res = await api.post(`/delivery/admin/agents/${agentId}/reset-password`, {
      newPassword,
      requireOtpAgain,
    });
    return res.data;
  },

  async adminDeleteAgent(agentId: string): Promise<any> {
    const res = await api.delete(`/delivery/admin/agents/${agentId}`);
    return res.data;
  },

  async adminGetAgentOrders(agentId: string): Promise<any> {
    const res = await api.get(`/delivery/admin/agents/${agentId}/orders`);
    return res.data;
  },

  async assignAgentToOrder(orderId: string, agentId: string): Promise<any> {
    const res = await api.patch(`/orders/${orderId}/assign-agent`, { agentId });
    return res.data;
  },

  async approveReturnAndAssign(orderId: string, agentId: string): Promise<any> {
    const res = await api.patch(`/orders/${orderId}/approve-return`, { agentId });
    return res.data;
  },

  async adminGetActivationStatus(agentId: string): Promise<any> {
    const res = await api.get(`/delivery/admin/agents/${agentId}/activation-status`);
    return res.data;
  },

  async adminSendActivationOtp(agentId: string): Promise<any> {
    const res = await api.post(`/delivery/admin/agents/${agentId}/send-activation-otp`);
    return res.data;
  },

  async adminCompleteActivation(agentId: string, data?: { otp?: string; directActivate?: boolean }): Promise<any> {
    const res = await api.post(`/delivery/admin/agents/${agentId}/complete-activation`, data || {});
    return res.data;
  },
};

