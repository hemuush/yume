import { useId } from 'react';
import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { FigureBlock } from '@/features/shared/FigureBlock';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The top of a goal's overview: the goal's name over the saved amount, how far that is and how it is going under it, the
 * line of progress, and what is left, by when and how much a month that takes as three small facts.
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
  /** What is left to save, already formatted. Omitted while hidden, and once the target is met. */
  toGo?: string;
  /** The target date, already formatted. */
  date?: string;
  /** "Ahead", "Behind", "Past target date" … after the kicker. */
  status?: string;
  /** What a month has to bring to make the date, already formatted. */
  perMonth?: string;
  /** The target is met (and amounts are shown): the figure and its line turn green. */
  reached?: boolean;
}) {
  // This line only: each opening starts at its own figure, then a change glides.
  const barKey = useId();
  const facts = [
    toGo && { label: 'To go', value: toGo },
    date && { label: 'By', value: date },
    perMonth && { label: 'A month', value: perMonth },
  ].filter((fact) => !!fact);
  return (
    <FigureBlock
      inSheet
      label={name}
      figure={saved}
      sub={[kicker, status].filter(Boolean).join(' · ')}
      tone={reached ? 'good' : 'ink'}
    >
      <ProgressRule
        animKey={barKey}
        size="figure"
        pct={fraction * 100}
        color={reached ? theme.colors.incomeText : undefined}
        style={styles.progress}
      />
      {facts.length > 0 && <FigureFacts facts={facts} />}
    </FigureBlock>
  );
}

const styles = themedStyles(() => StyleSheet.create({ progress: { marginTop: 24, marginBottom: 6 } }));
