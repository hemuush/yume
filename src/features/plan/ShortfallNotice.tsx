import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { pushOnce } from '@/lib/pushOnce';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { formatMoneyExact } from '@/lib/money';
import { dayMonth } from '@/lib/dateLabels';
import { useToday } from '@/hooks/useToday';
import type { AccountShortfall } from './accountShortfalls';

function summary(gap: AccountShortfall, today: string) {
  return (
    gap.name +
    ' may be ' +
    formatMoneyExact(gap.amountMinor, gap.currency) +
    ' short ' +
    (gap.date === today ? 'today' : 'on ' + dayMonth(gap.date))
  );
}

function review(gap: AccountShortfall) {
  pushOnce({
    pathname: '/add-transaction',
    params: { type: 'transfer', toAccountId: gap.accountId, amount: String(gap.amountMinor) },
  });
}

export function ShortfallNotice({ gaps, today }: { gaps: AccountShortfall[]; today: string }) {
  const [open, setOpen] = useState(false);
  const first = gaps[0];
  if (!first) return null;
  const title = summary(first, today) + (gaps.length > 1 ? ' · +' + (gaps.length - 1) + ' more' : '');
  return (
    <>
      <ScaleButton
        style={s.notice}
        accessibilityLabel={title + '. Review projected shortfalls'}
        accessibilityRole="button"
        onPress={() => setOpen(true)}
      >
        <Feather name="alert-circle" size={16} color={theme.colors.expenseText} />
        <Text style={s.label}>{title}</Text>
        <Feather name="chevron-right" size={16} color={theme.colors.expenseText} />
      </ScaleButton>
      {open && (
        <ModalSheet visible title="Projected shortfalls" onClose={() => setOpen(false)}>
          <View style={s.body}>
            <Text style={s.detail}>
              First shortfall per account in the next 30 days. Based on scheduled payments and expected income
              by day’s end. Payment times can vary.
            </Text>
            {gaps.map((gap) => (
              <View key={gap.accountId} style={s.group}>
                <Text style={s.heading}>{summary(gap, today)}</Text>
                <Text style={s.detail}>
                  Day starts with {formatMoneyExact(gap.availableMinor, gap.currency)} · Net payments{' '}
                  {formatMoneyExact(gap.dueMinor, gap.currency)}
                </Text>
                {gap.canTransfer && (
                  <PrimaryButton
                    compact
                    variant="secondary"
                    title="Review transfer"
                    onPress={() => {
                      setOpen(false);
                      review(gap);
                    }}
                  />
                )}
              </View>
            ))}
            <Text style={s.detail}>
              Only payments linked to an account are included. Check your bank before recording a transfer in
              Yume.
            </Text>
          </View>
        </ModalSheet>
      )}
    </>
  );
}

export function AccountShortfallNote({ gap, onClose }: { gap: AccountShortfall; onClose: () => void }) {
  const today = useToday();
  return (
    <View style={s.group}>
      <Text style={s.heading}>{summary(gap, today)}</Text>
      <PrimaryButton
        compact
        variant="secondary"
        title="Review schedule"
        onPress={() => {
          onClose();
          pushOnce('/recurring');
        }}
      />
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    notice: {
      marginHorizontal: 16,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: theme.colors.expenseTint,
    },
    label: { flex: 1, fontFamily: theme.font.bodyBold, color: theme.colors.expenseText, fontSize: 13 },
    heading: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText, fontSize: 15 },
    detail: { fontFamily: theme.font.body, color: theme.colors.textSecondary, fontSize: 13, lineHeight: 19 },
    body: { gap: 16 },
    group: { gap: 6 },
  })
);
