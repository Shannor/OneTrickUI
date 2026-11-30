'use client';

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
} from 'recharts';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '~/components/ui/chart';
import { useIsMobile } from '~/hooks/use-mobile';
import { cn } from '~/lib/utils';

const RADAR_MARGIN = { top: 18, right: 28, bottom: 18, left: 28 };
const RADAR_OUTER_RADIUS = { mobile: '58%', desktop: '66%' } as const;
const RADAR_VALUE_FONT_SIZE = { mobile: 12, desktop: 14 } as const;
const RADAR_LABEL_FONT_SIZE = { mobile: 11, desktop: 13 } as const;
const RADAR_TOP_TICK_Y_OFFSET = -14;
const RADAR_BOTTOM_TICK_Y_OFFSET = 6;

const chartConfig = {
  desktop: {
    label: 'Stats',
    color: 'var(--chart-1)',
  },
} satisfies ChartConfig;

export type ClassStatData = {
  stat: string;
  value: number;
};

export interface ClassStatsRadarProps {
  className?: string;
  data?: ClassStatData[];
  maxValue?: number;
}

export function getRadarTickYOffset(index: number, total: number): number {
  if (index === 0) return RADAR_TOP_TICK_Y_OFFSET;
  if (index === Math.floor(total / 2)) return RADAR_BOTTOM_TICK_Y_OFFSET;
  return 0;
}

interface RadarAngleTickProps {
  x: number;
  y: number;
  textAnchor: 'start' | 'middle' | 'end' | 'inherit';
  index: number;
  data: ClassStatData[];
  maxStatValue: number;
  valueFontSize: number;
  labelFontSize: number;
  [key: string]: unknown;
}

function RadarAngleTick({
  x,
  y,
  textAnchor,
  index,
  data,
  maxStatValue,
  valueFontSize,
  labelFontSize,
  ...rest
}: RadarAngleTickProps) {
  const statItem = data[index];
  if (!statItem) return null;

  return (
    <text
      x={x}
      y={y + getRadarTickYOffset(index, data.length)}
      textAnchor={textAnchor}
      fontSize={valueFontSize}
      fontWeight={600}
      {...rest}
    >
      <tspan className="fill-black dark:fill-white">{statItem.value}</tspan>
      &nbsp;
      <tspan className="fill-black dark:fill-white">/</tspan>
      &nbsp;
      <tspan className="fill-black dark:fill-white">{maxStatValue}</tspan>
      <tspan
        x={x}
        dy="1.15em"
        fontSize={labelFontSize}
        className="fill-muted-foreground"
      >
        {statItem.stat}
      </tspan>
    </text>
  );
}

export function ClassStatsRadar({ className, data }: ClassStatsRadarProps) {
  const isMobile = useIsMobile();

  if (!data || data.length === 0) return null;
  const isNew = Boolean(data.find((it) => it.stat.toLowerCase() === 'super'));
  const maxStatValue = isNew ? 200 : 100;
  const valueFontSize = isMobile
    ? RADAR_VALUE_FONT_SIZE.mobile
    : RADAR_VALUE_FONT_SIZE.desktop;
  const labelFontSize = isMobile
    ? RADAR_LABEL_FONT_SIZE.mobile
    : RADAR_LABEL_FONT_SIZE.desktop;

  return (
    <ChartContainer
      config={chartConfig}
      className={cn(
        'max-h-[500px] min-h-[280px] w-full min-w-0 sm:min-h-[320px]',
        className,
      )}
    >
      <RadarChart
        data={data}
        outerRadius={
          isMobile ? RADAR_OUTER_RADIUS.mobile : RADAR_OUTER_RADIUS.desktop
        }
        margin={RADAR_MARGIN}
      >
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <PolarRadiusAxis
          angle={30}
          domain={[0, maxStatValue]}
          tickLine={false}
          axisLine={false}
          tick={false}
        />
        <PolarAngleAxis
          dataKey="stat"
          tick={(tickProps) => (
            <RadarAngleTick
              {...tickProps}
              data={data}
              maxStatValue={maxStatValue}
              valueFontSize={valueFontSize}
              labelFontSize={labelFontSize}
            />
          )}
        />
        <PolarGrid />
        <Radar dataKey="value" fill="var(--color-desktop)" fillOpacity={0.6} />
      </RadarChart>
    </ChartContainer>
  );
}
