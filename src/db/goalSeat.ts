import type { AppDb } from './dbTypes';
import { goalColorAt } from '@/lib/goalLook';

/** The colour a new goal gets when none was picked: the next one along, wishes not counted. */
export async function nextGoalColor(db: AppDb): Promise<string> {
  const others = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) n FROM savings_goals g
     WHERE NOT EXISTS (SELECT 1 FROM wishlist_items w WHERE w.goal_id = g.id)`
  );
  return goalColorAt(others?.n ?? 0);
}
