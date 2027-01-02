import { pushOnce } from '@/lib/pushOnce';
import { HeaderIconButton } from '@/components/AppHeader';
import { SkyHeader } from '@/components/SkyHeader';
import { windowRange, type ReportWindow } from '@/lib/period';
import { PeriodStepper, PeriodTypeButton } from './PeriodRow';

/**
 * A stable header in normal layout; period controls never collapse over report content. The period's type is picked in
 * the title row, and the period itself is stepped under it.
 */
export function ReportsHeader({
  cursor,
  onChange,
}: {
  cursor: ReportWindow;
  onChange: (cursor: ReportWindow) => void;
}) {
  // Export opens on the period shown here.
  const openExport = () => {
    const { start, end } = windowRange(cursor);
    pushOnce({ pathname: '/export', params: { from: start, to: end } });
  };
  return (
    <SkyHeader
      title="Reports"
      showBack
      wallpaper
      actions={
        <>
          <PeriodTypeButton cursor={cursor} onChange={onChange} />
          <HeaderIconButton icon="share" onPress={openExport} label="Export reports" />
        </>
      }
    >
      <PeriodStepper cursor={cursor} onChange={onChange} />
    </SkyHeader>
  );
}
