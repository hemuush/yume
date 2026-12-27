import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { Appear } from '@/components/Appear';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { SCREEN } from './screenStyles';

/**
 * How much room the banner leaves around itself: `screen` when the block under it brings its own top margin, `section`
 * when it does not, `inline` when the block above already leaves a gap, `flush` where the page has its own side padding.
 */
export type BannerPlacement = 'screen' | 'section' | 'inline' | 'flush';

/**
 * The red banner above what a screen could still show: what went wrong, why, and Retry. Like `FormError` it is read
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
    <Appear style={[styles.banner, styles[placement]]}>
      <Text accessibilityRole="alert" style={styles.title}>
        {title}
      </Text>
      {!!detail && <Text style={styles.detail}>{detail}</Text>}
      {onRetry && <PrimaryButton title="Retry" compact variant="secondary" onPress={onRetry} />}
    </Appear>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    banner: {
      padding: 14,
      // Between the title, the line under it and the Retry button.
      gap: 6,
      alignItems: 'flex-start',
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.expenseTint,
      borderWidth: theme.border.thin,
      borderColor: theme.colors.expense,
    },
    screen: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap, marginBottom: 4 },
    section: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap, marginBottom: 12 },
    inline: { marginHorizontal: SCREEN.gutter, marginBottom: 12 },
    flush: { marginBottom: 12 },
    title: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.expenseText },
    detail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
  })
);
