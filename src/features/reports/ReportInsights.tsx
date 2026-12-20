import { useStacked } from '@/hooks/useStacked';
import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';

import { theme } from '@/constants/theme';
import { softTint } from '@/components/softTint';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { MoonPhase } from './MoonPhase';
import type { StoryAction, StoryCard } from './reportsInsights';
import { styles as shared } from './reports.styles';
import { themedStyles, themedValue } from '@/theme/themedStyles';

/** The round mark each read leads with. */
const MARK = 32;

const TONE_HEX = themedValue(() => ({
  coral: theme.colors.slice.free,
  sky: theme.colors.primary,
  lavender: theme.colors.collection.investments,
  mint: theme.colors.slice.saved,
  gold: theme.colors.slice.due,
}));

const ICON: Record<string, React.ComponentProps<typeof Feather>['name']> = {
  leader: 'pie-chart',
  mover: 'trending-up',
  heaviest: 'calendar',
  busiestDay: 'calendar',
  weekends: 'sun',
  frontLoaded: 'fast-forward',
  noSpend: 'moon',
  quiet: 'moon',
  fixed: 'repeat',
  early: 'clock',
};

export function ReportInsights({
  title,
  cards,
  onAction,
}: {
  title: string;
  cards: StoryCard[];
  onAction: (action: StoryAction) => void;
}) {
  const stacked = useStacked();
  const { accent } = useAccent();
  const [expanded, setExpanded] = useState(false);
  // The category breakdown directly above already ranks the spending leaders.
  const others = cards.filter((card) => card.key !== 'leader');
  const insights = others.length ? others : cards;
  const shown = expanded ? insights : insights.slice(0, 2);
  if (!cards.length) return null;
  return (
    <View style={s.block}>
      <Text style={shared.blockTitle}>{title}</Text>
      <View style={s.grid}>
        {shown.map((card) => {
          const headline = card.compact ? card.detail : card.big;
          const label = [card.kicker, headline, !card.compact && card.detail, card.foot, card.cta]
            .filter(Boolean)
            .join('. ');
          const body = (
            <>
              <View style={s.head}>
                <View style={[s.mark, { backgroundColor: softTint(TONE_HEX[card.tone], 0.3) }]}>
                  {card.moonFraction != null ? (
                    <MoonPhase size={24} litFraction={card.moonFraction} accent={accent} />
                  ) : (
                    <Feather
                      name={ICON[card.key.replace(/^pattern-/, '')] ?? 'info'}
                      size={15}
                      color={theme.colors.ink}
                    />
                  )}
                </View>

                <Text style={s.kicker}>{card.kicker}</Text>
                {card.action && (
                  <Feather name="arrow-up-right" size={16} color={theme.colors.textSecondary} />
                )}
              </View>
              <Text style={s.big}>{headline}</Text>
              {!card.compact && !!card.detail && <Text style={s.detail}>{card.detail}</Text>}
              {!!card.foot && <Text style={s.foot}>{card.foot}</Text>}
            </>
          );
          const style = [
            s.tile,
            {
              flexBasis: stacked ? ('100%' as const) : ('48%' as const),
              backgroundColor: softTint(TONE_HEX[card.tone], 0.12),
            },
          ];
          return card.action ? (
            <Pressable
              key={card.key}
              onPress={() => onAction(card.action!)}
              accessibilityRole="button"
              accessibilityLabel={label}
              style={withPressedTint(accent, style)}
            >
              {body}
            </Pressable>
          ) : (
            <View key={card.key} style={style} accessible accessibilityLabel={label}>
              {body}
            </View>
          );
        })}
      </View>
      {insights.length > 2 && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((v) => !v)}
          style={withPressedTint(accent, s.more)}
        >
          <Text style={s.moreText}>
            {expanded ? 'Show fewer insights' : 'Show all ' + insights.length + ' insights'}
          </Text>
          <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.link} />
        </Pressable>
      )}
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    block: { marginBottom: 8 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tile: { flexGrow: 1, borderRadius: 18, padding: 12, gap: 4 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
    more: { minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
    moreText: { fontSize: 13, fontFamily: theme.font.bodyMedium, color: theme.colors.link },
    mark: {
      width: MARK,
      height: MARK,
      borderRadius: MARK / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    big: { fontFamily: theme.font.bodyBold, fontSize: 17, lineHeight: 21, color: theme.colors.textPrimary },
    detail: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    foot: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textMuted },
  })
);
