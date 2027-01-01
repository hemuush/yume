import { ScaleButton } from '@/components/ScaleButton';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { ROW_GAP, ROW_ICON, ROW_TEXT } from '@/features/shared/rowMetrics';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { RowRule } from '@/features/shared/RowRule';

/**
 * A money row, shared by Home's Upcoming and the holdings: a line icon, a name with one quiet line under it, the
 * amount that matters at the right with its note under it, and an optional bar beneath the text. `trailing` is the row's
 * own action (Pay). Large text moves the amount below the name.
 */
export function PlanMoneyRow({
  icon,
  title,
  subtitle,
  value,
  note,
  progress,
  trailing,
  divider,
  highlight,
  onPress,
  accessibilityLabel,
}: {
  icon: React.ReactNode;
  title: string;
  /** Under the name: a line of muted text, or a few. */
  subtitle?: React.ReactNode;
  /** The figure, drawn with `planRowText.value`. */
  value: React.ReactNode;
  /** Under the figure, drawn with `planRowText.note`. */
  note?: React.ReactNode;
  /** A bar under the text: how full (0–100), in what colour, and which bar it is (it glides to a new value). */
  progress?: { pct: number; color?: string; animKey: string };
  trailing?: React.ReactNode;
  divider?: boolean;
  /** A thin mark beside the row (a bill due soon). */
  highlight?: boolean;
  onPress: () => void;
  /** Left out, the row is read from its text. */
  accessibilityLabel?: string;
}) {
  const stacked = useStacked();
  return (
    <ScaleButton
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[s.row, highlight && s.highlight]}
    >
      {divider && <RowRule style={highlight && s.highlightRule} />}
      <View style={s.icon}>{icon}</View>
      <View style={s.body}>
        <View style={[s.line, stacked && s.stacked]}>
          <View style={[s.copy, stacked && s.copyStacked]}>
            <Text style={s.title}>{title}</Text>
            {subtitle}
          </View>
          <View style={[s.figure, stacked && s.figureStacked]}>
            {value}
            {note}
          </View>
        </View>
        {progress && <ProgressRule animKey={progress.animKey} pct={progress.pct} color={progress.color} />}
      </View>
      {trailing}
    </ScaleButton>
  );
}

/** The text roles of a row's subtitle, figure and note, so a list built on it reads the same everywhere. */
export const planRowText = themedStyles(() =>
  StyleSheet.create({
    subtitle: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    value: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      textAlign: 'right',
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    note: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      textAlign: 'right',
      color: theme.colors.textMuted,
    },
    warn: { color: theme.colors.warnInk },
    bad: { color: theme.colors.expenseText },
    good: { color: theme.colors.incomeText },
  })
);

const s = themedStyles(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      paddingVertical: theme.space.row,
      minHeight: 54,
    },
    // A coral rule in the margin marks a bill due soon, instead of a panel; the row itself does not move.
    highlight: {
      marginLeft: -12,
      paddingLeft: 10,
      borderLeftWidth: 2,
      borderLeftColor: theme.colors.today,
    },
    highlightRule: { left: ROW_TEXT + 10 },
    icon: { width: ROW_ICON, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, gap: 7 },
    line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
    copy: { flex: 1, minWidth: 0, gap: 2 },
    // In a column `flex: 1` is a height of nothing inside a folding panel (a fixed height): the lines overlapped.
    copyStacked: { flex: 0, alignSelf: 'stretch' },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    figure: { flexShrink: 1, alignItems: 'flex-end', gap: 2 },
    figureStacked: { alignItems: 'flex-start' },
  })
);
