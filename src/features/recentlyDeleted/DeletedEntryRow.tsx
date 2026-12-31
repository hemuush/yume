import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import type { DeletedEntry } from '@/db/recentlyDeleted';
import { DaysLeftRing } from '@/features/profile/DaysLeftRing';
import { useStacked } from '@/hooks/useStacked';
import { inParent } from '@/lib/categoryLabel';
import { dayMonthMaybeYear } from '@/lib/dateLabels';
import { gluePiece } from '@/lib/keepTogether';
import { useAccent } from '@/theme/AccentContext';
import { homeInk } from '@/theme/ink';
import { themedStyles } from '@/theme/themedStyles';
import type { Category } from '@/types';

/**
 * One deleted entry: what it was and how long it stays, its amount, and Restore ("Restore to…", with the reason in place
 * of the note, when its account or category is gone and another has to be picked). On a narrow phone or with large text the amount and Restore go below.
 */
export const DeletedEntryRow = memo(function DeletedEntryRow({
  entry,
  category,
  parentName,
  accountName,
  currency,
  sensitive,
  divider,
  disabled,
  restoring,
  onRestore,
}: {
  entry: DeletedEntry;
  category?: Category;
  parentName?: string;
  accountName?: string;
  currency?: string;
  sensitive: boolean;
  divider: boolean;
  /** Something is being restored or emptied: no second one until it is done. */
  disabled: boolean;
  restoring: boolean;
  onRestore: (entry: DeletedEntry) => void;
}) {
  const { secondary } = useAccent();
  const stacked = useStacked();
  const isTransfer = entry.type === 'transfer';
  const title = isTransfer ? 'Transfer' : (category?.name ?? 'Uncategorised');
  const where = entry.note.trim() || accountName || '';
  // Two lines, so a long note can be cut without taking the date and the time left with it: what it was, then when and
  // how long it stays (each piece whole, never split by a wrap).
  const what =
    entry.blockedReason ?? [isTransfer ? undefined : inParent(parentName), where].filter(Boolean).join(' · ');
  const when = entry.blockedReason
    ? null
    : [dayMonthMaybeYear(entry.date), `${entry.daysLeft} day${entry.daysLeft === 1 ? '' : 's'} left`]
        .map(gluePiece)
        .join(' · ');
  const sign = entry.type === 'expense' ? '−' : entry.type === 'income' ? '+' : '';
  return (
    <View style={[h.row, stacked && styles.stacked]}>
      {divider && <View style={h.rowRule} />}
      <DaysLeftRing daysLeft={entry.daysLeft}>
        <CategoryIcon
          name={isTransfer ? 'swap-horizontal' : (category?.icon ?? 'tag')}
          color={isTransfer ? secondary : (category?.color ?? theme.colors.textMuted)}
          square={30}
          size={17}
        />
      </DaysLeftRing>
      <View style={[h.mid, stacked && styles.midStacked]}>
        <Text style={h.title} numberOfLines={2}>
          {title}
        </Text>
        {!!what && (
          <Text style={h.sub} numberOfLines={when ? 1 : 2}>
            {what}
          </Text>
        )}
        {!!when && <Text style={[h.sub, !!what && styles.subNext]}>{when}</Text>}
      </View>
      <View style={[styles.end, stacked && styles.endStacked]}>
        <Text style={[h.amount, entry.type === 'income' && h.income]}>
          {sign}
          <Amount minor={entry.amountMinor} currency={currency} sensitive={sensitive} exact />
        </Text>
        <ScaleButton
          onPress={() => onRestore(entry)}
          disabled={disabled}
          hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Restore ${title}${entry.note ? `, ${entry.note}` : ''}${entry.blockedReason ? `. ${entry.blockedReason}, so pick another` : ''}`}
          accessibilityState={{ disabled, busy: restoring }}
          style={styles.restore}
        >
          <Text style={styles.restoreText}>
            {restoring ? 'Restoring…' : entry.blockedReason ? 'Restore to…' : 'Restore'}
          </Text>
        </ScaleButton>
      </View>
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    stacked: { flexWrap: 'wrap' },
    midStacked: { flexBasis: '60%' },
    end: { alignItems: 'flex-end', gap: 4 },
    endStacked: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      flexWrap: 'wrap',
    },
    // The second line under an entry's title sits right under the first.
    subNext: { marginTop: 0 },
    restore: {
      minHeight: 36,
      justifyContent: 'center',
      minWidth: 64,
      alignItems: 'center',
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    restoreText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: homeInk.link },
  })
);
