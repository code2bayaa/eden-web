import { AlertCircle, CheckCircle2, CloudUpload, Film, Image as ImageIcon, Loader2, PlaySquare, Subtitles, X } from 'lucide-react'
import { getDisplayUploadStatus, isJobActive, type UploadJob, type UploadJobItem } from '../lib/uploadPolling'

function categoryIcon(category: string) {
  switch (category) {
    case 'images':
      return <ImageIcon className="size-3.5 shrink-0 text-teal-300" />
    case 'videos':
      return <Film className="size-3.5 shrink-0 text-clay-400" />
    case 'mini_series':
    case 'trailors':
      return <PlaySquare className="size-3.5 shrink-0 text-amber-300" />
    case 'subtitles':
      return <Subtitles className="size-3.5 shrink-0 text-sky-300" />
    default:
      return <CloudUpload className="size-3.5 shrink-0 text-teal-300" />
  }
}

function entityLabel(entityType: string, action: string) {
  const typeMap: Record<string, string> = {
    movie: 'Movie',
    tv: 'TV Show',
    season: 'Season',
    episode: 'Episode',
    person: 'Person',
    mini_series: 'Mini Series Short',
    studio_image: 'Studio Image',
    business_profile_image: 'Head Shot',
  }
  const base = typeMap[entityType] || entityType
  return action === 'update' ? `${base} Media Update` : `${base} Media Upload`
}

function StatusPill({ status, progress }: { status: string; progress: number }) {
  const text = getDisplayUploadStatus(status)
  if (text === 'uploaded') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-teal-400/30 bg-teal-400/10 px-2 py-0.5 text-[11px] font-semibold text-teal-300">
        <CheckCircle2 className="size-3" />
        uploaded
      </span>
    )
  }
  if (text === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-400/30 bg-red-400/10 px-2 py-0.5 text-[11px] font-semibold text-red-300">
        <AlertCircle className="size-3" />
        failed
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
      <Loader2 className="size-3 animate-spin" />
      waiting upload... {Math.max(0, Math.min(99, Math.round(progress)))}%
    </span>
  )
}

function ItemProgressRow({ item }: { item: UploadJobItem }) {
  const statusText = getDisplayUploadStatus(item.status)
  const pct = statusText === 'uploaded' ? 100 : Math.max(0, Math.min(99, Math.round(item.progress || 0)))
  const barColor =
    statusText === 'uploaded'
      ? 'bg-teal-300'
      : statusText === 'failed'
        ? 'bg-red-400'
        : 'bg-clay-400'

  return (
    <div className="grid gap-1 rounded-md border border-white/5 bg-white/[0.025] px-2.5 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          {categoryIcon(item.category)}
          <span className="truncate font-medium text-white">{item.label}</span>
          {item.file_name && (
            <span className="hidden truncate text-[11px] text-sand-100/40 sm:inline">
              ({item.file_name})
            </span>
          )}
        </div>
        <span
          className={
            statusText === 'uploaded'
              ? 'text-[11px] font-semibold text-teal-300'
              : statusText === 'failed'
                ? 'text-[11px] font-semibold text-red-300'
                : 'text-[11px] font-medium text-amber-200'
          }
        >
          {statusText === 'waiting upload...' ? `waiting upload... (${pct}%)` : statusText}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {item.error && statusText === 'failed' && (
        <p className="text-[11px] text-red-300/90">{item.error}</p>
      )}
    </div>
  )
}

export function UploadJobCard({
  job,
  compact = false,
  onDismiss,
}: {
  job: UploadJob
  compact?: boolean
  onDismiss?: (id: string) => void
}) {
  const statusText = getDisplayUploadStatus(job.status)
  const pct = statusText === 'uploaded' ? 100 : Math.max(0, Math.min(99, Math.round(job.progress || 0)))
  const barColor =
    statusText === 'uploaded'
      ? 'bg-teal-300'
      : statusText === 'failed'
        ? 'bg-red-400'
        : 'bg-clay-400'

  return (
    <div className="rounded-lg border border-white/10 bg-[#111317] p-3.5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CloudUpload className="size-4 shrink-0 text-teal-300" />
            <p className="truncate text-sm font-semibold text-white">
              {entityLabel(job.entity_type, job.action)}
            </p>
          </div>
          <p className="mt-0.5 text-[11px] text-sand-100/40">
            Job ID: <span className="font-mono">{job.id.slice(0, 8)}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <StatusPill status={job.status} progress={pct} />
          {onDismiss && !isJobActive(job) && (
            <button
              type="button"
              onClick={() => onDismiss(job.id)}
              className="rounded p-1 text-sand-100/40 transition hover:bg-white/10 hover:text-white"
              aria-label="Dismiss upload status"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px] text-sand-100/55">
          <span>{statusText}</span>
          <span className="font-mono font-semibold text-white">{pct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {!compact && job.items && job.items.length > 0 && (
        <div className="mt-3 grid gap-2">
          {job.items.map((item) => (
            <ItemProgressRow key={`${job.id}-${item.field}`} item={item} />
          ))}
        </div>
      )}

      {job.error && statusText === 'failed' && (
        <p className="mt-2 text-xs text-red-300">{job.error}</p>
      )}
    </div>
  )
}

export function UploadProgressPanel({
  jobs,
  title = 'Background Media Uploads',
  onDismiss,
  maxVisible = 5,
}: {
  jobs: UploadJob[]
  title?: string
  onDismiss?: (id: string) => void
  maxVisible?: number
}) {
  if (!jobs || jobs.length === 0) return null

  const activeCount = jobs.filter((j) => isJobActive(j)).length
  const visible = jobs.slice(0, maxVisible)

  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.035] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CloudUpload className="size-4 text-teal-300" />
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-sand-100/80">
            {title}
          </h3>
        </div>
        <span className="text-xs text-sand-100/55">
          {activeCount > 0 ? `${activeCount} waiting upload...` : 'All uploads synced'}
        </span>
      </div>

      <div className="grid gap-3">
        {visible.map((job) => (
          <UploadJobCard key={job.id} job={job} onDismiss={onDismiss} />
        ))}
      </div>
    </div>
  )
}
