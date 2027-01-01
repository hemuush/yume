import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SECTION_TITLE, SECTION_GAP } from '@/constants/textStyles';
import { ROW_GAP } from '@/components/rowMetrics';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    sectionTitle: {
      ...SECTION_TITLE,
      marginHorizontal: SCREEN.gutter,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    fileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 52,
      paddingVertical: theme.space.row,
    },
    tileDimmed: { opacity: theme.opacity.disabled },
    fileCopy: { flex: 1, minWidth: 0 },
    fileLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    fileSub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    titleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingRight: SCREEN.gutter,
    },
    seeAll: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    timeline: { overflow: 'hidden' },
    linkAction: { minHeight: 48, justifyContent: 'center' },
  })
);
