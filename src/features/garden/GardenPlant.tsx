import { useLayoutEffect, useState } from 'react';
import { Animated } from 'react-native';
import Svg, { Circle, Ellipse, Rect, G } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { chartColor } from '@/lib/categoryTone';
import { onSettingsRestored } from '@/lib/dataEvents';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { GrowthStage } from '@/lib/gardenGrowth';

const STAGES: GrowthStage[] = ['seed', 'sprout', 'sapling', 'bloom'];
const STEM_HEIGHT = [0, 16, 21, 25];
const LEAF_SCALE = [0, 0.55, 0.8, 1];

/** The stage each animated pot last showed while the app was open. */
let lastPlant: { key: string; stage: number } | undefined;
onSettingsRestored(() => {
  lastPlant = undefined;
});

/**
 * One pot's plant in a fixed 44x56 viewBox scaled by `size`: the app icon's sprout redrawn per stage.
 * Always hidden from screen readers: the pot or day it stands in names its stage.
 * `seed` is near-nothing on purpose; with `animKey` a plant reaching a new stage grows once, never on a drop.
 */
export function GardenPlant({
  stage,
  size = 44,
  animKey,
}: {
  stage: GrowthStage;
  size?: number;
  animKey?: string;
}) {
  if (animKey) return <GrowingPlant key={animKey} stage={stage} size={size} animKey={animKey} />;
  return <PlantSvg pos={STAGES.indexOf(stage)} size={size} />;
}

function GrowingPlant({ stage, size, animKey }: { stage: GrowthStage; size: number; animKey: string }) {
  const reduce = useReduceMotion();
  const idx = STAGES.indexOf(stage);
  const [scale] = useState(() => new Animated.Value(1));
  useLayoutEffect(() => {
    const from = lastPlant?.key === animKey ? lastPlant.stage : idx;
    lastPlant = { key: animKey, stage: idx };
    if (reduce || idx <= from) return;

    // Keep the roots planted. The native driver scales one finished drawing.
    scale.setValue(Math.max(0.25, STEM_HEIGHT[from] / STEM_HEIGHT[idx]));
    const animation = Animated.timing(scale, {
      toValue: 1,
      duration: DURATIONS.grow,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start();
    return () => {
      animation.stop();
      scale.setValue(1);
    };
  }, [animKey, idx, reduce, scale]);

  return (
    <Animated.View style={{ transformOrigin: 'bottom center', transform: [{ scale }] }}>
      <PlantSvg pos={idx} size={size} />
    </Animated.View>
  );
}

function PlantSvg({ pos, size }: { pos: number; size: number }) {
  const stemH = STEM_HEIGHT[pos];
  const leafScale = LEAF_SCALE[pos];
  const bloom = pos === STAGES.length - 1;
  const seed = pos === 0;
  const baseY = 56;
  const stemTopY = baseY - stemH;

  return (
    <Svg
      width={size}
      height={(size * 56) / 44}
      viewBox="0 0 44 56"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {seed ? (
        <Circle cx={22} cy={baseY - 3} r={2.6} fill={theme.colors.ink} opacity={0.45} />
      ) : (
        <G>
          <Rect x={21} y={stemTopY} width={2} height={stemH} fill={theme.colors.ink} />
          {bloom && (
            <G>
              {[0, 60, 120, 180, 240, 300].map((angle) => (
                <Ellipse
                  key={angle}
                  cx={22}
                  cy={stemTopY - 7}
                  rx={4}
                  ry={7}
                  fill={theme.colors.today}
                  transform={`rotate(${angle} 22 ${stemTopY})`}
                />
              ))}
              <Circle cx={22} cy={stemTopY} r={4} fill={theme.colors.flatLime} />
            </G>
          )}
          <Ellipse
            cx={22 - 8 * leafScale}
            cy={stemTopY + stemH * 0.42}
            rx={7 * leafScale}
            ry={11 * leafScale}
            fill={chartColor(theme.colors.flatLime)}
            transform={`rotate(-32 ${22 - 8 * leafScale} ${stemTopY + stemH * 0.42})`}
          />
          <Ellipse
            cx={22 + 8 * leafScale}
            cy={stemTopY + stemH * 0.42}
            rx={7 * leafScale}
            ry={11 * leafScale}
            fill={theme.colors.slice.saved}
            transform={`rotate(32 ${22 + 8 * leafScale} ${stemTopY + stemH * 0.42})`}
          />
        </G>
      )}
    </Svg>
  );
}
