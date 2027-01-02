import { Pressable, View } from 'react-native';
import { CountUpAmount } from '@/components/CountUpAmount';
import { Text } from '@/components/Text';
import { useStacked } from '@/hooks/useStacked';
import { formatMoneyDisplay } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { styles } from './hero.styles';

/** A crore's worth still shows whole in the narrower column of a small phone. */
const MIN_SCALE = 0.4;

/**
 * Home's figure: what is left (tap for the sum behind it), or, with a day picked, what that day spent (tap to go
 * back), and the one line under it. Centred across the page, or read from the left beside the month's figures. A
 * screen reader steps the period from it, standing in for the sideways swipe, and picks a day of the month from it.
 */
export function HeroFigure({
  periodKey,
  label,
  amountMinor,
  negative,
  caption,
  line,
  day,
  hasSum,
  sumOpen,
  onToggleSum,
  onClearDay,
  canStepForward,
  onStep,
  onChooseDay,
  beside = false,
}: {
  periodKey: string;
  label: string;
  /** Null when nothing has come in or gone out: a dash stands in. */
  amountMinor: number | null;
  negative: boolean;
  /** What the figure is after ("after spending and savings"). */
  caption: string;
  /** The line under the figure: what it allows a day, or what the picked day is. */
  line: React.ReactNode;
  day: { name: string; spentMinor: number } | null;
  /** There is income, so there is a sum to open. */
  hasSum: boolean;
  sumOpen: boolean;
  onToggleSum: () => void;
  onClearDay: () => void;
  canStepForward: boolean;
  onStep: (dir: -1 | 1) => void;
  /** Opens the list of the month's days, a screen reader's way to pick one. */
  onChooseDay?: () => void;
  /** The month's figures stand beside it. */
  beside?: boolean;
}) {
  const stacked = useStacked();
  const amount = formatMoneyDisplay(day ? day.spentMinor : (amountMinor ?? 0));
  const opensSum = hasSum && !day;
  const side = beside && styles.besideText;
  return (
    <Pressable
      disabled={!hasSum && !day}
      onPress={day ? onClearDay : onToggleSum}
      style={withPressed(styles.figureValue)}
      accessible
      accessibilityRole={hasSum || day ? 'button' : undefined}
      accessibilityState={opensSum ? { expanded: sumOpen } : undefined}
      accessibilityLabel={
        day
          ? `${day.name}, ${amount} spent. Tap to go back`
          : amountMinor != null
            ? `${label}, ${amount}, ${caption}`
            : caption
      }
      accessibilityHint={opensSum ? 'How it adds up' : undefined}
      accessibilityActions={[
        { name: 'decrement', label: 'Previous period' },
        ...(canStepForward ? [{ name: 'increment', label: 'Next period' }] : []),
        ...(onChooseDay ? [{ name: 'chooseDay', label: 'Choose day' }] : []),
      ]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'decrement') onStep(-1);
        else if (e.nativeEvent.actionName === 'increment' && canStepForward) onStep(1);
        else if (e.nativeEvent.actionName === 'chooseDay') onChooseDay?.();
      }}
    >
      <View style={[styles.labelRow, beside && styles.besideRow]}>
        <View style={styles.labelDot} />
        <Text style={[styles.balanceLabel, side]}>{day ? day.name : label}</Text>
      </View>
      {day ? (
        <Text
          style={[styles.headValue, side]}
          numberOfLines={stacked ? undefined : 1}
          adjustsFontSizeToFit={!stacked}
          minimumFontScale={MIN_SCALE}
        >
          {amount}
        </Text>
      ) : amountMinor != null ? (
        <CountUpAmount
          key={periodKey}
          minor={amountMinor}
          style={[styles.headValue, negative && styles.headValueNeg, side]}
          numberOfLines={stacked ? undefined : 1}
          adjustsFontSizeToFit={!stacked}
          minimumFontScale={MIN_SCALE}
        />
      ) : (
        <Text style={[styles.headValue, side]}>—</Text>
      )}
      <Text style={[styles.figureLine, side]}>{line}</Text>
    </Pressable>
  );
}
