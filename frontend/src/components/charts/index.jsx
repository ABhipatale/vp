import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ComposedChart } from 'recharts'
import { money, num } from '@/lib/utils'

export const C = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))']
const axis = { stroke: 'hsl(var(--muted-foreground))', fontSize: 11, tickLine: false, axisLine: false }

function TooltipBox({ active, payload, label, formatter, labelFormatter }) {
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-[140px] rounded-lg border bg-popover px-3 py-2 text-xs shadow-elevated">
      <p className="mb-1.5 font-medium text-foreground">{labelFormatter ? labelFormatter(label) : label}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted-foreground"><span className="h-2 w-2 rounded-full" style={{ background: p.color || p.payload?.fill }} />{p.name}</span>
          <span className="font-medium tabular text-foreground">{formatter ? formatter(p.value) : num(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

const legendStyle = { fontSize: 12, paddingTop: 8 }

export function AreaTrend({ data, xKey, series, height = 260, money: isMoney, xFormatter }) {
  const fmt = isMoney ? (v) => money(v, { compact: true }) : (v) => num(v)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color || C[i]} stopOpacity={0.28} />
              <stop offset="100%" stopColor={s.color || C[i]} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey={xKey} {...axis} tickFormatter={xFormatter} minTickGap={16} />
        <YAxis {...axis} tickFormatter={fmt} width={isMoney ? 64 : 36} />
        <Tooltip content={<TooltipBox formatter={isMoney ? (v) => money(v) : undefined} labelFormatter={xFormatter} />} />
        {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={legendStyle} />}
        {series.map((s, i) => (
          <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color || C[i]} strokeWidth={2} fill={`url(#g-${s.key})`} stackId={s.stack} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function Bars({ data, xKey, series, height = 260, money: isMoney, stacked, layout = 'horizontal', xFormatter }) {
  const fmt = isMoney ? (v) => money(v, { compact: true }) : (v) => num(v)
  const vertical = layout === 'vertical'
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={layout} margin={{ top: 8, right: 8, left: vertical ? 8 : -8, bottom: 0 }} barGap={4}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={vertical} horizontal={!vertical} />
        {vertical ? (
          <>
            <XAxis type="number" {...axis} tickFormatter={fmt} />
            <YAxis type="category" dataKey={xKey} {...axis} width={120} tickFormatter={(v) => (v?.length > 18 ? v.slice(0, 17) + '…' : v)} />
          </>
        ) : (
          <>
            <XAxis dataKey={xKey} {...axis} tickFormatter={xFormatter} minTickGap={8} />
            <YAxis {...axis} tickFormatter={fmt} width={isMoney ? 64 : 36} />
          </>
        )}
        <Tooltip cursor={{ fill: 'hsl(var(--muted) / .6)' }} content={<TooltipBox formatter={isMoney ? (v) => money(v) : undefined} labelFormatter={xFormatter} />} />
        {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={legendStyle} />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color || C[i]} radius={stacked ? 0 : vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]} stackId={stacked ? 'a' : undefined} maxBarSize={vertical ? 18 : 34} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

export function Combo({ data, xKey, bars, lines, height = 280, xFormatter }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey={xKey} {...axis} tickFormatter={xFormatter} />
        <YAxis {...axis} tickFormatter={(v) => money(v, { compact: true })} width={64} />
        <Tooltip cursor={{ fill: 'hsl(var(--muted) / .6)' }} content={<TooltipBox formatter={(v) => money(v)} labelFormatter={xFormatter} />} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={legendStyle} />
        {bars.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color || C[i]} radius={[4, 4, 0, 0]} maxBarSize={28} stackId={s.stack} />)}
        {lines.map((s) => <Line key={s.key} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5} dot={{ r: 3 }} type="monotone" />)}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

export function Donut({ data, height = 220, money: isMoney, centerLabel, centerValue }) {
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip content={<TooltipBox formatter={isMoney ? (v) => money(v) : undefined} />} />
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="88%" paddingAngle={2} strokeWidth={0}>
            {data.map((d, i) => <Cell key={d.name} fill={d.color || C[i % C.length]} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      {centerValue !== undefined && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-semibold tabular">{centerValue}</span>
          <span className="text-[11px] text-muted-foreground">{centerLabel}</span>
        </div>
      )}
    </div>
  )
}

export function Legendish({ items }) {
  return (
    <div className="space-y-2">
      {items.map((d, i) => (
        <div key={d.name} className="flex items-center justify-between gap-3 text-[13px]">
          <span className="flex items-center gap-2 text-muted-foreground"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color || C[i % C.length] }} />{d.name}</span>
          <span className="font-medium tabular">{d.display ?? num(d.value)}</span>
        </div>
      ))}
    </div>
  )
}
