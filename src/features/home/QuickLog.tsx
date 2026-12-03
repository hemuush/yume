import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { getRepeatEntries, RepeatEntry } from '@/db/ledger';
import { onTransactionsChanged } from '@/lib/dataEvents';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import { repeatEntryLabel, repeatEntryWhat, useLogAgain } from './useLogAgain';

// Four fit a phone's width at normal text size; more would only scroll.
const SHOWN = 4;

const entryKey = (e: RepeatEntry) => `${e.accountId}:${e.categoryId}:${e.amountMinor}`;

/**
 * Home's row of usual spends, under the Expense / Income / Transfer shortcuts: the spends logged most often in the
 * last 90 days (getRepeatEntries, the same list as the + long-press "Log again" sheet). One tap saves it for today
 * with Undo. Nothing shows until something has been logged at least twice. With amounts hidden, a sensitive entry
 * is left out, as in the sheet.
 */
export function QuickLog() {
  const { hideAmounts } = usePrivacy();
  const [entries, setEntries] = useState<RepeatEntry[]>([]);
  const logAgain = useLogAgain();

  const load = useCallback(async () => {
    try {
      setEntries(await getRepeatEntries(SHOWN, undefined, 'expense'));
    } catch {
      setEntries([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  useEffect(() => onTransactionsChanged(() => void load()), [load]);

  const shown = entries.filter((e) => !hideAmounts || !e.isSensitive);
  if (shown.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}
      accessibilityLabel="Usual spends. Tap one to log it for today."
    >
      <Text style={styles.lead} accessibilityElementsHidden importantForAccessibility="no">
        Log again
      </Text>
      {shown.map((entry) => (
        <Pressable
          key={entryKey(entry)}
          onPress={() => void logAgain(entry)}
          style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`Log ${repeatEntryLabel(entry, hideAmounts)} for today`}
        >
          <CategoryIcon name={entry.categoryIcon} color={entry.categoryColor} size={12} square={22} round />
          <Text style={styles.what} numberOfLines={1}>
            {repeatEntryWhat(entry)}{' '}
            <Text style={styles.amount}>
              {formatMaskableMoney(entry.amountMinor, {
                currency: entry.accountCurrency,
                masked: hideAmounts && entry.isSensitive,
              })}
            </Text>
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    scroll: { marginTop: 8, flexGrow: 0 },
    row: { paddingHorizontal: SCREEN.gutter, gap: 6, alignItems: 'center' },
    lead: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginRight: 2,
    },
    chip: {
      minHeight: 36,
      maxWidth: 200,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingLeft: 6,
      paddingRight: 12,
      borderRadius: 18,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    pressed: { backgroundColor: theme.colors.home.pressed },
    what: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textPrimary },
    amount: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
  })
);
