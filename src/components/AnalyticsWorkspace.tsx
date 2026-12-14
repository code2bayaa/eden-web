import { useEffect, useState } from "react";
import {
  BarChart3,
  Film,
  Tv,
  Layers3,
  ListVideo,
  TrendingUp,
  Users,
  PlaySquare,
} from "lucide-react";
import { AnalyticsLineChart } from "./AnalyticsLineChart";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */
type Period = "day" | "week" | "month" | "year";
type MediaType = "all" | "movie" | "tv" | "season" | "episode";

type Point = {
  date: string;
  n?: number;
  movie?: number;
  tv?: number;
  season?: number;
  episode?: number;
  total?: number;
};

type Summary = {
  media: number;
  views: number;
  followers: number;
  miniSeries: number;
};

/* ------------------------------------------------------------------ */
/* Config & API helpers                                               */
/* ------------------------------------------------------------------ */
const endpoint = (dev: string, live: string) =>
  import.meta.env.VITE_ENVIRONMENT === "development" ? dev : live;

const API = () =>
  import.meta.env.VITE_ENVIRONMENT === "development"
    ? import.meta.env.VITE_ANALYTICS
    : import.meta.env.VITE_ANALYTICS_LIVE;

async function post<T>(
  path: string,
  body: Record<string, unknown>
): Promise<T | null> {
  try {
    console.log(`${API()}${path}`,"path")
    const res = await fetch(`${API()}${path}`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": import.meta.env.VITE_API_KEY,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (json.status) return json.data as T;
    return null;
  } catch (e) {
    console.log(e, "analytics error");
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Calendar helpers                                                   */
/* ------------------------------------------------------------------ */
function periodValue(period: Period, d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  switch (period) {
    case "day":
      return `${y}-${m}-${day}`;
    case "week": {
      const onejan = new Date(y, 0, 1);
      const week = Math.ceil(
        ((d.getTime() - onejan.getTime()) / 86400000 + onejan.getDay() + 1) / 7
      );
      return `${y}-W${String(week).padStart(2, "0")}`;
    }
    case "month":
      return `${y}-${m}`;
    case "year":
      return `${y}`;
  }
}

/* ------------------------------------------------------------------ */
/* Dummy data (for testing charts without a live backend)             */
/* ------------------------------------------------------------------ */
const USE_DUMMY = false; // flip to true to preview with synthetic data

function dummySeries(seed = 1) {
  const out: Point[] = [];
  const base = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    const key = d.toISOString().split("T")[0];
    const rand = (n: number) =>
      Math.floor(Math.abs(Math.sin(seed * n + i)) * 50);
    const movie = rand(1);
    const tv = rand(2);
    const season = rand(3);
    const episode = rand(4);
    out.push({
      date: key,
      movie,
      tv,
      season,
      episode,
      total: movie + tv + season + episode,
      n: rand(5) + 5,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* LineChart (SVG, no external chart deps)                            */
/* ------------------------------------------------------------------ */
// function LineChart({
//   points,
//   color = "#5eead4",
//   height = 180,
// }: {
//   points: { label: string; value: number }[];
//   color?: string;
//   height?: number;
// }) {
//   if (points.length === 0) {
//     return (
//       <div className="grid h-[180px] place-items-center text-xs text-sand-100/40">
//         No data for this range
//       </div>
//     );
//   }

//   const w = 600;
//   const h = height;
//   const pad = 24;
//   const max = Math.max(...points.map((p) => p.value), 1);
//   const step = points.length > 1 ? (w - pad * 2) / (points.length - 1) : 0;

//   const coords = points.map((p, i) => {
//     const x = pad + i * step;
//     const y = h - pad - (p.value / max) * (h - pad * 2);
//     return { x, y, ...p };
//   });

//   const line = coords
//     .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x} ${c.y}`)
//     .join(" ");

//   const area = `${line} L ${coords[coords.length - 1].x} ${h - pad} L ${
//     coords[0].x
//   } ${h - pad} Z`;

//   return (
//     <svg
//       viewBox={`0 0 ${w} ${h}`}
//       className="w-full"
//       preserveAspectRatio="none"
//     >
//       <defs>
//         <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
//           <stop offset="0%" stopColor={color} stopOpacity="0.35" />
//           <stop offset="100%" stopColor={color} stopOpacity="0" />
//         </linearGradient>
//       </defs>
//       {[0, 0.25, 0.5, 0.75, 1].map((t, i) => (
//         <line
//           key={i}
//           x1={pad}
//           x2={w - pad}
//           y1={pad + t * (h - pad * 2)}
//           y2={pad + t * (h - pad * 2)}
//           stroke="rgba(255,255,255,0.06)"
//           strokeWidth="1"
//         />
//       ))}
//       <path d={area} fill="url(#grad)" />
//       <path
//         d={line}
//         fill="none"
//         stroke={color}
//         strokeWidth="2.5"
//         strokeLinecap="round"
//       />
//       {coords.map((c, i) => (
//         <circle key={i} cx={c.x} cy={c.y} r="3" fill={color} />
//       ))}
//     </svg>
//   );
// }

/* ------------------------------------------------------------------ */
/* KPI card                                                           */
/* ------------------------------------------------------------------ */
// function Kpi({
//   icon: Icon,
//   label,
//   value,
//   tone = "teal",
// }: {
//   icon: any;
//   label: string;
//   value: number | string;
//   tone?: "teal" | "clay" | "sand" | "violet";
// }) {
//   const tones: Record<string, string> = {
//     teal: "border-teal-300/20 bg-teal-300/10 text-teal-200",
//     clay: "border-clay-300/25 bg-clay-500/15 text-clay-200",
//     sand: "border-white/10 bg-white/[0.05] text-sand-100",
//     violet: "border-violet-300/20 bg-violet-300/10 text-violet-200",
//   };

//   return (
//     <article className="rounded-lg border border-white/10 bg-white/[0.035] p-4">
//       <div className="flex items-start justify-between gap-3">
//         <div>
//           <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sand-100/42">
//             {label}
//           </p>
//           <p className="mt-2 text-2xl font-semibold text-white">
//             {typeof value === "number" ? value.toLocaleString() : value}
//           </p>
//         </div>
//         <span
//           className={`grid size-9 place-items-center rounded-md border ${tones[tone]}`}
//         >
//           <Icon className="size-4" />
//         </span>
//       </div>
//     </article>
//   );
// }

/* ------------------------------------------------------------------ */
/* Filter pill                                                        */
/* ------------------------------------------------------------------ */
function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
        active
          ? "bg-white text-[#111317]"
          : "border border-white/10 text-sand-100/60 hover:bg-white/[0.06] hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Calendar picker (native HTML5 input)                               */
/* ------------------------------------------------------------------ */
function PeriodPicker({
  period,
  value,
  onChange,
}: {
  period: Period;
  value: string;
  onChange: (v: string) => void;
}) {
  const inputType =
    period === "day"
      ? "date"
      : period === "week"
      ? "week"
      : period === "month"
      ? "month"
      : "number";

  return (
    <input
      type={inputType}
      value={value}
      min={period === "year" ? 2000 : undefined}
      max={period === "year" ? 2100 : undefined}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-md border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs text-sand-100 outline-none focus:border-teal-300/40"
    />
  );
}

/* ------------------------------------------------------------------ */
/* Main workspace                                                     */
/* ------------------------------------------------------------------ */
export function AnalyticsWorkspace() {
  const [period, setPeriod] = useState<Period>("month");
  const [value, setValue] = useState<string>(() => periodValue("month"));
  const [type, setType] = useState<MediaType>("all");

  const [summary, setSummary] = useState<Summary | null>(null);
  const [mediaSeries, setMediaSeries] = useState<Point[]>([]);
  const [viewsSeries, setViewsSeries] = useState<Point[]>([]);
  const [miniSeriesSeries, setMiniSeriesSeries] = useState<Point[]>([]);
  const [followersSeries, setFollowersSeries] = useState<Point[]>([]);
  const [loading, setLoading] = useState(false);

  /* react to filters */
  useEffect(() => {
    let alive = true;

    (async () => {
      setLoading(true);

      /* ---- dummy path for local preview ---- */
      if (USE_DUMMY) {
        setMediaSeries(dummySeries(1));
        setViewsSeries(dummySeries(2));
        setMiniSeriesSeries(dummySeries(3));
        setFollowersSeries(dummySeries(4));
        setSummary({ media: 120, views: 8400, followers: 530, miniSeries: 24 });
        setLoading(false);
        return;
      }

      /* ---- real backend path ---- */
      const group: Period =
        period === "day"
          ? "day"
          : period === "week"
          ? "week"    // show 7 daily buckets inside the week
          : period === "month"
          ? "month"    // show ~30 daily buckets inside the month
          : "year"; // year -> 12 monthly buckets

      const [m, v, ms, f, s] = await Promise.all([
        post<Point[]>("/media",       { type, period, value, group }),
        post<Point[]>("/views",       { type, period, value, group }),
        post<Point[]>("/mini-series", {       period, value, group }),
        post<Point[]>("/followers",   {       period, value, group }),
        post<Summary>("/summary",     {       period, value }),
      ]);

      if (!alive) return;
      setMediaSeries(m || []);
      setViewsSeries(v || []);
      setMiniSeriesSeries(ms || []);
      setFollowersSeries(f || []);
      if (s) setSummary(s);
      setLoading(false);
    })();

    return () => {
      alive = false;
    };
  }, [period, value, type]);

  /* map data -> chart points */
  const mediaPoints = mediaSeries.map((p) => ({
    label: p.date,
    value:
      type === "all"
        ? p.total ?? 0
        : ((p as any)[type] ?? 0),
  }));

  const viewsPoints = viewsSeries.map((p) => ({
    label: p.date,
    value:
      type === "all"
        ? p.total ?? 0
        : ((p as any)[type] ?? 0),
  }));

  const miniPoints = miniSeriesSeries.map((p) => ({
    label: p.date,
    value: p.n ?? 0,
  }));

  const followerPoints = followersSeries.map((p) => ({
    label: p.date,
    value: p.n ?? 0,
  }));

  return (
    <section className="space-y-4">
      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-lg border border-white/10 bg-white/[0.035] p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
            Period
          </span>
          {(["day", "week", "month", "year"] as Period[]).map((p) => (
            <FilterPill
              key={p}
              active={period === p}
              onClick={() => {
                setPeriod(p);
                setValue(periodValue(p));
              }}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </FilterPill>
          ))}
          <PeriodPicker period={period} value={value} onChange={setValue} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
            Type
          </span>
          {(["all", "movie", "tv", "season", "episode"] as MediaType[]).map(
            (t) => (
              <FilterPill key={t} active={type === t} onClick={() => setType(t)}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </FilterPill>
            )
          )}
        </div>
      </div>

      {/* KPIs */}
      {/* <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Film}
          label="Media uploaded"
          value={summary?.media ?? 0}
          tone="clay"
        />
        <Kpi
          icon={TrendingUp}
          label="Total views"
          value={summary?.views ?? 0}
          tone="teal"
        />
        <Kpi
          icon={Users}
          label="Followers"
          value={summary?.followers ?? 0}
          tone="sand"
        />
        <Kpi
          icon={PlaySquare}
          label="Mini series"
          value={summary?.miniSeries ?? 0}
          tone="violet"
        />
      </div> */}

      {/* Charts */}
      <div className="grid gap-4 xl:grid-cols-2">
        {/* Uploads */}
        <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-clay-300/25 bg-clay-500/15 text-clay-200">
              <BarChart3 className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                Uploads
              </p>
              <h3 className="text-sm font-semibold text-white">
                Media added — {type === "all" ? "all types" : type}
              </h3>
            </div>
          </div>
          {/* <LineChart points={mediaPoints} color="#e9c7a8" /> */}
          <AnalyticsLineChart data={mediaPoints} title={"media"} color="#e9c7a8" />

          <div className="mt-3 flex flex-wrap gap-3 text-[10px] uppercase tracking-wider text-sand-100/45">
            <span>
              Movie:{" "}
              {mediaSeries.reduce((a, p) => a + (p.movie || 0), 0)}
            </span>
            <span>
              TV: {mediaSeries.reduce((a, p) => a + (p.tv || 0), 0)}
            </span>
            <span>
              Season:{" "}
              {mediaSeries.reduce((a, p) => a + (p.season || 0), 0)}
            </span>
            <span>
              Episode:{" "}
              {mediaSeries.reduce((a, p) => a + (p.episode || 0), 0)}
            </span>
          </div>
        </article>

        {/* Engagement */}
        <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-teal-300/20 bg-teal-300/10 text-teal-200">
              <TrendingUp className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                Engagement
              </p>
              <h3 className="text-sm font-semibold text-white">
                Views — {type === "all" ? "all types" : type}
              </h3>
            </div>
          </div>
          {/* <LineChart points={viewsPoints} color="#5eead4" /> */}
          <AnalyticsLineChart data={viewsPoints} title={"views"} color="#5eead4" />

        </article>

        {/* Trailers / Mini series */}
        <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-violet-300/20 bg-violet-300/10 text-violet-200">
              <PlaySquare className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                Trailers
              </p>
              <h3 className="text-sm font-semibold text-white">
                Mini series uploaded
              </h3>
            </div>
          </div>
          {/* <LineChart points={miniPoints} color="#a78bfa" /> */}
          <AnalyticsLineChart data={miniPoints} title={"mini series"} color="#a78bfa" />

        </article>

        {/* Audience */}
        <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-white/10 bg-white/[0.05] text-sand-100">
              <Users className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                Audience
              </p>
              <h3 className="text-sm font-semibold text-white">
                New followers
              </h3>
            </div>
          </div>
          {/* <LineChart points={followerPoints} color="#e5e7eb" /> */}
          <AnalyticsLineChart data={followerPoints} title={"followers"} color="#e5e7eb" />
        </article>
      </div>

      {loading && (
        <p className="text-center text-xs text-sand-100/40">
          Loading analytics...
        </p>
      )}
    </section>
  );
}