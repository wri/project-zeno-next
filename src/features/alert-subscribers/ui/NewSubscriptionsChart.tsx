import { Chart, useChart } from "@chakra-ui/charts";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { countLabel } from "@/src/shared/lib/number-format";
import { formatDaySpan, formatShortDay } from "../lib/format-day";
import type { WeekCount } from "../lib/new-per-week";

/** One bar per week: how many of the subscriptions started in it. */
export function NewSubscriptionsChart({ weeks }: { weeks: WeekCount[] }) {
  const chart = useChart({
    data: weeks.map((w) => ({ ...w, span: formatDaySpan(w.start, w.end) })),
    series: [{ name: "count", label: "New", color: "primary.solid" }],
  });
  const first = weeks[0];
  const last = weeks[weeks.length - 1];

  return (
    <Chart.Root
      chart={chart}
      h="40"
      mt={2}
      role="img"
      aria-label={`New subscriptions per week, ${formatDaySpan(first.start, last.end)}: ${weeks
        .map((w) => `week of ${formatShortDay(w.start)}, ${w.count}`)
        .join("; ")}.`}
    >
      <BarChart data={chart.data} margin={{ top: 4, right: 4, left: 0 }}>
        <CartesianGrid
          stroke={chart.color("border")}
          strokeDasharray="3 3"
          vertical={false}
        />
        <XAxis
          dataKey="start"
          axisLine={false}
          tickLine={false}
          tickFormatter={formatShortDay}
          minTickGap={16}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          allowDecimals={false}
          width={32}
        />
        <Tooltip
          cursor={{ fill: chart.color("bg.muted") }}
          animationDuration={100}
          labelFormatter={(_, payload) => payload[0]?.payload.span ?? ""}
          content={
            <Chart.Tooltip
              hideIndicator
              formatter={(value: number) => countLabel(value, "subscription")}
            />
          }
        />
        <Bar
          dataKey={chart.key("count")}
          fill={chart.color("primary.solid")}
          isAnimationActive={false}
        />
      </BarChart>
    </Chart.Root>
  );
}
