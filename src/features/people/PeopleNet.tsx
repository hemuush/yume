import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import {
  SummaryCard,
  SummarySide,
  SummarySplit,
  SummaryTop,
  summaryFigureBig,
} from '@/components/SummaryCard';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

/**
 * Friends & Family's first card: the net of what you're owed against what you owe, then a bar split between
 * the two sides with each total and how many people are on it.
 */
export function PeopleNet({
  netMinor,
  owedToYouMinor,
  youOweMinor,
  owedCount,
  oweCount,
}: {
  netMinor: number;
  owedToYouMinor: number;
  youOweMinor: number;
  owedCount: number;
  oweCount: number;
}) {
  const stacked = useStacked();
  const color =
    netMinor > 0
      ? theme.colors.incomeText
      : netMinor < 0
        ? theme.colors.expenseText
        : theme.colors.textPrimary;
  const people = owedCount + oweCount;
  return (
    <>
      <SummaryCard wash style={styles.card}>
        <SummaryTop
          label={netMinor > 0 ? 'Net, in your favour' : netMinor < 0 ? 'Net, against you' : 'Net, even'}
          figure={
            <Text
              style={[summaryFigureBig, { color }]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            >
              {netMinor > 0 ? '+' : netMinor < 0 ? '−' : ''}
              {formatMoney(Math.abs(netMinor))}
            </Text>
          }
          side={<SummarySide main={`${people} ${people === 1 ? 'open balance' : 'open balances'}`} />}
        />
        <SummarySplit
          parts={[
            { key: 'owed', weight: owedToYouMinor, color: theme.colors.slice.saved },
            { key: 'owe', weight: youOweMinor, color: theme.colors.slice.spent },
          ]}
        />
      </SummaryCard>
      <View style={[styles.sides, stacked && styles.stacked]}>
        <View style={[styles.side, stacked && styles.sideStacked]}>
          <View style={styles.sideHead}>
            <View style={[styles.dot, { backgroundColor: theme.colors.slice.saved }]} />
            <Text style={styles.sideLabel}>Owed to you</Text>
          </View>
          <Text
            style={[styles.sideFigure, { color: theme.colors.incomeText }]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          >
            +{formatMoney(owedToYouMinor)}
          </Text>
          <Text style={styles.sideNote}>{`${owedCount} ${owedCount === 1 ? 'person' : 'people'}`}</Text>
        </View>
        <View style={[styles.side, stacked && styles.sideStacked]}>
          <View style={styles.sideHead}>
            <View style={[styles.dot, { backgroundColor: theme.colors.slice.spent }]} />
            <Text style={styles.sideLabel}>You owe</Text>
          </View>
          <Text
            style={[styles.sideFigure, { color: theme.colors.expenseText }]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          >
            {formatMoney(youOweMinor)}
          </Text>
          <Text style={styles.sideNote}>{`${oweCount} ${oweCount === 1 ? 'person' : 'people'}`}</Text>
        </View>
      </View>
    </>
  );
}

// The screen's content already clears the header with the usual gap, so the card adds none of its own.
const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginTop: 0, marginBottom: 10 },
    sides: { flexDirection: 'row', gap: 10, marginHorizontal: SCREEN.gutter, marginBottom: 6 },
    stacked: { flexDirection: 'column' },
    sideStacked: { flexGrow: 0, flexBasis: 'auto' },
    side: {
      flexGrow: 1,
      flexBasis: 0,
      minWidth: 0,
      padding: 12,
      borderRadius: 18,
      borderColor: theme.colors.home.edge,
      borderWidth: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.home.surface,
    },
    sideHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    sideLabel: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    sideFigure: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 20,
      lineHeight: 25,
      letterSpacing: -0.4,
      fontVariant: ['tabular-nums'],
      marginTop: 6,
    },
    sideNote: { fontFamily: theme.font.body, fontSize: 12.5, color: theme.colors.textMuted, marginTop: 2 },
  })
);
