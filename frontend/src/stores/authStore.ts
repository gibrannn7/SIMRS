import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type UserRole = "ADM" | "DOC" | "NRS" | "PHM" | "CSH" | "ROOT";

export interface UserInfo {
  id: number;
  username: string;
  nama_lengkap: string;
  role: UserRole | string;
  is_active: boolean;
}

export interface AuthState {
  token: string | null;
  user: UserInfo | null;
  isAuthenticated: boolean;
  isHydrated: boolean;
  setAuth: (token: string, user: UserInfo) => void;
  clearAuth: () => void;
  setHydrated: (hydrated: boolean) => void;
  hasRole: (allowedRoles: string[]) => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      isAuthenticated: false,
      isHydrated: false,

      setAuth: (token: string, user: UserInfo) => {
        if (typeof window !== "undefined") {
          document.cookie = `simrs_token=${token}; path=/; max-age=28800; SameSite=Lax`;
        }
        set({
          token,
          user,
          isAuthenticated: true,
        });
      },

      clearAuth: () => {
        if (typeof window !== "undefined") {
          document.cookie = "simrs_token=; path=/; max-age=0; SameSite=Lax";
        }
        set({
          token: null,
          user: null,
          isAuthenticated: false,
        });
      },

      setHydrated: (hydrated: boolean) => {
        set({ isHydrated: hydrated });
      },

      hasRole: (allowedRoles: string[]) => {
        const user = get().user;
        if (!user) return false;
        if (user.role === "ROOT") return true;
        return allowedRoles.includes(user.role);
      },
    }),
    {
      name: "simrs_auth_storage",
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
