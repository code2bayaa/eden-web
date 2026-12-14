import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { LucideIcon } from 'lucide-react'
import { toast, Toaster } from 'sonner'
import { HomeLogo } from "./../../components/HomeLogo";
import { MugShot } from "./../../components/MugShot";
import { BusinessAnalyticsWorkspace } from "./../../components/BusinessAnalyticsWorkspace";
import { VerificationWorkspace } from "./../../components/VerificationWorkspace";
import { WithdrawCard, type Payout, type Withdrawal } from "./../../components/WithdrawCard";
import { UploadProgressPanel } from "./../../components/UploadProgressTracker";
import {
  broadcastQueuedUploadJob,
  buildOptimisticJob,
  getDisplayUploadStatus,
  useUploadJobsPoller,
} from "./../../lib/uploadPolling";
import { detectPayModeFromPhone } from "./../../lib/phoneCarrier";
import {
  BadgeCheck,
  BarChart3,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  Edit3,
  Eye,
  Film,
  LogOut,
  Mail,
  Megaphone,
  PlaySquare,
  Save,
  Send,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UserCircle,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { PersonAuthentication } from './signin'

export const Route = createFileRoute('/person/dashboard')({
  beforeLoad: async () => {
    const isLoggedIn = await PersonAuthentication()

    if (!isLoggedIn) {
      throw redirect({
        to: '/person/signin',
      })
    }
  },
  component: PersonDashboard,
})

type PersonSectionId = 'profile' | 'miniSeries' | 'analytics' | 'studios' | 'credits' | 'casting' | 'messages'

type RouteItem = {
  id: string
  label: string
  description: string
}

type SectionConfig = {
  id: PersonSectionId
  label: string
  eyebrow: string
  icon: LucideIcon
  routes: RouteItem[]
  personOnly?: boolean
}

type Person = {
  business_id?: number
  users_id?: number
  person_id: number
  is_person?: boolean
  is_user?: boolean
  name?: string
  original_name?: string
  email?: string
  telephone?: string
  biography?: string
  birth_date?: string
  death_date?: string
  gender?: string
  department?: any
  skills?: any
  place_of_birth?: string
  email_verified?: boolean
  telephone_verified?: boolean
  verification?: boolean
  profile_path?: string | null
}

type AllCounts = {
  views: number
  shorts: number
  watch_parties: number
  downloads: number
  movie_downloads?: number
  episode_downloads?: number
  monthly_withdrawable_amount: number
}

type MonetizationStatus = {
  month: string
  eligible: boolean
  counts?: AllCounts
  monthlyIncome: number
  monthlyPassiveIncome: number
  monthlyActiveIncome: number
  targets: {
    views: { current: number; all?: number; required: number; met: boolean }
    miniSeries: { current: number; all?: number; required: number; met: boolean }
    watchParties: { current: number; all?: number; required: number; met: boolean }
    downloads: {
      all?: number
      movies: { current: number; all?: number; required: number; met: boolean }
      episodes: { current: number; all?: number; required: number; met: boolean }
      met: boolean
    }
    verification: { email: boolean; phone: boolean; met: boolean }
  }
}

type Credit = {
  movie_id: number
  id: number
  type: string
  title: string
  overview?: string
  release_date?: string
  eden?: number
  character?: string
  department?: any
}

type StudioMovie = {
  movie_id: number
  id: number
  type: string
  eden: number
  title: string
  poster_path?: string
  release_date?: string
  overview?: string
  credited?: boolean
  character?: string
}

type Studio = {
  eden: number
  name: string
  email?: string
  phone?: string
  is_attached?: boolean
  is_worked_for?: boolean
  relationship?: string
  movies_count?: number
  credited_count?: number
  movies?: StudioMovie[]
}

type AttachableTitle = {
  movies_id: number
  media_id: number
  type: string
  eden: number
  studio: string
  title: string
  release_date?: string
}

type GenreOption = {
  id?: number | string
  name: string
  mode?: string
}

type CastingCall = {
  casting_id: number
  eden: number
  studio: string
  title?: string
  department?: string
  skill?: string
  region?: string
  description?: string
  compensation?: string
  deadline?: string
  matched?: boolean
}

type SentMessage = {
  message_id: number
  eden: number
  studio: string
  state: string
  subject?: string
  message?: string
}

const PERSON_MONETIZATION_TARGETS = {
  views: 7000,
  shorts: 20,
  watchParties: 4,
  downloads: 30, // 10 movies + 20 TV episodes
  movieDownloads: 10,
  episodeDownloads: 20,
}

const initialSections: SectionConfig[] = [
  {
    id: 'profile',
    label: 'Profile & Wallet',
    eyebrow: 'Account & Earnings',
    icon: Wallet,
    routes: [
      { id: 'profile', label: 'Profile', description: 'Your Business and Actor details and headshot' },
      { id: 'withdraw', label: 'Withdraw', description: 'Active wallet balance and M-PESA B2C withdrawals' },
      { id: 'monetization', label: 'Monetization', description: 'Monthly qualification rules, actual counts and required targets' },
      { id: 'verification', label: 'Verification', description: 'Verify your email address and telephone number' },
    ],
  },
  {
    id: 'miniSeries',
    label: 'Shorts',
    eyebrow: 'AI & Video Clips',
    icon: PlaySquare,
    routes: [
      { id: 'upload', label: 'Upload', description: 'Upload AI video or clip shorts (6 minutes max)' },
      { id: 'library', label: 'Library', description: 'View, edit and manage shorts you have uploaded' },
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    eyebrow: 'Business Metrics',
    icon: BarChart3,
    routes: [
      { id: 'overview', label: 'Analytics', description: 'Track views, shorts, started watch parties and offline mobile downloads' },
    ],
  },
  {
    id: 'studios',
    label: 'Studios & Movies',
    eyebrow: 'Attached & Worked For',
    icon: Building2,
    personOnly: true,
    routes: [
      { id: 'list', label: 'Studios & Movies', description: 'Studios you are attached to or have worked for, and movies belonging to each studio' },
    ],
  },
  {
    id: 'credits',
    label: 'Credits',
    eyebrow: 'Your Filmography',
    icon: Film,
    personOnly: true,
    routes: [
      { id: 'list', label: 'Filmography', description: 'Every film and episode you have been credited in' },
    ],
  },
  {
    id: 'casting',
    label: 'Casting',
    eyebrow: 'Studios hiring',
    icon: Megaphone,
    routes: [
      { id: 'calls', label: 'Casting calls', description: 'Open roles, the ones matching your department first' },
    ],
  },
  {
    id: 'messages',
    label: 'Messages',
    eyebrow: 'Reach out',
    icon: Mail,
    routes: [
      { id: 'inbox', label: 'Messages', description: 'Contact a studio and see what you have sent' },
    ],
  },
]

const inputClass =
  'h-10 w-full rounded-md border border-white/10 bg-[#111317] px-3 text-sm text-white outline-none transition placeholder:text-sand-100/25 focus:border-teal-300/50 focus:ring-2 focus:ring-teal-300/10'

const fileClass =
  'w-full rounded-md border border-white/10 bg-[#111317] px-3 py-2 text-sm text-sand-100/70 outline-none file:mr-3 file:rounded file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-sm file:text-white'

const textareaClass =
  'w-full rounded-md border border-white/10 bg-[#111317] px-3 py-2 text-sm text-white outline-none transition placeholder:text-sand-100/25 focus:border-teal-300/50 focus:ring-2 focus:ring-teal-300/10'

const endpoint = (dev: string, live: string) =>
  import.meta.env.VITE_ENVIRONMENT === 'development' ? dev : live

const PERSON_WITHDRAW_URL = endpoint(
  import.meta.env.VITE_PERSON_WITHDRAW || 'http://localhost:5005/person/withdraw',
  import.meta.env.VITE_PERSON_WITHDRAW_LIVE || 'https://entry.uko-app.co.ke/person/withdraw',
)

const ATTACHABLE_TITLES_URL = endpoint(
  import.meta.env.VITE_PERSON_ATTACHABLE_TITLES || 'http://localhost:5005/person/attachable-titles',
  import.meta.env.VITE_PERSON_ATTACHABLE_TITLES_LIVE || 'https://entry.uko-app.co.ke/person/attachable-titles',
)

const PERSON_GENRE_URL = endpoint(
  import.meta.env.VITE_PERSON_GENRE || import.meta.env.VITE_GENRE || 'http://localhost:5005/person/genre',
  import.meta.env.VITE_PERSON_GENRE_LIVE || import.meta.env.VITE_GENRE_LIVE || 'https://entry.uko-app.co.ke/person/genre',
)

const jsonHeaders = {
  'Content-Type': 'application/json',
  'x-api-key': import.meta.env.VITE_API_KEY,
}

async function personFetch(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: jsonHeaders,
    ...init,
  })
  return res.json()
}

