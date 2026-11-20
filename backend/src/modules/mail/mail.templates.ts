/**
 * Centered, professional transactional email templates.
 * Every template returns both HTML and a plain-text fallback.
 * OTP codes are only ever passed to the recipient — never returned by the API
 * and never written to application logs.
 */

export type MailTemplate =
  | 'welcome'
  | 'verify-email'
  | 'login-otp'
  | 'reset-password'
  | 'password-changed'
  | 'account-created'
  | 'security-alert';

export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const BRAND = 'SmartSite AI';
const PRIMARY = '#0f766e';

function layout(title: string, preheader: string, body: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <span style="display:none;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;">${escapeHtml(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 8px 24px rgba(15,23,42,.08);">
          <tr>
            <td style="background:${PRIMARY};padding:22px 28px;">
              <div style="font-size:20px;font-weight:700;color:#ffffff;letter-spacing:.2px;">${BRAND}</div>
              <div style="font-size:12px;color:#ccfbf1;margin-top:2px;">Plateforme intelligente de gestion de chantiers</div>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 28px 8px 28px;">
              <h1 style="margin:0 0 16px 0;font-size:20px;line-height:1.35;color:#0f172a;">${escapeHtml(title)}</h1>
              ${body}
            </td>
          </tr>
          <tr>
            <td style="padding:22px 28px 28px 28px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;">
                Cet email a été envoyé automatiquement par ${BRAND}. Si vous n'êtes pas à l'origine de cette action,
                contactez immédiatement votre administrateur.
              </p>
              <p style="margin:8px 0 0 0;font-size:12px;color:#94a3b8;">© ${new Date().getFullYear()} ${BRAND}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function codeBlock(code: string): string {
  return `<div style="margin:24px 0;text-align:center;">
  <div style="display:inline-block;padding:16px 28px;border-radius:12px;background:#ecfdf5;border:1px solid #99f6e4;">
    <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#0f766e;margin-bottom:6px;">Code de vérification</div>
    <div style="font-size:34px;font-weight:800;letter-spacing:10px;color:#0f172a;">${escapeHtml(code)}</div>
  </div>
</div>`;
}

function paragraph(value: string): string {
  return `<p style="margin:0 0 14px 0;font-size:14px;line-height:1.7;color:#334155;">${value}</p>`;
}

function infoRow(label: string, value: string): string {
  return `<tr>
    <td style="padding:7px 0;font-size:13px;color:#64748b;width:150px;">${escapeHtml(label)}</td>
    <td style="padding:7px 0;font-size:13px;color:#0f172a;font-weight:600;">${escapeHtml(value)}</td>
  </tr>`;
}

export function renderMail(
  template: MailTemplate,
  data: Record<string, unknown>,
): RenderedMail {
  const firstName = String(data.firstName ?? '');
  const greeting = firstName ? `Bonjour ${escapeHtml(firstName)},` : 'Bonjour,';
  const expires = String(data.expiresMinutes ?? 5);
  const code = String(data.code ?? '');
  /** #F7: reset reference delivered only to the mailbox owner. */
  const challengeId = String(data.challengeId ?? '');
  const appUrl = String(data.appUrl ?? 'http://localhost:5173');

  switch (template) {
    case 'welcome':
      return {
        subject: `Bienvenue sur ${BRAND}`,
        html: layout(
          'Bienvenue sur SmartSite AI',
          'Votre espace de gestion de chantier est prêt.',
          `${paragraph(greeting)}
           ${paragraph("Votre compte a bien été créé. Vous pouvez désormais accéder à votre espace et suivre vos projets, équipes, stocks et incidents en temps réel.")}
           <div style="margin:26px 0;">
             <a href="${escapeHtml(appUrl)}" style="display:inline-block;background:${PRIMARY};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:9px;font-size:14px;font-weight:600;">Accéder à mon espace</a>
           </div>
           ${paragraph("Pour votre sécurité, ne partagez jamais vos identifiants et activez la double authentification par email.")}`,
        ),
        text: `${greeting}\n\nBienvenue sur ${BRAND}. Votre compte a bien été créé.\nAccédez à votre espace : ${appUrl}\n\nNe partagez jamais vos identifiants.`,
      };

    case 'verify-email':
      return {
        subject: `Vérifiez votre adresse email — ${BRAND}`,
        html: layout(
          'Vérifiez votre adresse email',
          'Un code de vérification vous a été envoyé.',
          `${paragraph(greeting)}
           ${paragraph("Pour finaliser la sécurisation de votre compte, saisissez le code de vérification ci-dessous.")}
           ${codeBlock(code)}
           ${paragraph(`Ce code expire dans <strong>${escapeHtml(expires)} minutes</strong>. Il ne peut être utilisé qu'une seule fois.`)}
           ${paragraph("Si vous n'avez pas créé de compte, ignorez cet email.")}`,
        ),
        text: `${greeting}\n\nVotre code de vérification ${BRAND} : ${code}\nIl expire dans ${expires} minutes et ne peut être utilisé qu'une seule fois.\n\nSi vous n'avez pas créé de compte, ignorez cet email.`,
      };

    case 'login-otp':
      return {
        subject: `Votre code de connexion — ${BRAND}`,
        html: layout(
          'Confirmez votre connexion',
          'Votre code de connexion à usage unique.',
          `${paragraph(greeting)}
           ${paragraph("Une connexion à votre compte vient d'être initiée. Saisissez le code ci-dessous pour la confirmer.")}
           ${codeBlock(code)}
           ${paragraph(`Ce code expire dans <strong>${escapeHtml(expires)} minutes</strong>.`)}
           <table role="presentation" cellspacing="0" cellpadding="0" style="margin:18px 0;width:100%;">
             ${data.ip ? infoRow('Adresse IP', String(data.ip)) : ''}
             ${data.userAgent ? infoRow('Navigateur', String(data.userAgent).slice(0, 120)) : ''}
           </table>
           ${paragraph("Si vous n'êtes pas à l'origine de cette connexion, changez votre mot de passe immédiatement.")}`,
        ),
        text: `${greeting}\n\nVotre code de connexion ${BRAND} : ${code}\nIl expire dans ${expires} minutes.\n\nSi vous n'êtes pas à l'origine de cette connexion, changez votre mot de passe immédiatement.`,
      };

    case 'reset-password':
      return {
        subject: `Réinitialisation de votre mot de passe — ${BRAND}`,
        html: layout(
          'Réinitialiser votre mot de passe',
          'Référence et code de réinitialisation à usage unique.',
          `${paragraph(greeting)}
           ${paragraph("Vous avez demandé la réinitialisation de votre mot de passe. Saisissez la référence et le code ci-dessous dans l'application pour continuer.")}
           ${challengeId ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:18px 0;width:100%;">${infoRow('Référence de réinitialisation', challengeId)}</table>` : ''}
           ${codeBlock(code)}
           ${paragraph(`Ce code expire dans <strong>${escapeHtml(expires)} minutes</strong>.`)}
           ${paragraph("Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe reste inchangé.")}`,
        ),
        text: `${greeting}\n\nRéinitialisation de votre mot de passe ${BRAND}.\nRéférence de réinitialisation : ${challengeId}\nCode : ${code}\nLe code expire dans ${expires} minutes et ne peut être utilisé qu'une seule fois.\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet email.`,
      };

    case 'password-changed':
      return {
        subject: `Votre mot de passe a été modifié — ${BRAND}`,
        html: layout(
          'Mot de passe modifié',
          'La modification de votre mot de passe est confirmée.',
          `${paragraph(greeting)}
           ${paragraph("Le mot de passe de votre compte vient d'être modifié. Toutes les sessions actives ont été révoquées par sécurité.")}
           <table role="presentation" cellspacing="0" cellpadding="0" style="margin:18px 0;width:100%;">
             ${infoRow('Date', String(data.at ?? new Date().toISOString()))}
             ${data.ip ? infoRow('Adresse IP', String(data.ip)) : ''}
           </table>
           ${paragraph("Si vous n'êtes pas à l'origine de cette modification, contactez immédiatement votre administrateur.")}`,
        ),
        text: `${greeting}\n\nVotre mot de passe ${BRAND} a été modifié. Toutes les sessions actives ont été révoquées.\nDate : ${String(data.at ?? new Date().toISOString())}\n\nSi vous n'êtes pas à l'origine de cette modification, contactez immédiatement votre administrateur.`,
      };

    case 'account-created':
      return {
        subject: `Votre compte ${BRAND} a été créé`,
        html: layout(
          'Votre compte a été créé',
          'Un administrateur a créé votre compte.',
          `${paragraph(greeting)}
           ${paragraph("Un administrateur a créé votre compte sur la plateforme. Utilisez la procédure « Mot de passe oublié » pour définir votre mot de passe.")}
           <table role="presentation" cellspacing="0" cellpadding="0" style="margin:18px 0;width:100%;">
             ${infoRow('Email', String(data.email ?? ''))}
             ${infoRow('Rôle', String(data.role ?? ''))}
           </table>
           <div style="margin:26px 0;">
             <a href="${escapeHtml(appUrl)}" style="display:inline-block;background:${PRIMARY};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:9px;font-size:14px;font-weight:600;">Accéder à la plateforme</a>
           </div>`,
        ),
        text: `${greeting}\n\nUn administrateur a créé votre compte ${BRAND} (${String(data.email ?? '')}, rôle ${String(data.role ?? '')}).\nDéfinissez votre mot de passe via « Mot de passe oublié » : ${appUrl}`,
      };

    case 'security-alert':
      return {
        subject: `Alerte de sécurité — ${BRAND}`,
        html: layout(
          'Alerte de sécurité',
          'Une activité inhabituelle a été détectée.',
          `${paragraph(greeting)}
           ${paragraph(escapeHtml(String(data.message ?? 'Une activité inhabituelle a été détectée sur votre compte.')))}
           <table role="presentation" cellspacing="0" cellpadding="0" style="margin:18px 0;width:100%;">
             ${infoRow('Date', String(data.at ?? new Date().toISOString()))}
             ${data.ip ? infoRow('Adresse IP', String(data.ip)) : ''}
           </table>
           ${paragraph("Par précaution, nous vous recommandons de modifier votre mot de passe et de vérifier vos sessions actives.")}`,
        ),
        text: `${greeting}\n\n${String(data.message ?? 'Une activité inhabituelle a été détectée sur votre compte.')}\nDate : ${String(data.at ?? new Date().toISOString())}\n\nModifiez votre mot de passe et vérifiez vos sessions actives.`,
      };

    default: {
      const exhaustive: never = template;
      throw new Error(`Unknown mail template: ${String(exhaustive)}`);
    }
  }
}
