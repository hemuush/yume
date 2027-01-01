import { StyleSheet } from 'react-native';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { theme } from '@/constants/theme';
import { listScreenStyles } from '@/features/shared/listScreenStyles';
import { SECTION_TITLE } from '@/constants/textStyles';
import { ROW_GAP, ROW_TEXT } from '@/components/rowMetrics';
import { SCREEN, tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

const GRID_GAP = 8;
/** The side padding of a tile of colours or icons: less than a tile of words, each choice has air of its own. */
const CHOICE_INSET = 8;
/** How many choices stand in a row on a screen this wide, each with a full 44 to touch. */
export const choiceColumns = (width: number) =>
  Math.max(4, Math.min(6, Math.floor((width - 2 * (SCREEN.gutter + CHOICE_INSET)) / 44)));

// Shared by the Categories screen, its list section (CategorySection /
// CategoryTile) and AddCategoryModal.
export const styles = themedStyles(() =>
  StyleSheet.create({
    ...listScreenStyles(),
    screenIntro: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap, marginBottom: 8 },
    archiveTitle: { ...SECTION_TITLE, marginBottom: 8 },
    searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    results: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 8,
    },
    categorySearch: { flex: 1, minWidth: 0 },
    categoryList: { ...tile(), marginHorizontal: SCREEN.gutter },
    categoryDivider: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    grid: { ...tile(), marginHorizontal: SCREEN.gutter },
    gridCard: { flexDirection: 'row', alignItems: 'center' },
    gridBody: {
      flex: 1,
      minWidth: 0,
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      paddingVertical: theme.space.row,
    },
    gridMore: { width: 44, minHeight: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
    gridPanel: { paddingStart: ROW_TEXT, paddingBottom: 8 },
    unusedTile: { marginTop: 12 },
    unused: { minHeight: 48, flexDirection: 'row', alignItems: 'center', columnGap: 8 },
    unusedText: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    panelActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
    parentEdit: { minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center' },
    tileNested: { minHeight: 48 },
    parentEditText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.link,
    },
    categoryRowShell: { flexDirection: 'row', alignItems: 'center', marginRight: -12 },
    categoryMore: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    collectionAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      alignSelf: 'flex-start',
    },
    archivedLink: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      minHeight: 46,
      minWidth: 46,
    },
    collectionActionText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    tile: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      paddingVertical: theme.space.row,
      columnGap: ROW_GAP,
    },
    tileText: { flex: 1, minWidth: 0 },
    tileCount: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    tileUses: { maxWidth: '45%', fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
    tileName: {
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
      fontFamily: theme.font.bodyMedium,
    },
    identityRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
    // FormInput ends in a 12 dp margin of its own and its field is 48 dp tall: 16 puts the disc's middle on the field's.
    identityDisc: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    identityName: { flex: 1, minWidth: 0 },
    appearance: {
      marginVertical: 8,
      marginBottom: 12,
    },
    pickerLabel: GROUP_LABEL,
    // The colours on one tile, the icons on another, each in even columns across it.
    choices: { ...tile(), paddingHorizontal: CHOICE_INSET, paddingVertical: 10, marginBottom: 12 },
    choiceGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: GRID_GAP },
    choiceGridMore: { paddingTop: GRID_GAP },
    choiceCell: { alignItems: 'center' },
    iconChoice: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 22,
    },
    iconChoiceActive: { backgroundColor: theme.colors.picked },
    moreIcons: {
      minHeight: 44,
      marginTop: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    moreIconsText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    colorSwatch: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: theme.radius.pill,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    colorSwatchFill: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    colorSwatchActive: { borderColor: theme.colors.data },
    parentChip: {
      minHeight: 48,
      maxWidth: '100%',
      justifyContent: 'center',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
    },
    parentChipOn: { backgroundColor: theme.colors.picked },
    parentChipTextOn: { color: theme.colors.onPicked },
    parentChipText: {
      flexShrink: 1,
      fontSize: 13,
      fontFamily: theme.font.bodyMedium,
      color: theme.colors.textPrimary,
    },
  })
);
