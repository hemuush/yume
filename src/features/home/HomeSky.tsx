import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useContentWidth } from '@/components/ColumnFrame';
import { homeInk } from '@/theme/ink';
import { themedStyles } from '@/theme/themedStyles';

/** The drawing the sky is laid out on; it is stretched to the page's width. */
const WIDTH = 480;

/**
 * The soft dawn behind the top of Home: a dome of sky with no edge, fading into the page, a warm light at the right, a
 * dusk one at the left and a pale one where the headline stands. Decorative, and never takes a touch.
 */
export const HomeSky = memo(function HomeSky({ height }: { height: number }) {
  const width = useContentWidth();
  const id = `sky${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const lights = [
    // The sky itself holds its colour past the middle, then lets go into the page.
    { key: 'top', colour: homeInk.skyTop, cx: 240, cy: 40, rx: 420, ry: 340, peak: 1, mid: 0.85 },
    { key: 'dawn', colour: homeInk.skyDawn, cx: 440, cy: 40, rx: 220, ry: 170, peak: 0.95, mid: 0.5 },
    { key: 'dusk', colour: homeInk.skyDusk, cx: 40, cy: 190, rx: 200, ry: 130, peak: 0.5, mid: 0.25 },
    { key: 'light', colour: homeInk.skyLight, cx: 310, cy: 150, rx: 168, ry: 112, peak: 0.75, mid: 0.4 },
  ];
  return (
    <View
      style={[styles.wrap, { height }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={width} height={height} viewBox={`0 0 ${WIDTH} 400`} preserveAspectRatio="none">
        <Defs>
          {lights.map((l) => (
            <RadialGradient key={l.key} id={id + l.key} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={l.colour} stopOpacity={l.peak} />
              <Stop offset="0.55" stopColor={l.colour} stopOpacity={l.mid} />
              <Stop offset="1" stopColor={l.colour} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {lights.map((l) => (
          <Ellipse key={l.key} cx={l.cx} cy={l.cy} rx={l.rx} ry={l.ry} fill={`url(#${id}${l.key})`} />
        ))}
      </Svg>
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({ wrap: { position: 'absolute', top: 0, left: 0, right: 0 } })
);
