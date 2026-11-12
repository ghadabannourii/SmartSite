import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { argon2id, hash, verify } from 'argon2';

const DUMMY_PASSWORD = 'Dummy-Password-For-Timing-Equality-123!';

/**
 * Argon2id password hashing. Parameters come from the environment so the cost
 * can be raised without a code change. A verified dummy hash is used for
 * unknown accounts to keep login timing comparable.
 */
@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);
  private dummyHash?: string;

  constructor(private readonly config: ConfigService) {}

  async hash(password: string): Promise<string> {
    return hash(password, {
      type: argon2id,
      memoryCost: this.config.get<number>('argon2.memoryCost') ?? 19_456,
      timeCost: this.config.get<number>('argon2.timeCost') ?? 2,
      parallelism: this.config.get<number>('argon2.parallelism') ?? 1,
    });
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch (error) {
      this.logger.warn(`Password verification failed: ${(error as Error).message}`);
      return false;
    }
  }

  /** Keeps timing roughly constant when the account does not exist. */
  async verifyDummy(password: string): Promise<false> {
    if (!this.dummyHash) {
      this.dummyHash = await this.hash(DUMMY_PASSWORD);
    }
    await this.verify(this.dummyHash, password);
    return false;
  }
}
