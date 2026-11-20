import { describe, expect, it } from 'vitest';
import { renderMail } from './mail.templates.js';

const REFERENCE = '507f1f77bcf86cd799439011';

describe('#F7 — reset mail template', () => {
  it('contains the real reference and the one-time code in both formats', () => {
    const mail = renderMail('reset-password', {
      firstName: 'Alice',
      code: '123456',
      challengeId: REFERENCE,
      expiresMinutes: 5,
    });

    expect(mail.html).toContain('Référence de réinitialisation');
    expect(mail.html).toContain(REFERENCE);
    expect(mail.html).toContain('123456');
    expect(mail.text).toContain(`Référence de réinitialisation : ${REFERENCE}`);
    expect(mail.text).toContain('Code : 123456');
  });

  it('escapes HTML special characters in the reference', () => {
    const mail = renderMail('reset-password', {
      code: '123456',
      challengeId: '"><img src=x onerror=alert(1)>',
    });

    expect(mail.html).not.toContain('<img');
    expect(mail.html).toContain('&lt;img');
    expect(mail.html).toContain('&quot;&gt;');
  });
});
