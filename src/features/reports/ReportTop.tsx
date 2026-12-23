import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { balanceStyles as balance } from '@/components/BalanceSummary';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

export type TopPart = { key: string; weight: number; color: string };
export type TopFact = { label: string; value: string; color?: string; dot?: string };

export type ReportTopProps = {
  label: string;
  figure: string;
  color?: string;
  /** The coloured start of the line under the figure. */
  change?: { text: string; good: boolean } | null;
  line?: string | null;
  parts?: TopPart[];
  facts?: TopFact[];
  children?: ReactNode;
};

/**
 * The card each Reports tab leads with, in Home's and Budgets' wash:
 * a figure, how it compares, what it is made of as one bar, and up to three facts. History puts its chart inside.
 */
export function ReportTop({ label, figure, color, change, line, parts, facts, children }: ReportTopProps) {
  const stacked = useStacked();
  const compared = [change?.text, line].filter(Boolean).join(' ');
  const spoken = [label, figure, compared].filter(Boolean).join(', ');
  const drawn = parts?.filter((p) => p.weight > 0) ?? [];
  return (
    <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={[balance.card, s.card]}>
      <View accessible accessibilityRole="header" accessibilityLabel={spoken}>
        <Text style={balance.label}>{label}</Text>
        <Text style={[balance.figure, !!color && { color }]} numberOfLines={1} adjustsFontSizeToFit>
          {figure}
        </Text>
        {(change || line) && (
          <Text style={s.line}>
            {change && (
              <Text style={[s.change, { color: change.good ? homeInk.positive : homeInk.negative }]}>
                {change.text}
              </Text>
            )}
            {change && line ? ' ' : ''}
            {line}
          </Text>
        )}
      </View>
      {drawn.length > 0 && (
        <View style={s.rail} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {drawn.map((p) => (
            <View key={p.key} style={[s.part, { flexGrow: p.weight, backgroundColor: p.color }]} />
          ))}
        </View>
      )}
      {children}
      {facts && facts.length > 0 && (
        <View style={[balance.facts, stacked && balance.factsStacked]}>
          {facts.map((f, i) => (
            <View
              key={f.label}
              style={[balance.fact, stacked && balance.factStacked, !stacked && i > 0 && balance.factDivider]}
            >
              <View style={s.key}>
                {f.dot && <View style={[s.dot, { backgroundColor: f.dot }]} />}
                <Text style={balance.factLabel} numberOfLines={1}>
                  {f.label}
                </Text>
              </View>
              <Text
                style={[balance.factValue, !!f.color && { color: f.color }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {f.value}
              </Text>
            </View>
          ))}
        </View>
      )}
    </LinearGradient>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    card: { marginHorizontal: 0 },
    line: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    change: { fontFamily: theme.font.bodyBold },
    rail: { flexDirection: 'row', gap: 2, height: 8, marginTop: 12 },
    part: { flexBasis: 0, flexShrink: 1, minWidth: 3, borderRadius: 4 },
    key: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    dot: { width: 7, height: 7, borderRadius: 4 },
  })
);
