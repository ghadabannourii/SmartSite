import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const PASSWORD_RESET_TICKET_MODEL = 'PasswordResetTicket';

export interface PasswordResetTicket {
  userId: Types.ObjectId;
  ticketHash: string;
  expiresAt: Date;
  usedAt?: Date;
  ip?: string;
  createdAt: Date;
}

export type PasswordResetTicketDocument = HydratedDocument<PasswordResetTicket>;

export const PasswordResetTicketSchema = new Schema<PasswordResetTicket>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ticketHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
    ip: { type: String, maxlength: 80 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'password_reset_tickets', versionKey: false },
);

PasswordResetTicketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
