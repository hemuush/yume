import { newId } from '@/lib/id';
import type { DraftPart } from '../splitDraft';
import type { ChatEntry } from './chatEntry';

// The form's URL has no representation for friend details or category splits.
// Only the matching form can take these once, after its accounts and people load.
let pending: { id: string; entry: ChatEntry; parts: DraftPart[] | null } | null = null;

export function prepareChatHandoff(entry: ChatEntry, parts: DraftPart[] | null) {
  pending = { id: newId(), entry, parts };
  return pending.id;
}

export function takeChatHandoff(id?: string) {
  if (!pending || pending.id !== id) return null;
  const result = pending;
  pending = null;
  return result;
}