function formatSeconds(sec?: number): string {
  const s = Math.max(0, Math.round(Number(sec || 0)))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}

function SectionTabs({
  section,
  activeRoute,
  onRouteChange,
}: {
  section: SectionConfig
  activeRoute: string
  onRouteChange: Dispatch<SetStateAction<string>>
}) {
  return (
    <section className="overflow-x-auto rounded-lg border border-white/10 bg-white/[0.035] p-2">
      <div className="flex min-w-max gap-2">
        {section.routes.map((route) => {
          const isActive = route.id === activeRoute
          return (
            <button
              key={route.id}
              type="button"
              onClick={() => onRouteChange(route.id)}
              className={`rounded-md px-3 py-2 text-left transition ${
                isActive ? 'bg-white text-[#111317]' : 'text-sand-100/65 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <span className="block text-sm font-bold">{route.label}</span>
              <span className={`block text-[11px] ${isActive ? 'text-[#111317]/60' : 'text-sand-100/38'}`}>
                {route.description}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function PersonDashboard() {
  const [sections] = useState<SectionConfig[]>(initialSections)
  const [activeSection, setActiveSection] = useState<PersonSectionId>('profile')
  const [activeRoute, setActiveRoute] = useState<string>('profile')
  const [person, setPerson] = useState<Person | null>(null)
  const [allViews, setAllViews] = useState<number>(0)
  const [allShorts, setAllShorts] = useState<number>(0)
  const [allWatchParties, setAllWatchParties] = useState<number>(0)
  const [allDownloads, setAllDownloads] = useState<number>(0)
  const [balance, setBalance] = useState<number>(0)
  const [passiveBalance, setPassiveBalance] = useState<number>(0)
  const [monetization, setMonetization] = useState<MonetizationStatus | null>(null)
  const [payout, setPayout] = useState<Payout>({
    phone: '',
    min: 100,
    withdrawals: [],
    monetized: false,
    verified: false,
  })
  const navigate = useNavigate()

  const loadProfile = async () => {
    try {
      const { status, data } = await personFetch(
        endpoint(import.meta.env.VITE_PERSON_PROFILE, import.meta.env.VITE_PERSON_PROFILE_LIVE),
        { method: 'GET' },
      )

      if (status) {
        setPerson(data.person)
        const c: Partial<AllCounts> = data.counts || data.monetization?.counts || {}
        setAllViews(Number(data.views ?? c.views ?? data.monetization?.targets?.views?.all ?? 0))
        setAllShorts(Number(data.shorts ?? c.shorts ?? data.monetization?.targets?.miniSeries?.all ?? 0))
        setAllWatchParties(Number(data.watch_parties ?? c.watch_parties ?? data.monetization?.targets?.watchParties?.all ?? 0))
        setAllDownloads(Number(data.downloads ?? c.downloads ?? data.monetization?.targets?.downloads?.all ?? 0))
        setBalance(Number(data.balance || 0))
        setPassiveBalance(Number(data.passive_balance || 0))
        setMonetization(data.monetization || null)
        setPayout({
          phone: data.payout_phone || data.person?.telephone || '',
          mode: data.payout_mode || detectPayModeFromPhone(data.payout_phone || data.person?.telephone),
          min: Number(data.min_withdrawal || 100),
          withdrawals: (data.withdrawals || []) as Withdrawal[],
          monetized: Boolean(data.monetization?.eligible),
          verified: Boolean(data.person?.verification),
        })
      }
    } catch (error) {
      console.log(error, 'error')
    }
  }

  useEffect(() => {
    loadProfile()
  }, [])

  const businessUploads = useUploadJobsPoller({
    mode: 'business',
    onJobCompleted: (job) => {
      toast.success(
        job.entity_type === 'business_profile_image' ? 'Head shot uploaded' : 'Short uploaded',
      )
      loadProfile()
    },
    onJobFailed: (job) => {
      toast.error(job.error || 'Background upload failed')
    },
  })

  const signOut = async () => {
    try {
      await personFetch(
        endpoint(import.meta.env.VITE_PERSON_SIGN_OUT, import.meta.env.VITE_PERSON_SIGN_OUT_LIVE),
        { method: 'GET' },
      )
    } catch (error) {
      console.log(error, 'error')
    }
    navigate({ to: '/person/signin' })
  }

  const isPerson = Boolean(person?.is_person || (person?.person_id && person.person_id > 0))

  const visibleSections = useMemo(
    () => sections.filter((s) => !s.personOnly || isPerson),
    [sections, isPerson],
  )

  const currentSection = useMemo(
    () => visibleSections.find((section) => section.id === activeSection) ?? visibleSections[0],
    [activeSection, visibleSections],
  )

  const currentRoute = useMemo(
    () => currentSection.routes.find((route) => route.id === activeRoute) ?? currentSection.routes[0],
    [currentSection, activeRoute],
  )

  function selectSection(sectionId: PersonSectionId) {
    const nextSection = visibleSections.find((section) => section.id === sectionId) ?? visibleSections[0]
    setActiveSection(nextSection.id)
    setActiveRoute(nextSection.routes[0].id)
  }

  return (
    <div className="min-h-screen bg-[#0b0d10] text-sand-100">
      <div className="grain-overlay" aria-hidden />
      <div className="flex min-h-screen flex-col lg:flex-row">
        <aside className="border-b border-white/10 bg-[#111317] px-4 py-4 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-72 lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r">
          <HomeLogo layout="inline" tone="studio" className="mb-3" />

          <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] p-3">
            <span className="grid size-12 place-items-center rounded-md border border-teal-300/20 bg-teal-300/10 text-teal-200">
              <UserCircle className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {person?.name || person?.original_name || 'EDEN BUSINESS'}
              </p>
              <p className="truncate text-xs text-sand-100/45">
                {isPerson && person?.is_user
                  ? 'Actor & Business Account'
                  : isPerson
                    ? 'Actor / Cast & Crew'
                    : 'Business Account'}
              </p>
            </div>
          </div>

          <nav className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:min-h-0 lg:flex-1 lg:auto-rows-min lg:grid-cols-1 lg:overflow-y-auto lg:pb-4">
            {visibleSections.map((section) => {
              const Icon = section.icon
              const isActive = section.id === currentSection.id

              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => selectSection(section.id)}
                  className={`flex min-h-14 items-center gap-3 rounded-md border px-3 py-2 text-left transition ${
                    isActive
                      ? 'border-clay-400/45 bg-clay-500/15 text-white'
                      : 'border-transparent text-sand-100/60 hover:border-white/10 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <Icon className={`size-4 shrink-0 ${isActive ? 'text-clay-300' : 'text-sand-100/35'}`} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{section.label}</span>
                    <span className="hidden truncate text-[11px] text-sand-100/38 lg:block">{section.eyebrow}</span>
                  </span>
                </button>
              )
            })}
          </nav>

          <button
            type="button"
            onClick={signOut}
            className="mt-4 flex w-full items-center gap-3 rounded-md border border-white/10 px-3 py-2 text-left text-sm text-sand-100/60 transition hover:bg-white/[0.06] hover:text-white"
          >
            <LogOut className="size-4 shrink-0" />
            Sign out
          </button>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0d10]/90 backdrop-blur-xl">
            <div className="flex flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-clay-400">
                  {currentSection.eyebrow}
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  {currentSection.label} — Business &amp; Person
                </h1>
                <p className="mt-1 max-w-3xl text-sm text-sand-100/55">{currentRoute.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {monetization?.eligible ? (
                  <span className="inline-flex h-9 items-center gap-2 rounded-md border border-teal-300/25 bg-teal-300/10 px-3 text-xs font-semibold text-teal-200">
                    <Sparkles className="size-4" />
                    Monthly Monetized
                  </span>
                ) : (
                  <span className="inline-flex h-9 items-center gap-2 rounded-md border border-white/10 px-3 text-xs text-sand-100/55">
                    <Clock className="size-4" />
                    Passive Earnings Mode
                  </span>
                )}

                {person?.verification ? (
                  <span className="inline-flex h-9 w-fit items-center gap-2 rounded-md border border-teal-300/25 bg-teal-300/10 px-3 text-sm text-teal-200">
                    <BadgeCheck className="size-4" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex h-9 w-fit items-center gap-2 rounded-md border border-white/10 px-3 text-sm text-sand-100/45">
                    <Circle className="size-4" />
                    Not verified
                  </span>
                )}
              </div>
            </div>
          </header>

          <div className="space-y-5 px-4 py-5 lg:px-6">
            <PersonMetrics
              views={allViews}
              shorts={allShorts}
              watchParties={allWatchParties}
              downloads={allDownloads}
            />

            <SectionTabs
              section={currentSection}
              activeRoute={currentRoute.id}
              onRouteChange={setActiveRoute}
            />

            <UploadProgressPanel
              jobs={businessUploads.jobs}
              title="Business Media Upload Progress"
              onDismiss={businessUploads.dismissJob}
            />

            {currentSection.id === 'profile' && (
              <ProfileWorkspace
                routeId={currentRoute.id}
                person={person}
                balance={balance}
                setBalance={setBalance}
                passiveBalance={passiveBalance}
                monetization={monetization}
                payout={payout}
                setPayout={setPayout}
                onSaved={loadProfile}
              />
            )}
            {currentSection.id === 'miniSeries' && (
              <ShortsWorkspace
                routeId={currentRoute.id}
                onRouteChange={setActiveRoute}
                isPerson={isPerson}
                onChanged={loadProfile}
              />
            )}
            {currentSection.id === 'analytics' && <BusinessAnalyticsWorkspace />}
            {currentSection.id === 'studios' && <StudiosWorkedForPanel />}
            {currentSection.id === 'credits' && <CreditsPanel />}
            {currentSection.id === 'casting' && <CastingPanel />}
            {currentSection.id === 'messages' && <MessagesPanel />}
          </div>
        </main>
      </div>
      <Toaster richColors position="top-center" />
    </div>
  )
}

/* ================================================================== */
/* UPDATE 1: PersonMetrics                                            */
/* - all views (count)                                                */
/* - all shorts (count)                                               */
/* - all watch parties (count)                                        */
/* - all downloads (count)                                            */
/* ================================================================== */
function PersonMetrics({
  views,
  shorts,
  watchParties,
  downloads,
}: {
  views: number
  shorts: number
  watchParties: number
  downloads: number
}) {
  const share = (value: number, target: number) =>
    target > 0 ? Math.min(100, Math.ceil((value / target) * 100)) : 0

  const metrics = [
    {
      label: 'All views',
      value: views.toLocaleString(),
      target: `${PERSON_MONETIZATION_TARGETS.views.toLocaleString()} monthly required`,
      progress: share(views, PERSON_MONETIZATION_TARGETS.views),
      icon: Eye,
    },
    {
      label: 'All shorts',
      value: shorts.toLocaleString(),
      target: `${PERSON_MONETIZATION_TARGETS.shorts} monthly required`,
      progress: share(shorts, PERSON_MONETIZATION_TARGETS.shorts),
      icon: PlaySquare,
    },
    {
      label: 'All watch parties',
      value: watchParties.toLocaleString(),
      target: `${PERSON_MONETIZATION_TARGETS.watchParties} monthly required`,
      progress: share(watchParties, PERSON_MONETIZATION_TARGETS.watchParties),
      icon: UsersRound,
    },
    {
      label: 'All downloads',
      value: downloads.toLocaleString(),
      target: `${PERSON_MONETIZATION_TARGETS.movieDownloads} movies & ${PERSON_MONETIZATION_TARGETS.episodeDownloads} episodes required`,
      progress: share(downloads, PERSON_MONETIZATION_TARGETS.downloads),
      icon: Download,
    },
  ]

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric, index) => {
        const Icon = metric.icon
        return (
          <article key={index} className="rounded-lg border border-white/10 bg-white/[0.035] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/42">{metric.label}</p>
                <p className="mt-2 text-2xl font-semibold text-white">{metric.value}</p>
              </div>
              <span className="grid size-9 place-items-center rounded-md border border-teal-300/20 bg-teal-300/10 text-teal-200">
                <Icon className="size-4" />
              </span>
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-teal-300" style={{ width: `${metric.progress}%` }} />
            </div>
            <p className="mt-2 text-xs text-sand-100/42">{metric.target}</p>
          </article>
        )
      })}
    </section>
  )
}

