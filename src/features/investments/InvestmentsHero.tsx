import { EmptyState } from '@/components/EmptyState';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated from 'react-native-reanimated';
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

/** The ring's side beside the figures, and when larger text puts the figures under it. */
const RING_BESIDE = 152;
const RING_ABOVE = 184;

/**
 * The first card of the Investments page: the holdings as a ring round their return, and beside it what they are worth
 * and the sums that add up to it. With a holding picked, all of it is about that holding. `footer` is the one thing
 * that needs doing, when there is one.
 */
export const InvestmentsHero = memo(function InvestmentsHero({
  portfolio,
  tones,
  rate,
  currency,
  picked,
  onPick,
  footer,
}: {
  portfolio: Portfolio;
  tones: Map<string, HoldingTone>;
  /** The yearly rate; null until there is enough history to work one out. */
  rate: { rate: number; days: number } | null;
  currency: string;
  picked: Holding | null;
  onPick: (id: string | null) => void;
  footer?: React.ReactNode;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked('late');
  const width = useContentWidth() - 2 * SCREEN.gutter;
  const size = stacked ? Math.min(RING_ABOVE, width - 28) : Math.min(RING_BESIDE, width * 0.43);
  const glow = size * 1.36;

  const about = picked ?? portfolio;
  const gain = about.gainMinor;
  const estimated = picked ? !!picked.estimate : portfolio.estimated;
  const money = (minor: number) => formatMaskableMoney(minor, { currency, masked: hideAmounts });
  const tone = hideAmounts || !gain ? 'even' : gain > 0 ? 'up' : 'down';
  const yearly = !picked && !!rate;
  const pct = yearly ? rate!.rate * 100 : about.returnPct;
  const toneStyle = tone === 'up' ? styles.up : tone === 'down' ? styles.down : undefined;
  // The two swatches double as the key to the ring: a slice is what went in, its darker end what was earned.
  const swatch = tones.get(picked?.id ?? portfolio.holdings[0]?.id ?? '');
  const facts = [
    { label: 'Put in', value: money(about.investedMinor), dot: swatch?.fill },
    ...(gain != null
      ? [
          {
            label: gain < 0 && !hideAmounts ? 'Lost' : 'Earned',
            value: `${tone === 'up' ? '+' : tone === 'down' ? '−' : ''}${money(Math.abs(gain))}`,
            dot: gain > 0 ? swatch?.earned : undefined,
            style: toneStyle,
          },
        ]
      : []),
    ...(about.takenOutMinor > 0 ? [{ label: 'Taken out', value: money(about.takenOutMinor) }] : []),
  ] as { label: string; value: string; dot?: string; style?: object }[];

  return (
    <LinearGradient colors={[theme.colors.home.selected, homeInk.panelTop]} style={styles.card}>
      <View style={[styles.main, stacked && styles.mainStacked]}>
        <View>
          <View
            style={[styles.glow, { left: (size - glow) / 2, top: (size - glow) / 2 }]}
            pointerEvents="none"
          >
            <RingGlow size={glow} />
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
              {pct == null ? (
                <Text style={styles.growth}>{picked ? 'No value yet' : 'No gain yet'}</Text>
              ) : (
                <>
                  <Text style={[styles.pct, toneStyle]} numberOfLines={1} adjustsFontSizeToFit>
                    {hideAmounts ? '••%' : formatReturnPct(pct)}
                  </Text>
                  <Text style={styles.growth}>{yearly ? 'a year' : 'so far'}</Text>
                </>
              )}
            </Animated.View>
          </HoldingsRing>
        </View>
        <Animated.View
          key={picked?.id ?? 'all'}
          entering={CONTENT_ENTER}
          style={[styles.side, stacked && styles.sideStacked]}
        >
          <Text style={styles.title} numberOfLines={2}>
            {picked ? picked.name : 'Worth now'}
          </Text>
          {hideAmounts || estimated ? (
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
          )}
          <View style={styles.facts}>
            {facts.map((fact) => (
              <View key={fact.label} style={styles.fact} accessible>
                <View style={[styles.dot, !!fact.dot && { backgroundColor: fact.dot }]} />
                <Text style={styles.label}>{fact.label}</Text>
                <Text style={[styles.value, fact.style]} numberOfLines={1} adjustsFontSizeToFit>
                  {fact.value}
                </Text>
              </View>
            ))}
          </View>
        </Animated.View>
      </View>
      {footer}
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
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
    },
    main: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 14 },
    mainStacked: { flexDirection: 'column', gap: 10 },
    glow: { position: 'absolute' },
    middle: { alignItems: 'center' },
    pct: {
      alignSelf: 'stretch',
      fontFamily: theme.font.bodyBold,
      fontSize: 22,
      lineHeight: 26,
      letterSpacing: -0.4,
      textAlign: 'center',
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    growth: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 15,
      textAlign: 'center',
      color: homeInk.secondary,
    },
    side: { flex: 1, minWidth: 0 },
    sideStacked: { flex: 0, alignSelf: 'stretch' },
    title: { fontFamily: theme.font.bodyMedium, fontSize: 13, lineHeight: 17, color: homeInk.secondary },
    figure: {
      alignSelf: 'stretch',
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.8,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    facts: {
      marginTop: 8,
      paddingTop: 7,
      gap: 5,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    fact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    dot: { width: 8, height: 8, borderRadius: 3 },
    label: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: homeInk.secondary },
    value: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 17,
      textAlign: 'right',
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    up: { color: homeInk.positive },
    down: { color: homeInk.negative },
  })
);
