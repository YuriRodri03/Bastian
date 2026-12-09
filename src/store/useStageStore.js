// src/store/useStageStore.js
import { create } from 'zustand';

export const useStageStore = create((set) => ({
  isOpen: false,
  viewType: null, // 'clima' | 'mercado' | 'noticias' | 'documento' | 'financas_resumo'
  payload: null,
  title: '',

  openStage: (viewType, payload, title = '') =>
    set({ isOpen: true, viewType, payload, title }),

  updatePayload: (partialPayload) =>
    set((state) => ({
      payload: state.payload ? { ...state.payload, ...partialPayload } : partialPayload
    })),

  closeStage: () =>
    set({ isOpen: false, viewType: null, payload: null, title: '' })
}));