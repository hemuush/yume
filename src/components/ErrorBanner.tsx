import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View, type TextProps } from 'react-native';
import { Appear } from '@/components/Appear';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { useStacked } from '@/hooks/useStacked';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { SCREEN } from './screenStyles';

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

/** How every failure to load or save looks: a red rule down its side, what failed, why, and Retry at the end. */
export function ErrorNotice({
  title,
  detail,
  onRetry,
  titleRole,
  live,
}: {
  title: string;
  detail?: string | null;
  onRetry?: () => void;
  titleRole: TextProps['accessibilityRole'];
  live?: TextProps['accessibilityLiveRegion'];
}) {
  const stacked = useStacked();
  return (
    <View style={[styles.notice, stacked && styles.noticeStacked]}>
      <View style={styles.bar} />
      <View style={[styles.words, stacked && styles.wordsStacked]}>
        <Text accessibilityRole={titleRole} accessibilityLiveRegion={live} style={styles.title}>
          {title}
        </Text>
        {!!detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
      {onRetry && (
        <PrimaryButton
          title="Retry"
          compact
          variant="secondary"
          textColor={theme.colors.link}
          onPress={onRetry}
          style={styles.retry}
        />
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    notice: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 12,
      rowGap: 10,
      minHeight: 48,
      paddingLeft: 14,
      paddingVertical: 6,
    },
    noticeStacked: { flexDirection: 'column', alignItems: 'flex-start' },
    bar: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: 3,
      borderRadius: 2,
      backgroundColor: theme.colors.expenseText,
    },
    words: { flex: 1, minWidth: 0, gap: 2 },
    wordsStacked: { flex: 0, width: '100%' },
    retry: { minHeight: 36 },
    screen: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap, marginBottom: 4 },
    section: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap, marginBottom: 12 },
    inline: { marginHorizontal: SCREEN.gutter, marginBottom: 12 },
    flush: { marginBottom: 12 },
    title: { fontFamily: theme.font.bodyBold, fontSize: 15, lineHeight: 20, color: theme.colors.expenseText },
    detail: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
  })
);
