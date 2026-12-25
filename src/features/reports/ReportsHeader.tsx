import { pushOnce } from '@/lib/pushOnce';
import { HeaderIconButton } from '@/components/AppHeader';
import { SkyHeader } from '@/features/home/SkyHeader';
import type { ReportWindow } from '@/lib/period';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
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
  const stepper = (
    <View style={inline ? { width: 174 } : undefined}>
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
      hideUser
      wallpaper
      actions={
        <>
          {inline && stepper}
          <HeaderIconButton
            icon="share"
            glass
            onPress={() => pushOnce('/export')}
            label="Export reports"
          />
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
