// @vitest-environment jsdom
// ============================================================
// Step 2, lot 3 — UI tests for the real auth integration.
// Vitest normally runs in demo mode; these tests explicitly mock the mode
// switch so the real backend branch is exercised without any network access.
// ============================================================
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { User } from '@/types';

const config = vi.hoisted(() => ({
  isApiMode: vi.fn(() => true),
  authMode: vi.fn(() => 'api' as const),
}));

vi.mock('@/lib/auth-config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-config')>();
  return { ...actual, isApiMode: config.isApiMode, authMode: config.authMode };
});

const api = vi.hoisted(() => ({
  login: vi.fn(),
  verifyLoginOtp: vi.fn(),
  resendLoginOtp: vi.fn(),
  register: vi.fn(),
  requestPasswordReset: vi.fn(),
  verifyResetOtp: vi.fn(),
  resetPassword: vi.fn(),
  changePassword: vi.fn(),
  me: vi.fn(),
  logoutAsync: vi.fn(),
}));

vi.mock('@/services/api/auth.api-service', () => ({ authApiService: api }));

const preferencesApi = vi.hoisted(() => ({
  getPreferences: vi.fn(),
  savePreferences: vi.fn(),
  resetPreferences: vi.fn(),
}));
vi.mock('@/services/api/settings.api-service', () => ({ settingsApiService: preferencesApi }));

vi.mock('@/components/3d/LoginScene', () => ({ default: () => null }));
vi.mock('@/components/dashboard/DashboardLayout', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import Login from '@/pages/Login';
import Register from '@/pages/Register';
import Settings from '@/pages/settings/Settings';
import { SessionBootstrap } from '@/App';
import { useAuthStore } from '@/stores/auth-store';

const backendUser: User = {
  id: '65f0c3a2b9d4e8f1a2b3c4d5',
  firstName: 'Sara',
  lastName: 'Benali',
  email: 'sara@smartsite.tn',
  phone: '+216 12 345 678',
  role: 'SUPER_ADMIN',
  status: 'active',
  assignedProjects: [],
  permissions: ['projects.read'],
  createdAt: '2026-01-01T00:00:00.000Z',
};

const challenge = {
  challengeId: '65f0c3a2b9d4e8f1a2b3c4d5',
  expiresIn: 300,
  resendCooldown: 60,
  email: 's***@smartsite.tn',
};

const initialAuthState = {
  user: null,
  isAuthenticated: false,
  expiresAt: undefined,
  isRestoring: false,
  loginChallenge: null,
  resetChallenge: null,
};

beforeEach(() => {
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = Observer;
  vi.clearAllMocks();
  config.isApiMode.mockReturnValue(true);
  config.authMode.mockReturnValue('api');
  preferencesApi.getPreferences.mockResolvedValue({
    userId: backendUser.id,
    emailNotifs: true, pushNotifs: true, projectUpdates: true, materialAlerts: true,
    incidentAlerts: true, procurementAlerts: false, aiInsights: true, systemUpdates: false,
    quietHours: { enabled: false, start: '22:00', end: '07:00' },
    pageSize: 20, language: 'fr', theme: 'dark', updatedAt: '2026-01-01T00:00:00.000Z',
  });
  useAuthStore.setState(initialAuthState);
});

afterEach(() => {
  useAuthStore.setState(initialAuthState);
});

function fillLogin() {
  fireEvent.change(screen.getByPlaceholderText('votre@email.tn'), {
    target: { value: 'sara@smartsite.tn' },
  });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), {
    target: { value: 'Strong@2026!' },
  });
}

