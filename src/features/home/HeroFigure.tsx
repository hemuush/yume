import { Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { homeInk } from '@/theme/ink';
import { CountUpAmount } from '@/components/CountUpAmount';
import { Text } from '@/components/Text';
import { useStacked } from '@/hooks/useStacked';
import { formatMoneyDisplay } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { styles } from './hero.styles';

/** The figure shrinks a step as it grows, so a long amount stays inside the ring. */
function ringFontSize(amount: string): number {
  if (amount.length <= 7) return 30;
  if (amount.length === 8) return 27;
  return amount.length === 9 ? 24 : 21;
}

/**
 * The month card's figure: what is left (tap for the sum behind it), or, with a day picked on the dial, what that day
 * spent (tap to go back). A screen reader steps the period from it, standing in for the sideways swipe.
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
  inRing,
  hasSum,
  sumOpen,
  onWarm,
  onToggleSum,
  onClearDay,
  canStepForward,
  onStep,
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
  inRing: boolean;
  /** There is income, so there is a sum to open. */
  hasSum: boolean;
  sumOpen: boolean;
  onWarm: () => void;
  onToggleSum: () => void;
  onClearDay: () => void;
  canStepForward: boolean;
  onStep: (dir: -1 | 1) => void;
}) {
  const stacked = useStacked();
  const amount = formatMoneyDisplay(day ? day.spentMinor : (amountMinor ?? 0));
  const ringText = inRing && [styles.dialAmount, { fontSize: ringFontSize(amount) }];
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
      ]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'decrement') onStep(-1);
        else if (e.nativeEvent.actionName === 'increment' && canStepForward) onStep(1);
      }}
    >
      {inRing && opensSum ? (
        // In the ring this is the way to the sum, so an arrow says it opens.
        <View style={styles.dialLabelRow}>
          <Text style={[styles.balanceLabel, styles.dialLabel]}>{label}</Text>
          <Feather name={sumOpen ? 'chevron-up' : 'chevron-down'} size={14} color={homeInk.secondary} />
        </View>
      ) : (
        <Text style={[styles.balanceLabel, inRing && styles.dialLabel]}>{day ? day.name : label}</Text>
      )}
      {day ? (
        <Text
          style={[styles.headValue, ringText]}
          numberOfLines={stacked ? undefined : 1}
          adjustsFontSizeToFit={!stacked}
          minimumFontScale={0.75}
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
          minimumFontScale={0.75}
        />
      ) : (
        <Text style={[styles.headValue, inRing && styles.dialAmount]}>—</Text>
      )}
      {inRing && <Text style={styles.dialCaption}>{ringCaption}</Text>}
    </Pressable>
  );
}
