import { Pressable, View, type PressableProps } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryIcon } from '@/components/CategoryIcon';
import { JustAddedGlow } from '@/components/JustAddedGlow';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { dayMonth } from '@/lib/dateLabels';
import { investLines, type InvestRole } from '@/lib/investment';
import { keepTogether } from '@/lib/keepTogether';
import { formatMaskableMoney, formatMoney } from '@/lib/money';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import type { Transaction } from '@/types';
import { GLYPH, MARK, styles } from './TimelineDay.styles';
import type { ValueNote } from './transactions.helpers';

/** While selecting: a round tick where an entry's icon is. */
export function Tick({ on }: { on: boolean }) {
  return (
    <View style={[styles.tick, on && styles.tickOn]}>
      {on && <Feather name="check" size={13} color={theme.colors.background} />}
    </View>
  );
}

/** What a line is to a screen reader: a tick box while selecting, else a button. */
export function tickProps(ticked: ReadonlySet<string> | undefined, id: string) {
  return ticked
    ? { accessibilityRole: 'checkbox' as const, accessibilityState: { checked: ticked.has(id) } }
    : { accessibilityRole: 'button' as const };
}

/** Money moved between two of the person's accounts, or into and out of an investment. */
export function TransferLine({
  tx,
  role,
  amount,
  accountName,
  onPress,
  ticked,
  reorder,
}: {
  tx: Transaction;
  /** What it is to an investor; null between ordinary accounts. */
  role: InvestRole | null;
  /** The amount as shown, masked or not. */
  amount: string;
  accountName: (id: string) => string;
  onPress: (tx: Transaction) => void;
  /** While selecting: the ticked entries' ids. */
  ticked?: ReadonlySet<string>;
  /** Hold to lift, and Move up / Move down (see useDayReorder). */
  reorder?: Partial<PressableProps>;
}) {
  const { accent, secondary } = useAccent();
  const stacked = useStacked();
  const from = accountName(tx.accountId);
  const to = accountName(tx.toAccountId!);
  const note = tx.note?.trim();
  // As Home's row: "Transfer" (or the note) over "SBI → Emergency fund". The arrow stays with where it goes: the line
  // wraps after "SBI", never leaving "fund" alone.
  const text = role
    ? investLines(tx, role, accountName)
    : { title: note || 'Transfer', sub: keepTogether(`${from} → ${to}`) };
  const spoken =
    role === 'invest'
      ? `invested in ${to}${tx.ruleId ? ' by SIP' : ''}, from ${from}`
      : role === 'withdraw'
        ? `withdrawn from ${from} to ${to}`
        : `moved from ${from} to ${to}`;
  return (
    <Pressable
      onPress={() => onPress(tx)}
      {...reorder}
      style={withPressedTint(accent, [styles.line, stacked && styles.wrapLine])}
      {...tickProps(ticked, tx.id)}
      accessibilityLabel={`${amount} ${spoken}${note ? `, ${note}` : ''}`}
    >
      <JustAddedGlow ids={[tx.id]} surface="activity" />
      <View style={styles.lead}>
        {ticked ? (
          <Tick on={ticked.has(tx.id)} />
        ) : (
          <CategoryIcon
            name={
              role === 'invest' ? 'trending-up' : role === 'withdraw' ? 'trending-down' : 'swap-horizontal'
            }
            color={secondary}
            square={MARK}
            size={GLYPH}
          />
        )}
      </View>
      <View style={[styles.mid, stacked && styles.wideMid]}>
        <Text style={styles.name}>{text.title}</Text>
        <Text style={styles.sub}>{text.sub}</Text>
      </View>
      <Text style={styles.amount} numberOfLines={1}>
        {amount}
      </Text>
    </Pressable>
  );
}

/** An investment's value updated that day: a quiet line, with what changed since the update before. */
export function ValueNoteLine({
  note,
  name,
  currency,
  masked,
  onPress,
}: {
  note: ValueNote;
  /** The investment's name. */
  name: string;
  currency: string;
  masked: boolean;
  /** Opens the investments page. */
  onPress?: (note: ValueNote) => void;
}) {
  const { accent } = useAccent();
  const stacked = useStacked();
  const value = formatMaskableMoney(note.valueMinor, { masked, currency });
  const change = note.previousMinor == null || masked ? null : note.valueMinor - note.previousMinor;
  const since = note.previousDate ? ` since ${dayMonth(note.previousDate)}` : '';
  return (
    <Pressable
      onPress={onPress ? () => onPress(note) : undefined}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={onPress ? 'Opens your investments' : undefined}
      style={withPressedTint(accent, [styles.line, stacked && styles.wrapLine])}
      accessibilityLabel={`${name} value updated to ${value}${change ? `, ${change < 0 ? 'down' : 'up'} ${formatMoney(Math.abs(change), currency)}${since}` : ''}`}
    >
      <View style={styles.lead}>
        <CategoryIcon name="pencil" color={theme.colors.idGold} square={MARK} size={GLYPH} />
      </View>
      <View style={[styles.mid, stacked && styles.wideMid]}>
        <Text style={styles.name}>
          {name} now worth {value}
        </Text>
        <Text style={styles.sub}>
          Value update
          {change ? ` · ${change < 0 ? '−' : '+'}${formatMoney(Math.abs(change), currency)}${since}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}
