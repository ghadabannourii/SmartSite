import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';

/**
 * Thin wrapper around the native MongoDB connection.
 * Transactions are opt-in (`MONGODB_TRANSACTIONS=true`) because standalone
 * mongod deployments do not support them; every workflow also stays correct
 * without transactions thanks to conditional atomic updates.
 */
@Injectable()
export class DatabaseService {
  private readonly logger = new Logger(DatabaseService.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService,
  ) {}

  get db(): Connection {
    return this.connection;
  }

  get transactionsEnabled(): boolean {
    return this.config.get<boolean>('database.transactions') ?? false;
  }

  /**
   * Runs `work` inside a session when transactions are enabled. Services must
   * still guard every write with a conditional update so the same workflow is
   * safe on a standalone server.
   */
  async withTransaction<T>(
    work: (session: ClientSession | null) => Promise<T>,
  ): Promise<T> {
    if (!this.transactionsEnabled) return work(null);

    const session = await this.connection.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  }

  async ping(): Promise<boolean> {
    if (this.connection.readyState !== 1) return false;
    try {
      await this.connection.db?.admin().ping();
      return true;
    } catch (error) {
      this.logger.error('MongoDB ping failed', error instanceof Error ? error.stack : String(error));
      return false;
    }
  }

  async waitForConnection(timeoutMs = 30_000): Promise<void> {
    const start = Date.now();
    while (this.connection.readyState !== 1) {
      if (Date.now() - start > timeoutMs) {
        throw new Error('MongoDB connection timed out.');
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}
