import { router } from 'expo-router';
import { HeaderIconButton } from '@/components/AppHeader';
import { SkyHeader } from '@/features/home/SkyHeader';
import type { ReportWindow } from '@/lib/period';
import { GranularityTray } from './PeriodRow';
/** A stable header in normal layout; period controls never collapse over report content. */
export function ReportsHeader({
  cursor,
  onChange,
}: {
  cursor: ReportWindow;
  onChange: (cursor: ReportWindow) => void;
}) {
  return (
    <SkyHeader
      title="Reports"
      showBack
      hideUser
      wallpaper
      actions={
        <HeaderIconButton
          icon="share"
          glass
          size={36}
          onPress={() => router.push('/export')}
          label="Export reports"
        />
      }
    >
      <GranularityTray cursor={cursor} onChange={onChange} />
    </SkyHeader>
  );
}