/* ================================================================== */
/* UPDATE 2 (i): Profile & Wallet Workspace                           */
/* Sub-sections:                                                      */
/*   - profile                                                        */
/*   - withdraw                                                       */
/*   - monetization (shows required count beside actual count)        */
/*   - verification                                                   */
/* ================================================================== */
function ProfileWorkspace({
  routeId,
  person,
  balance,
  setBalance,
  passiveBalance,
  monetization,
  payout,
  setPayout,
  onSaved,
}: {
  routeId: string
  person: Person | null
  balance: number
  setBalance: React.Dispatch<React.SetStateAction<number>>
  passiveBalance: number
  monetization: MonetizationStatus | null
  payout: Payout
  setPayout: React.Dispatch<React.SetStateAction<Payout>>
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    name: '',
    original_name: '',
    telephone: '',
    place_of_birth: '',
    birth_date: '',
    gender: '',
    skills: '',
    biography: '',
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!person) return
    setForm({
      name: person.name || '',
      original_name: person.original_name || '',
      telephone: person.telephone || '',
      place_of_birth: person.place_of_birth || '',
      birth_date: person.birth_date || '',
      gender: person.gender || '',
      skills: Array.isArray(person.skills) ? person.skills.join(', ') : person.skills || '',
      biography: person.biography || '',
    })
  }, [person])

  const save = async () => {
    setSaving(true)
    try {
      const { status, message, error } = await personFetch(
        endpoint(import.meta.env.VITE_PERSON_UPDATE, import.meta.env.VITE_PERSON_UPDATE_LIVE),
        {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            skills: form.skills
              .split(',')
              .map((skill) => skill.trim())
              .filter(Boolean),
          }),
        },
      )
      setSaving(false)

      if (status) {
        toast.success(message)
        onSaved()
        return
      }
      toast.error(error || message)
    } catch (error) {
      setSaving(false)
      console.log(error, 'error')
      toast.error('Could not save the profile')
    }
  }

  if (routeId === 'verification') {
    return <VerificationWorkspace />
  }

  if (routeId === 'withdraw') {
    return (
      <section className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <WithdrawCard
          total={balance}
          wallet={monetization?.monthlyIncome ?? passiveBalance}
          verified={Boolean(person?.verification)}
          setTotal={setBalance}
          payout={payout}
          setPayout={setPayout}
          withdrawUrl={PERSON_WITHDRAW_URL}
        />

        <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-md border border-teal-300/20 bg-teal-300/10 text-teal-200">
              <Wallet className="size-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">Wallet Summary</p>
              <h2 className="text-lg font-semibold text-white">Business &amp; Person Earnings</h2>
            </div>
          </div>

          <div className="mt-5 grid gap-3">
            <div className="flex items-center justify-between rounded-md border border-white/10 bg-[#111317] px-4 py-3">
              <div>
                <p className="text-sm font-medium text-white">Active Wallet (Withdrawable Now)</p>
                <p className="text-xs text-sand-100/45">
                  Status: active — ready for {payout.mode === 'airtel' ? 'Airtel Money' : 'M-PESA (Safaricom)'} withdrawal
                </p>
              </div>
              <p className="text-lg font-semibold text-teal-200">KES {balance.toFixed(2)}</p>
            </div>

            <div className="flex items-center justify-between rounded-md border border-white/10 bg-[#111317] px-4 py-3">
              <div>
                <p className="text-sm font-medium text-white">Monthly Withdrawable Amount</p>
                <p className="text-xs text-sand-100/45">Current month accrued earnings ({monetization?.month || 'This Month'})</p>
              </div>
              <p className="text-lg font-semibold text-white">
                KES {(monetization?.monthlyIncome ?? passiveBalance).toFixed(2)}
              </p>
            </div>

            <div className="flex items-center justify-between rounded-md border border-white/10 bg-[#111317] px-4 py-3">
              <div>
                <p className="text-sm font-medium text-white">Passive Wallet Balance</p>
                <p className="text-xs text-sand-100/45">Moves to active once monthly monetization targets are met</p>
              </div>
              <p className="text-lg font-semibold text-sand-100/80">KES {passiveBalance.toFixed(2)}</p>
            </div>
          </div>
        </div>
      </section>
    )
  }

  if (routeId === 'monetization') {
    const t = monetization?.targets
    const viewsCurrent = t?.views.current ?? 0
    const viewsRequired = t?.views.required ?? PERSON_MONETIZATION_TARGETS.views
    const shortsCurrent = t?.miniSeries.current ?? 0
    const shortsRequired = t?.miniSeries.required ?? PERSON_MONETIZATION_TARGETS.shorts
    const wpCurrent = t?.watchParties.current ?? 0
    const wpRequired = t?.watchParties.required ?? PERSON_MONETIZATION_TARGETS.watchParties
    const movieDlCurrent = t?.downloads.movies.current ?? 0
    const movieDlRequired = t?.downloads.movies.required ?? PERSON_MONETIZATION_TARGETS.movieDownloads
    const epDlCurrent = t?.downloads.episodes.current ?? 0
    const epDlRequired = t?.downloads.episodes.required ?? PERSON_MONETIZATION_TARGETS.episodeDownloads
    const verifiedCount = (t?.verification.email ? 1 : 0) + (t?.verification.phone ? 1 : 0)

    return (
      <section className="grid gap-4">
        <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-md border border-clay-300/25 bg-clay-500/15 text-clay-200">
                <CheckCircle2 className="size-5" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
                  Qualification ({monetization?.month || 'Current Month'})
                </p>
                <h2 className="text-lg font-semibold text-white">Monthly Monetization Status</h2>
              </div>
            </div>
            <span
              className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                monetization?.eligible
                  ? 'border-teal-300/30 bg-teal-300/10 text-teal-200'
                  : 'border-white/10 bg-white/[0.04] text-sand-100/60'
              }`}
            >
              {monetization?.eligible ? 'Monetized (Active)' : 'Passive Mode'}
            </span>
          </div>

          <div className="mt-5 space-y-3">
            <MonetizationParameterRow
              label="Monthly views"
              actual={`${viewsCurrent.toLocaleString()} views`}
              required={`${viewsRequired.toLocaleString()} required`}
              complete={Boolean(t?.views.met)}
            />
            <MonetizationParameterRow
              label="Monthly mini series (shorts)"
              actual={`${shortsCurrent.toLocaleString()} shorts`}
              required={`${shortsRequired.toLocaleString()} required`}
              complete={Boolean(t?.miniSeries.met)}
            />
            <MonetizationParameterRow
              label="Monthly started watch parties"
              actual={`${wpCurrent.toLocaleString()} watch parties`}
              required={`${wpRequired.toLocaleString()} required`}
              complete={Boolean(t?.watchParties.met)}
            />
            <MonetizationParameterRow
              label="Monthly offline mobile downloads (Movies)"
              actual={`${movieDlCurrent.toLocaleString()} movies`}
              required={`${movieDlRequired.toLocaleString()} required`}
              complete={Boolean(t?.downloads.movies.met)}
            />
            <MonetizationParameterRow
              label="Monthly offline mobile downloads (TV Episodes)"
              actual={`${epDlCurrent.toLocaleString()} episodes`}
              required={`${epDlRequired.toLocaleString()} required`}
              complete={Boolean(t?.downloads.episodes.met)}
            />
            <MonetizationParameterRow
              label="Verified email & phone number"
              actual={`${verifiedCount} verified (Email: ${t?.verification.email ? 'Yes' : 'No'}, Phone: ${t?.verification.phone ? 'Yes' : 'No'})`}
              required="2 required (Email & Phone)"
              complete={Boolean(t?.verification.met)}
            />
          </div>

          <p className="mt-4 text-xs text-sand-100/45">
            {monetization?.eligible
              ? 'All monthly monetization requirements are met. Your monthly earnings are marked active and can be withdrawn anytime via M-PESA.'
              : 'When all monthly requirements above are met, passive monthly earnings automatically move to active and can be withdrawn via M-PESA.'}
          </p>
        </div>
      </section>
    )
  }

  // Default sub-route: 'profile'
  return (
    <section className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-md border border-clay-300/25 bg-clay-500/15 text-clay-200">
          <UserCircle className="size-5" />
        </span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">Business &amp; Person Profile</p>
          <h2 className="text-lg font-semibold text-white">Edit your details</h2>
        </div>
      </div>

      <MugShot profilePath={person?.profile_path} onSaved={onSaved} />

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Field label="Display / Business name" value={form.name} onChange={(value) => setForm((p) => ({ ...p, name: value }))} />
        <Field
          label="Full name"
          value={form.original_name}
          onChange={(value) => setForm((p) => ({ ...p, original_name: value }))}
        />
        <Field
          label="Telephone"
          value={form.telephone}
          placeholder="254712345678"
          onChange={(value) => setForm((p) => ({ ...p, telephone: value }))}
        />
        <Field
          label="Place of birth / Location"
          value={form.place_of_birth}
          onChange={(value) => setForm((p) => ({ ...p, place_of_birth: value }))}
        />
        <Field
          label="Birth date"
          type="date"
          value={form.birth_date}
          onChange={(value) => setForm((p) => ({ ...p, birth_date: value }))}
        />
        <Field label="Gender" value={form.gender} onChange={(value) => setForm((p) => ({ ...p, gender: value }))} />

        <label className="grid gap-2 md:col-span-2">
          <span className="text-sm font-medium text-sand-100/70">Skills</span>
          <input
            className={inputClass}
            placeholder="Stunt driving, Swahili dialogue, Video editing"
            value={form.skills}
            onChange={(e) => setForm((p) => ({ ...p, skills: e.target.value }))}
          />
        </label>

        <label className="grid gap-2 md:col-span-2">
          <span className="text-sm font-medium text-sand-100/70">Biography / Business Bio</span>
          <textarea
            rows={4}
            className={textareaClass}
            value={form.biography}
            onChange={(e) => setForm((p) => ({ ...p, biography: e.target.value }))}
          />
        </label>
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={save}
        className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-clay-500 px-4 text-sm font-bold text-white transition hover:bg-clay-400 disabled:opacity-50"
      >
        <Save className="size-4" />
        {saving ? 'Saving...' : 'Save profile'}
      </button>
    </section>
  )
}

function MonetizationParameterRow({
  label,
  actual,
  required,
  complete,
}: {
  label: string
  actual: string
  required: string
  complete: boolean
}) {
  const Icon = complete ? CheckCircle2 : Circle

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-white/10 bg-[#111317] px-3.5 py-3">
      <div className="flex items-center gap-3">
        <Icon className={`size-4 shrink-0 ${complete ? 'text-teal-200' : 'text-sand-100/35'}`} />
        <span className="text-sm font-medium text-white">{label}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded border border-white/10 bg-white/[0.04] px-2 py-1 font-semibold text-white">
          Actual: {actual}
        </span>
        <span className="rounded border border-teal-300/25 bg-teal-300/10 px-2 py-1 font-semibold text-teal-200">
          Required: {required}
        </span>
      </div>
    </div>
  )
}

/* ================================================================== */
/* STUDIOS ATTACHED TO & WORKED FOR + MOVIES UNDER EACH STUDIO        */
/* (No database record IDs displayed)                                 */
/* ================================================================== */
function StudiosWorkedForPanel() {
  const [studios, setStudios] = useState<Studio[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      setLoading(true)
      try {
        const { status, data } = await personFetch(
          endpoint(import.meta.env.VITE_PERSON_STUDIOS, import.meta.env.VITE_PERSON_STUDIOS_LIVE),
          { method: 'GET' },
        )
        if (status) setStudios(data || [])
      } catch (e) {
        console.log(e)
      }
      setLoading(false)
    })()
  }, [])

  if (loading) {
    return <EmptyPanel icon={Building2} title="Loading studios..." description="Checking studios attached to your profile and credits." />
  }

  if (studios.length === 0) {
    return (
      <EmptyPanel
        icon={Building2}
        title="No studios attached yet"
        description="Once a studio registers your actor profile or credits you on a movie or TV series, the studio and its catalog will appear here."
      />
    )
  }

  return (
    <section className="space-y-4">
      {studios.map((studio, sIdx) => (
        <article key={sIdx} className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-md border border-teal-300/20 bg-teal-300/10 text-teal-200">
                <Building2 className="size-5" />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-white">{studio.name}</h2>
                <p className="text-xs text-sand-100/50">
                  {studio.relationship || 'Studio'} · {studio.movies_count ?? studio.movies?.length ?? 0} total titles ·{' '}
                  {studio.credited_count ?? 0} with your credit
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              {studio.is_attached && (
                <span className="rounded-md border border-clay-300/30 bg-clay-500/15 px-2.5 py-1 text-xs font-semibold text-clay-200">
                  Attached Studio
                </span>
              )}
              {studio.is_worked_for && (
                <span className="rounded-md border border-teal-300/30 bg-teal-300/10 px-2.5 py-1 text-xs font-semibold text-teal-200">
                  Worked For
                </span>
              )}
            </div>
          </div>

          {!studio.movies || studio.movies.length === 0 ? (
            <p className="mt-4 text-xs text-sand-100/45">No movies or episodes uploaded under this studio yet.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {studio.movies.map((m, mIdx) => (
                <div
                  key={mIdx}
                  className="flex flex-col justify-between rounded-md border border-white/10 bg-[#111317] p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{m.title}</p>
                      <span className="shrink-0 rounded border border-white/10 px-1.5 py-0.5 text-[10px] uppercase text-sand-100/55">
                        {m.type}
                      </span>
                    </div>
                    {m.release_date ? (
                      <p className="mt-1 text-xs text-sand-100/45">{m.release_date}</p>
                    ) : null}
                    {m.overview ? (
                      <p className="mt-2 line-clamp-2 text-xs text-sand-100/65">{m.overview}</p>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-2 text-[11px]">
                    {m.credited ? (
                      <span className="text-teal-200">
                        Credited{m.character ? ` as ${m.character}` : ''}
                      </span>
                    ) : (
                      <span className="text-sand-100/40">Studio catalog title</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      ))}
    </section>
  )
}

function CreditsPanel() {
  const [credits, setCredits] = useState<Credit[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)

  useEffect(() => {
    ;(async () => {
      try {
        const { status, data, total } = await personFetch(
          endpoint(import.meta.env.VITE_PERSON_MEDIA_LIST, import.meta.env.VITE_PERSON_MEDIA_LIST_LIVE),
          { method: 'POST', body: JSON.stringify({ page }) },
        )
        if (status) {
          setCredits(data)
          setTotal(total)
        }
      } catch (error) {
        console.log(error, 'error')
      }
    })()
  }, [page])

  if (credits.length === 0) {
    return (
      <EmptyPanel
        icon={Film}
        title="No credits yet"
        description="Once a studio adds you to a cast or crew list, every film, season and episode shows up here."
      />
    )
  }

  return (
    <section className="grid gap-3">
      {credits.map((credit, idx) => (
        <article key={idx} className="rounded-lg border border-white/10 bg-white/[0.035] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">{credit.title}</p>
              <p className="mt-1 text-xs text-sand-100/45">
                {[credit.type, credit.character ? `as ${credit.character}` : '', credit.release_date]
                  .filter(Boolean)
                  .join(' / ')}
              </p>
            </div>
            <span className="rounded-md border border-white/10 px-2 py-1 text-[11px] uppercase tracking-[0.14em] text-sand-100/45">
              {credit.type}
            </span>
          </div>
          {credit.overview ? <p className="mt-3 text-sm text-sand-100/70">{credit.overview}</p> : null}
        </article>
      ))}

      <Pagination page={page} total={total} onPage={setPage} />
    </section>
  )
}

/* ================================================================== */
/* UPDATE 2 (ii): SHORTS WORKSPACE                                    */
/* Sub-sections:                                                      */
/*   - Upload                                                         */
/*   - Library                                                        */
/* - Removed Studio Reels (user only accesses reels they uploaded)    */
/* - Genre input is a <select> populated from DB genre configurations */
/* - No database record IDs (e.g. movies_id: 1202) displayed          */
/* ================================================================== */
type Contribution = {
  video_id: number
  name?: string
  genre?: string
  description?: string
  time?: number
  short_type?: 'ai' | 'clip' | string
  source?: string
  movies_id?: number
  studio: string
  eden: number
  type: string
  title?: string
  date?: string
  upload_id?: string | null
  upload_status?: string | null
  videos: { key: string; name?: string; genre?: string; description?: string; time?: number; short_type?: string }[]
}

function ShortsWorkspace({
  routeId,
  onRouteChange,
  isPerson,
  onChanged,
}: {
  routeId: string
  onRouteChange: Dispatch<SetStateAction<string>>
  isPerson: boolean
  onChanged: () => void
}) {
  const [name, setName] = useState('')
  const [genre, setGenre] = useState('')
  const [genreOptions, setGenreOptions] = useState<GenreOption[]>([])
  const [description, setDescription] = useState('')
  const [time, setTime] = useState('60')
  const [shortType, setShortType] = useState<'clip' | 'ai'>('clip')
  const [moviesId, setMoviesId] = useState('0')
  const [searchQuery, setSearchQuery] = useState('')
  const [attachableTitles, setAttachableTitles] = useState<AttachableTitle[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [contributions, setContributions] = useState<Contribution[]>([])
  const [editing, setEditing] = useState<Contribution | null>(null)

  const shortUploadPoller = useUploadJobsPoller({
    mode: 'business',
    entityType: 'mini_series',
    onJobCompleted: () => {
      loadContributions()
      onChanged()
    },
  })

  const loadContributions = async () => {
    try {
      const { status, data } = await personFetch(
        endpoint(
          import.meta.env.VITE_PERSON_MINI_SERIES_UPLOADS,
          import.meta.env.VITE_PERSON_MINI_SERIES_UPLOADS_LIVE,
        ),
        { method: 'GET' },
      )
      if (status) setContributions(data || [])
    } catch (error) {
      console.log(error, 'error')
    }
  }

  const loadAttachableTitles = async (q = '') => {
    try {
      const { status, data } = await personFetch(ATTACHABLE_TITLES_URL, {
        method: 'POST',
        body: JSON.stringify({ query: q }),
      })
      if (status) setAttachableTitles(data || [])
    } catch (error) {
      console.log(error, 'error')
    }
  }

  const loadGenres = async () => {
    try {
      const { status, data } = await personFetch(PERSON_GENRE_URL, { method: 'GET' })
      if (status && Array.isArray(data)) {
        const seen = new Set<string>()
        const unique: GenreOption[] = []
        for (const item of data) {
          const gName = String(item?.name || '').trim()
          if (!gName) continue
          const lower = gName.toLowerCase()
          if (seen.has(lower)) continue
          seen.add(lower)
          unique.push({ id: item.id, name: gName, mode: item.mode })
        }
        setGenreOptions(unique)
      }
    } catch (error) {
      console.log(error, 'error')
    }
  }

  useEffect(() => {
    loadContributions()
    loadAttachableTitles('')
    loadGenres()
  }, [])

  // Detect video duration automatically when file is chosen and enforce 6-minute (360s) limit
  const handleFileChange = (selected: File | null) => {
    if (!selected) {
      setFile(null)
      return
    }
    const videoEl = document.createElement('video')
    videoEl.preload = 'metadata'
    const objectUrl = URL.createObjectURL(selected)
    videoEl.onloadedmetadata = () => {
      URL.revokeObjectURL(objectUrl)
      const dur = Math.ceil(videoEl.duration || 0)
      if (dur > 360) {
        toast.error(`Video is ${formatSeconds(dur)} long. Shorts must be 6 minutes (360 seconds) or less.`)
        setFile(null)
        return
      }
      if (dur > 0) {
        setTime(String(dur))
      }
      setFile(selected)
    }
    videoEl.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      setFile(selected)
    }
    videoEl.src = objectUrl
  }

  const upload = async () => {
    if (!name.trim()) {
      toast.error('Enter a name for the short')
      return
    }
    const sec = Number(time || 0)
    if (!Number.isFinite(sec) || sec <= 0 || sec > 360) {
      toast.error('Duration must be between 1 and 360 seconds (6 minutes max)')
      return
    }
    if (!file) {
      toast.error('Attach a short video file (max 6 minutes)')
      return
    }

    const body = new FormData()
    body.append('mini_series', file)
    body.append('name', name.trim())
    body.append('title', name.trim())
    body.append('genre', genre.trim())
    body.append('description', description.trim())
    body.append('time', String(Math.round(sec)))
    body.append('short_type', shortType)
    if (Number(moviesId) > 0) {
      body.append('movies_id', moviesId)
    }

    setUploading(true)
    try {
      const res = await fetch(
        endpoint(import.meta.env.VITE_PERSON_MINI_SERIES_UPLOAD, import.meta.env.VITE_PERSON_MINI_SERIES_UPLOAD_LIVE),
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'x-api-key': import.meta.env.VITE_API_KEY },
          body,
        },
      )

      const payload = await res.json()
      const { status, message, error } = payload
      setUploading(false)

      if (status) {
        if (payload?.upload_id) {
          const job = buildOptimisticJob('business', {
            ...payload,
            entity_type: 'mini_series',
            entity_id: Number(payload?.data?.video_id || 0),
            action: 'upload',
          })
          shortUploadPoller.trackJob(job)
          broadcastQueuedUploadJob('business', {
            ...payload,
            entity_type: 'mini_series',
            entity_id: Number(payload?.data?.video_id || 0),
            action: 'upload',
          })
          toast.success('Short queued — waiting upload...')
        } else {
          toast.success(message)
        }
        setName('')
        setGenre('')
        setDescription('')
        setTime('60')
        setMoviesId('0')
        setFile(null)
        await loadContributions()
        onChanged()
        onRouteChange('library')
        return
      }
      toast.error(error || message)
    } catch (error) {
      setUploading(false)
      console.log(error, 'error')
      toast.error('Could not upload the short')
    }
  }

  if (routeId === 'library') {
    return (
      <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">Your Shorts Library</p>
            <h2 className="text-lg font-semibold text-white">
              Shorts You Uploaded ({contributions.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onRouteChange('upload')}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-clay-500 px-3 text-xs font-bold text-white transition hover:bg-clay-400"
          >
            <Upload className="size-3.5" />
            Upload New Short
          </button>
        </div>

        {contributions.length === 0 ? (
          <div className="mt-4">
            <EmptyPanel
              icon={PlaySquare}
              title="No shorts uploaded yet"
              description="Switch to the Upload tab to upload AI videos or clips (up to 6 minutes)."
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-3">
            {contributions.map((item, idx) => {
              const displayName = item.name || item.videos[0]?.name || 'Untitled Short'
              const isAi = item.short_type === 'ai'
              const liveJob = shortUploadPoller.jobs.find(
                (j) =>
                  (item.upload_id && j.id === item.upload_id) ||
                  (j.entity_type === 'mini_series' && j.entity_id === item.video_id),
              )
              const resolvedStatus = liveJob?.status || item.upload_status || (item.videos[0]?.key ? 'uploaded' : 'waiting')
              const statusLabel = getDisplayUploadStatus(resolvedStatus)
              const progressPct =
                statusLabel === 'uploaded'
                  ? 100
                  : Math.max(0, Math.min(99, Math.round(liveJob?.progress || 0)))
              return (
                <div key={idx} className="rounded-md border border-white/10 bg-[#111317] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-white">{displayName}</p>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            isAi
                              ? 'border-violet-300/30 bg-violet-300/10 text-violet-200'
                              : 'border-teal-300/30 bg-teal-300/10 text-teal-200'
                          }`}
                        >
                          {isAi ? 'AI Video' : 'Clip'}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            statusLabel === 'uploaded'
                              ? 'border-teal-400/30 bg-teal-400/10 text-teal-300'
                              : statusLabel === 'failed'
                                ? 'border-red-400/30 bg-red-400/10 text-red-300'
                                : 'border-amber-300/30 bg-amber-300/10 text-amber-200'
                          }`}
                        >
                          {statusLabel === 'waiting upload...'
                            ? `waiting upload... ${progressPct}%`
                            : statusLabel}
                        </span>
                        {item.genre ? (
                          <span className="rounded border border-white/10 px-2 py-0.5 text-[10px] text-sand-100/70">
                            {item.genre}
                          </span>
                        ) : null}
                        <span className="rounded border border-white/10 px-2 py-0.5 text-[10px] text-sand-100/55">
                          {formatSeconds(item.time)}
                        </span>
                      </div>

                      {statusLabel === 'waiting upload...' && (
                        <div className="mt-2 max-w-md">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-clay-400 transition-all duration-300"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {item.description ? (
                        <p className="text-xs text-sand-100/65">{item.description}</p>
                      ) : null}

                      <p className="text-[11px] text-sand-100/45">
                        {item.movies_id && item.movies_id > 0 ? (
                          <span className="inline-flex items-center gap-1 text-teal-200">
                            <Tag className="size-3" />
                            Attached to {item.title || 'Catalog Title'} · {item.studio}
                          </span>
                        ) : (
                          <span>Standalone Short · {item.date}</span>
                        )}
                      </p>
                    </div>

                    <div className="flex gap-2">
                      {item.videos[0]?.key && !item.videos[0].key.includes('/') ? (
                        <a
                          href={`https://www.youtube.com/watch?v=${item.videos[0].key}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 items-center gap-2 rounded-md border border-white/10 px-3 text-xs text-sand-100/70 transition hover:bg-white/[0.06] hover:text-white"
                        >
                          <PlaySquare className="size-3.5" />
                          Watch
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setEditing(editing?.video_id === item.video_id ? null : item)}
                        className="inline-flex h-8 items-center gap-2 rounded-md border border-white/10 px-3 text-xs text-white transition hover:bg-white/[0.06]"
                      >
                        <Edit3 className="size-3.5" />
                        {editing?.video_id === item.video_id ? 'Close' : 'Edit'}
                      </button>
                    </div>
                  </div>

                  {editing?.video_id === item.video_id ? (
                    <ReelEditPane
                      reel={item}
                      genreOptions={genreOptions}
                      attachableTitles={attachableTitles}
                      onDone={() => {
                        setEditing(null)
                        loadContributions()
                        onChanged()
                      }}
                    />
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  // Default sub-route: 'upload'
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md border border-clay-300/25 bg-clay-500/15 text-clay-200">
            <Upload className="size-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">
              Shorts — Source: {isPerson ? 'person' : 'business'}
            </p>
            <h2 className="text-lg font-semibold text-white">Upload a Short (Max 6 Minutes)</h2>
          </div>
        </div>
        <span className="rounded-md border border-white/10 px-2.5 py-1 text-xs text-sand-100/60">
          Max 360s (6:00)
        </span>
      </div>

      <div className="mt-5 grid gap-4">
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Short Name *" value={name} onChange={setName} placeholder="e.g. Behind the scenes / AI Teaser" />

          <label className="grid gap-2">
            <span className="text-sm font-medium text-sand-100/70">Genre</span>
            <select
              className={inputClass}
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
            >
              <option value="">Select genre</option>
              {genreOptions.map((g, idx) => (
                <option key={idx} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>

          <Field
            label="Duration (seconds, max 360)"
            type="number"
            value={time}
            onChange={setTime}
            placeholder="120"
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Identify if short is AI video or Clip */}
          <div className="grid gap-2">
            <span className="text-sm font-medium text-sand-100/70">Short Type (AI Video or Clip)</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShortType('clip')}
                className={`flex h-10 items-center justify-center gap-2 rounded-md border text-xs font-semibold transition ${
                  shortType === 'clip'
                    ? 'border-teal-300/50 bg-teal-300/15 text-teal-200'
                    : 'border-white/10 bg-[#111317] text-sand-100/60 hover:text-white'
                }`}
              >
                <Film className="size-4" />
                Standard Clip
              </button>
              <button
                type="button"
                onClick={() => setShortType('ai')}
                className={`flex h-10 items-center justify-center gap-2 rounded-md border text-xs font-semibold transition ${
                  shortType === 'ai'
                    ? 'border-violet-300/50 bg-violet-300/15 text-violet-200'
                    : 'border-white/10 bg-[#111317] text-sand-100/60 hover:text-white'
                }`}
              >
                <Sparkles className="size-4" />
                AI Video
              </button>
            </div>
          </div>

          {/* Optional attach to an existing Movie | TV Episode (without showing movies_id) */}
          <div className="grid gap-2">
            <span className="text-sm font-medium text-sand-100/70">
              Attach to Existing Movie / TV Episode (Optional)
            </span>
            <div className="flex gap-2">
              <input
                className="h-10 w-40 rounded-md border border-white/10 bg-[#111317] px-2.5 text-xs text-white outline-none"
                placeholder="Filter titles..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  loadAttachableTitles(e.target.value)
                }}
              />
              <select
                className={inputClass}
                value={moviesId}
                onChange={(e) => setMoviesId(e.target.value)}
              >
                <option value="0">Standalone Short (Not attached to a movie/episode)</option>
                {attachableTitles.map((t, idx) => (
                  <option key={idx} value={String(t.movies_id)}>
                    [{t.type.toUpperCase()}] {t.title} — {t.studio}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <label className="grid gap-2">
          <span className="text-sm font-medium text-sand-100/70">Description</span>
          <textarea
            rows={2}
            className={textareaClass}
            placeholder="Describe what happens in this short..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <label className="grid gap-2">
          <span className="text-sm font-medium text-sand-100/70">Video File (Max 6 minutes)</span>
          <input
            type="file"
            accept="video/*"
            className={fileClass}
            onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
          />
        </label>

        <button
          type="button"
          onClick={upload}
          disabled={uploading}
          className="inline-flex h-10 w-fit items-center justify-center gap-2 rounded-md bg-clay-500 px-4 text-sm font-bold text-white transition hover:bg-clay-400 disabled:opacity-50"
        >
          <Upload className="size-4" />
          {uploading ? 'Uploading Short...' : 'Upload Short'}
        </button>
      </div>
    </div>
  )
}

function ReelEditPane({
  reel,
  genreOptions,
  attachableTitles,
  onDone,
}: {
  reel: Contribution
  genreOptions: GenreOption[]
  attachableTitles: AttachableTitle[]
  onDone: () => void
}) {
  const [name, setName] = useState(reel.name || reel.videos[0]?.name || '')
  const [genre, setGenre] = useState(reel.genre || reel.videos[0]?.genre || '')
  const [description, setDescription] = useState(reel.description || reel.videos[0]?.description || '')
  const [time, setTime] = useState(String(reel.time ?? reel.videos[0]?.time ?? 60))
  const [shortType, setShortType] = useState<'clip' | 'ai'>(
    reel.short_type === 'ai' ? 'ai' : 'clip',
  )
  const [moviesId, setMoviesId] = useState(String(reel.movies_id || 0))
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)

  const save = async () => {
    const sec = Number(time || 0)
    if (!Number.isFinite(sec) || sec <= 0 || sec > 360) {
      toast.error('Duration must be between 1 and 360 seconds (6 minutes max)')
      return
    }

    const body = new FormData()
    body.append('video_id', String(reel.video_id))
    body.append('name', name.trim())
    body.append('title', name.trim())
    body.append('genre', genre.trim())
    body.append('description', description.trim())
    body.append('time', String(Math.round(sec)))
    body.append('short_type', shortType)
    body.append('movies_id', moviesId)
    if (file) body.append('mini_series', file)

    setSaving(true)
    try {
      const res = await fetch(
        endpoint(import.meta.env.VITE_PERSON_MINI_SERIES_UPDATE, import.meta.env.VITE_PERSON_MINI_SERIES_UPDATE_LIVE),
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'x-api-key': import.meta.env.VITE_API_KEY },
          body,
        },
      )

      const payload = await res.json()
      const { status, message, error } = payload
      setSaving(false)

      if (status) {
        if (payload?.upload_id) {
          broadcastQueuedUploadJob('business', {
            ...payload,
            entity_type: 'mini_series',
            entity_id: reel.video_id,
            action: 'update',
          })
          toast.success('Video update queued — waiting upload...')
        } else {
          toast.success(message)
        }
        onDone()
        return
      }
      toast.error(error || message)
    } catch (error) {
      setSaving(false)
      console.log(error, 'error')
      toast.error('Could not save the short')
    }
  }

  const remove = async () => {
    setSaving(true)
    try {
      const { status, message, error } = await personFetch(
        endpoint(import.meta.env.VITE_PERSON_MINI_SERIES_REMOVE, import.meta.env.VITE_PERSON_MINI_SERIES_REMOVE_LIVE),
        { method: 'POST', body: JSON.stringify({ video_id: reel.video_id }) },
      )
      setSaving(false)

      if (status) {
        toast.success(message)
        onDone()
        return
      }
      toast.error(error || message)
    } catch (error) {
      setSaving(false)
      console.log(error, 'error')
      toast.error('Could not remove the short')
    }
  }

  return (
    <div className="mt-4 grid gap-4 border-t border-white/10 pt-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Short Name" value={name} onChange={setName} placeholder="Short title" />

        <label className="grid gap-2">
          <span className="text-sm font-medium text-sand-100/70">Genre</span>
          <select
            className={inputClass}
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
          >
            <option value="">Select genre</option>
            {genre && !genreOptions.some((g) => g.name.toLowerCase() === genre.toLowerCase()) ? (
              <option value={genre}>{genre}</option>
            ) : null}
            {genreOptions.map((g, idx) => (
              <option key={idx} value={g.name}>
                {g.name}
              </option>
            ))}
          </select>
        </label>

        <Field label="Duration (seconds, max 360)" type="number" value={time} onChange={setTime} placeholder="120" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-2">
          <span className="text-sm font-medium text-sand-100/70">Short Type</span>
          <select
            className={inputClass}
            value={shortType}
            onChange={(e) => setShortType(e.target.value === 'ai' ? 'ai' : 'clip')}
          >
            <option value="clip">Standard Clip</option>
            <option value="ai">AI Video</option>
          </select>
        </label>

        <label className="grid gap-2">
          <span className="text-sm font-medium text-sand-100/70">Attached Movie / TV Episode</span>
          <select
            className={inputClass}
            value={moviesId}
            onChange={(e) => setMoviesId(e.target.value)}
          >
            <option value="0">Standalone Short (None)</option>
            {attachableTitles.map((t, idx) => (
              <option key={idx} value={String(t.movies_id)}>
                [{t.type.toUpperCase()}] {t.title} — {t.studio}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="grid gap-2">
        <span className="text-sm font-medium text-sand-100/70">Description</span>
        <textarea
          rows={2}
          className={textareaClass}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>

      <label className="grid gap-2">
        <span className="text-sm font-medium text-sand-100/70">Replace Video File (optional)</span>
        <input
          type="file"
          accept="video/*"
          className={fileClass}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-clay-500 px-3 text-sm font-bold text-white transition hover:bg-clay-400 disabled:opacity-50"
        >
          <Save className="size-4" />
          {saving ? 'Saving...' : 'Save Changes'}
        </button>

        {confirmRemove ? (
          <>
            <button
              type="button"
              onClick={remove}
              disabled={saving}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-red-300/25 bg-red-400/10 px-3 text-sm font-bold text-red-100 transition hover:bg-red-400/15 disabled:opacity-50"
            >
              <Trash2 className="size-4" />
              Confirm Remove
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemove(false)}
              className="inline-flex h-9 items-center rounded-md border border-white/10 px-3 text-sm text-sand-100/60 transition hover:bg-white/[0.06]"
            >
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmRemove(true)}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-white/10 px-3 text-sm text-sand-100/60 transition hover:bg-white/[0.06] hover:text-white"
          >
            <Trash2 className="size-4" />
            Remove Short
          </button>
        )}
      </div>
    </div>
  )
}

