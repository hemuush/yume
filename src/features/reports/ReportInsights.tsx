import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { badgeInk, IconBadge, type BadgeTone } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH, ROW_ICON } from '@/components/rowMetrics';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { MoonPhase } from './MoonPhase';
import type { StoryAction, StoryCard } from './reportsInsights';
import { styles as shared } from './reports.styles';
import { themedStyles } from '@/theme/themedStyles';
import { FoldChevron } from '@/components/FoldChevron';

const TONE: Record<StoryCard['tone'], BadgeTone> = { coral: 'warn', sky: 'plain', lavender: 'lavender' };

// "Already spoken for" leads with a moon instead.
const ICON: Record<string, React.ComponentProps<typeof Feather>['name']> = {
  leader: 'pie-chart',
  mover: 'trending-up',
  busiestDay: 'calendar',
  weekends: 'sun',
  frontLoaded: 'fast-forward',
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
  const { accent } = useAccent();
  const [expanded, setExpanded] = useState(false);
  // Breakdown already ranks spending leaders.
  const others = cards.filter((card) => card.key !== 'leader');
  const insights = others.length ? others : cards;
  const shown = expanded ? insights : insights.slice(0, 2);
  if (!cards.length) return null;
  return (
    <View style={s.block}>
      <Text style={shared.blockTitle} accessibilityRole="header">
        {title}
      </Text>
      <View style={shared.tile}>
        {shown.map((card, index) => {
          const label = [card.kicker, card.big, card.detail, card.foot, card.cta].filter(Boolean).join('. ');
          const body = (
            <>
              {index > 0 && <View style={shared.rowRule} />}
              {card.moonFraction != null ? (
                <View style={s.mark}>
                  <MoonPhase size={24} litFraction={card.moonFraction} accent={accent} />
                </View>
              ) : (
                <IconBadge tone={TONE[card.tone]}>
                  <Feather
                    name={ICON[card.key.replace(/^pattern-/, '')] ?? 'info'}
                    size={ROW_GLYPH}
                    color={badgeInk(TONE[card.tone])}
                  />
                </IconBadge>
              )}
              <View style={s.content}>
                <Text style={s.kicker}>{card.kicker}</Text>
                <Text style={s.big}>{card.big}</Text>
                {!!card.detail && <Text style={s.detail}>{card.detail}</Text>}
                {!!card.foot && <Text style={s.foot}>{card.foot}</Text>}
              </View>
              {card.action && <Feather name="chevron-right" size={17} color={theme.colors.link} />}
            </>
          );
          const style = s.tile;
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
          onPress={() => {
            haptics.tap();
            setExpanded((v) => !v);
          }}
          style={withPressedTint(accent, s.more)}
        >
          <Text style={s.moreText}>
            {expanded ? 'Show less' : 'See all ' + insights.length + ' insights'}
          </Text>
          <FoldChevron open={expanded} size={16} color={theme.colors.link} />
        </Pressable>
      )}
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    block: { marginTop: 16, marginBottom: 8 },
    tile: { paddingVertical: 12, flexDirection: 'row', alignItems: 'flex-start', columnGap: ROW_GAP },
    content: { flex: 1, gap: 2 },
    more: { minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
    moreText: { fontSize: 13, fontFamily: theme.font.bodyMedium, color: theme.colors.link },
    mark: {
      width: ROW_ICON,
      height: ROW_ICON,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    big: { fontFamily: theme.font.bodyMedium, fontSize: 15, lineHeight: 20, color: theme.colors.textPrimary },
    detail: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 19, color: theme.colors.textSecondary },
    foot: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 19, color: theme.colors.textMuted },
  })
);
