import { create } from 'zustand';

interface UiState {
  mobileNavigationOpen: boolean;
  closeMobileNavigation: () => void;
  toggleMobileNavigation: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  mobileNavigationOpen: false,
  closeMobileNavigation: () => set({ mobileNavigationOpen: false }),
  toggleMobileNavigation: () =>
    set((state) => ({ mobileNavigationOpen: !state.mobileNavigationOpen })),
}));
