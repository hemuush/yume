import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BalanceFact, balanceStyles as balance } from '@/components/BalanceSummary';
import { CountUpAmount } from '@/components/CountUpAmount';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

export type OverviewTone = 'plain' | 'good' | 'warn' | 'bad';

const toneColor = (tone: OverviewTone) =>
  tone === 'good'
    ? theme.colors.incomeText
    : tone === 'warn'
      ? theme.colors.warnInk
      : tone === 'bad'
        ? theme.colors.expenseText
        : homeInk.text;

/**
 * The first card of Budgets, Goals and Investments: a label over one large figure, a short word on how it stands,
 * whatever draws it, and up to three facts under a hairline.
 */
export function Overview({
  label,
  minor,
  currency,
  text,
  tone = 'plain',
  pill,
  pillTone = 'plain',
  facts,
  summary,
  children,
  footer,
}: {
  label: string;
  /** The figure, counted up; `text` replaces it when it must not be (hidden or estimated amounts). */
  minor: number;
  currency?: string;
  text?: string;
  tone?: OverviewTone;
  pill?: string | null;
  pillTone?: OverviewTone;
  facts: { label: string; value: string; tone?: OverviewTone }[];
  /** The whole card as one sentence, when nothing inside it needs its own focus. */
  summary?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const stacked = useStacked();
  const figure = [balance.figure, tone !== 'plain' && { color: toneColor(tone) }];
  return (
    <LinearGradient
      colors={[homeInk.panelTop, homeInk.panelBottom]}
      style={[balance.card, styles.card]}
      accessible={!!summary}
      accessibilityLabel={summary}
    >
      <View style={[balance.lead, stacked && balance.leadStacked]}>
        <View style={balance.leadText}>
          <Text style={balance.label}>{label}</Text>
          {text != null ? (
            <Text style={figure} numberOfLines={1} adjustsFontSizeToFit>
              {text}
            </Text>
          ) : (
            <CountUpAmount
              minor={minor}
              currency={currency}
              style={figure}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            />
          )}
        </View>
        {!!pill && (
          <View style={styles.pill}>
            <Text style={[styles.pillText, { color: toneColor(pillTone) }]}>{pill}</Text>
          </View>
        )}
      </View>
      {children}
      {facts.length > 0 && (
        <View style={[balance.facts, stacked && balance.factsStacked]}>
          {facts.map((fact, i) => (
            <BalanceFact
              key={fact.label}
              label={fact.label}
              value={fact.value}
              color={fact.tone ? toneColor(fact.tone) : undefined}
              divider={i > 0 && !stacked}
            />
          ))}
        </View>
      )}
      {footer}
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { paddingTop: 14, paddingBottom: 12 },
    pill: {
      flexShrink: 1,
      marginTop: 2,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: theme.colors.home.surface,
    },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12 },
  })
);
