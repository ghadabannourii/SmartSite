/**
 * reCAPTCHA v3 token minting.
 *
 * The backend binds each token to the action expected by the endpoint
 * (`CAPTCHA_ACTIONS` in captcha.service.ts). A token minted for another form is
 * rejected, so the action string must match exactly:
 * register / login / forgot_password.
 *
 * No site key means CAPTCHA stays disabled (current local development), and
 * no script is loaded. The site key is public by design and never a secret.
 */
import { recaptchaSiteKey } from './auth-config';

export const CAPTCHA_ACTIONS = {
  register: 'register',
  login: 'login',
  forgotPassword: 'forgot_password',
} as const;

export type CaptchaAction = (typeof CAPTCHA_ACTIONS)[keyof typeof CAPTCHA_ACTIONS];

interface RecaptchaApi {
  ready: (callback: () => void) => void;
  execute: (siteKey: string, options: { action: string }) => Promise<string>;
}

declare global {
  interface Window {
    grecaptcha?: RecaptchaApi;
  }
}

let loader: Promise<void> | null = null;

function loadRecaptcha(siteKey: string): Promise<void> {
  if (window.grecaptcha) return Promise.resolve();
  if (!loader) {
    loader = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        loader = null;
        reject(new Error('Le script reCAPTCHA n\'a pas pu être chargé.'));
      };
      document.head.appendChild(script);
    });
  }
  return loader;
}

export async function getCaptchaToken(action: CaptchaAction): Promise<string | undefined> {
  const allowed = Object.values(CAPTCHA_ACTIONS) as string[];
  if (!allowed.includes(action)) {
    throw new Error(`Action reCAPTCHA inattendue : ${String(action)}`);
  }
  const siteKey = recaptchaSiteKey();
  if (!siteKey) return undefined;

  await loadRecaptcha(siteKey);
  const api = window.grecaptcha;
  if (!api) throw new Error('reCAPTCHA v3 n\'est pas disponible.');

  return new Promise<string>((resolve, reject) => {
    api.ready(() => {
      void api.execute(siteKey, { action }).then(resolve, reject);
    });
  });
}
