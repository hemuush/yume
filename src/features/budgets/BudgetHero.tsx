import { View, StyleSheet } from 'react-native';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FigureBlock } from '@/features/shared/FigureBlock';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { themedStyles } from '@/theme/themedStyles';
import { stateBar, stateColor, type BudgetRowState } from './budgetRowState';

/**
 * The top of a budget's overview: the category, then the month over what is left (or over) in large figures, how it
 * is doing, the line of what is used with its mark for today, and three small facts.
 */
export function BudgetHero({
  hue,
  icon,
  title,
  kicker,
  status,
  state,
  remaining,
  of,
  pct,
  marker,
  facts,
}: {
  hue: string;
  icon: string;
  title: string;
  /** The month, and that it rolls over. */
  kicker: string;
  /** How it is doing; empty for a month with nothing to say, and once it is over (`of` says so). */
  status: string;
  state: BudgetRowState;
  /** The amount left (or over), already formatted. */
  remaining: string;
  /** "left of ₹6,000" or "over the ₹6,000 limit". */
  of: string;
  /** 0–100, how much of the limit is used. */
  pct: number;
  /** Where an even pace would be today, 0–100; none for a month that is over. */
  marker?: number;
  facts: { label: string; value: string }[];
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.identity}>
        <CategoryIcon name={icon} color={hue} />
        <Text style={styles.title}>{title}</Text>
      </View>
      <FigureBlock
        inSheet
        label={kicker}
        figure={remaining}
        tone={state === 'over' ? 'bad' : state === 'ahead' ? 'warn' : 'ink'}
        sub={
          <View style={styles.line}>
            <Text style={styles.of}>{of}</Text>
            {!!status && (
              <>
                <Text style={styles.of} accessible={false}>
                  ·
                </Text>
                <Text
                  style={[
                    styles.of,
                    state !== 'ok' && styles.status,
                    state !== 'ok' && { color: stateColor(state) },
                  ]}
                >
                  {status}
                </Text>
              </>
            )}
          </View>
        }
      >
        <ProgressRule
          animKey={`budget-overview:${title}`}
          size="figure"
          pct={pct}
          color={stateBar(state)}
          today={marker}
          style={styles.progress}
        />
        <FigureFacts facts={facts} />
      </FigureBlock>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginBottom: 4 },
    identity: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    title: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 5 },
    of: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    status: { fontFamily: theme.font.bodyMedium },
    progress: { marginTop: 24, marginBottom: 6 },
  })
);
