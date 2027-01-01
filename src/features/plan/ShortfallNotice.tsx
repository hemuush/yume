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
          {gaps.map((gap) => (
            <ShortNote
              key={gap.accountId}
              text={summary(gap, today)}
              detail={`Day starts with ${formatMaskableMoney(gap.availableMinor, {
                currency: gap.currency,
                exact: true,
              })} · Net payments ${formatMoneyExact(gap.dueMinor, gap.currency)}`}
              action={
                gap.canTransfer
                  ? {
                      title: 'Review transfer',
                      onPress: () => {
                        setOpen(false);
                        review(gap);
                      },
                    }
                  : undefined
              }
            />
          ))}
          <Text style={s.foot}>
            Next {PLAN_DAYS} days, from scheduled income and payments linked to an account.
          </Text>
        </ModalSheet>
      )}
    </>
  );
}

/** One account that may run short: how much and when on a tile, with what to do about it. */
function ShortNote({
  text,
  detail,
  action,
}: {
  text: string;
  detail?: string;
  action?: { title: string; onPress: () => void };
}) {
  return (
    <View style={s.note}>
      <IconBadge tone="bad">
        <Feather name="alert-circle" size={ROW_GLYPH} color={badgeInk('bad')} />
      </IconBadge>
      <View style={s.noteWords}>
        <Text style={s.noteText}>{text}</Text>
        {detail ? <Text style={s.detail}>{detail}</Text> : null}
        {action && (
          <ScaleButton
            accessibilityRole="button"
            hitSlop={SLOP}
            style={[screenStyles.pill, s.noteAction]}
            onPress={action.onPress}
          >
            <Text style={screenStyles.pillText}>{action.title}</Text>
          </ScaleButton>
        )}
      </View>
    </View>
  );
}

export function AccountShortfallNote({ gap, onClose }: { gap: AccountShortfall; onClose: () => void }) {
  const today = useToday();
  return (
    <ShortNote
      text={summary(gap, today)}
      action={{
        title: 'Review schedule',
        onPress: () => {
          onClose();
          pushOnce('/recurring');
        },
      }}
    />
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
    noteWords: { flex: 1, minWidth: 0 },
    noteText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.expenseText,
    },
    noteAction: { alignSelf: 'flex-start', marginTop: 10 },
    detail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 2,
      color: theme.colors.textSecondary,
    },
    foot: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
  })
);
