import type { ClientSession, Connection } from 'mongoose';

/**
 * Atomic human-readable business reference.
 * Uses a MongoDB counters collection — never Math.random(), never a race.
 */
export async function nextReference(
  connection: Connection,
  key: string,
  prefix: string,
  session?: ClientSession,
  date = new Date(),
): Promise<string> {
  const counters = connection.collection<{ _id: string; seq: number }>('counters');
  const result = await counters.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session: session ?? undefined },
  );
  const seq = result?.seq ?? 1;
  return `${prefix}-${date.getUTCFullYear()}-${String(seq).padStart(4, '0')}`;
}

export function slugPrefix(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}
