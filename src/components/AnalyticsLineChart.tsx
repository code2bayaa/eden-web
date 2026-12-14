import { Line, LineChart as RechartsLineChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./ui/chart"

const makeChartConfig = (color:string) => ({
  value: {
    label: "Value",
    color,
  },
})

type Point = {
  label:string,
  value:string | number
};

export function AnalyticsLineChart({ data = [], title, color = "var(--chart-1)" }:{
  data:Point[],
  title:string,
  color:string
}) {
  console.log(data,"data",title)
  const chartConfig = makeChartConfig(color)
  const chartData = (data ?? []).map((point) => ({
    date: point.label,
    value: point.value ?? 0,
  }))

  return (
    <ChartContainer config={chartConfig} className="min-h-[180px] w-full">
      <RechartsLineChart
        accessibilityLayer
        data={chartData}
        margin={{ left: 8, right: 8, top: 8, bottom: 8 }}
      >
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickFormatter={(value) => value.slice(5)}
        />
        <YAxis tickLine={false} axisLine={false} tickMargin={8} width={36} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
        <Line
          dataKey="value"
          type="monotone"
          stroke={color}
          strokeWidth={2.5}
          dot={false}
          activeDot={{ r: 5 }}
        />
      </RechartsLineChart>
    </ChartContainer>
  )
}