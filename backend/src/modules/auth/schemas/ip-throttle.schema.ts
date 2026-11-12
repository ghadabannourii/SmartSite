import { Schema, type HydratedDocument } from 'mongoose';

export const IP_THROTTLE_MODEL = 'IpThrottle';

export interface IpThrottle {
  _id: string;
  count: number;
  windowStart: Date;
  lockedUntil?: Date;
  expiresAt: Date;
}

export type IpThrottleDocument = HydratedDocument<IpThrottle>;

export const IpThrottleSchema = new Schema<IpThrottle>(
  {
    _id: { type: String, required: true },
    count: { type: Number, default: 0, min: 0 },
    windowStart: { type: Date, required: true },
    lockedUntil: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'ip_throttles', versionKey: false },
);

IpThrottleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
