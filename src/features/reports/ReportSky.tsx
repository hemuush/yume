import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import { getScheme } from '@/theme/scheme';

// The illustration stays on the trailing edge. Its sky fades into the solid text area.
export function ReportSky() {
  const night = getScheme() === 'dark';
  const c = theme.colors;
  const light = night ? c.flatLime : c.coral;
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { left: '47%' }]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 192 100" preserveAspectRatio="xMaxYMax meet">
        <Defs>
          <LinearGradient id="reportHorizon" x1="0" y1="0" x2="0" y2="100%">
            <Stop offset="0" stopColor={homeInk.panelTop} />
            <Stop offset="0.22" stopColor={night ? homeInk.panelTop : c.primary} />
            <Stop offset="1" stopColor={night ? homeInk.glow : c.idCoral} />
          </LinearGradient>
          <LinearGradient id="reportMist" x1="0" x2="100%" y1="0" y2="0">
            <Stop offset="0" stopColor={homeInk.panelTop} />
            <Stop offset="0.18" stopColor={homeInk.panelTop} />
            <Stop offset="0.52" stopColor={homeInk.panelTop} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width={192} height={100} fill="url(#reportHorizon)" />
        <Circle cx={128} cy={40} r={32} fill={light} opacity={0.1} />
        <Circle cx={128} cy={40} r={24} fill={light} opacity={0.18} />
        {night ? (
          <Path d="M133 24A17 17 0 1 0 144 46A16 16 0 0 1 133 24" fill={light} />
        ) : (
          <Circle cx={128} cy={40} r={17} fill={light} />
        )}
        {night ? (
          <>
            <Path d="M89 17l1 4 4 1-4 1-1 4-1-4-4-1 4-1z M162 10l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill={c.ink} />
            {[
              [72, 35],
              [107, 12],
              [151, 31],
              [173, 24],
              [104, 39],
              [59, 20],
            ].map(([x, y]) => (
              <Circle key={x} cx={x} cy={y} r={1} fill={c.ink} />
            ))}
          </>
        ) : (
          <>
            <Path
              d="M63 39h39c-2-6-8-7-12-6-4-11-20-8-20 2q-5 0-7 4M145 47h32q-5-5-9-4c-2-9-14-8-16 0q-5 0-7 4"
              fill={c.surface}
              opacity={0.73}
            />
            <Path
              d="M93 17q4 0 6 4 1-4 6-5M80 22q3 0 4 3 2-3 4-3"
              fill="none"
              stroke={c.link}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
          </>
        )}
        <Path
          d="M0 76Q47 34 88 55T151 59Q179 44 192 45V100H0Z"
          fill={night ? c.home.selected : homeInk.glow}
          opacity={0.58}
        />
        <Path d="M0 78Q43 86 88 72T166 64L192 73V100H0Z" fill={night ? homeInk.panelTop : c.primary} />
        <Path d="M0 94Q56 62 101 83T192 72V100H0Z" fill={night ? c.surface : c.link} opacity={0.62} />
        <Path d="M90 100Q139 94 160 77Q179 64 192 64V100Z" fill={night ? c.background : c.link} />
        <Path
          d="M169 75l-7 2 6-11-4 1 7-15 7 13-4 1 6 8-7 1v6h-4zM184 70l-5 1 5-8-3 1 5-12 6 11-3 1 3 5h-5v5h-3z"
          fill={night ? c.background : c.link}
        />
        <Rect width={192} height={100} fill="url(#reportMist)" />
      </Svg>
    </View>
  );
}
