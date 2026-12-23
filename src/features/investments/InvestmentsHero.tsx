import { EmptyState } from '@/components/EmptyState';
import { memo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated from 'react-native-reanimated';
import { BalanceFact } from '@/components/BalanceSummary';
import { CountUpAmount } from '@/components/CountUpAmount';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SCREEN } from '@/components/screenStyles';
import { SummaryCard } from '@/components/SummaryCard';
import { Text } from '@/components/Text';
import { useContentWidth } from '@/components/ColumnFrame';
import { homeInk } from '@/features/home/homeInk';
import { theme } from '@/constants/theme';
import { CONTENT_ENTER } from '@/lib/animation';
import { formatMaskableMoney } from '@/lib/money';
import { formatReturnPct } from '@/lib/investment';
import { usePrivacy } from '@/theme/PrivacyContext';
import type { Holding, Portfolio } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { HoldingsRing, RingGlow } from './HoldingsRing';
import type { HoldingTone } from './holdingTone';

/** The ring's side at most; a narrow phone gets a smaller one. */
const RING_MAX = 266;

/**
 * The first card of the Investments page: the holdings as a ring round what they are worth, then what went in, what
 * came out and what was earned, which add up to it. With a holding picked, all of it is about that holding.
 */
export const InvestmentsHero = memo(function InvestmentsHero({
  portfolio,
  tones,
  rate,
  currency,
  picked,
  onPick,
}: {
  portfolio: Portfolio;
  tones: Map<string, HoldingTone>;
  /** The yearly rate; null until there is enough history to work one out. */
  rate: { rate: number; days: number } | null;
  currency: string;
  picked: Holding | null;
  onPick: (id: string | null) => void;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const { fontScale } = useWindowDimensions();
  const width = useContentWidth() - 2 * SCREEN.gutter;
  const size = Math.min(RING_MAX, width - 28);
  // Larger text would not fit the middle: the name and the amount go under the ring.
  const roomy = fontScale <= 1.2;

  const about = picked ?? portfolio;
  const gain = about.gainMinor;
  const estimated = picked ? !!picked.estimate : portfolio.estimated;
  const money = (minor: number) => formatMaskableMoney(minor, { currency, masked: hideAmounts });
  const signed = (minor: number) => `${minor > 0 ? '+' : minor < 0 ? '−' : ''}${money(Math.abs(minor))}`;
  const tone = hideAmounts || !gain ? 'even' : gain > 0 ? 'up' : 'down';
  const title = picked ? picked.name : 'Worth now';
  const growth =
    gain == null
      ? picked
        ? 'No value yet'
        : 'Update a value to see the gain'
      : hideAmounts
        ? picked || !rate
          ? '••% so far'
          : '••% a year'
        : !picked && rate
          ? `${formatReturnPct(rate.rate * 100).replace('+', '')} a year`
          : about.returnPct != null
            ? `${formatReturnPct(about.returnPct)} so far`
            : '';
  const gainPill = gain != null && (
    <View style={[styles.pill, tone === 'even' && styles.pillEven, tone === 'down' && styles.pillDown]}>
      <Text
        style={[styles.pillText, tone === 'even' && styles.textEven, tone === 'down' && styles.textDown]}
        numberOfLines={1}
      >
        {signed(gain)}
      </Text>
    </View>
  );
  const figure =
    hideAmounts || estimated ? (
      <Text style={styles.figure} numberOfLines={1} adjustsFontSizeToFit>
        {estimated && !hideAmounts ? '≈' : ''}
        {money(about.valueMinor)}
      </Text>
    ) : (
      <CountUpAmount
        minor={about.valueMinor}
        currency={currency}
        style={styles.figure}
        numberOfLines={1}
        adjustsFontSizeToFit
      />
    );
  const facts = [
    { label: 'Put in', value: money(about.investedMinor), color: undefined },
    ...(about.takenOutMinor > 0
      ? [{ label: 'Taken out', value: money(about.takenOutMinor), color: undefined }]
      : []),
    ...(gain != null
      ? [
          {
            label: gain < 0 && !hideAmounts ? 'Lost' : 'Earned',
            value: gain < 0 && !hideAmounts ? money(-gain) : hideAmounts ? money(0) : signed(gain),
            color: tone === 'up' ? homeInk.positive : tone === 'down' ? homeInk.negative : undefined,
          },
        ]
      : []),
  ];
  const showsEarned = !picked && !hideAmounts && portfolio.holdings.some((h) => (h.gainMinor ?? 0) > 0);

  return (
    <LinearGradient
      colors={[theme.colors.home.selected, homeInk.panelTop, homeInk.panelBottom]}
      locations={[0, 0.5, 1]}
      style={styles.card}
    >
      <View style={[styles.glow, { left: (width - 344) / 2, top: size / 2 + 12 - 172 }]} pointerEvents="none">
        <RingGlow size={344} />
      </View>
      <HoldingsRing
        holdings={portfolio.holdings}
        tones={tones}
        pickedId={picked?.id ?? null}
        onPick={onPick}
        size={size}
        plain={hideAmounts}
      >
        <Animated.View key={picked?.id ?? 'all'} entering={CONTENT_ENTER} style={styles.middle}>
          {roomy ? (
            <>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              {figure}
              {gainPill}
              {!!growth && <Text style={styles.growth}>{growth}</Text>}
            </>
          ) : (
            <Text style={styles.growth}>{growth}</Text>
          )}
        </Animated.View>
      </HoldingsRing>
      {!roomy && (
        <View style={styles.under}>
          <Text style={styles.title}>{title}</Text>
          {figure}
          {gainPill}
        </View>
      )}
      {showsEarned && <Text style={styles.legend}>The darker end is what it earned</Text>}
      <View style={[styles.facts, stacked && styles.factsStacked]}>
        {facts.map((fact, i) => (
          <BalanceFact
            key={fact.label}
            label={fact.label}
            value={fact.value}
            color={fact.color}
            divider={i > 0 && !stacked}
          />
        ))}
      </View>
    </LinearGradient>
  );
});

/** What a first-time visitor sees: three steps and one button. */
export function StartTracking({ onAdd }: { onAdd: () => void }) {
  return (
    <SummaryCard wash>
      <EmptyState
        scene="chart"
        title="Start tracking in 3 steps"
        subtitle="Add a holding, record what you invested, then update its value to see your gain or loss."
      >
        <PrimaryButton title="Add your first investment" onPress={onAdd} />
      </EmptyState>
    </SummaryCard>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      paddingTop: 12,
      paddingBottom: 12,
      alignItems: 'center',
      borderRadius: 30,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
    },
    glow: { position: 'absolute' },
    middle: { alignItems: 'center', gap: 3 },
    title: { fontFamily: theme.font.bodyMedium, fontSize: 13, lineHeight: 17, color: homeInk.secondary },
    figure: {
      alignSelf: 'stretch',
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.6,
      textAlign: 'center',
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    pill: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.incomeTint,
    },
    pillEven: { backgroundColor: theme.colors.home.control },
    pillDown: { backgroundColor: theme.colors.expenseTint },
    pillText: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.incomeText,
      fontVariant: ['tabular-nums'],
    },
    textEven: { color: homeInk.secondary },
    textDown: { color: theme.colors.expenseText },
    growth: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      textAlign: 'center',
      color: homeInk.secondary,
    },
    under: { alignItems: 'center', gap: 4, marginTop: 8, paddingHorizontal: 14 },
    legend: { fontFamily: theme.font.body, fontSize: 12, marginTop: 8, color: homeInk.secondary },
    facts: { flexDirection: 'row', alignSelf: 'stretch', marginTop: 10, paddingHorizontal: 14 },
    factsStacked: { flexDirection: 'column', gap: 6 },
  })
);
