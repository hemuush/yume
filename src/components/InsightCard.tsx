import { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Collapsible } from './Collapsible';
import { Text } from './Text';
import { tile } from './screenStyles';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { themedStyles } from '@/theme/themedStyles';
import { FoldChevron } from '@/components/FoldChevron';

/** The white tile the lines of a financial summary stand on. */
export function InsightTile({ children }: { children: ReactNode }) {
  return <View style={insight.tile}>{children}</View>;
}

/** One line of a financial summary, on an `InsightTile`; every one but the first has a fine rule above it (`divider`). */
export function InsightRow({
  label,
  value,
  detail,
  onPress,
  divider = false,
}: {
  label: string;
  value?: string;
  detail?: string;
  onPress?: () => void;
  divider?: boolean;
}) {
  const style = [insight.row, divider && insight.divider];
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
      style={withPressed(style)}
    >
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}

/**
 * Something folded under its own name: a white row with a chevron, and what it holds under that on the page. Inside a tile
 * (`onTile`) the name stands on the tile itself.
 */
export function InsightDisclosure({
  title,
  children,
  initiallyOpen = false,
  onTile = false,
  estimate = 120,
  onToggle,
}: {
  title: string;
  children: ReactNode;
  initiallyOpen?: boolean;
  onTile?: boolean;
  /** Roughly how tall what it holds is, for the first time it opens. */
  estimate?: number;
  onToggle?: () => void;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [warm, setWarm] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        onPressIn={() => setWarm(true)}
        onPress={() => {
          haptics.tap();
          onToggle?.();
          setOpen((v) => !v);
        }}
        style={withPressed([insight.disclosure, !onTile && insight.disclosureTile])}
      >
        <Text style={insight.link}>{title}</Text>
        <FoldChevron open={open} size={16} color={theme.colors.textSecondary} />
      </Pressable>
      <Collapsible open={open} warm={warm} estimate={estimate}>
        <View style={[insight.content, !onTile && insight.contentOnPage]}>{children}</View>
      </Collapsible>
    </View>
  );
}
const insight = themedStyles(() =>
  StyleSheet.create({
    tile: tile(),
    main: { flexGrow: 1, flexBasis: 120, minWidth: 0 },
    caption: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    label: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    rowValue: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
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
      minHeight: 52,
      paddingVertical: theme.space.row,
    },
    divider: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    disclosure: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
      minHeight: 48,
    },
    disclosureTile: { ...tile(), paddingVertical: 0, minHeight: 52 },
    link: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      flexShrink: 1,
    },
    content: { gap: 8, paddingBottom: 14 },
    contentOnPage: { paddingTop: 12 },
  })
);