function CastingPanel() {
  const [calls, setCalls] = useState<CastingCall[]>([])
  const [value, setValue] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [message, setMessage] = useState('')

  const load = async (search?: string) => {
    try {
      const { status, data } = await personFetch(
        endpoint(import.meta.env.VITE_PERSON_CASTING, import.meta.env.VITE_PERSON_CASTING_LIVE),
        { method: 'POST', body: JSON.stringify({ value: search ?? '' }) },
      )
      if (status) setCalls(data)
    } catch (error) {
      console.log(error, 'error')
    }
  }

  useEffect(() => {
    load()
  }, [])

  const apply = async (call: CastingCall) => {
    if (!message) {
      toast.error('Write a message first')
      return
    }

    try {
      const { status, message: reply } = await personFetch(
        endpoint(import.meta.env.VITE_PERSON_CONTACT, import.meta.env.VITE_PERSON_CONTACT_LIVE),
        {
          method: 'POST',
          body: JSON.stringify({
            eden: call.eden,
            subject: `Application: ${call.title}`,
            message,
            casting_id: call.casting_id,
          }),
        },
      )

      if (status) {
        toast.success(reply)
        setMessage('')
        setOpen(null)
        return
      }
      toast.error(reply)
    } catch (error) {
      console.log(error, 'error')
      toast.error('Could not send the application')
    }
  }

  return (
    <section className="grid gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          className={inputClass}
          placeholder="Search by role, department or skill"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button
          type="button"
          onClick={() => load(value)}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-md border border-white/10 px-4 text-sm text-white transition hover:bg-white/[0.06]"
        >
          Search
        </button>
      </div>

      {calls.length === 0 ? (
        <EmptyPanel
          icon={Megaphone}
          title="No open casting calls"
          description="When a studio posts a role, it shows here - the ones matching your department or skills first."
        />
      ) : (
        calls.map((call, idx) => (
          <article key={idx} className="rounded-lg border border-white/10 bg-white/[0.035] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{call.title}</p>
                <p className="mt-1 text-xs text-sand-100/45">
                  {[call.studio, call.department, call.skill, call.region].filter(Boolean).join(' / ')}
                </p>
              </div>
              {call.matched ? (
                <span className="rounded-md border border-teal-300/25 bg-teal-300/10 px-2 py-1 text-[11px] uppercase tracking-[0.14em] text-teal-200">
                  Matches you
                </span>
              ) : null}
            </div>

            {call.description ? <p className="mt-3 text-sm text-sand-100/70">{call.description}</p> : null}
            <p className="mt-3 text-xs text-sand-100/38">
              {[call.compensation, call.deadline ? `apply before ${call.deadline}` : ''].filter(Boolean).join(' / ')}
            </p>

            {open === call.casting_id ? (
              <div className="mt-4 space-y-3">
                <textarea
                  rows={4}
                  className={textareaClass}
                  placeholder="Why you fit the role, and how to reach you"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => apply(call)}
                    className="inline-flex h-9 items-center gap-2 rounded-md bg-clay-500 px-3 text-sm font-bold text-white transition hover:bg-clay-400"
                  >
                    <Send className="size-4" />
                    Send application
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(null)}
                    className="inline-flex h-9 items-center rounded-md border border-white/10 px-3 text-sm text-sand-100/60 transition hover:bg-white/[0.06]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setOpen(call.casting_id)
                  setMessage('')
                }}
                className="mt-4 inline-flex h-9 items-center gap-2 rounded-md border border-white/10 px-3 text-sm text-white transition hover:bg-white/[0.06]"
              >
                <Send className="size-4" />
                Contact this studio
              </button>
            )}
          </article>
        ))
      )}
    </section>
  )
}

