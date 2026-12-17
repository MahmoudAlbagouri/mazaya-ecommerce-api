import { EntityManager } from 'typeorm';

/**
 * Serializes transactions working on the same logical key (a cart, a phone
 * number, an idempotency key). Released automatically on commit / rollback.
 */
export async function advisoryLock(
  manager: EntityManager,
  key: string,
): Promise<void> {
  await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
    key,
  ]);
}
