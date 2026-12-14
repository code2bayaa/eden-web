import { useEffect, useState } from "react";
import {
  Download,
  PlaySquare,
  TrendingUp,
  Users2,
} from "lucide-react";
import { AnalyticsLineChart } from "./AnalyticsLineChart";

type Period = "day" | "week" | "month" | "year";

type Point = {
  date: string;
  n?: number;
  total?: number;
  ai?: number;
  clip?: number;
  movie?: number;
  episode?: number;
};

type Summary = {
  views: number;
  miniSeries: number;
  watchParties: number;
  downloads: number;
  movieDownloads: number;
  episodeDownloads: number;
};

const API = () =>
  import.meta.env.VITE_ENVIRONMENT === "development"
    ? import.meta.env.VITE_PERSON_ANALYTICS || "http://localhost:5005/person/analytics"
    : import.meta.env.VITE_PERSON_ANALYTICS_LIVE || "https://entry.uko-app.co.ke/person/analytics";

async function post<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T | null> {
  try {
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
    console.log(e, "business analytics error");
    return null;
  }
}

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
        ((d.getTime() - onejan.getTime()) / 86400000 + onejan.getDay() + 1) / 7,
      );
      return `${y}-W${String(week).padStart(2, "0")}`;
    }
    case "month":
      return `${y}-${m}`;
    case "year":
      return `${y}`;
  }
}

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

export function BusinessAnalyticsWorkspace() {
  const [period, setPeriod] = useState<Period>("month");
  const [value, setValue] = useState<string>(() => periodValue("month"));

  const [summary, setSummary] = useState<Summary | null>(null);
  const [viewsSeries, setViewsSeries] = useState<Point[]>([]);
  const [miniSeries, setMiniSeries] = useState<Point[]>([]);
  const [watchPartiesSeries, setWatchPartiesSeries] = useState<Point[]>([]);
  const [downloadsSeries, setDownloadsSeries] = useState<Point[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;

    (async () => {
      setLoading(true);

      const group: Period =
        period === "day"
          ? "day"
          : period === "week"
            ? "day"
            : period === "month"
              ? "day"
              : "month";

      const [v, ms, wp, dl, s] = await Promise.all([
        post<Point[]>("/views", { period, value, group }),
        post<Point[]>("/mini-series", { period, value, group }),
        post<Point[]>("/watch-parties", { period, value, group }),
        post<Point[]>("/downloads", { period, value, group }),
        post<Summary>("/summary", { period, value }),
      ]);

      if (!alive) return;
      setViewsSeries(v || []);
      setMiniSeries(ms || []);
      setWatchPartiesSeries(wp || []);
      setDownloadsSeries(dl || []);
      if (s) setSummary(s);
      setLoading(false);
    })();

    return () => {
      alive = false;
    };
  }, [period, value]);

  const viewsPoints = viewsSeries.map((p) => ({
    label: p.date,
    value: p.n ?? p.total ?? 0,
  }));

  const miniPoints = miniSeries.map((p) => ({
    label: p.date,
    value: p.n ?? p.total ?? 0,
  }));

  const watchPartyPoints = watchPartiesSeries.map((p) => ({
    label: p.date,
    value: p.n ?? p.total ?? 0,
  }));

  const downloadPoints = downloadsSeries.map((p) => ({
    label: p.date,
    value: p.n ?? p.total ?? 0,
  }));

  const totalAiShorts = miniSeries.reduce((acc, p) => acc + (p.ai || 0), 0);
  const totalClipShorts = miniSeries.reduce((acc, p) => acc + (p.clip || 0), 0);
  const totalMovieDownloads =
    summary?.movieDownloads ??
    downloadsSeries.reduce((acc, p) => acc + (p.movie || 0), 0);
  const totalEpisodeDownloads =
    summary?.episodeDownloads ??
    downloadsSeries.reduce((acc, p) => acc + (p.episode || 0), 0);

  return (
    <section className="space-y-4">
      {/* Period Filters */}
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

        <div className="flex flex-wrap items-center gap-4 text-xs text-sand-100/65">
          <span>
            Views: <strong className="text-white">{(summary?.views ?? 0).toLocaleString()}</strong>
          </span>
          <span>
            Mini Series: <strong className="text-white">{(summary?.miniSeries ?? 0).toLocaleString()}</strong>
          </span>
          <span>
            Watch Parties: <strong className="text-white">{(summary?.watchParties ?? 0).toLocaleString()}</strong>
          </span>
          <span>
            Downloads: <strong className="text-white">{(summary?.downloads ?? 0).toLocaleString()}</strong>
          </span>
        </div>
      </div>

      {/* 4 Analytics Charts: Views | Mini Series | Watch Parties | Downloads */}
      <div className="grid gap-4 xl:grid-cols-2">
        {/* 1. Views */}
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
                Views (Monthly target: 7,000)
              </h3>
            </div>
          </div>
          <AnalyticsLineChart data={viewsPoints} title="views" color="#5eead4" />
        </article>

        {/* 2. Mini Series */}
        <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-violet-300/20 bg-violet-300/10 text-violet-200">
              <PlaySquare className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                Shorts
              </p>
              <h3 className="text-sm font-semibold text-white">
                Mini series uploaded (Monthly target: 20)
              </h3>
            </div>
          </div>
          <AnalyticsLineChart data={miniPoints} title="mini series" color="#a78bfa" />
          <div className="mt-3 flex flex-wrap gap-4 text-[10px] uppercase tracking-wider text-sand-100/50">
            <span>AI Videos: {totalAiShorts}</span>
            <span>Clips: {totalClipShorts}</span>
          </div>
        </article>

        {/* 3. Watch Parties */}
        <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-clay-300/25 bg-clay-500/15 text-clay-200">
              <Users2 className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                Community
              </p>
              <h3 className="text-sm font-semibold text-white">
                Watch parties started (Monthly target: 4)
              </h3>
            </div>
          </div>
          <AnalyticsLineChart
            data={watchPartyPoints}
            title="watch parties"
            color="#e9c7a8"
          />
        </article>

        {/* 4. Offline Downloads */}
        <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-sky-300/20 bg-sky-300/10 text-sky-200">
              <Download className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                Mobile Offline Sharing
              </p>
              <h3 className="text-sm font-semibold text-white">
                Offline downloads sold (Target: 10 Movies & 20 Episodes)
              </h3>
            </div>
          </div>
          <AnalyticsLineChart
            data={downloadPoints}
            title="downloads"
            color="#38bdf8"
          />
          <div className="mt-3 flex flex-wrap gap-4 text-[10px] uppercase tracking-wider text-sand-100/50">
            <span>Movies sold offline: {totalMovieDownloads} / 10</span>
            <span>TV Episodes sold offline: {totalEpisodeDownloads} / 20</span>
          </div>
        </article>
      </div>

      {loading && (
        <p className="text-center text-xs text-sand-100/40">
          Loading business analytics...
        </p>
      )}
    </section>
  );
}
