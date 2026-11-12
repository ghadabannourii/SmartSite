import { Global, Injectable, Logger, Module, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { renderMail, type MailTemplate } from './mail.templates.js';

export interface MemoryMail {
  to: string;
  subject: string;
  html: string;
  text: string;
  sentAt: Date;
}

/**
 * Central mail gateway. The transport is environment-driven:
 *  - smtp    : real delivery (mandatory in production)
 *  - console : writes .html/.json files to var/mail-outbox (development)
 *  - memory  : in-process capture (tests only)
 *
 * OTP codes are never logged, whatever the transport.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private readonly memory: MemoryMail[] = [];
  private transporter?: Transporter;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    if (this.transport() !== 'smtp') return;
    this.transporter = createTransport({
      host: this.config.get<string>('mail.host'),
      port: this.config.get<number>('mail.port') ?? 587,
      secure: this.config.get<boolean>('mail.secure') ?? false,
      auth: this.config.get<string>('mail.user')
        ? {
            user: this.config.get<string>('mail.user'),
            pass: this.config.get<string>('mail.password'),
          }
        : undefined,
    });
    try {
      await this.transporter.verify();
      this.logger.log('SMTP transport ready.');
    } catch (error) {
      this.logger.error(
        'SMTP verification failed — emails will not be delivered until this is fixed.',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  private transport(): 'smtp' | 'console' | 'memory' {
    return this.config.get<'smtp' | 'console' | 'memory'>('mail.transport') ?? 'console';
  }

  async send(
    template: MailTemplate,
    to: string,
    data: Record<string, unknown> = {},
  ): Promise<void> {
    const rendered = renderMail(template, {
      ...data,
      appUrl:
        process.env.APP_URL ??
        process.env.FRONTEND_APP_URL ??
        'http://localhost:5173',
    });
    const from = this.config.get<string>('mail.from') ?? 'SmartSite AI <no-reply@smartsite.local>';
    const transport = this.transport();

    if (transport === 'memory') {
      this.memory.push({ to, ...rendered, sentAt: new Date() });
      return;
    }

    if (transport === 'console') {
      const outbox = path.resolve(this.config.get<string>('mail.outboxDir') ?? 'var/mail-outbox');
      await mkdir(outbox, { recursive: true });
      const base = `${Date.now()}-${randomUUID()}`;
      await writeFile(path.join(outbox, `${base}.html`), rendered.html, 'utf8');
      await writeFile(
        path.join(outbox, `${base}.json`),
        JSON.stringify({ to, from, subject: rendered.subject, text: rendered.text, sentAt: new Date().toISOString() }, null, 2),
        'utf8',
      );
      this.logger.log(`Email "${template}" written to the development outbox.`);
      return;
    }

    if (!this.transporter) {
      this.logger.error('SMTP transport is not initialised.');
      throw new Error('SMTP transport unavailable.');
    }

    await this.transporter.sendMail({
      from,
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  /** Test-only accessor; never exposed by an HTTP endpoint. */
  getMemoryOutbox(): MemoryMail[] {
    return [...this.memory];
  }

  clearMemoryOutbox(): void {
    this.memory.length = 0;
  }
}

@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
