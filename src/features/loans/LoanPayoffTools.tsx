import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { GLASS } from '@/components/Glass';
import { InsightDisclosure } from '@/components/InsightCard';
import { GrowFill } from '@/components/GrowFill';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { payoffMonthShort } from '@/lib/loanPayoff';
import { themedStyles } from '@/theme/themedStyles';
import type { DebtShare } from './loanTotals';
import type { Timeline } from './timelineLayout';

/** The payoff timeline in its own card under the list. Shown only when every borrowed balance has an end date. */
export function LoanPayoffTools({ timeline, shares }: { timeline?: Timeline | null; shares: DebtShare[] }) {
  const complete =
    timeline &&
    timeline.rows.length > 0 &&
    shares.every((share) => timeline.rows.some((row) => row.id === share.id));
  if (!complete) return null;
  return (
    <View style={styles.timeline}>
      <InsightDisclosure title="Payoff timeline">
        <View style={styles.lanes}>
          {timeline.rows.map((row) => (
            <View key={row.id} style={styles.lane}>
              <View style={styles.laneHead}>
                <Text style={styles.laneName}>{row.name}</Text>
                <Text style={styles.laneDate}>{payoffMonthShort(row.endDate)}</Text>
              </View>
              <View style={styles.laneTrack}>
                <GrowFill
                  animKey={`loan-timeline:${row.id}`}
                  pct={row.fraction * 100}
                  style={[styles.laneFill, { backgroundColor: theme.colors.action }]}
                />
              </View>
            </View>
          ))}
          <View
            style={styles.axis}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text style={styles.axisText}>Now</Text>
            {timeline.midYear !== null && <Text style={styles.axisText}>{timeline.midYear}</Text>}
            <Text style={[styles.axisText, styles.axisEnd]}>Debt-free {timeline.endYear}</Text>
          </View>
        </View>
      </InsightDisclosure>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    timeline: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 10,
      paddingHorizontal: 14,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    lanes: { gap: 8, paddingBottom: 10 },
    lane: { gap: 5 },
    laneHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      gap: 6,
    },
    laneName: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      color: theme.colors.textPrimary,
    },
    laneDate: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textMuted },
    laneTrack: {
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.inkWash,
      overflow: 'hidden',
    },
    laneFill: { height: '100%', borderRadius: 4 },
    axis: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: GLASS.edge,
      borderStyle: 'dashed',
      paddingTop: 6,
    },
    axisText: { fontFamily: theme.font.bodyMedium, fontSize: 11, color: theme.colors.textMuted },
    axisEnd: { fontFamily: theme.font.bodyBold, color: theme.colors.incomeText },
  })
);
