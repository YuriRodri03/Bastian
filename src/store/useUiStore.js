// src/store/useUiStore.js
import { create } from 'zustand';

const PRIVACY_KEY = 'financeiro:hideValues';
const HUD_SOUND_KEY = 'bastian:hud_sound_enabled';

const readInitialPrivacy = () => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(PRIVACY_KEY) === '1';
  } catch {
    return false;
  }
};

const readInitialHudSound = () => {
  try {
    if (typeof localStorage === 'undefined') return true;
    const saved = localStorage.getItem(HUD_SOUND_KEY);
    return saved === null ? true : saved === '1';
  } catch {
    return true;
  }
};

const persistFlag = (key, val) => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, val ? '1' : '0');
    }
  } catch {
    /* storage indisponível */
  }
};

export const useUiStore = create((set) => ({
  privacyMode: readInitialPrivacy(),
  hudSoundEnabled: readInitialHudSound(),
  memoryModalOpen: false,
  chatDrawerOpen: false,
  hudModeOpen: false,
  chatInitialPrompt: '',
  chatInitialImage: null,
  activeScreenContext: {
    path: '/dashboard',
    label: 'Dashboard',
    detail: ''
  },

  setPrivacyMode: (val) => {
    const next = Boolean(val);
    persistFlag(PRIVACY_KEY, next);
    set({ privacyMode: next });
  },

  togglePrivacyMode: () =>
    set((state) => {
      const next = !state.privacyMode;
      persistFlag(PRIVACY_KEY, next);
      return { privacyMode: next };
    }),

  setHudSoundEnabled: (val) => {
    const next = Boolean(val);
    persistFlag(HUD_SOUND_KEY, next);
    set({ hudSoundEnabled: next });
  },

  toggleHudSound: () =>
    set((state) => {
      const next = !state.hudSoundEnabled;
      persistFlag(HUD_SOUND_KEY, next);
      return { hudSoundEnabled: next };
    }),

  openMemoryModal: () => set({ memoryModalOpen: true }),
  closeMemoryModal: () => set({ memoryModalOpen: false }),

  openHudMode: () => set({ hudModeOpen: true }),
  closeHudMode: () => set({ hudModeOpen: false }),
  toggleHudMode: () => set((state) => ({ hudModeOpen: !state.hudModeOpen })),

  setActiveScreenContext: (ctx) =>
    set((state) => ({
      activeScreenContext: {
        ...state.activeScreenContext,
        ...(ctx || {})
      }
    })),

  openChatDrawer: (initialPrompt = '', initialImage = null) =>
    set({
      chatDrawerOpen: true,
      chatInitialPrompt: String(initialPrompt || ''),
      chatInitialImage: initialImage || null
    }),
  closeChatDrawer: () => set({ chatDrawerOpen: false }),
  clearChatInitialPrompt: () => set({ chatInitialPrompt: '', chatInitialImage: null }),

  reset: () =>
    set({
      memoryModalOpen: false,
      chatDrawerOpen: false,
      hudModeOpen: false,
      chatInitialPrompt: '',
      chatInitialImage: null
    })
}));
