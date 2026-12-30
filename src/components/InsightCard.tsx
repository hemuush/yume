import { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Collapsible } from './Collapsible';
import { Text } from './Text';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { useSheetSurface } from './SheetSurface';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { themedStyles } from '@/theme/themedStyles';

/** Compact financial summaries using the app's existing surfaces and typography. */
export function InsightHeader({
  title,
  subtitle,
  icon,
}: {
  title: string;
  subtitle?: string;
  icon: React.ComponentProps<typeof Feather>['name'];
}) {
  return (
    <View style={insight.header}>
      <View style={insight.icon}>
        <Feather name={icon} size={18} color={theme.colors.textPrimary} />
      </View>
      <View style={insight.main}>
        <Text style={insight.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle && <Text style={insight.caption}>{subtitle}</Text>}
      </View>
    </View>
  );
}
export function InsightStat({ label, value }: { label: string; value: string }) {
  const stacked = useStacked();
  return (
    <View style={[insight.stat, stacked && insight.statStacked]}>
      <Text style={insight.caption}>{label}</Text>
      <Text style={insight.value} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}
export function InsightRow({
  label,
  value,
  detail,
  onPress,
}: {
  label: string;
  value?: string;
  detail?: string;
  onPress?: () => void;
}) {
  const content = (
    <>
      <View style={insight.main}>
        <Text style={insight.label}>{label}</Text>
        {detail && <Text style={insight.caption}>{detail}</Text>}
      </View>
      {value && <Text style={insight.rowValue}>{value}</Text>}
      {onPress && <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />}
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, detail, value].filter(Boolean).join('. ')}
      onPress={onPress}
      style={withPressed(insight.row)}
    >
      {content}
    </Pressable>
  ) : (
    <View style={insight.row}>{content}</View>
  );
}
export function InsightDisclosure({
  title,
  children,
  initiallyOpen = false,
}: {
  title: string;
  children: ReactNode;
  initiallyOpen?: boolean;
}) {
  const inSheet = useSheetSurface();
  const [open, setOpen] = useState(initiallyOpen);
  const [warm, setWarm] = useState(false);
  return (
    <View style={inSheet && insight.sheetDisclosure}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        onPressIn={() => setWarm(true)}
        onPress={() => {
          haptics.tap();
          setOpen((v) => !v);
        }}
        style={withPressed([
          insight.disclosure,
          inSheet && insight.sheetDisclosureHead,
          inSheet && open && insight.sheetDisclosureOpen,
        ])}
      >
        <Text style={insight.link}>{title}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.textSecondary} />
      </Pressable>
      <Collapsible open={open} warm={warm} estimate={120}>
        <View style={[insight.content, inSheet && insight.sheetDisclosureContent]}>{children}</View>
      </Collapsible>
    </View>
  );
}
export const insight = themedStyles(() =>
  StyleSheet.create({
    sheetDisclosure: {
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
      overflow: 'hidden',
      marginVertical: 4,
    },
    sheetDisclosureHead: { paddingHorizontal: 12, minHeight: 48 },
    sheetDisclosureOpen: { backgroundColor: theme.colors.primaryTint },
    sheetDisclosureContent: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
    card: {
      padding: 14,
      gap: 12,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.surfaceAlt,
      marginVertical: 8,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    icon: {
      width: 36,
      height: 36,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    main: { flexGrow: 1, flexBasis: 120, minWidth: 0, gap: 3 },
    title: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
    caption: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    stat: {
      flexGrow: 1,
      flexBasis: 125,
      padding: 12,
      gap: 5,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
    },
    // Larger text or a narrow phone: one figure to a line, so an amount is never cut in two.
    statStacked: { flexBasis: '100%' },
    value: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 22,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    rowValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      flexShrink: 1,
      fontVariant: ['tabular-nums'],
      textAlign: 'right',
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      minHeight: 48,
      paddingVertical: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderSoft,
    },
    disclosure: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      minHeight: 44,
    },
    link: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textSecondary,
      flexShrink: 1,
    },
    content: { gap: 8, paddingBottom: 8 },
  })
);
