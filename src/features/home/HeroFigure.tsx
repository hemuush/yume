import { Pressable } from 'react-native';
import { CountUpAmount } from '@/components/CountUpAmount';
import { Text } from '@/components/Text';
import { useStacked } from '@/hooks/useStacked';
import { formatMoneyDisplay } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { styles } from './hero.styles';

/** The ring the sizes below are drawn for. */
const FULL_RING = 300;

/** The figure shrinks a step as it grows, and with a smaller ring, so a long amount stays clear of the ring. */
function ringFigure(amount: string, ringSize: number) {
  const full = amount.length <= 9 ? 46 : amount.length <= 12 ? 40 : 34;
  const fontSize = Math.round(full * Math.min(1, ringSize / FULL_RING));
  return { fontSize, lineHeight: Math.round(fontSize * 1.22) };
}

/**
 * The month card's figure: what is left (tap for the sum behind it), or, with a day picked on the dial, what that day
 * spent (tap to go back). A screen reader steps the period from it, standing in for the sideways swipe, and picks a day
 * from it, standing in for a tap on the ring.
 */
export function HeroFigure({
  periodKey,
  label,
  amountMinor,
  negative,
  caption,
  ringCaption,
  day,
  withDial,
  ringSize,
  hasSum,
  sumOpen,
  onWarm,
  onToggleSum,
  onClearDay,
  canStepForward,
  onStep,
  onChooseDay,
}: {
  periodKey: string;
  label: string;
  /** Null when nothing has come in or gone out: a dash stands in. */
  amountMinor: number | null;
  negative: boolean;
  /** What the figure is after ("after spending and savings"). */
  caption: string;
  /** The line under the figure inside the ring. */
  ringCaption: string;
  day: { name: string; spentMinor: number } | null;
  withDial: boolean;
  /** How wide the ring around the figure is; left out where the figure stands on its own. */
  ringSize?: number;
  /** There is income, so there is a sum to open. */
  hasSum: boolean;
  sumOpen: boolean;
  onWarm: () => void;
  onToggleSum: () => void;
  onClearDay: () => void;
  canStepForward: boolean;
  onStep: (dir: -1 | 1) => void;
  /** Opens the list of the month's days, a screen reader's way to pick one instead of tapping the ring. */
  onChooseDay?: () => void;
}) {
  const stacked = useStacked();
  const amount = formatMoneyDisplay(day ? day.spentMinor : (amountMinor ?? 0));
  const inRing = ringSize != null;
  const ringText = inRing && ringFigure(amount, ringSize);
  const opensSum = hasSum && !day;
  return (
    <Pressable
      disabled={!hasSum && !day}
      onPressIn={day ? undefined : onWarm}
      onPress={day ? onClearDay : onToggleSum}
      style={withPressed([styles.figureValue, withDial && styles.balanceValue, inRing && styles.dialBalance])}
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
      <Text style={styles.balanceLabel}>{day ? day.name : label}</Text>
      {day ? (
        <Text
          style={[styles.headValue, ringText]}
          numberOfLines={stacked ? undefined : 1}
          adjustsFontSizeToFit={!stacked}
          minimumFontScale={0.5}
        >
          {amount}
        </Text>
      ) : amountMinor != null ? (
        <CountUpAmount
          key={periodKey}
          minor={amountMinor}
          style={[styles.headValue, ringText, negative && styles.headValueNeg]}
          numberOfLines={stacked ? undefined : 1}
          adjustsFontSizeToFit={!stacked}
          minimumFontScale={0.5}
        />
      ) : (
        <Text style={styles.headValue}>—</Text>
      )}
      {inRing && <Text style={styles.dialCaption}>{ringCaption}</Text>}
    </Pressable>
  );
}
