import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  CheckCircle2,
  Clock,
  Film,
  Globe,
  Megaphone,
  PlaySquare,
  RefreshCw,
  Search,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { joinMpesaRoom, newSocketKey } from "../lib/mpesaRoom";

type PackageType = "media" | "shorts" | "celebrities";

type CatalogItem = {
  id: PackageType;
  name: string;
  pricePerDay: number;
  maxItems: number;
  unit: string;
  tagline: string;
  description: string;
};

type StudioMediaItem = {
  movie_id: number;
  id: number;
  type: "movie" | "tv";
  title: string;
  region?: string;
  poster_path?: string;
};

type StudioShortItem = {
  video_id: number;
  key: string;
  name: string;
  mode: string;
  type: string;
  media_id: number;
};

type StudioCelebrityItem = {
  person_id: number;
  id: number;
  name: string;
  department?: string;
  profile_path?: string;
};

type RegionOption = {
  code: string;
  name: string;
};

type StudioPackageRow = {
  id: number;
  package_type: PackageType;
  regions: string[];
  item_ids: any[];
  days: number;
  price_per_day: number;
  total_amount: number;
  payment_mode: string;
  payment_ref?: string | null;
  status: "pending" | "active" | "expired" | "failed" | "cancelled";
  starts_at?: string | null;
  expires_at?: string | null;
  created_at?: string | null;
};

const DEFAULT_CATALOG: CatalogItem[] = [
  {
    id: "media",
    name: "Media Spotlight",
    pricePerDay: 100,
    maxItems: 5,
    unit: "media",
    tagline: 'Prioritise up to 5 Eden movies & TV slots under "Sponsored"',
    description:
      'Prioritise media slots in /movies web app, TV app, and mobile app for Eden movies and TV under "Sponsored".',
  },
  {
    id: "shorts",
    name: "Shorts & Trailers Boost",
    pricePerDay: 30,
    maxItems: 20,
    unit: "shorts",
    tagline: "Prioritise up to 20 trailers, mini-series or shorts on Shorts home",
    description:
      "Prioritise trailers and mini-series or shorts on the Shorts home page in mobile app and web app.",
  },
  {
    id: "celebrities",
    name: "Celebrity Shelf",
    pricePerDay: 50,
    maxItems: 30,
    unit: "celebrities",
    tagline: 'Prioritise up to 30 celebrities under "Sponsored" on People page',
    description:
      'Prioritise celebrity slots on the People page in movies web app, TV app, and mobile app under "Sponsored".',
  },
];

const PACKAGES_API = () => {
  const isDev = import.meta.env.VITE_ENVIRONMENT === "development";
  if (isDev) {
    return (
      import.meta.env.VITE_PACKAGES ||
      (import.meta.env.VITE_ANALYTICS
        ? String(import.meta.env.VITE_ANALYTICS).replace(/\/analytics\/?$/, "/packages")
        : "http://localhost:5005/packages")
    );
  }
  return (
    import.meta.env.VITE_PACKAGES_LIVE ||
    (import.meta.env.VITE_ANALYTICS_LIVE
      ? String(import.meta.env.VITE_ANALYTICS_LIVE).replace(/\/analytics\/?$/, "/packages")
      : "/packages")
  );
};

