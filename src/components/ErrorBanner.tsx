import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View, type TextProps } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Appear } from '@/components/Appear';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { useStacked } from '@/hooks/useStacked';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { ROW_GAP, ROW_GLYPH, ROW_ICON } from './rowMetrics';
import { SCREEN, screenStyles, tile } from './screenStyles';

/**
 * How much room the banner leaves around itself: `screen` when the block under it brings its own top margin, `section`
 * when it does not, `inline` when the block above already leaves a gap, `flush` where the page has its own side padding.
 */
export type BannerPlacement = 'screen' | 'section' | 'inline' | 'flush';

/**
 * The error above what a screen could still show: what went wrong, why, and Retry. Like `FormError` it is read
 * out as it appears, since a live region is not reliable for something only just added to the screen. For a plain
 * "Couldn’t load …" use `ScreenLoadError` with `embedded`.
 */
export function ErrorBanner({
  title,
  detail,
  onRetry,
  placement = 'screen',
}: {
  title: string;
  detail?: string | null;
  onRetry?: () => void;
  placement?: BannerPlacement;
}) {
  useEffect(() => {
    void AccessibilityInfo.announceForAccessibility(detail ? `${title}. ${detail}` : title);
  }, [title, detail]);
  return (
    <Appear style={styles[placement]}>
      <ErrorNotice title={title} detail={detail} onRetry={onRetry} titleRole="alert" />
    </Appear>
  );
}

/** How everything that went wrong looks: a tile with a red badge, what failed, why, and Retry at the end. */
export function ErrorNotice({
  title,
  detail,
  onRetry,
  action = 'Retry',
  below = false,
  onTile = false,
  titleRole,
  live,
}: {
  title: string;
  detail?: string | null;
  onRetry?: () => void;
  /** The button's own words, where "Retry" is not what it does. */
  action?: string;
  /** Long words on the button: it stands under the text instead of beside it, as it does at large text. */
  below?: boolean;
  /** It is a row of a tile already, and brings none of its own. */
  onTile?: boolean;
  titleRole?: TextProps['accessibilityRole'];
  live?: TextProps['accessibilityLiveRegion'];
}) {
  const under = useStacked() || below;
  return (
    <View style={[styles.notice, onTile ? styles.onTile : styles.tile]}>
      <IconBadge tone="bad">
        <Feather name="alert-circle" size={ROW_GLYPH} color={badgeInk('bad')} />
      </IconBadge>
      <View style={[styles.body, under && styles.bodyUnder]}>
        <View style={[styles.words, under && styles.wordsUnder]}>
          <Text accessibilityRole={titleRole} accessibilityLiveRegion={live} style={styles.title}>
            {title}
          </Text>
          {!!detail && <Text style={styles.detail}>{detail}</Text>}
        </View>
        {onRetry && <PrimaryButton title={action} compact variant="secondary" onPress={onRetry} />}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    notice: { flexDirection: 'row', columnGap: ROW_GAP },
    tile: { ...tile(), paddingVertical: 12 },
    onTile: { paddingVertical: theme.space.row },
    body: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', columnGap: 12, rowGap: 10 },
    bodyUnder: { flexDirection: 'column', alignItems: 'flex-start' },
    // As tall as the badge at least, so one line of words stands beside its middle.
    words: { flex: 1, minWidth: 0, minHeight: ROW_ICON, justifyContent: 'center', rowGap: 2 },
    wordsUnder: { flex: 0, width: '100%' },
    screen: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap, marginBottom: 4 },
    section: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap, marginBottom: 12 },
    inline: { marginHorizontal: SCREEN.gutter, marginBottom: 12 },
    flush: { marginBottom: 12 },
    title: screenStyles.title,
    detail: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
  })
);
