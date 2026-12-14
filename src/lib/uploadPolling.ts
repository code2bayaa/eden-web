import { useCallback, useEffect, useRef, useState } from 'react'
import { endpoint } from './eden'

export type UploadDashboardMode = 'studio' | 'business'

export type UploadJobStatus = 'waiting' | 'uploading' | 'uploaded' | 'failed'

export type UploadJobItem = {
  field: string
  category: string // images | videos | mini_series | trailors | subtitles
  label: string
  target: string // cloud_public | cloud_private | youtube
  status: UploadJobStatus
  status_text: string
  progress: number
  file_name?: string | null
  file_size?: number
  remote_key?: string | null
  error?: string | null
}

export type UploadJob = {
  id: string
  upload_id: string
  dashboard: UploadDashboardMode
  owner_id: number
  entity_type: string
  entity_id: number
  action: string
  status: UploadJobStatus
  status_text: string
  progress: number
  items: UploadJobItem[]
  message?: string | null
  error?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export function getDisplayUploadStatus(status?: string | null): 'uploaded' | 'waiting upload...' | 'failed' {
  if (status === 'uploaded') return 'uploaded'
  if (status === 'failed') return 'failed'
  return 'waiting upload...'
}

export function isJobActive(job?: Pick<UploadJob, 'status'> | null): boolean {
  if (!job) return false
  return job.status === 'waiting' || job.status === 'uploading'
}

function deriveOrigin(fallbackUrl?: string): string {
  try {
    if (fallbackUrl) return new URL(fallbackUrl).origin
  } catch {
    // ignore
  }
  return 'http://localhost:5005'
}

export function getUploadStatusBaseUrl(mode: UploadDashboardMode): string {
  if (mode === 'business') {
    const configured = endpoint(
      import.meta.env.VITE_PERSON_UPLOAD_STATUS || '',
      import.meta.env.VITE_PERSON_UPLOAD_STATUS_LIVE || '',
    )
    if (configured) return configured
    const fallback = endpoint(
      import.meta.env.VITE_PERSON_MINI_SERIES_UPLOAD || '',
      import.meta.env.VITE_PERSON_MINI_SERIES_UPLOAD_LIVE || '',
    )
    return `${deriveOrigin(fallback)}/person/upload/status`
  }

  const configured = endpoint(
    import.meta.env.VITE_UPLOAD_STATUS || '',
    import.meta.env.VITE_UPLOAD_STATUS_LIVE || '',
  )
  if (configured) return configured
  const fallback = endpoint(
    import.meta.env.VITE_MOVIE_MEDIA || '',
    import.meta.env.VITE_MOVIE_MEDIA_LIVE || '',
  )
  return `${deriveOrigin(fallback)}/upload/status`
}

export async function fetchUploadJob(mode: UploadDashboardMode, uploadId: string): Promise<UploadJob | null> {
  const base = getUploadStatusBaseUrl(mode)
  const res = await fetch(`${base}/${encodeURIComponent(uploadId)}`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      'x-api-key': import.meta.env.VITE_API_KEY,
    },
  })
  if (!res.ok) return null
  const json = await res.json()
  return json?.status && json?.data ? (json.data as UploadJob) : null
}

export async function fetchUploadJobs(
  mode: UploadDashboardMode,
  opts?: { entityType?: string; entityId?: number; limit?: number },
): Promise<UploadJob[]> {
  const base = getUploadStatusBaseUrl(mode)
  const qs = new URLSearchParams()
  if (opts?.entityType) qs.set('entity_type', opts.entityType)
  if (opts?.entityId && opts.entityId > 0) qs.set('entity_id', String(opts.entityId))
  if (opts?.limit) qs.set('limit', String(opts.limit))
  const url = qs.toString() ? `${base}?${qs.toString()}` : base

  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: {
      'x-api-key': import.meta.env.VITE_API_KEY,
    },
  })
  if (!res.ok) return []
  const json = await res.json()
  return json?.status && Array.isArray(json?.data) ? (json.data as UploadJob[]) : []
}

// Lightweight cross-component event bus so any nested upload form can notify the dashboard-level tracker
const UPLOAD_EVENT_NAME = 'eden:upload-job-queued'

export function broadcastQueuedUploadJob(mode: UploadDashboardMode, job: Partial<UploadJob> & { upload_id: string }) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(UPLOAD_EVENT_NAME, {
      detail: { mode, job },
    }),
  )
}

export function buildOptimisticJob(
  mode: UploadDashboardMode,
  payload: {
    upload_id: string
    entity_type?: string
    entity_id?: number
    action?: string
    upload_status?: UploadJobStatus
    status?: UploadJobStatus
    status_text?: string
    progress?: number
    items?: UploadJobItem[]
    message?: string
  },
): UploadJob {
  const status: UploadJobStatus = payload.upload_status || payload.status || 'waiting'
  return {
    id: payload.upload_id,
    upload_id: payload.upload_id,
    dashboard: mode,
    owner_id: 0,
    entity_type: payload.entity_type || 'media',
    entity_id: Number(payload.entity_id || 0),
    action: payload.action || 'upload',
    status,
    status_text: payload.status_text || getDisplayUploadStatus(status),
    progress: Number(payload.progress || 0),
    items: Array.isArray(payload.items) ? payload.items : [],
    message: payload.message || getDisplayUploadStatus(status),
    error: null,
  }
}

