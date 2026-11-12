const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'motdepasse',
  'azerty123',
  'qwerty123',
  '123456789',
  '1234567890',
  'smartsite',
  'smartsite2026',
  'admin1234',
  'welcome123',
  'changeme',
  'letmein123',
]);

export interface PasswordPolicyOptions {
  email?: string;
  minLength?: number;
}

/**
 * Strong password policy: length, character classes, no whitespace padding,
 * no common passwords and no email local-part reuse.
 * Returns user-facing French error messages (empty array = accepted).
 */
export function validatePasswordPolicy(
  password: string,
  options: PasswordPolicyOptions = {},
): string[] {
  const errors: string[] = [];
  const minLength = options.minLength ?? 10;

  if (typeof password !== 'string' || password.length < minLength) {
    errors.push(`Le mot de passe doit contenir au moins ${minLength} caractères.`);
  }
  if (password.length > 128) {
    errors.push('Le mot de passe ne peut pas dépasser 128 caractères.');
  }
  if (password.trim() !== password) {
    errors.push('Le mot de passe ne doit pas commencer ou finir par un espace.');
  }
  if (/\s/.test(password)) {
    errors.push("Le mot de passe ne doit pas contenir d'espace.");
  }

  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((regex) =>
    regex.test(password),
  ).length;
  if (classes < 3) {
    errors.push(
      'Le mot de passe doit contenir au moins trois des quatre catégories : minuscule, majuscule, chiffre, caractère spécial.',
    );
  }

  const normalized = password.toLowerCase();
  if (COMMON_PASSWORDS.has(normalized)) {
    errors.push('Ce mot de passe est trop courant.');
  }

  if (options.email) {
    const localPart = options.email.split('@')[0]?.toLowerCase();
    if (localPart && localPart.length >= 3 && normalized.includes(localPart)) {
      errors.push('Le mot de passe ne doit pas contenir votre adresse email.');
    }
  }

  if (/(.)\1{3,}/.test(password)) {
    errors.push('Le mot de passe ne doit pas contenir quatre caractères identiques consécutifs.');
  }

  return errors;
}