describe('Login — parcours OTP réel', () => {
  it('remplace le formulaire par le challenge et masque les 7 raccourcis démo', async () => {
    api.login.mockResolvedValue({ success: true, challenge });
    render(<MemoryRouter><Login /></MemoryRouter>);

    expect(screen.queryByText('Accès démo rapide')).toBeNull();
    expect(screen.queryByText('Demo@2026')).toBeNull();

    fillLogin();
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));

    await waitFor(() => {
      expect(screen.getByText('Vérification en deux étapes')).toBeInTheDocument();
    });
    expect(screen.getByText('s***@smartsite.tn')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('votre@email.tn')).toBeNull();
    expect(screen.getByRole('button', { name: /Renvoyer dans \d+ s/ })).toBeDisabled();
    expect(api.login).toHaveBeenCalledWith('sara@smartsite.tn', 'Strong@2026!');
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('renvoie le code, vérifie le code puis ouvre la session', async () => {
    useAuthStore.setState({
      loginChallenge: { ...challenge, resendCooldown: 0 },
    });
    api.resendLoginOtp.mockResolvedValue({
      success: true,
      expiresIn: 300,
      resendCooldown: 90,
      resendsRemaining: 2,
    });
    api.verifyLoginOtp.mockResolvedValue({ success: true, user: backendUser });

    render(<MemoryRouter><Login /></MemoryRouter>);

    fireEvent.click(screen.getByRole('button', { name: 'Renvoyer le code' }));
    await waitFor(() => expect(api.resendLoginOtp).toHaveBeenCalledWith(challenge.challengeId));
    expect(screen.getByText(/2 renvois restants/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Renvoyer dans 90 s/ })).toBeDisabled();

    fireEvent.change(screen.getByTestId('otp-code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }));

    await waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(true));
    expect(api.verifyLoginOtp).toHaveBeenCalledWith(challenge.challengeId, '123456');
    expect(useAuthStore.getState().user?.permissions).toEqual(['projects.read']);
    expect(screen.queryByTestId('otp-code')).toBeNull();
  });

  it('permet d’annuler le challenge sans ouvrir de session', () => {
    useAuthStore.setState({ loginChallenge: challenge });
    render(<MemoryRouter><Login /></MemoryRouter>);

    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(useAuthStore.getState().loginChallenge).toBeNull();
    expect(screen.getByPlaceholderText('votre@email.tn')).toBeInTheDocument();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('conserve les raccourcis démo en mode démo', () => {
    config.isApiMode.mockReturnValue(false);
    render(<MemoryRouter><Login /></MemoryRouter>);
    expect(screen.getByText('Accès démo rapide')).toBeInTheDocument();
    expect(screen.getByText('Demo@2026')).toBeInTheDocument();
    expect(screen.queryByText('Mot de passe oublié ?')).toBeNull();
  });

  it('demande la référence et le code reçus par email après une confirmation générique (#F7)', async () => {
    api.requestPasswordReset.mockResolvedValue({
      success: true,
      message: 'Si un compte existe avec cet email, un code a été envoyé.',
    });
    api.verifyResetOtp.mockResolvedValue({
      success: true,
      resetTicket: 'reset-ticket-123',
      expiresIn: 600,
    });
    api.resetPassword.mockResolvedValue({ success: true });
    render(<MemoryRouter><Login /></MemoryRouter>);

    fireEvent.click(screen.getByRole('button', { name: 'Mot de passe oublié ?' }));
    fireEvent.change(screen.getByPlaceholderText('email@exemple.tn'), {
      target: { value: 'sara@smartsite.tn' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Si un compte existe avec cet email');
    expect(api.requestPasswordReset).toHaveBeenCalledWith('sara@smartsite.tn');
    // The HTTP response stays generic; the reference is never printed here.
    expect(document.body.textContent).not.toContain('challengeId');

    fireEvent.change(await screen.findByPlaceholderText('référence (24 caractères)'), {
      target: { value: '65f0c3a2b9d4e8f1a2b3c4d5' },
    });
    fireEvent.change(screen.getByPlaceholderText('code reçu par email'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }));

    await waitFor(() =>
      expect(api.verifyResetOtp).toHaveBeenCalledWith('65f0c3a2b9d4e8f1a2b3c4d5', '123456'),
    );

    fireEvent.change(await screen.findByPlaceholderText('nouveau mot de passe'), {
      target: { value: 'NewStrong@2026!' },
    });
    fireEvent.change(screen.getByPlaceholderText('confirmer le mot de passe'), {
      target: { value: 'NewStrong@2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le nouveau mot de passe' }));

    await waitFor(() =>
      expect(api.resetPassword).toHaveBeenCalledWith('reset-ticket-123', 'NewStrong@2026!'),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Mot de passe mis à jour');
  });
});

describe('Register — cohérence avec le backend', () => {
  const fillForm = (password: string) => {
    fireEvent.change(screen.getByPlaceholderText('Amira'), { target: { value: 'Sara' } });
    fireEvent.change(screen.getByPlaceholderText('Trabelsi'), { target: { value: 'Benali' } });
    fireEvent.change(screen.getByPlaceholderText('vous@entreprise.tn'), {
      target: { value: 'sara@smartsite.tn' },
    });
    fireEvent.change(screen.getByPlaceholderText('+216 20 000 000'), {
      target: { value: '+216 12 345 678' },
    });
    const passwords = screen.getAllByPlaceholderText('••••••••');
    fireEvent.change(passwords[0], { target: { value: password } });
    fireEvent.change(passwords[1], { target: { value: password } });
  };

  it('applique la politique serveur puis redirige vers /login sans session', async () => {
    api.register.mockResolvedValue({
      success: true,
      message: 'Si les informations sont valides, un email a été envoyé.',
    });
    render(
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<Register />} />
          <Route path="/login" element={<div>Page de connexion</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fillForm('court');
    fireEvent.click(screen.getByRole('button', { name: /Créer mon compte/ }));
    expect(await screen.findByText(/10 caractères minimum \(politique du serveur\)/)).toBeInTheDocument();
    expect(api.register).not.toHaveBeenCalled();

    const passwords = screen.getAllByPlaceholderText('••••••••');
    fireEvent.change(passwords[0], { target: { value: 'Strong@2026!' } });
    fireEvent.change(passwords[1], { target: { value: 'Strong@2026!' } });
    fireEvent.click(screen.getByRole('button', { name: /Créer mon compte/ }));

    await waitFor(() => expect(screen.getByText('Page de connexion')).toBeInTheDocument());
    expect(api.register).toHaveBeenCalledWith(expect.objectContaining({
      email: 'sara@smartsite.tn',
      password: 'Strong@2026!',
    }));
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('conserve l’auto-connexion démo vers le portail client', async () => {
    config.isApiMode.mockReturnValue(false);
    render(
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<Register />} />
          <Route path="/client/overview" element={<div>Portail client démo</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText('vous@entreprise.tn'), {
      target: { value: `demo-${Date.now()}@example.tn` },
    });
    fillForm('Demo@2026');
    // fillForm resets the email: restore the unique demo address afterwards.
    fireEvent.change(screen.getByPlaceholderText('vous@entreprise.tn'), {
      target: { value: `demo-${Date.now()}@example.tn` },
    });
    fireEvent.click(screen.getByRole('button', { name: /Créer mon compte/ }));

    expect(await screen.findByText('Portail client démo')).toBeInTheDocument();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(api.register).not.toHaveBeenCalled();
  });
});

describe('App — bootstrap de session', () => {
  it('affiche un garde-fou tant que /auth/me n’a pas répondu', async () => {
    let complete!: () => void;
    const pending = new Promise<boolean>((resolve) => {
      complete = () => {
        useAuthStore.setState({ isAuthenticated: true, user: backendUser, isRestoring: false });
        resolve(true);
      };
    });
    const restore = vi.fn(() => pending);
    useAuthStore.setState({ isRestoring: true, restoreSession: restore });

    render(<SessionBootstrap><div>Zone protégée</div></SessionBootstrap>);

    expect(screen.getByRole('status', { name: 'Restauration de la session' })).toBeInTheDocument();
    expect(screen.queryByText('Zone protégée')).toBeNull();
    expect(restore).toHaveBeenCalledTimes(1);

    await act(async () => {
      complete();
      await pending;
    });
    expect(screen.getByText('Zone protégée')).toBeInTheDocument();
  });

  it('ne bloque rien en mode démo', () => {
    config.isApiMode.mockReturnValue(false);
    const restore = vi.fn();
    useAuthStore.setState({ isRestoring: false, restoreSession: restore });

    render(<SessionBootstrap><div>Zone démo</div></SessionBootstrap>);

    expect(screen.getByText('Zone démo')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    expect(restore).not.toHaveBeenCalled();
  });
});

describe('Settings — comportement API', () => {
  it('désactive le profil mocké et change le mot de passe via l’API', async () => {
    api.changePassword.mockResolvedValue({ success: true });
    useAuthStore.setState({ user: backendUser, isAuthenticated: true });

    render(<MemoryRouter><Settings /></MemoryRouter>);

    expect(await screen.findByText(/Mise à jour via PATCH \/users/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enregistrer/ })).not.toBeDisabled();
    expect(screen.queryByText('Demo@2026')).toBeNull();

    // Radix Tabs activates on mousedown (automatic activation mode).
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Préférences/ }));
    expect(await screen.findByText(/Informations système/)).toBeInTheDocument();
    expect(document.body.textContent).toContain('NestJS /api/v1');
    expect(document.body.textContent).toContain('L’identité et les permissions proviennent de l’API NestJS');

    fireEvent.mouseDown(screen.getByRole('tab', { name: /Sécurité/ }));
    expect(await screen.findByText(/10 à 128 caractères/)).toBeInTheDocument();

    fireEvent.change(document.querySelector('input[autocomplete="current-password"]')!, {
      target: { value: 'Old@2026!' },
    });
    const nextInputs = document.querySelectorAll('input[autocomplete="new-password"]');
    fireEvent.change(nextInputs[0], { target: { value: 'NewStrong@2026!' } });
    fireEvent.change(nextInputs[1], { target: { value: 'NewStrong@2026!' } });
    fireEvent.click(screen.getByRole('button', { name: /Modifier le mot de passe/ }));

    await waitFor(() => expect(api.changePassword).toHaveBeenCalledWith(
      backendUser.id,
      'Old@2026!',
      'NewStrong@2026!',
    ));
  });
});
