import { Types } from 'mongoose';
import { BusinessException } from '../exceptions/business.exception.js';

export function isObjectIdLike(value: unknown): boolean {
  return typeof value === 'string' && Types.ObjectId.isValid(value);
}

/** Converts a validated id to an ObjectId or throws a 400. */
export function toObjectId(value: string, label = 'Identifiant'): Types.ObjectId {
  if (!Types.ObjectId.isValid(value)) {
    throw new BusinessException('VALIDATION_ERROR', `${label} invalide.`);
  }
  return new Types.ObjectId(value);
}

export function optionalObjectId(value?: string | null): Types.ObjectId | undefined {
  if (!value) return undefined;
  return toObjectId(value);
}

export function objectIdArray(values?: string[] | null): Types.ObjectId[] {
  if (!values) return [];
  return values.map((value) => toObjectId(value));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
