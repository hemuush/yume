import { getAddStyle } from '@/db/settings';
import { pushOnce } from '@/lib/pushOnce';

/**
 * The + button: opens Add the way the person chose in Profile (the form, or the chat). A read that fails opens the
 * form: the + button must always work. Links that arrive with a prefill (an entry to edit, a category) go to the
 * form themselves and do not come through here.
 */
export async function openAdd(): Promise<void> {
  const style = await getAddStyle().catch(() => 'form' as const);
  pushOnce(style === 'chat' ? '/add-chat' : '/add-transaction');
}

/**
 * Home's Expense, Income and Transfer buttons: the form with that type picked, or the chat when that is how the person
 * adds entries (the chat works out the type from what they write). A failed read opens the form.
 */
export async function openAddOfType(type: 'expense' | 'income' | 'transfer'): Promise<void> {
  const style = await getAddStyle().catch(() => 'form' as const);
  pushOnce(style === 'chat' ? '/add-chat' : `/add-transaction?type=${type}`);
}
