import { useId } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FigureBlock } from '@/features/shared/FigureBlock';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The top of a loan's details: its name over the outstanding amount, its rate, a line of what is repaid, and under it
 * how many EMIs are paid and when it ends.
 */
export function LoanHero({
  title,
  kicker,
  outstanding,
  fraction,
  paid,
  ends,
}: {
  title: string;
  kicker: string;
  /** The amount still owed (or still to come), already formatted. */
  outstanding: string;
  /** 0–1, how much of the schedule is paid. */
  fraction: number;
  /** Leads the line under the bar: "0 of 48" (then "EMIs paid"), or a plain message such as "Loading…". */
  paid: { figure: string } | { message: string };
  /** "Debt-free October 2030" on the right of that line. */
  ends?: string;
}) {
  // This bar only: each opening starts at its own figure, then a change glides.
  const barKey = useId();
  return (
    <FigureBlock inSheet label={title} figure={outstanding} sub={kicker}>
      <View style={styles.progress}>
        <ProgressRule animKey={barKey} pct={fraction * 100} />
        <View style={styles.line}>
          <Text style={styles.caption}>
            {'figure' in paid ? (
              <>
                <Text style={styles.figure}>{paid.figure}</Text> EMIs paid
              </>
            ) : (
              paid.message
            )}
          </Text>
          {!!ends && <Text style={[styles.caption, styles.ends]}>{ends}</Text>}
        </View>
      </View>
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
    ends: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },
  })
);