async function postPackages<T = any>(path: string, body: Record<string, any> = {}): Promise<T> {
  const res = await fetch(`${PACKAGES_API()}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": import.meta.env.VITE_API_KEY,
    },
    body: JSON.stringify(body),
  });
  return res.json();
}

function formatExpiry(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PackagesWorkspace() {
  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState<CatalogItem[]>(DEFAULT_CATALOG);
  const [packages, setPackages] = useState<StudioPackageRow[]>([]);
  const [mediaItems, setMediaItems] = useState<StudioMediaItem[]>([]);
  const [shortItems, setShortItems] = useState<StudioShortItem[]>([]);
  const [celebrityItems, setCelebrityItems] = useState<StudioCelebrityItem[]>([]);
  const [regions, setRegions] = useState<RegionOption[]>([]);

  const [selectedType, setSelectedType] = useState<PackageType>("media");
  const [selectedRegions, setSelectedRegions] = useState<string[]>(["All Regions"]);
  const [regionQuery, setRegionQuery] = useState("");
  const [itemQuery, setItemQuery] = useState("");

  const [selectedMediaIds, setSelectedMediaIds] = useState<number[]>([]);
  const [selectedShortKeys, setSelectedShortKeys] = useState<string[]>([]);
  const [selectedCelebrityIds, setSelectedCelebrityIds] = useState<number[]>([]);

  const [days, setDays] = useState(1);
  const [payMode, setPayMode] = useState<"mpesa" | "airtel">("mpesa");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<{
    package_id: number;
    checkout_request_id: string;
    amount: number;
    mode: string;
  } | null>(null);

  const socketCleanupRef = useRef<(() => void) | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const res = await postPackages("/catalog");
      if (res?.status) {
        if (Array.isArray(res.catalog) && res.catalog.length) setCatalog(res.catalog);
        setPackages(Array.isArray(res.packages) ? res.packages : []);
        setMediaItems(Array.isArray(res.items?.media) ? res.items.media : []);
        setShortItems(Array.isArray(res.items?.shorts) ? res.items.shorts : []);
        setCelebrityItems(Array.isArray(res.items?.celebrities) ? res.items.celebrities : []);
        setRegions(Array.isArray(res.regions) ? res.regions : []);
        if (res.studio_phone && !phone) setPhone(String(res.studio_phone));
      } else if (res?.message) {
        toast.error(res.message);
      }
    } catch {
      toast.error("Could not load studio packages");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
    return () => {
      socketCleanupRef.current?.();
    };
  }, []);

  const activeTier = useMemo(
    () => catalog.find((c) => c.id === selectedType) || DEFAULT_CATALOG[0],
    [catalog, selectedType]
  );

  const totalCost = activeTier.pricePerDay * days;

  const currentSelectedCount =
    selectedType === "media"
      ? selectedMediaIds.length
      : selectedType === "shorts"
        ? selectedShortKeys.length
        : selectedCelebrityIds.length;

  const filteredRegions = useMemo(() => {
    const q = regionQuery.trim().toLowerCase();
    const list = q
      ? regions.filter((r) => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
      : regions;
    return list.slice(0, 60);
  }, [regions, regionQuery]);

  const filteredMedia = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return q ? mediaItems.filter((m) => m.title.toLowerCase().includes(q)) : mediaItems;
  }, [mediaItems, itemQuery]);

  const filteredShorts = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return q
      ? shortItems.filter(
          (s) => s.name.toLowerCase().includes(q) || s.mode.toLowerCase().includes(q)
        )
      : shortItems;
  }, [shortItems, itemQuery]);

  const filteredCelebrities = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return q
      ? celebrityItems.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.department || "").toLowerCase().includes(q)
        )
      : celebrityItems;
  }, [celebrityItems, itemQuery]);

  const toggleRegion = (name: string) => {
    if (name === "All Regions") {
      setSelectedRegions(["All Regions"]);
      return;
    }
    setSelectedRegions((prev) => {
      const withoutAll = prev.filter((r) => r !== "All Regions");
      if (withoutAll.includes(name)) {
        const next = withoutAll.filter((r) => r !== name);
        return next.length ? next : ["All Regions"];
      }
      return [...withoutAll, name];
    });
  };

  const toggleMedia = (movieId: number) => {
    setSelectedMediaIds((prev) => {
      if (prev.includes(movieId)) return prev.filter((id) => id !== movieId);
      if (prev.length >= activeTier.maxItems) {
        toast.error(`Media Spotlight supports up to ${activeTier.maxItems} media items per package.`);
        return prev;
      }
      return [...prev, movieId];
    });
  };

  const toggleShort = (key: string) => {
    setSelectedShortKeys((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= activeTier.maxItems) {
        toast.error(`Shorts & Trailers Boost supports up to ${activeTier.maxItems} shorts per package.`);
        return prev;
      }
      return [...prev, key];
    });
  };

  const toggleCelebrity = (personId: number) => {
    setSelectedCelebrityIds((prev) => {
      if (prev.includes(personId)) return prev.filter((id) => id !== personId);
      if (prev.length >= activeTier.maxItems) {
        toast.error(`Celebrity Shelf supports up to ${activeTier.maxItems} celebrities per package.`);
        return prev;
      }
      return [...prev, personId];
    });
  };

  const confirmPayment = async (order: { package_id: number; checkout_request_id: string }) => {
    setConfirming(true);
    try {
      const res = await postPackages("/confirm", {
        package_id: order.package_id,
        checkout_request_id: order.checkout_request_id,
      });
      if (res?.status) {
        toast.success(res.message || "Package activated!");
        socketCleanupRef.current?.();
        socketCleanupRef.current = null;
        setPendingOrder(null);
        setSelectedMediaIds([]);
        setSelectedShortKeys([]);
        setSelectedCelebrityIds([]);
        await loadCatalog();
      } else if (res?.pending) {
        toast.message(res.message || "Waiting for payment confirmation...");
      } else {
        toast.error(res?.message || "Payment was not completed");
        setPendingOrder(null);
        await loadCatalog();
      }
    } catch {
      toast.error("Could not confirm payment");
    } finally {
      setConfirming(false);
    }
  };

  const handlePurchase = async () => {
    if (currentSelectedCount === 0) {
      toast.error(`Select at least 1 ${activeTier.unit} item to promote.`);
      return;
    }
    if (!phone.trim()) {
      toast.error("Enter a valid M-PESA or Airtel Money phone number.");
      return;
    }

    const itemPayload =
      selectedType === "media"
        ? selectedMediaIds.map((movie_id) => ({ movie_id }))
        : selectedType === "shorts"
          ? selectedShortKeys.map((key) => ({ key }))
          : selectedCelebrityIds.map((person_id) => ({ person_id }));

    const socketKey = newSocketKey();
    setSubmitting(true);
    try {
      const res = await postPackages("/purchase", {
        package_type: selectedType,
        regions: selectedRegions,
        item_ids: itemPayload,
        days,
        telephone: phone.trim(),
        mode: payMode,
        socket_key: socketKey,
      });

      if (!res?.status) {
        toast.error(res?.message || "Could not start payment");
        return;
      }

      const order = {
        package_id: Number(res.package_id),
        checkout_request_id: String(res.checkout_request_id || ""),
        amount: Number(res.amount || totalCost),
        mode: String(res.mode || payMode),
      };
      setPendingOrder(order);
      toast.success(res.message || "STK prompt sent to your phone. Enter your PIN to activate.");

      if (res.simulated) {
        await confirmPayment(order);
        return;
      }

      if (res.sockets_url && res.merchant && res.sig) {
        socketCleanupRef.current?.();
        socketCleanupRef.current = joinMpesaRoom(
          res.sockets_url,
          res.merchant,
          socketKey,
          res.sig,
          (cb) => {
            const code = cb?.ResultCode ?? cb?.Body?.stkCallback?.ResultCode;
            if (Number(code) === 0) {
              confirmPayment(order);
            } else if (code !== undefined) {
              toast.error(cb?.ResultDesc || "Payment cancelled or failed");
              confirmPayment(order);
            }
          }
        );
      }
    } catch {
      toast.error("Could not initiate package purchase");
    } finally {
      setSubmitting(false);
    }
  };

  const tierIcon = (id: PackageType) => {
    if (id === "media") return <Film className="size-4" />;
    if (id === "shorts") return <PlaySquare className="size-4" />;
    return <UsersRound className="size-4" />;
  };

  return (
    <section className="space-y-4">
      {/* Header + 3 Package Tier Cards */}
      <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
              Studio packages
            </p>
            <h2 className="text-lg font-semibold text-white">
              Advertise studio media &amp; target specific regions
            </h2>
            <p className="mt-1 text-xs text-sand-100/50">
              Gain an advantage across UKO Movies web, TV, and mobile apps. Monetization never requires a package.
            </p>
          </div>
          <button
            type="button"
            onClick={loadCatalog}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-white/10 px-3 text-xs font-medium text-sand-100 hover:bg-white/[0.06] disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {catalog.map((tier) => {
            const active = selectedType === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => {
                  setSelectedType(tier.id);
                  setItemQuery("");
                }}
                className={`rounded-lg border p-4 text-left transition ${
                  active
                    ? "border-clay-400 bg-clay-500/15 ring-1 ring-clay-400/50"
                    : "border-white/10 bg-[#111317] hover:border-white/25"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                    <span className="grid size-7 place-items-center rounded-md bg-white/[0.06] text-clay-300">
                      {tierIcon(tier.id)}
                    </span>
                    {tier.name}
                  </span>
                  {active ? (
                    <span className="rounded-full bg-clay-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      Selected
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-xs text-sand-100/55">{tier.description}</p>
                <div className="mt-4 flex items-baseline justify-between border-t border-white/10 pt-3">
                  <span className="text-xl font-semibold text-teal-200">
                    KES {tier.pricePerDay}
                    <span className="text-xs font-normal text-sand-100/45"> / day</span>
                  </span>
                  <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-sand-100/80">
                    Up to {tier.maxItems} {tier.unit}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Package Builder & Checkout */}
      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.65fr]">
        {/* Left: Item & Region selection */}
        <div className="space-y-4">
          {/* Select items to promote */}
          <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                  Step 1 · Select {activeTier.unit}
                </p>
                <h3 className="text-base font-semibold text-white">
                  Choose up to {activeTier.maxItems} {activeTier.unit} to sponsor
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/25 bg-teal-300/10 px-3 py-1 text-xs font-semibold text-teal-200">
                <Sparkles className="size-3.5" />
                {currentSelectedCount} / {activeTier.maxItems} selected
              </span>
            </div>

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-sand-100/40" />
              <input
                type="text"
                value={itemQuery}
                onChange={(e) => setItemQuery(e.target.value)}
                placeholder={`Filter your studio ${activeTier.unit}...`}
                className="h-9 w-full rounded-md border border-white/10 bg-[#111317] pl-9 pr-3 text-sm text-white placeholder:text-sand-100/35 focus:border-clay-400 focus:outline-none"
              />
            </div>

            <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {selectedType === "media" &&
                (filteredMedia.length ? (
                  filteredMedia.map((m) => {
                    const checked = selectedMediaIds.includes(m.movie_id);
                    return (
                      <button
                        key={m.movie_id}
                        type="button"
                        onClick={() => toggleMedia(m.movie_id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm transition ${
                          checked
                            ? "border-teal-300/40 bg-teal-300/10 text-white"
                            : "border-white/5 bg-[#111317] text-sand-100/80 hover:border-white/20"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{m.title}</p>
                          <p className="text-[11px] uppercase tracking-wider text-sand-100/45">
                            {m.type === "tv" ? "TV Series" : "Movie"}
                            {m.region ? ` · ${m.region}` : ""}
                          </p>
                        </div>
                        <span
                          className={`grid size-5 shrink-0 place-items-center rounded border ${
                            checked
                              ? "border-teal-300 bg-teal-400 text-black"
                              : "border-white/20"
                          }`}
                        >
                          {checked ? <Check className="size-3.5" /> : null}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <p className="py-6 text-center text-xs text-sand-100/45">
                    No studio movies or TV shows found. Upload media first to promote it.
                  </p>
                ))}

              {selectedType === "shorts" &&
                (filteredShorts.length ? (
                  filteredShorts.map((s) => {
                    const checked = selectedShortKeys.includes(s.key);
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => toggleShort(s.key)}
                        className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm transition ${
                          checked
                            ? "border-teal-300/40 bg-teal-300/10 text-white"
                            : "border-white/5 bg-[#111317] text-sand-100/80 hover:border-white/20"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{s.name}</p>
                          <p className="text-[11px] uppercase tracking-wider text-sand-100/45">
                            {s.mode === "mini_series" ? "Mini Series / Short" : s.mode} · {s.type}
                          </p>
                        </div>
                        <span
                          className={`grid size-5 shrink-0 place-items-center rounded border ${
                            checked
                              ? "border-teal-300 bg-teal-400 text-black"
                              : "border-white/20"
                          }`}
                        >
                          {checked ? <Check className="size-3.5" /> : null}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <p className="py-6 text-center text-xs text-sand-100/45">
                    No studio trailers, mini-series, or shorts found yet.
                  </p>
                ))}

              {selectedType === "celebrities" &&
                (filteredCelebrities.length ? (
                  filteredCelebrities.map((c) => {
                    const checked = selectedCelebrityIds.includes(c.person_id);
                    return (
                      <button
                        key={c.person_id}
                        type="button"
                        onClick={() => toggleCelebrity(c.person_id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm transition ${
                          checked
                            ? "border-teal-300/40 bg-teal-300/10 text-white"
                            : "border-white/5 bg-[#111317] text-sand-100/80 hover:border-white/20"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{c.name}</p>
                          <p className="text-[11px] text-sand-100/45">
                            {c.department || "Talent"}
                          </p>
                        </div>
                        <span
                          className={`grid size-5 shrink-0 place-items-center rounded border ${
                            checked
                              ? "border-teal-300 bg-teal-400 text-black"
                              : "border-white/20"
                          }`}
                        >
                          {checked ? <Check className="size-3.5" /> : null}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <p className="py-6 text-center text-xs text-sand-100/45">
                    No studio celebrities / people found yet.
                  </p>
                ))}
            </div>
          </div>

          {/* Target Regions */}
          <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                  Step 2 · Target regions
                </p>
                <h3 className="text-base font-semibold text-white">
                  Market to specific regions
                </h3>
              </div>
              <Globe className="size-4 text-clay-300" />
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {selectedRegions.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => toggleRegion(r)}
                  className="inline-flex items-center gap-1 rounded-full border border-clay-400/40 bg-clay-500/20 px-2.5 py-1 text-xs font-medium text-clay-200"
                >
                  {r}
                  {r !== "All Regions" ? <span className="ml-0.5 text-clay-300">×</span> : null}
                </button>
              ))}
            </div>

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-sand-100/40" />
              <input
                type="text"
                value={regionQuery}
                onChange={(e) => setRegionQuery(e.target.value)}
                placeholder="Search country or region (e.g. Kenya, Uganda, Nigeria)..."
                className="h-9 w-full rounded-md border border-white/10 bg-[#111317] pl-9 pr-3 text-sm text-white placeholder:text-sand-100/35 focus:border-clay-400 focus:outline-none"
              />
            </div>

            <div className="mt-3 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => toggleRegion("All Regions")}
                className={`rounded-md border px-2.5 py-1 text-xs transition ${
                  selectedRegions.includes("All Regions")
                    ? "border-teal-300/40 bg-teal-300/15 text-teal-200"
                    : "border-white/10 bg-[#111317] text-sand-100/70 hover:border-white/25"
                }`}
              >
                All Regions
              </button>
              {filteredRegions.map((r) => {
                const picked = selectedRegions.includes(r.name);
                return (
                  <button
                    key={`${r.code}-${r.name}`}
                    type="button"
                    onClick={() => toggleRegion(r.name)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition ${
                      picked
                        ? "border-teal-300/40 bg-teal-300/15 text-teal-200"
                        : "border-white/10 bg-[#111317] text-sand-100/70 hover:border-white/25"
                    }`}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Checkout Summary */}
        <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-md border border-clay-300/25 bg-clay-500/15 text-clay-200">
                <Megaphone className="size-5" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                  Step 3 · Activate
                </p>
                <h3 className="text-base font-semibold text-white">Order summary</h3>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-white/10 bg-[#111317] p-3.5 text-xs">
              <div className="flex justify-between text-sand-100/65">
                <span>Package</span>
                <span className="font-semibold text-white">{activeTier.name}</span>
              </div>
              <div className="flex justify-between text-sand-100/65">
                <span>Slots selected</span>
                <span className="font-semibold text-white">
                  {currentSelectedCount} / {activeTier.maxItems} {activeTier.unit}
                </span>
              </div>
              <div className="flex justify-between text-sand-100/65">
                <span>Daily rate</span>
                <span className="font-semibold text-teal-200">KES {activeTier.pricePerDay} / day</span>
              </div>
              <div className="flex justify-between text-sand-100/65">
                <span>Regions</span>
                <span className="max-w-[60%] truncate text-right font-medium text-white">
                  {selectedRegions.join(", ")}
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-sand-100/70">
                Duration (days)
              </label>
              <div className="flex items-center gap-2">
                {[1, 3, 7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(d)}
                    className={`flex-1 rounded-md border py-1.5 text-xs font-semibold transition ${
                      days === d
                        ? "border-clay-400 bg-clay-500/20 text-white"
                        : "border-white/10 bg-[#111317] text-sand-100/65 hover:border-white/25"
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-sand-100/70">
                Payment method
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(["mpesa", "airtel"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMode(m)}
                    className={`rounded-md border py-2 text-xs font-semibold uppercase tracking-wider transition ${
                      payMode === m
                        ? "border-teal-300/50 bg-teal-300/15 text-teal-200"
                        : "border-white/10 bg-[#111317] text-sand-100/60"
                    }`}
                  >
                    {m === "mpesa" ? "M-PESA" : "Airtel Money"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-sand-100/70">
                Phone number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="07XXXXXXXX or 2547XXXXXXXX"
                className="h-9 w-full rounded-md border border-white/10 bg-[#111317] px-3 text-sm text-white placeholder:text-sand-100/35 focus:border-clay-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-sand-100/60">Total due</span>
              <span className="text-2xl font-bold text-teal-200">KES {totalCost.toLocaleString()}</span>
            </div>

            <button
              type="button"
              onClick={handlePurchase}
              disabled={submitting || currentSelectedCount === 0}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-clay-500 px-4 text-sm font-bold text-white transition hover:bg-clay-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Sending payment prompt..." : `Pay KES ${totalCost.toLocaleString()} & Activate`}
            </button>

            {pendingOrder ? (
              <div className="rounded-md border border-amber-300/30 bg-amber-300/10 p-3 text-xs text-amber-100">
                <p className="font-semibold">Awaiting payment confirmation</p>
                <p className="mt-0.5 text-amber-100/75">
                  Complete the prompt on your phone, then click below if it does not auto-confirm.
                </p>
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => confirmPayment(pendingOrder)}
                  className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded bg-amber-400 px-3 text-xs font-bold text-black hover:bg-amber-300 disabled:opacity-50"
                >
                  <CheckCircle2 className="size-3.5" />
                  {confirming ? "Checking payment..." : "Confirm payment now"}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Active & Past Packages */}
      <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
              Campaigns
            </p>
            <h3 className="text-base font-semibold text-white">Your studio packages</h3>
          </div>
          <span className="text-xs text-sand-100/50">
            {packages.filter((p) => p.status === "active").length} active
          </span>
        </div>

        {packages.length === 0 ? (
          <p className="py-6 text-center text-xs text-sand-100/45">
            No packages purchased yet. Choose a tier above to promote your studio&apos;s media, shorts, or celebrities.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {packages.map((pkg) => {
              const tier = catalog.find((c) => c.id === pkg.package_type);
              const badgeColor =
                pkg.status === "active"
                  ? "border-teal-300/30 bg-teal-300/15 text-teal-200"
                  : pkg.status === "pending"
                    ? "border-amber-300/30 bg-amber-300/15 text-amber-200"
                    : "border-white/10 bg-white/5 text-sand-100/50";
              return (
                <article
                  key={pkg.id}
                  className="rounded-lg border border-white/10 bg-[#111317] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                      {tierIcon(pkg.package_type)}
                      {tier?.name || pkg.package_type}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badgeColor}`}
                    >
                      {pkg.status}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-sand-100/60">
                    <span>
                      {pkg.item_ids.length} {tier?.unit || "items"}
                    </span>
                    <span>·</span>
                    <span>
                      KES {pkg.total_amount.toLocaleString()} ({pkg.days}d)
                    </span>
                    <span>·</span>
                    <span>{pkg.regions.join(", ")}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-sand-100/45">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      Expires: {formatExpiry(pkg.expires_at)}
                    </span>
                    {pkg.status === "pending" && pkg.payment_ref ? (
                      <button
                        type="button"
                        onClick={() =>
                          confirmPayment({
                            package_id: pkg.id,
                            checkout_request_id: String(pkg.payment_ref),
                          })
                        }
                        className="font-semibold text-amber-300 hover:underline"
                      >
                        Verify payment
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
