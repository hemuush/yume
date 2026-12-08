import { themeInk } from '@/theme/interactionColors';
import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { screenStyles as h } from '@/components/screenStyles';
import type { ReadyWrap } from '@/features/wrap/wrapWindow';
import { themedStyles } from '@/theme/themedStyles';
import { wrapRange } from '@/features/wrap/wrapData';
import { wrapDateLabel } from '@/lib/wrapPeriods';

const SIZE = 34;

/**
 * Open Wrap from Home. A ready recap is highlighted during its announcement window.
 * Pastel ring = unwatched, plain once seen; with both ready it shows a 2 and asks which to play.
 */
export function WrapButton({
  wraps,
  onPlay,
  onBrowse,
}: {
  wraps: ReadyWrap[];
  onPlay: (wrap: ReadyWrap) => void;
  onBrowse?: () => void;
}) {
  const { accent, secondary } = useAccent();
  const ink = themeInk(accent);
  const [choosing, setChoosing] = useState(false);
  if (wraps.length === 0 && !onBrowse) return null;

  const fresh = wraps.some((w) => !w.seen);
  const nameOf = (w: ReadyWrap) =>
    `${w.period === 'month' ? 'monthly' : 'weekly'} Wrap, ${wrapDateLabel(wrapRange(w))}`;
  const onPress = () => {
    haptics.tap();
    if (wraps.length === 0) onBrowse?.();
    else if (wraps.length === 1) onPlay(wraps[0]);
    else setChoosing(true);
  };
  const disc = (
    <View style={styles.inner}>
      <View style={[styles.play, { backgroundColor: ink }, !fresh && styles.playSeen]}>
        <MaterialCommunityIcons
          name={wraps.length === 0 ? 'chart-box-outline' : 'play'}
          size={16}
          color={fresh ? theme.colors.surface : ink}
          style={styles.playIcon}
        />
      </View>
    </View>
  );

  return (
    <>
      <Pressable
        onPress={onPress}
        hitSlop={6}
        style={withPressed(styles.hit)}
        accessibilityRole="button"
        accessibilityLabel={
          wraps.length === 0
            ? 'Browse Wraps'
            : wraps.length === 1
              ? `Play ${nameOf(wraps[0])}`
              : `Play a Wrap, ${wraps.length} ready`
        }
      >
        {fresh ? (
          <LinearGradient
            colors={[accent, secondary, accent]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.ring}
          >
            {disc}
          </LinearGradient>
        ) : (
          <View style={[styles.ring, styles.ringSeen]}>{disc}</View>
        )}
        {wraps.length > 1 && (
          <View style={[styles.count, { backgroundColor: ink }]}>
            <Text style={styles.countText}>{wraps.length}</Text>
          </View>
        )}
      </Pressable>

      <ModalSheet size="compact" visible={choosing} onClose={() => setChoosing(false)} title="Which Wrap?">
        <View style={styles.card}>
          {wraps.map((w, i) => (
            <Pressable
              key={w.key}
              onPress={() => {
                setChoosing(false);
                onPlay(w);
              }}
              style={withPressed([h.row, i > 0 && h.divider])}
              accessibilityRole="button"
              accessibilityLabel={`Play ${nameOf(w)}, ${formatMoney(w.spentMinor)} spent`}
            >
              <View style={[styles.rowPlay, { backgroundColor: ink }]}>
                <MaterialCommunityIcons
                  name="play"
                  size={18}
                  color={theme.colors.surface}
                  style={styles.playIcon}
                />
              </View>
              <View style={h.mid}>
                <Text style={h.title} numberOfLines={1}>
                  {wrapDateLabel(wrapRange(w))}
                </Text>
                <Text style={h.sub}>{w.period === 'month' ? 'Monthly recap' : 'Weekly recap'}</Text>
              </View>
              <Text style={h.amount}>{formatMoney(w.spentMinor)}</Text>
            </Pressable>
          ))}
        </View>
      </ModalSheet>
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hit: { width: SIZE, height: SIZE },
    ring: {
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      padding: 2,
    },
    ringSeen: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
    },
    inner: {
      flex: 1,
      borderRadius: SIZE / 2,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    play: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: theme.colors.action,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playSeen: { backgroundColor: theme.colors.surfaceAlt },
    // The play triangle's weight sits left of its box; this centres it by eye.
    playIcon: { marginLeft: 2 },
    count: {
      position: 'absolute',
      top: -4,
      right: -5,
      minWidth: 17,
      height: 17,
      paddingHorizontal: 4,
      borderRadius: 9,
      backgroundColor: theme.colors.action,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countText: { fontFamily: theme.font.monoBold, fontSize: 11, color: theme.colors.surface },
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      overflow: 'hidden',
    },
    rowPlay: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: theme.colors.action,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
