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

export function ClassStatsRadar({ className, data }: ClassStatsRadarProps) {
  const isMobile = useIsMobile();

  if (!data || data.length === 0) return null;
  const isNew = Boolean(data.find((it) => it.stat.toLowerCase() === 'super'));
  const valueFontSize = isMobile ? 12 : 14;
  const labelFontSize = isMobile ? 11 : 13;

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
        outerRadius={isMobile ? '58%' : '66%'}
        margin={{ top: 18, right: 28, bottom: 18, left: 28 }}
      >
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <PolarRadiusAxis
          angle={30}
          domain={[0, isNew ? 200 : 100]}
          tickLine={false}
          axisLine={false}
          tick={false}
        />
        <PolarAngleAxis
          dataKey="stat"
          tick={({ x, y, textAnchor, index, ...props }) => {
            const d = data[index];
            const bottomIndex = Math.floor(data.length / 2);
            const adjustedY =
              index === 0 ? y - 14 : index === bottomIndex ? y + 6 : y;
            return (
              <text
                x={x}
                y={adjustedY}
                textAnchor={textAnchor}
                fontSize={valueFontSize}
                fontWeight={600}
                {...props}
              >
                <tspan className="fill-black dark:fill-white">{d.value}</tspan>
                &nbsp;
                <tspan className="fill-black dark:fill-white">/</tspan>
                &nbsp;
                <tspan className="fill-black dark:fill-white">
                  {isNew ? 200 : 100}
                </tspan>
                <tspan
                  x={x}
                  dy="1.15em"
                  fontSize={labelFontSize}
                  className="fill-muted-foreground"
                >
                  {d.stat}
                </tspan>
              </text>
            );
          }}
        />
        <PolarGrid />
        <Radar dataKey="value" fill="var(--color-desktop)" fillOpacity={0.6} />
      </RadarChart>
    </ChartContainer>
  );
}
