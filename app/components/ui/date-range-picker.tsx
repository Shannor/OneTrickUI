import { format, setHours, setMinutes } from 'date-fns';
import { Calendar as CalendarIcon, ChevronDown } from 'lucide-react';
import * as React from 'react';
import type { DateRange } from 'react-day-picker';
import { Button } from '~/components/ui/button';
import { Calendar } from '~/components/ui/calendar';
import { Input } from '~/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import type { CustomTimeWindow, TimeWindow } from '~/lib/metrics';
import { cn } from '~/lib/utils';
import { useIsMobile } from '~/hooks/use-mobile';

interface TimeInputProps extends React.ComponentProps<'input'> {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

const TimeInput = React.forwardRef<HTMLInputElement, TimeInputProps>(
  ({ value, onChange, ...props }, ref) => {
    return (
      <Input
        ref={ref}
        type="time"
        value={value}
        onChange={onChange}
        className="min-h-11 w-full text-base sm:min-h-9 sm:text-sm"
        {...props}
      />
    );
  },
);
TimeInput.displayName = 'TimeInput';

const presets: { label: string; value: TimeWindow }[] = [
  { label: 'Last Hour', value: 'last-hour' },
  { label: 'Last 6 Hours', value: 'last-6-hours' },
  { label: '24 hours', value: 'one-day' },
  { label: 'This Week', value: 'one-week' },
  { label: 'This Month', value: 'one-month' },
  { label: 'Last 3 Months', value: 'three-months' },
  { label: 'Last 6 Months', value: 'six-months' },
  { label: 'Last Year', value: 'one-year' },
  { label: 'All Time', value: 'all-time' },
];

const UTC_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const UTC_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});

function subscribeToHydration(): () => void {
  return () => {};
}

function useIsHydrated(): boolean {
  return React.useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
}

function DisplayValue({
  value,
  isHydrated,
}: {
  value: TimeWindow | CustomTimeWindow;
  isHydrated: boolean;
}) {
  if (value === 'last-3-hours') {
    return <>Last 3 Hours</>;
  }
  if (typeof value === 'string') {
    const preset = presets.find((p) => p.value === value);
    return <>{preset ? preset.label : 'Select Date Range'}</>;
  }
  if (value) {
    const end = value.end ? value.end : value.start;
    if (!isHydrated) {
      const isUtcMidnightRange =
        value.start.getUTCHours() === 0 &&
        value.start.getUTCMinutes() === 0 &&
        end.getUTCHours() === 0 &&
        end.getUTCMinutes() === 0;
      const formatter = isUtcMidnightRange
        ? UTC_DATE_FORMATTER
        : UTC_DATE_TIME_FORMATTER;
      return (
        <>
          {formatter.format(value.start)} – {formatter.format(end)}
        </>
      );
    }
    const isMidnightRange =
      value.start.getHours() === 0 &&
      value.start.getMinutes() === 0 &&
      end.getHours() === 0 &&
      end.getMinutes() === 0;
    const formatString = isMidnightRange ? 'LLL d' : 'LLL d, h:mm a';
    return (
      <>
        {format(value.start, formatString)} – {format(end, formatString)}
      </>
    );
  }
  return <>Select Date Range</>;
}

interface DateRangePickerProps extends React.HTMLAttributes<HTMLDivElement> {
  value: TimeWindow | CustomTimeWindow;
  onValueChange: (value: TimeWindow | CustomTimeWindow) => void;
}

export function DateRangePicker({
  className,
  value,
  onValueChange,
}: DateRangePickerProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const isHydrated = useIsHydrated();
  const isMobile = useIsMobile();
  const startTimeId = React.useId();
  const endTimeId = React.useId();

  const handlePresetClick = (preset: TimeWindow) => {
    onValueChange(preset);
    setIsOpen(false);
  };

  const handleDateSelect = (range: DateRange | undefined) => {
    if (range?.from) {
      const start =
        typeof value !== 'string' && value?.start
          ? setHours(
              setMinutes(range.from, value.start.getMinutes()),
              value.start.getHours(),
            )
          : range.from;
      let end = start;
      if (range.to) {
        end =
          typeof value !== 'string' && value?.end
            ? setHours(
                setMinutes(range.to, value.end.getMinutes()),
                value.end.getHours(),
              )
            : range.to;
      }
      onValueChange({ start, end });
    }
  };

  const handleTimeChange = (
    part: 'start' | 'end',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    if (!e.target.value || typeof value === 'string') return;
    const [hours, minutes] = e.target.value.split(':').map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return;
    const baseDate = value[part] ?? value.start;
    if (!baseDate) return;
    const newDate = setMinutes(setHours(baseDate, hours), minutes);
    if (part === 'start') {
      const currentEnd = value.end ?? value.start;
      const nextEnd =
        currentEnd && newDate.getTime() > currentEnd.getTime()
          ? newDate
          : currentEnd;
      onValueChange({ ...value, start: newDate, end: nextEnd });
      return;
    }
    const nextStart =
      value.start && newDate.getTime() < value.start.getTime()
        ? newDate
        : value.start;
    onValueChange({ ...value, start: nextStart, end: newDate });
  };

  return (
    <div className={cn('grid w-full min-w-0 gap-2 sm:w-auto', className)}>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            id="date"
            variant={'outline'}
            className={cn(
              'min-h-11 w-full min-w-0 max-w-full justify-between overflow-hidden text-left font-normal sm:min-h-10 sm:w-auto sm:max-w-[300px]',
              !value && 'text-muted-foreground',
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <CalendarIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">
                <DisplayValue value={value} isHydrated={isHydrated} />
              </span>
            </span>
            <ChevronDown className="ml-2 h-4 w-4 shrink-0" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="max-h-[85vh] w-auto max-w-[calc(100vw-1rem)] overflow-y-auto p-0"
          align="start"
        >
          <div className="flex flex-col md:flex-row">
            <div className="grid grid-cols-2 gap-1 border-b p-2.5 md:flex md:w-1/3 md:flex-col md:border-b-0 md:border-r md:p-4">
              {presets.map((preset) => {
                const isSelected = value === preset.value;
                return (
                  <Button
                    key={preset.label}
                    variant={isSelected ? 'secondary' : 'ghost'}
                    aria-pressed={isSelected}
                    onClick={() => handlePresetClick(preset.value)}
                    className="min-h-11 w-full justify-start touch-manipulation sm:min-h-9"
                  >
                    {preset.label}
                  </Button>
                );
              })}
            </div>
            <div className="flex-grow p-3 md:p-4">
              <Calendar
                autoFocus
                mode="range"
                selected={
                  typeof value !== 'string' && value
                    ? { from: value.start, to: value.end }
                    : undefined
                }
                onSelect={handleDateSelect}
                numberOfMonths={isMobile ? 1 : 2}
              />
              {typeof value !== 'string' && (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                  <div>
                    <label
                      htmlFor={startTimeId}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Start Time
                    </label>
                    <TimeInput
                      id={startTimeId}
                      value={format(value.start, 'HH:mm')}
                      onChange={(e) => handleTimeChange('start', e)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={endTimeId}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      End Time
                    </label>
                    <TimeInput
                      id={endTimeId}
                      value={format(value.end ?? value.start, 'HH:mm')}
                      onChange={(e) => handleTimeChange('end', e)}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
