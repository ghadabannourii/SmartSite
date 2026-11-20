import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAPTCHA_ACTIONS, getCaptchaToken } from './recaptcha';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  delete window.grecaptcha;
});

beforeEach(() => {
  delete window.grecaptcha;
});

describe('reCAPTCHA v3 — action binding', () => {
  it('mints a token for register with the exact backend action', async () => {
    vi.stubEnv('VITE_RECAPTCHA_SITE_KEY', 'public-site-key');
    const execute = vi.fn().mockResolvedValue('token-register');
    window.grecaptcha = { ready: (cb) => cb(), execute };

    await expect(getCaptchaToken(CAPTCHA_ACTIONS.register)).resolves.toBe('token-register');
    expect(execute).toHaveBeenCalledWith('public-site-key', { action: 'register' });
  });

  it('mints a token for login with the exact backend action', async () => {
    vi.stubEnv('VITE_RECAPTCHA_SITE_KEY', 'public-site-key');
    const execute = vi.fn().mockResolvedValue('token-login');
    window.grecaptcha = { ready: (cb) => cb(), execute };

    await expect(getCaptchaToken(CAPTCHA_ACTIONS.login)).resolves.toBe('token-login');
    expect(execute).toHaveBeenCalledWith('public-site-key', { action: 'login' });
  });

  it('mints a token for forgot_password with the exact backend action', async () => {
    vi.stubEnv('VITE_RECAPTCHA_SITE_KEY', 'public-site-key');
    const execute = vi.fn().mockResolvedValue('token-reset');
    window.grecaptcha = { ready: (cb) => cb(), execute };

    await expect(getCaptchaToken(CAPTCHA_ACTIONS.forgotPassword)).resolves.toBe('token-reset');
    expect(execute).toHaveBeenCalledWith('public-site-key', { action: 'forgot_password' });
  });

  it('rejects an action that the backend would not accept', async () => {
    vi.stubEnv('VITE_RECAPTCHA_SITE_KEY', 'public-site-key');
    const execute = vi.fn().mockResolvedValue('unexpected');
    window.grecaptcha = { ready: (cb) => cb(), execute };

    await expect(getCaptchaToken('edit_profile' as never)).rejects.toThrow(
      'Action reCAPTCHA inattendue',
    );
    expect(execute).not.toHaveBeenCalled();
  });

  it('loads no script and returns undefined when CAPTCHA is disabled', async () => {
    vi.stubEnv('VITE_RECAPTCHA_SITE_KEY', '');
    const appendChild = vi.spyOn(document.head, 'appendChild');

    await expect(getCaptchaToken(CAPTCHA_ACTIONS.login)).resolves.toBeUndefined();
    expect(appendChild).not.toHaveBeenCalled();
  });
});