function MessagesPanel() {
  const [studios, setStudios] = useState<Studio[]>([])
  const [sent, setSent] = useState<SentMessage[]>([])
  const [form, setForm] = useState({ eden: '', subject: '', message: '' })

  const loadSent = async () => {
    try {
      const { status, data } = await personFetch(
        endpoint(import.meta.env.VITE_PERSON_CONTACT, import.meta.env.VITE_PERSON_CONTACT_LIVE),
        { method: 'GET' },
      )
      if (status) setSent(data)
    } catch (error) {
      console.log(error, 'error')
    }
  }

  useEffect(() => {
    ;(async () => {
      try {
        const { status, data } = await personFetch(
          endpoint(import.meta.env.VITE_PERSON_STUDIOS, import.meta.env.VITE_PERSON_STUDIOS_LIVE),
          { method: 'GET' },
        )
        if (status) {
          setStudios(data)
          if (data.length > 0) setForm((prev) => ({ ...prev, eden: String(data[0].eden) }))
        }
      } catch (error) {
        console.log(error, 'error')
      }
    })()
    loadSent()
  }, [])

  const send = async () => {
    if (!form.eden || !form.message) {
      toast.error('Pick a studio and write a message')
      return
    }

    try {
      const { status, message } = await personFetch(
        endpoint(import.meta.env.VITE_PERSON_CONTACT, import.meta.env.VITE_PERSON_CONTACT_LIVE),
        { method: 'POST', body: JSON.stringify(form) },
      )

      if (status) {
        toast.success(message)
        setForm((prev) => ({ ...prev, subject: '', message: '' }))
        loadSent()
        return
      }
      toast.error(message)
    } catch (error) {
      console.log(error, 'error')
      toast.error('Could not send the message')
    }
  }

  return (
    <section className="grid gap-4 xl:grid-cols-[1fr_1fr]">
      <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md border border-clay-300/25 bg-clay-500/15 text-clay-200">
            <Mail className="size-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">Contact</p>
            <h2 className="text-lg font-semibold text-white">Message a studio</h2>
          </div>
        </div>

        {studios.length === 0 ? (
          <p className="mt-5 text-sm text-sand-100/45">
            You can message a studio once you hold a credit with one, or through a casting call on the Casting tab.
          </p>
        ) : (
          <div className="mt-5 grid gap-4">
            <label className="grid gap-2">
              <span className="text-sm font-medium text-sand-100/70">Studio</span>
              <select
                className={inputClass}
                value={form.eden}
                onChange={(e) => setForm((prev) => ({ ...prev, eden: e.target.value }))}
              >
                {studios.map((studio, idx) => (
                  <option key={idx} value={String(studio.eden)}>
                    {studio.name}
                  </option>
                ))}
              </select>
            </label>

            <Field
              label="Subject"
              value={form.subject}
              placeholder="Availability for the next shoot"
              onChange={(value) => setForm((prev) => ({ ...prev, subject: value }))}
            />

            <label className="grid gap-2">
              <span className="text-sm font-medium text-sand-100/70">Message</span>
              <textarea
                rows={6}
                className={textareaClass}
                value={form.message}
                onChange={(e) => setForm((prev) => ({ ...prev, message: e.target.value }))}
              />
            </label>

            <button
              type="button"
              onClick={send}
              className="inline-flex h-10 w-fit items-center justify-center gap-2 rounded-md bg-clay-500 px-4 text-sm font-bold text-white transition hover:bg-clay-400"
            >
              <Send className="size-4" />
              Send message
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-3">
        {sent.length === 0 ? (
          <EmptyPanel icon={Send} title="Nothing sent yet" description="Messages you send a studio are listed here." />
        ) : (
          sent.map((item, idx) => (
            <article key={idx} className="rounded-lg border border-white/10 bg-white/[0.035] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{item.subject}</p>
                  <p className="mt-1 text-xs text-sand-100/45">{item.studio}</p>
                </div>
                <span className="rounded-md border border-white/10 px-2 py-1 text-[11px] uppercase tracking-[0.14em] text-sand-100/45">
                  {item.state}
                </span>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-sand-100/70">{item.message}</p>
            </article>
          ))
        )}
      </div>
    </section>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
}) {
  return (
    <label className="grid gap-2">
      <span className="text-sm font-medium text-sand-100/70">{label}</span>
      <input
        type={type}
        className={inputClass}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

function Pagination({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / 20))

  if (pages < 2) return null

  return (
    <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.035] px-4 py-3">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className="inline-flex h-9 items-center rounded-md border border-white/10 px-3 text-sm text-white transition hover:bg-white/[0.06] disabled:opacity-40"
      >
        Previous
      </button>
      <span className="text-xs text-sand-100/45">
        Page {page} of {pages}
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        className="inline-flex h-9 items-center rounded-md border border-white/10 px-3 text-sm text-white transition hover:bg-white/[0.06] disabled:opacity-40"
      >
        Next
      </button>
    </div>
  )
}

function EmptyPanel({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="grid place-items-center gap-2 rounded-lg border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
      <Icon className="size-6 text-sand-100/30" />
      <p className="text-sm font-semibold text-white">{title}</p>
      <p className="max-w-md text-xs text-sand-100/42">{description}</p>
    </div>
  )
}
