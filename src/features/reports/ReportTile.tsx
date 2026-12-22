import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { homeInk } from '@/features/home/homeInk';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

export type ReportTileProps = {
  label: string;
  value: string;
  note?: string;
  /** Colour of the figure; the usual text colour when left out. */
  color?: string;
  /** A small graphic at the end of the note's line. */
  visual?: ReactNode;
  /** The washed look of the two figures that matter most. */
  lead?: boolean;
  /** Without it the tile is only read, and draws no chevron. */
  onPress?: () => void;
  /** What a screen reader says for a tile that opens something. */
  actionLabel?: string;
};

/** Two to a row; one to a row at large text or on a narrow screen. */
export function ReportTiles({ items }: { items: ReportTileProps[] }) {
  const stacked = useStacked();
  return (
    <View style={s.grid}>
      {items.map((item) => (
        <Tile key={item.label} {...item} stacked={stacked} />
      ))}
    </View>
  );
}

function Tile({
  label,
  value,
  note,
  color,
  visual,
  lead,
  onPress,
  actionLabel,
  stacked,
}: ReportTileProps & { stacked: boolean }) {
  const body = (
    <>
      {lead && (
        <LinearGradient
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          colors={[homeInk.panelTop, homeInk.panelBottom]}
        />
      )}
      <View style={s.head}>
        <Text style={s.label}>{label}</Text>
        {onPress && <Feather name="chevron-right" size={13} color={theme.colors.textMuted} />}
      </View>
      <Text style={[s.value, !!color && { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <View style={s.foot}>
        <Text style={s.note} numberOfLines={2}>
          {note}
        </Text>
        {visual}
      </View>
    </>
  );
  const style = [s.tile, lead && s.lead, stacked ? s.full : s.half];
  if (!onPress)
    return (
      <View style={style} accessible accessibilityLabel={[label, value, note].filter(Boolean).join(', ')}>
        {body}
      </View>
    );
  return (
    <ScaleButton
      style={style}
      accessibilityRole="button"
      accessibilityLabel={actionLabel ?? label}
      accessibilityValue={{ text: [value, note].filter(Boolean).join(', ') }}
      onPress={onPress}
    >
      {body}
    </ScaleButton>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tile: {
      overflow: 'hidden',
      minHeight: 96,
      justifyContent: 'space-between',
      gap: 2,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.home.surface,
    },
    lead: { borderColor: 'transparent' },
    half: { flexGrow: 1, flexBasis: '47%' },
    full: { width: '100%' },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
    label: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
    },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 22,
      lineHeight: 28,
      letterSpacing: -0.4,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    foot: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: 6,
      minHeight: 24,
    },
    note: { flex: 1, fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
  })
);
