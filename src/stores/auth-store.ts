import { create } from 'zustand';
import { UserRole, demoUsers } from '@/data/demo-data';

interface User {
  name: string;
  role: UserRole;
  email: string;
  avatar: string;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => boolean;
  loginAsRole: (role: UserRole) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  login: (email: string, _password: string) => {
    const found = demoUsers.find(u => u.email === email);
    if (found) {
      set({ user: found, isAuthenticated: true });
      return true;
    }
    // Default login as super-admin for demo
    set({ user: demoUsers[0], isAuthenticated: true });
    return true;
  },
  loginAsRole: (role: UserRole) => {
    const found = demoUsers.find(u => u.role === role) || demoUsers[0];
    set({ user: found, isAuthenticated: true });
  },
  logout: () => {
    set({ user: null, isAuthenticated: false });
  },
}));
