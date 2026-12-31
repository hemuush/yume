import { useId } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FigureBlock } from '@/features/shared/FigureBlock';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { noBreak } from '@/lib/keepTogether';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The top of a goal's overview: the goal's name over the saved amount, what it is under it, a line of progress, and
 * under that what is left and by when, with the pace status on the right and the monthly pace below.
 */
export function GoalHero({
  name,
  kicker,
  saved,
  fraction,
  toGo,
  date,
  status,
  perMonth,
  reached = false,
}: {
  name: string;
  kicker: string;
  /** The saved amount, already formatted (or masked). */
  saved: string;
  /** 0–1, how far the goal has got; 0 while amounts are hidden. */
  fraction: number;
  /** Leads the line under the bar: "₹9,500" (then "to go") or a plain "Target reached". Omitted while hidden. */
  toGo?: { figure: string } | { reached: true };
  /** The target date, already formatted. */
  date?: string;
  /** "Ahead", "Behind", "Past target date" … on the right of that line. */
  status?: string;
  /** "₹3,167 a month to stay on track", or "to catch up". */
  perMonth?: string;
  /** The target is met (and amounts are shown): the figure and its line turn green. */
  reached?: boolean;
}) {
  // This line only: each opening starts at its own figure, then a change glides.
  const barKey = useId();
  return (
    <FigureBlock inSheet label={name} figure={saved} sub={kicker} tone={reached ? 'good' : 'ink'}>
      <View style={styles.progress}>
        <ProgressRule
          animKey={barKey}
          pct={fraction * 100}
          color={reached ? theme.colors.incomeText : undefined}
        />
        {(toGo || date || status) && (
          <View style={styles.line}>
            <Text style={styles.caption}>
              {toGo &&
                ('figure' in toGo ? (
                  <>
                    <Text style={styles.figure}>{toGo.figure}</Text> to go
                  </>
                ) : (
                  <Text style={styles.figure}>Target reached</Text>
                ))}
              {toGo && date ? ' · ' : ''}
              {date ? noBreak(`by ${date}`) : ''}
            </Text>
            {!!status && <Text style={[styles.caption, styles.status]}>{status}</Text>}
          </View>
        )}
      </View>
      {!!perMonth && <Text style={styles.perMonth}>{perMonth}</Text>}
    </FigureBlock>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    progress: { marginTop: 22, marginHorizontal: 24 },
    line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 4, marginTop: 9 },
    caption: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    figure: {
      fontFamily: theme.font.bodyMedium,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    status: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },
    perMonth: {
      marginTop: 10,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
