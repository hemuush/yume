import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import { forecastMinor } from '@/lib/pace';
import { formatMoney } from '@/lib/money';
import { monthBalance } from '@/features/home/heroSlices';
import { WidgetShell, WidgetLabel } from './WidgetShell';
import { widgetColor, widgetTint, widgetAlpha, WIDGET_FONT } from './widgetTheme';
import type { ThisMonthWidgetData } from './data';

/** Home's free-balance headline and proportional month line, sized for a 4×2 widget. */
export function ThisMonthWidget({
  monthLabel,
  daysLeft,
  spentMinor,
  savedMinor,
  hideSavings,
  freeMinor,
  dueMinor,
  hasSetAside,
  slices,
  refundOnly,
  pace,
  primary,
}: ThisMonthWidgetData) {
  const balance = monthBalance(freeMinor + dueMinor, dueMinor, slices, hasSetAside);
  // As on Home: with nothing in yet there is no balance, so once something has gone out the figure is that spending.
  const spentOnly = !slices.hasIncome && spentMinor > 0;
  // Android consumes weights via getInt; scale shares so positive segments never truncate to zero.
  const parts = [
    { key: 'spent', share: slices.spent, color: widgetColor.slice.spent },
    { key: 'saved', share: hideSavings ? 0 : slices.saved, color: widgetColor.slice.saved },
    { key: 'due', share: slices.due ?? 0, color: widgetColor.slice.due },
    { key: 'free', share: slices.free, color: widgetColor.slice.free },
  ].filter((p) => p.share > 0);
  return (
    <WidgetShell
      clickAction="OPEN_APP"
      justifyContent="space-between"
      // A solid sky wash: a native gradient would replace the drawable that holds the border.
      backgroundColor={widgetTint(primary, 90)}
    >
      <FlexWidget
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          width: 'match_parent',
          alignItems: 'center',
        }}
      >
        <TextWidget
          text={spentOnly ? 'Spent so far' : balance.label}
          style={{ fontFamily: WIDGET_FONT.bodyMedium, fontSize: 12, color: widgetColor.inkSoft }}
        />
        <WidgetLabel text={monthLabel} />
      </FlexWidget>
      <TextWidget
        text={
          slices.hasIncome
            ? formatMoney(Math.abs(balance.freeMinor))
            : spentOnly
              ? formatMoney(spentMinor)
              : '—'
        }
        maxLines={1}
        style={{
          width: 'match_parent',
          fontFamily: WIDGET_FONT.body,
          fontSize: 36,
          adjustsFontSizeToFit: true,
          color: slices.hasIncome && balance.freeMinor < 0 ? widgetColor.expenseText : widgetColor.ink,
        }}
      />
      {!hideSavings && (
        <FlexWidget
          style={{
            flexDirection: 'row',
            width: 'match_parent',
            height: 8,
            borderRadius: 4,
            overflow: 'hidden',
            backgroundColor: widgetAlpha(widgetColor.white, 0.55),
          }}
        >
          {parts.map((p) => (
            <FlexWidget
              key={p.key}
              style={{
                width: 0,
                flex: Math.max(1, Math.round(p.share * 10000)),
                height: 8,
                backgroundColor: p.color,
              }}
            />
          ))}
        </FlexWidget>
      )}
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', marginTop: 6 }}>
        {!spentOnly && (
          <Figure label="Spent" value={formatMoney(spentMinor)} color={widgetColor.slice.spent} />
        )}
        {!hideSavings && savedMinor !== 0 && (
          <Figure
            label={savedMinor > 0 ? 'Saved' : 'From savings'}
            value={formatMoney(Math.abs(savedMinor))}
            color={widgetColor.slice.saved}
          />
        )}
        {dueMinor > 0 && (
          <Figure label="Bills left" value={formatMoney(dueMinor)} color={widgetColor.slice.due} />
        )}
      </FlexWidget>
      <TextWidget
        text={
          !slices.hasIncome
            ? refundOnly
              ? 'A refund carries to next month'
              : 'Add income to see what is left'
            : pace
              ? `Likely ${formatMoney(forecastMinor(pace.projectedMinor, spentMinor))} spent by ${pace.byLabel}`
              : daysLeft === 0
                ? 'Last day of the month'
                : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left this month`
        }
        maxLines={1}
        truncate="END"
        style={{ fontFamily: WIDGET_FONT.body, fontSize: 11, color: widgetColor.inkSoft, marginTop: 6 }}
      />
    </WidgetShell>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color: ColorProp }) {
  return (
    <FlexWidget style={{ flex: 1, width: 0, flexDirection: 'column' }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        <FlexWidget
          style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: color, marginRight: 4 }}
        />
        <TextWidget
          text={label}
          style={{ fontFamily: WIDGET_FONT.body, fontSize: 10, color: widgetColor.inkSoft }}
        />
      </FlexWidget>
      <TextWidget
        text={value}
        maxLines={1}
        style={{
          width: 'match_parent',
          fontFamily: WIDGET_FONT.amount,
          fontSize: 13,
          adjustsFontSizeToFit: true,
          color: widgetColor.ink,
          marginTop: 2,
        }}
      />
    </FlexWidget>
  );
}
