import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { UNKNOWN, compact, day, num } from '@/lib/format'

type Series = { key: string; label: string; color: string }
type Point = { day: string; total: number | null }

export default function TokenChart({ data, series }: { data: Point[]; series: Series[] }) {
  const config = Object.fromEntries(series.map(({ key, label, color }) => [key, { label, color }]))
  return (
    <ChartContainer config={config} className="aspect-auto h-[200px] w-full">
      <AreaChart data={data} accessibilityLayer>
        <defs>
          {series.map(({ key }) => (
            <linearGradient key={key} id={`fill-${key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={`var(--color-${key})`} stopOpacity={0.8} />
              <stop offset="95%" stopColor={`var(--color-${key})`} stopOpacity={0.1} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="day"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={32}
          padding={{ left: 12, right: 12 }}
          tickFormatter={(value: string) => day(value, 'short')}
        />
        <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={compact} />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              labelFormatter={(_, items) => {
                const point = items[0]?.payload as Point
                return `${day(point.day)} · total ${num(point.total) ?? UNKNOWN}`
              }}
              formatter={(value, name) => (
                <div className="flex w-full justify-between gap-4">
                  <span className="text-muted-foreground">{config[String(name)]?.label}</span>
                  <span className="tabular-nums">{num(Number(value)) ?? UNKNOWN}</span>
                </div>
              )}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        {series.map(({ key }) => (
          <Area
            key={key}
            dataKey={key}
            type="monotone"
            stackId="tokens"
            fill={`url(#fill-${key})`}
            stroke={`var(--color-${key})`}
            dot={data.length === 1}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  )
}
