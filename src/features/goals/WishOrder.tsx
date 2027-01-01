import { useRef, useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { FormError } from '@/components/FormError';
import { SCREEN, tile } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { themedStyles } from '@/theme/themedStyles';
import type { WishRow } from './wishlistData';
import { orderWishes } from '@/db/wishlist';
import { useSheetMutation } from '@/hooks/useSheetMutation';
import { haptics } from '@/lib/haptics';
import { DraggableLine } from '@/features/transactions/DraggableLine';
import { dropIndex } from '@/features/transactions/transactions.helpers';

/** The space between two rows: a lifted row and the ones making room for it travel over it too. */
const ROW_GAP = 8;
const PRIORITY: Record<WishRow['priority'], string> = { high: 'High', normal: 'Normal', later: 'Later' };
const STATUS: Record<WishRow['status'], string> = {
  ready: 'Ready',
  saving: 'In progress',
  idea: 'Someday',
  purchased: 'Purchased',
  removed: 'Removed',
};

type Props = {
  items: WishRow[];
  onDrag: (value: boolean) => void;
  cancel: () => void;
  saved: () => Promise<void>;
};
export function WishOrder({ items, onDrag, cancel, saved }: Props) {
  const [rows, setRows] = useState(items);
  const heights = useRef(new Map<string, number>());
  const [from, setFrom] = useState(-1);
  const [to, setTo] = useState(-1);
  const { run, error, pending } = useSheetMutation();
  useEffect(() => () => onDrag(false), [onDrag]);
  const move = (index: number, target: number) => {
    if (
      index === target ||
      rows[target]?.priority !== rows[index].priority ||
      rows[target].status !== rows[index].status
    )
      return;
    const next = [...rows];
    next.splice(target, 0, ...next.splice(index, 1));
    setRows(next);
    haptics.tap();
  };
  const end = (commit: boolean) => {
    if (commit && from >= 0) move(from, to);
    setFrom(-1);
    setTo(-1);
    onDrag(false);
  };
  const [sizes, setSizes] = useState<number[]>([]);
  return (
    <View style={s.body} pointerEvents={pending ? 'none' : 'auto'}>
      <Text accessibilityRole="header" style={s.heading}>
        Arrange wishes
      </Text>
      <Text style={s.intro}>Drag, or use the arrows, within the same priority and status.</Text>
      {rows.map((row, i) => {
        const bounds = (target: number) =>
          rows[target]?.priority === row.priority && rows[target].status === row.status;
        const shift =
          from < 0 ? 0 : i > from && i <= to ? -sizes[from] : i < from && i >= to ? sizes[from] : 0;
        const place = `${PRIORITY[row.priority]} priority · ${STATUS[row.status]}`;
        return (
          <DraggableLine
            key={row.id}
            lifted={from === i}
            shift={shift}
            onHeight={(h) => heights.current.set(row.id, h)}
            onMove={(offset) => {
              if (from >= 0) {
                const next = dropIndex(sizes, from, offset);
                if (bounds(next)) setTo(next);
              }
            }}
            onEnd={() => end(true)}
            onCancel={() => end(false)}
          >
            <View style={s.row}>
              <ScaleButton
                accessibilityRole="button"
                accessibilityLabel={`Reorder ${row.name}, ${place}`}
                style={s.grip}
                delayLongPress={350}
                onLongPress={() => {
                  if (!bounds(i - 1) && !bounds(i + 1)) return;
                  haptics.tap();
                  setSizes(rows.map((w) => (heights.current.get(w.id) ?? 60) + ROW_GAP));
                  setFrom(i);
                  setTo(i);
                  onDrag(true);
                }}
              >
                <Feather name="menu" size={18} color={theme.colors.textMuted} />
                <View style={s.name}>
                  <Text style={s.title} numberOfLines={2}>
                    {row.name}
                  </Text>
                  <Text style={s.hint}>{place}</Text>
                </View>
              </ScaleButton>
              {([-1, 1] as const).map((by) => (
                <ScaleButton
                  key={by}
                  accessibilityRole="button"
                  accessibilityLabel={'Move ' + row.name + (by === 1 ? ' down' : ' up')}
                  disabled={!bounds(i + by)}
                  style={[s.arrow, !bounds(i + by) && s.off]}
                  onPress={() => move(i, i + by)}
                >
                  <Feather
                    name={by === 1 ? 'chevron-down' : 'chevron-up'}
                    size={20}
                    color={theme.colors.link}
                  />
                </ScaleButton>
              ))}
            </View>
          </DraggableLine>
        );
      })}
      <FormError message={error} />
      <View style={s.actions}>
        <PrimaryButton title="Cancel" variant="secondary" style={s.action} onPress={cancel} />
        <PrimaryButton
          title="Save order"
          style={s.action}
          loading={pending}
          onPress={() => void run(() => orderWishes(rows), saved)}
        />
      </View>
    </View>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    body: { gap: ROW_GAP, marginHorizontal: SCREEN.gutter, paddingTop: 8 },
    // Each on a tile of its own, as each is picked up by itself.
    row: { ...tile(), paddingVertical: 0, paddingRight: 4, flexDirection: 'row', alignItems: 'center' },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
    action: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
    name: { flex: 1 },
    grip: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
    heading: SECTION_TITLE,
    intro: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      marginBottom: 4,
      color: theme.colors.textSecondary,
    },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    hint: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    off: { opacity: theme.opacity.limit },
  })
);