export function useUploadJobsPoller({
  mode,
  entityType,
  entityId,
  limit = 15,
  pollIntervalMs = 1500,
  autoLoad = true,
  listenBroadcast = true,
  onJobCompleted,
  onJobFailed,
}: {
  mode: UploadDashboardMode
  entityType?: string
  entityId?: number
  limit?: number
  pollIntervalMs?: number
  autoLoad?: boolean
  listenBroadcast?: boolean
  onJobCompleted?: (job: UploadJob) => void
  onJobFailed?: (job: UploadJob) => void
}) {
  const [jobs, setJobs] = useState<UploadJob[]>([])
  const notifiedRef = useRef<Set<string>>(new Set())
  const onCompletedRef = useRef(onJobCompleted)
  const onFailedRef = useRef(onJobFailed)
  onCompletedRef.current = onJobCompleted
  onFailedRef.current = onJobFailed

  const mergeJobs = useCallback((incoming: UploadJob[], triggerCallbacks: boolean) => {
    setJobs((prev) => {
      const prevById = new Map(prev.map((j) => [j.id, j]))
      const nextById = new Map(prev.map((j) => [j.id, j]))

      for (const job of incoming) {
        const previous = prevById.get(job.id)
        nextById.set(job.id, job)

        if (triggerCallbacks && !notifiedRef.current.has(job.id)) {
          const wasActive = !previous || isJobActive(previous)
          if (wasActive && job.status === 'uploaded') {
            notifiedRef.current.add(job.id)
            onCompletedRef.current?.(job)
          } else if (wasActive && job.status === 'failed') {
            notifiedRef.current.add(job.id)
            onFailedRef.current?.(job)
          }
        }
      }

      return Array.from(nextById.values()).sort((a, b) => {
        const activeDiff = Number(isJobActive(b)) - Number(isJobActive(a))
        if (activeDiff !== 0) return activeDiff
        const tA = a.created_at ? Date.parse(a.created_at) : Date.now()
        const tB = b.created_at ? Date.parse(b.created_at) : Date.now()
        return tB - tA
      })
    })
  }, [])

  const trackJob = useCallback(
    (job: UploadJob) => {
      notifiedRef.current.delete(job.id)
      mergeJobs([job], false)
    },
    [mergeJobs],
  )

  const dismissJob = useCallback((jobId: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== jobId))
  }, [])

  // Initial load from DB so active/recent uploads survive page reloads
  useEffect(() => {
    if (!autoLoad) return
    let cancelled = false
    ;(async () => {
      try {
        const list = await fetchUploadJobs(mode, { entityType, entityId, limit })
        if (!cancelled && list.length > 0) {
          for (const j of list) {
            if (!isJobActive(j)) notifiedRef.current.add(j.id)
          }
          mergeJobs(list, false)
        }
      } catch {
        // ignore transient network errors on initial load
      }
    })()
    return () => {
      cancelled = true
    }
  }, [autoLoad, mode, entityType, entityId, limit, mergeJobs])

  // Listen for queued upload broadcasts from nested forms
  useEffect(() => {
    if (!listenBroadcast || typeof window === 'undefined') return
    const handler = (evt: Event) => {
      const detail = (evt as CustomEvent).detail
      if (!detail || detail.mode !== mode || !detail.job?.upload_id) return
      const optimistic = buildOptimisticJob(mode, detail.job)
      if (entityType && optimistic.entity_type !== entityType) return
      if (entityId && entityId > 0 && optimistic.entity_id !== entityId) return
      trackJob(optimistic)
    }
    window.addEventListener(UPLOAD_EVENT_NAME, handler)
    return () => window.removeEventListener(UPLOAD_EVENT_NAME, handler)
  }, [listenBroadcast, mode, entityType, entityId, trackJob])

  // Poll DB while any tracked job is waiting or uploading
  const activeIdsKey = jobs
    .filter((j) => isJobActive(j))
    .map((j) => j.id)
    .sort()
    .join(',')

  useEffect(() => {
    if (!activeIdsKey) return
    const activeIds = activeIdsKey.split(',').filter(Boolean)
    let cancelled = false

    const pollOnce = async () => {
      try {
        const results = await Promise.all(activeIds.map((id) => fetchUploadJob(mode, id)))
        const valid = results.filter((j): j is UploadJob => Boolean(j))
        if (!cancelled && valid.length > 0) {
          mergeJobs(valid, true)
        }
      } catch {
        // ignore transient polling errors
      }
    }

    const timer = window.setInterval(pollOnce, pollIntervalMs)
    pollOnce()

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activeIdsKey, mode, pollIntervalMs, mergeJobs])

  return {
    jobs,
    activeJobs: jobs.filter((j) => isJobActive(j)),
    trackJob,
    dismissJob,
  }
}
