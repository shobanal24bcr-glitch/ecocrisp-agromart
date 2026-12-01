import { create } from 'zustand';
import type { CartItem, Product } from '../types';

interface CartState {
  items: CartItem[];
  userId: string | null;
  setUser: (userId: string | null) => void;
  addItem: (product: Product, qty?: number) => void;
  addItemFromOrder: (item: { product_id: string | null; product_name: string; product_image?: string; pack_size?: string; unit_price: number }, qty?: number) => void;
  removeItem: (productId: string) => void;
  updateQty: (productId: string, qty: number) => void;
  clearCart: () => void;
  subtotal: () => number;
  itemCount: () => number;
  isInCart: (productId: string) => boolean;
}

function getStorageKey(userId: string | null): string {
  return userId ? `ecocrisp-cart_${userId}` : 'ecocrisp-cart_guest';
}

function loadItemsForUser(userId: string | null): CartItem[] {
  try {
    const key = getStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : (parsed.items || []);
  } catch {
    return [];
  }
}

function saveItemsForUser(userId: string | null, items: CartItem[]) {
  try {
    const key = getStorageKey(userId);
    localStorage.setItem(key, JSON.stringify(items));
  } catch {}
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  userId: null,

  setUser: (newUserId: string | null) => {
    const currentUserId = get().userId;
    // Save current user items before switching
    saveItemsForUser(currentUserId, get().items);

    if (newUserId) {
      const loaded = loadItemsForUser(newUserId);
      set({ userId: newUserId, items: loaded });
    } else {
      // Guest / logged out: start clean
      set({ userId: null, items: [] });
      localStorage.removeItem('ecocrisp-cart_guest');
    }
  },

  addItem: (product: Product, qty = 1) => {
    set((state) => {
      const existing = state.items.find((i) => i.product_id === product.id);
      const primaryImage = product.images?.find((img) => img.is_primary)?.url || product.images?.[0]?.url || '';
      let nextItems: CartItem[];
      if (existing) {
        nextItems = state.items.map((i) =>
          i.product_id === product.id ? { ...i, quantity: Math.min(i.quantity + qty, product.stock) } : i
        );
      } else {
        const newItem: CartItem = {
          product_id: product.id,
          name: product.name,
          name_ta: product.name_ta,
          image: primaryImage,
          pack_size: product.pack_size,
          price: product.price,
          mrp: product.mrp,
          stock: product.stock,
          quantity: qty,
        };
        nextItems = [...state.items, newItem];
      }
      saveItemsForUser(state.userId, nextItems);
      return { items: nextItems };
    });
  },

  addItemFromOrder: (item, qty = 1) => {
    if (!item.product_id) return;
    set((state) => {
      const existing = state.items.find((i) => i.product_id === item.product_id);
      let nextItems: CartItem[];
      if (existing) {
        nextItems = state.items.map((i) =>
          i.product_id === item.product_id ? { ...i, quantity: i.quantity + qty } : i
        );
      } else {
        const newItem: CartItem = {
          product_id: item.product_id!,
          name: item.product_name,
          name_ta: item.product_name,
          image: item.product_image || '',
          pack_size: item.pack_size || '',
          price: item.unit_price,
          mrp: Math.round(item.unit_price * 1.15),
          stock: 999,
          quantity: qty,
        };
        nextItems = [...state.items, newItem];
      }
      saveItemsForUser(state.userId, nextItems);
      return { items: nextItems };
    });
  },

  removeItem: (productId: string) => {
    set((state) => {
      const nextItems = state.items.filter((i) => i.product_id !== productId);
      saveItemsForUser(state.userId, nextItems);
      return { items: nextItems };
    });
  },

  updateQty: (productId: string, qty: number) => {
    if (qty <= 0) {
      get().removeItem(productId);
      return;
    }
    set((state) => {
      const nextItems = state.items.map((i) =>
        i.product_id === productId ? { ...i, quantity: Math.min(qty, i.stock) } : i
      );
      saveItemsForUser(state.userId, nextItems);
      return { items: nextItems };
    });
  },

  clearCart: () => {
    const userId = get().userId;
    saveItemsForUser(userId, []);
    set({ items: [] });
  },

  subtotal: () => get().items.reduce((sum, i) => sum + i.price * i.quantity, 0),
  itemCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),
  isInCart: (productId: string) => get().items.some((i) => i.product_id === productId),
}));

