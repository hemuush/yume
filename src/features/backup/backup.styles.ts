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
    fullWidth: { flexBasis: '100%' },
    fileTiles: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginHorizontal: SCREEN.gutter,
      marginTop: 8,
    },
    fileTile: {
      flex: 1,
      minHeight: 88,
      padding: 12,
      gap: 2,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      ...theme.shadow.card,
    },
    tileDimmed: { opacity: theme.opacity.disabled },
    fileIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      marginBottom: 6,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.selected,
    },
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
    emptyTitle: { fontFamily: theme.font.roundedBold, fontSize: 15, color: theme.colors.textPrimary },
    emptySub: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      lineHeight: 19,
      marginTop: 4,
      textAlign: 'center',
    },
    linkAction: { minHeight: 48, justifyContent: 'center' },
  })
);
