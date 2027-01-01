import { pushOnce } from '@/lib/pushOnce';
import { HeaderIconButton } from '@/components/AppHeader';
import { SkyHeader } from '@/components/SkyHeader';
import { windowRange, type ReportWindow } from '@/lib/period';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GranularityTray, PeriodStepper } from './PeriodRow';
/** A stable header in normal layout; period controls never collapse over report content. */
export function ReportsHeader({
  cursor,
  onChange,
}: {
  cursor: ReportWindow;
  onChange: (cursor: ReportWindow) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const inline = width >= 380 && fontScale <= 1.05 && cursor.granularity !== 'custom';
  const [expanded, setExpanded] = useState(false);
  // Export opens on the period shown here.
  const openExport = () => {
    const { start, end } = windowRange(cursor);
    pushOnce({ pathname: '/export', params: { from: start, to: end } });
  };
  const stepper = (
    <View style={inline && styles.beside}>
      <PeriodStepper
        cursor={cursor}
        onChange={onChange}
        expanded={expanded}
        onToggle={() => setExpanded((v) => !v)}
      />
    </View>
  );
  return (
    <SkyHeader
      title="Reports"
      showBack
      wallpaper
      actions={
        <>
          {inline && stepper}
          <HeaderIconButton icon="share" onPress={openExport} label="Export reports" />
        </>
      }
    >
      {!inline && stepper}
      {expanded && (
        <GranularityTray
          cursor={cursor}
          onChange={(next) => {
            setExpanded(false);
            onChange(next);
          }}
        />
      )}
    </SkyHeader>
  );
}

// Narrow enough to leave "Reports" whole beside it on a 380 dp phone.
const styles = StyleSheet.create({ beside: { width: 146 } });
