import { showAlert } from '@/components/AppDialog';
import { useUndoToast } from '@/components/UndoToast';
import { archiveCategory, deleteCategory, restoreCategory, unarchiveCategory } from '@/db/ledger';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { showPrivacyReminderWarning } from '@/lib/privacyReminderFeedback';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useStableCallback } from '@/hooks/useStableCallback';
import type { Category } from '@/types';
import type { CategoriesSheets } from './categoriesSheetsStore';

/**
 * What the Categories page does to a category outside its form: open its manage sheet (a built-in one only gets a notice),
 * archive, unarchive and delete with an undo. One runs at a time (a double tap never fires twice). The functions keep their
 * identity, so the tiles and sheets that hold them are not redrawn for them.
 */
export function useCategoryActions({
  sheets,
  allCategories,
  reload,
}: {
  sheets: CategoriesSheets;
  allCategories: Category[];
  reload: () => Promise<void>;
}) {
  const { show: showUndo } = useUndoToast();
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  // Archive, Delete and Restore share `runAction`, so a double tap never fires one twice before the sheet closes.
  const guarded = (failTitle: string, action: () => Promise<void>) =>
    runAction(async () => {
      try {
        await action();
      } catch (e) {
        showAlert(failTitle, errorMessage(e));
      }
    });

  const onUnarchive = useStableCallback((cat: Category) => {
    showAlert(
      `Unarchive “${cat.name}”?`,
      `It comes back into pickers. Paused scheduled entries stay paused until you resume them in Scheduled.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unarchive',
          onPress: () =>
            guarded('Couldn’t unarchive category', async () => {
              await unarchiveCategory(cat.id, showPrivacyReminderWarning);
              await reload();
            }),
        },
      ]
    );
  });

  const onArchive = useStableCallback((cat: Category) => {
    // One already archived is not hidden by this.
    const childCount = allCategories.filter((c) => c.parentId === cat.id && !c.archived).length;
    showAlert(
      `Archive “${cat.name}”?`,
      childCount > 0
        ? `Hides it and its ${childCount} subcategor${childCount === 1 ? 'y' : 'ies'} from pickers. Past entries keep them. Any scheduled entries in them are paused until you resume them in Scheduled.`
        : `Hides it from pickers. Past entries keep it. Any scheduled entries in it are paused until you resume them in Scheduled.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: () =>
            guarded('Couldn’t archive category', async () => {
              await archiveCategory(cat.id, showPrivacyReminderWarning);
              await reload();
            }),
        },
      ]
    );
  });

  const runDelete = (cat: Category) =>
    guarded('Couldn’t delete category', async () => {
      const snapshot = await deleteCategory(cat.id, showPrivacyReminderWarning);
      haptics.warn();
      await reload();
      showUndo(`Deleted “${cat.name}”`, async () => {
        await restoreCategory(snapshot, showPrivacyReminderWarning);
        await reload();
      });
    });

  const onDelete = useStableCallback((cat: Category) => {
    // Every delete asks first; one with subcategories says they go too.
    const childCount = allCategories.filter((c) => c.parentId === cat.id).length;
    showAlert(
      `Delete “${cat.name}”?`,
      childCount === 0
        ? 'You can undo this right after.'
        : `This also deletes its ${childCount} subcategor${childCount === 1 ? 'y' : 'ies'}. You can undo this right after.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => runDelete(cat) },
      ]
    );
  });

  // A single-button information notice for a built-in category, not a menu; anything else opens the manage sheet.
  const onManage = useStableCallback((cat: Category) => {
    if (cat.isSystem) {
      // A tap on the row opens its page now, so this is the way to its icon and colour.
      showAlert(
        'Built-in category',
        `Yume files entries under “${cat.name}”, so it can’t be renamed, archived or deleted. Its icon and colour can be changed.`,
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Change them', onPress: () => sheets.edit(cat) },
        ]
      );
      return;
    }
    sheets.manage(cat, false);
  });

  const onManageArchived = useStableCallback((cat: Category) => sheets.manage(cat, true));

  return { onUnarchive, onArchive, onDelete, onManage, onManageArchived };
}
