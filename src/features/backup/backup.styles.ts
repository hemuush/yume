import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SECTION_TITLE, SECTION_GAP } from '@/constants/textStyles';
import { SCREEN, errorBannerStyles } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    ...errorBannerStyles(),
    container: { flex: 1, backgroundColor: theme.colors.background },
    sectionTitle: {
      ...SECTION_TITLE,
      marginHorizontal: SCREEN.gutter,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    statusSkeleton: { marginHorizontal: SCREEN.gutter, padding: 14 },
    fileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 56,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    fileDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    tileDimmed: { opacity: theme.opacity.disabled },
    fileIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.selected,
    },
    fileCopy: { flex: 1, minWidth: 0 },
    fileLabel: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    fileSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    titleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingRight: 20,
    },
    seeAll: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    timeline: { overflow: 'hidden' },
    emptyCard: { padding: 16, alignItems: 'center' },
    emptyAfter: { marginTop: 12 },
    linkAction: { minHeight: 48, justifyContent: 'center' },
  })
);
