import { View } from 'react-native';
import { Collapsible } from '@/components/Collapsible';
import { formatMaskableMoney, formatMoney, formatMoneyDisplay } from '@/lib/money';
import { forecastMinor } from '@/lib/pace';
import { styles } from './hero.styles';
import type { HeroContent } from './useHeroTurn';
import { WorkingRow } from './WorkingRow';

/** About the height of the sum, so it can start opening before it has been measured. */
const WORKING_ESTIMATE = 200;

/** An amount as it enters the sum: taken off, unless it is negative and so adds. Nothing has no sign. */
const takenOff = (minor: number) =>
  minor === 0 ? formatMoney(0) : `${minor < 0 ? '+' : '−'}${formatMoney(Math.abs(minor))}`;

/** "How it adds up": the sum behind Home's figure, in the sheet that opens over the page. */
export function HeroSum({
  content,
  freeMinor,
  dueMinor,
  hideAmounts,
  open,
  warm,
}: {
  content: HeroContent;
  /** What is left once the bills are off. */
  freeMinor: number;
  /** Bills and EMIs still to pay; 0 leaves their two lines out. */
  dueMinor: number;
  hideAmounts: boolean;
  open: boolean;
  /** A finger is on a control that opens the sum: have it built, so it glides open with the tap. */
  warm: boolean;
}) {
  const {
    incomeMinor,
    carryMinor,
    olderMinor = 0,
    goalsMinor = 0,
    comingMinor = 0,
    laterInMinor = 0,
    refundOverMinor = 0,
    spentMinor,
    savingsMinor,
    surplusMinor,
    pace,
  } = content;
  const masked = `−${formatMaskableMoney(0, { masked: true })}`;
  return (
    // Opens by its own height, so the rows below move with it and never cross it.
    <Collapsible open={open} warm={warm} estimate={WORKING_ESTIMATE}>
      <View style={styles.working}>
        {!hideAmounts && <WorkingRow label="Income" value={formatMoney(incomeMinor)} />}
        {!hideAmounts && carryMinor !== 0 && (
          <WorkingRow
            label="Carried over"
            value={`${carryMinor < 0 ? '−' : '+'}${formatMoney(Math.abs(carryMinor))}`}
          />
        )}
        <WorkingRow label="Spent" value={takenOff(spentMinor - refundOverMinor)} />
        {/* Hidden amounts must not say which way savings went either. */}
        <WorkingRow
          label={!hideAmounts && savingsMinor < 0 ? 'Taken from savings' : 'Saved'}
          value={hideAmounts ? masked : takenOff(savingsMinor)}
        />
        {goalsMinor > 0 && (
          <WorkingRow label="Kept for goals" value={hideAmounts ? masked : takenOff(goalsMinor)} />
        )}
        {comingMinor > 0 && (
          <WorkingRow
            label="Going to savings this month"
            value={hideAmounts ? masked : takenOff(comingMinor)}
          />
        )}
        {!hideAmounts && olderMinor !== 0 && (
          <WorkingRow
            label={olderMinor > 0 ? 'Covered by money you had before' : 'Put back from savings'}
            value={`${olderMinor < 0 ? '−' : '+'}${formatMoney(Math.abs(olderMinor))}`}
          />
        )}
        <WorkingRow label="Left to spend" value={formatMoneyDisplay(surplusMinor)} total />
        {dueMinor > 0 && (
          <>
            <WorkingRow label="Still to pay" value={`−${formatMoney(dueMinor)}`} due />
            <WorkingRow label="Left after bills" value={formatMoneyDisplay(freeMinor)} total />
          </>
        )}
        {!hideAmounts && laterInMinor > 0 && (
          <WorkingRow label="Coming in later, not counted" value={`+${formatMoney(laterInMinor)}`} />
        )}
        {pace && (
          <WorkingRow
            label={`Likely spent by ${pace.byLabel}`}
            value={`about ${formatMoney(forecastMinor(pace.projectedMinor, spentMinor))}`}
          />
        )}
      </View>
    </Collapsible>
  );
}
