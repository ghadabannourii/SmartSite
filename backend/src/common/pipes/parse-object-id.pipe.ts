import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';

/** Validates and normalises an ObjectId route parameter. */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value !== 'string' || !Types.ObjectId.isValid(value)) {
      throw new BadRequestException('Identifiant invalide.');
    }
    return value;
  }
}

export function isObjectId(value: unknown): value is Types.ObjectId {
  return typeof value === 'object' && value !== null && Types.ObjectId.isValid(value as Types.ObjectId);
}
