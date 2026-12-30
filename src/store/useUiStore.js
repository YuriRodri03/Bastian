// src/store/useUiStore.js
import { create } from 'zustand';

const PRIVACY_KEY = 'financeiro:hideValues';

const readInitialPrivacy = () => {
  try {
    return localStorage.getItem(PRIVACY_KEY) === '1';
  } catch {
    return false;
  }
};

const persistPrivacy = (val) => {
  try {
    localStorage.setItem(PRIVACY_KEY, val ? '1' : '0');
  } catch {
    /* storage indisponível */
  }
};

export const useUiStore = create((set) => ({
  privacyMode: readInitialPrivacy(),
  memoryModalOpen: false,

  setPrivacyMode: (val) => {
    const next = Boolean(val);
    persistPrivacy(next);
    set({ privacyMode: next });
  },

  togglePrivacyMode: () =>
    set((state) => {
      const next = !state.privacyMode;
      persistPrivacy(next);
      return { privacyMode: next };
    }),

  openMemoryModal: () => set({ memoryModalOpen: true }),
  closeMemoryModal: () => set({ memoryModalOpen: false }),

  reset: () => set({ memoryModalOpen: false })
}));
