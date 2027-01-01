import { SCREEN, screenStyles, tile } from '@/components/screenStyles';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH } from '@/components/rowMetrics';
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
import { formatMaskableMoney, formatMoneyExact } from '@/lib/money';
import { dayMonth } from '@/lib/dateLabels';
import { useToday } from '@/hooks/useToday';
import { PLAN_DAYS } from './planOverview';
import type { AccountShortfall } from './accountShortfalls';

/** The pill is 36 tall: the rest of a full touch target lies around it. */
const SLOP = { top: 6, bottom: 6, left: 4, right: 4 };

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
        <IconBadge tone="bad">
          <Feather name="alert-circle" size={ROW_GLYPH} color={badgeInk('bad')} />
        </IconBadge>
        <Text style={s.label}>{title}</Text>
        <Feather name="chevron-right" size={16} color={theme.colors.expenseText} />
      </ScaleButton>
      {open && (
        <ModalSheet visible title="Projected shortfalls" onClose={() => setOpen(false)}>
          <View style={s.body}>
            {gaps.map((gap) => (
              <View key={gap.accountId} style={s.group}>
                <Text style={s.heading}>{summary(gap, today)}</Text>
                <Text style={s.detail}>
                  Day starts with{' '}
                  {formatMaskableMoney(gap.availableMinor, { currency: gap.currency, exact: true })} · Net
                  payments {formatMoneyExact(gap.dueMinor, gap.currency)}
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
              Next {PLAN_DAYS} days, from scheduled income and payments linked to an account.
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
    <View style={s.note}>
      <IconBadge tone="bad">
        <Feather name="alert-circle" size={ROW_GLYPH} color={badgeInk('bad')} />
      </IconBadge>
      <View style={s.noteWords}>
        <Text style={s.noteText}>{summary(gap, today)}</Text>
        <ScaleButton
          accessibilityRole="button"
          hitSlop={SLOP}
          style={[screenStyles.pill, s.noteAction]}
          onPress={() => {
            onClose();
            pushOnce('/recurring');
          }}
        >
          <Text style={screenStyles.pillText}>Review schedule</Text>
        </ScaleButton>
      </View>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    notice: {
      ...tile(),
      marginHorizontal: SCREEN.gutter,
      marginTop: 12,
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      paddingVertical: 8,
    },
    label: { flex: 1, fontFamily: theme.font.bodyMedium, color: theme.colors.expenseText, fontSize: 13 },
    note: {
      ...tile(),
      flexDirection: 'row',
      columnGap: ROW_GAP,
      marginTop: 4,
      marginBottom: 12,
      paddingVertical: 12,
    },
    noteWords: { flex: 1, minWidth: 0, rowGap: 10 },
    noteText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.expenseText,
    },
    noteAction: { alignSelf: 'flex-start' },
    heading: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText, fontSize: 15 },
    detail: { fontFamily: theme.font.body, color: theme.colors.textSecondary, fontSize: 13, lineHeight: 19 },
    body: { gap: 16 },
    group: { gap: 6 },
  })
);
