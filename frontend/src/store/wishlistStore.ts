import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../lib/api';

interface WishlistState {
  ids: string[];
  isInWishlist: (productId: string) => boolean;
  toggle: (productId: string, userId?: string) => Promise<void>;
  syncFromServer: (userId: string) => Promise<void>;
  clearLocal: () => void;
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      ids: [],
      isInWishlist: (productId: string) => get().ids.includes(productId),
      toggle: async (productId: string, userId?: string) => {
        const inWishlist = get().isInWishlist(productId);
        set((state) => ({ ids: inWishlist ? state.ids.filter((id) => id !== productId) : [...state.ids, productId] }));
        if (userId) {
          if (inWishlist) await api.delete(`/wishlist/${productId}`);
          else await api.post(`/wishlist/${productId}`);
        }
      },
      syncFromServer: async (_userId: string) => {
        const { data } = await api.get('/wishlist');
        const ids = (data.data ?? []).map((w: any) => (typeof w.product === 'object' ? w.product._id : w.product));
        set({ ids });
      },
      clearLocal: () => set({ ids: [] }),
    }),
    { name: 'ecocrisp-wishlist' }
  )
);
