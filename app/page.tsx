'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/hooks/useAuth';
import CityStatusCard from '@/components/city/CityStatusCard';
import NetworkStatusCard from '@/components/city/NetworkStatusCard';
import WaterStatusCard from '@/components/city/WaterStatusCard';
import JoburgSkyline from '@/components/JoburgSkyline';
import { Button, SectionHeader } from '@/components/ui';
import {
  AlertTriangleIcon,
  BoltIcon,
  ChevronRightIcon,
  PhoneIcon,
  PlusIcon,
  RefreshIcon,
  SettingsIcon,
  ShieldIcon,
} from '@/components/icons';
import { useHomeFeed } from '@/components/home/useHomeFeed';
import { headlineForReports } from '@/components/home/reportStatus';
import HomeHeader from '@/components/home/HomeHeader';
import HomeSkeleton from '@/components/home/HomeSkeleton';
import AlertBanner from '@/components/home/AlertBanner';
import AgmCard from '@/components/home/AgmCard';
import AnnouncementsSection from '@/components/home/AnnouncementsSection';
import MyReportsSection from '@/components/home/MyReportsSection';
import EventSection from '@/components/home/EventSection';
import MoreSection from '@/components/home/MoreSection';

/**
 * The home screen.
 *
 * ── What this used to be ──────────────────────────────────────────────────────
 * A table of contents. Three stat tiles that read 0, 0 and "!", thirteen
 * navigation tiles in identical pink circles, a hardcoded "Halloween Monster
 * Walk is LIVE →" card with no date check, and zero pieces of community
 * content. It called useNoticeboard() — two permanent Firestore listeners and
 * twenty-five documents — and used one field off it, throwing the announcements
 * away. Day 1 and day 30 looked identical. Nothing ever said that something had
 * happened here.
 *
 * ── What it is now ────────────────────────────────────────────────────────────
 * A feed, in the order a resident cares about:
 *
 *   1. Who you are, and anything urgent
 *   2. Power and water — the thing people check first in Joburg
 *   3. An active security alert, if there is one
 *   4. An open AGM deadline, if there is one
 *   5. What the committee has said lately
 *   6. YOUR faults, and what has happened to them
 *   7. The next event — from real dates, or nothing
 *   8. Everything else, compact, last
 *
 * Sections that have nothing to show say so honestly, and a section whose
 * newest item is two months old says that too rather than presenting it as
 * current.
 */
export default function Home() {
  const { user, loading, isAuthenticated, isCommittee } = useAuth();
  const feed = useHomeFeed(isAuthenticated ? user?.uid : undefined);

  if (loading) return <HomeSkeleton />;

  if (!isAuthenticated) return <Landing />;

  const firstName = user?.name?.split(' ')[0] || 'neighbour';
  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'SX';

  /* One urgent line, chosen by what matters most: a critical alert outranks a
     fault of yours going overdue, which outranks everything else. */
  const criticalAlert = feed.alerts.find((a) => a.severity === 'critical');
  const urgent = criticalAlert
    ? criticalAlert.message
    : headlineForReports(feed.myReports, feed.now);

  const isAdmin = user?.role === 'admin';

  return (
    <div className="min-h-dvh pb-28 lg:pb-8 bg-background">
      <HomeHeader
        firstName={firstName}
        initials={initials}
        points={user?.points ?? 0}
        badgeCount={user?.badges?.length ?? 0}
        verified={Boolean(user?.verified)}
        openReportCount={feed.openReportCount}
        urgent={urgent}
      />

      <main className="max-w-lg lg:max-w-5xl mx-auto px-4 lg:px-8 py-4 space-y-5">
        {/* ── The two things people open the app in a hurry to do ───────────── */}
        {/* Capped on a wide screen: a full-bleed 5xl button is a billboard,
            not an action. */}
        <div className="grid grid-cols-[1fr_auto] gap-2 lg:max-w-md">
          <Button
            href="/report"
            size="lg"
            leading={<PlusIcon className="w-5 h-5" strokeWidth={2.25} />}
          >
            Report a fault
          </Button>
          <Link
            href="/contacts"
            aria-label="Emergency numbers: SAPS, ambulance, City Power and water"
            className="min-h-tap min-w-tap px-4 rounded-field bg-surface-card border border-hairline shadow-card flex flex-col items-center justify-center gap-0.5 text-primary transition-transform duration-150 ease-emphasis active:scale-[0.98]"
          >
            <PhoneIcon className="w-5 h-5" />
            <span className="text-2xs font-bold uppercase tracking-wide">Emergency</span>
          </Link>
        </div>

        {feed.loading ? (
          <HomeFeedLoading />
        ) : (
          <>
            {feed.offline ? <OfflineNotice onRetry={feed.refresh} busy={feed.refreshing} /> : null}

            {/*
              Load-shedding and City outages. Agent A3's card: default export,
              no props, its own link through to /city, and its own honest
              "we cannot reach the schedule" state when no API key is set — so
              on today's deployment this reads as not-set-up rather than broken.

              It is the first thing on the feed and it gets a named heading
              above it, because an icon-only card is not a signpost: a resident
              needs to see the words "Power and water" to learn that this app
              is where they go for it.
            */}
            <section>
              <SectionHeader
                title="Power, water and internet"
                icon={<BoltIcon className="w-4 h-4" />}
                href="/city"
                linkLabel="More"
              />
              <CityStatusCard />
              {/* Power, water, internet are the same daily question asked
                  three ways. Keeping them in one section means nobody has to
                  guess which screen answers "why is nothing working".

                  Water sits in the middle because until now this heading was
                  lying: it said "water" and the app had nothing to show for it
                  but a committee notice somebody typed in by hand. */}
              <WaterStatusCard className="mt-3" />
              <NetworkStatusCard className="mt-3" />
            </section>

            <AlertBanner alerts={feed.alerts} now={feed.now} />

            <AgmCard agm={feed.agm} now={feed.now} />

            <AnnouncementsSection
              announcements={feed.announcements}
              allTimestamps={feed.announcementTimestamps}
              lastSeen={feed.lastSeen}
              now={feed.now}
            />

            <MyReportsSection
              reports={feed.myReports}
              openCount={feed.openReportCount}
              now={feed.now}
            />

            <EventSection event={feed.nextEvent} now={feed.now} />

            {isCommittee || isAdmin ? (
              <Link
                href={isCommittee ? '/committee' : '/admin'}
                className="flex items-center gap-3 rounded-card bg-surface-brand border border-white/10 px-4 py-3 shadow-brand transition-transform duration-150 ease-emphasis active:scale-[0.99]"
              >
                <span className="w-10 h-10 rounded-tile bg-white/10 flex items-center justify-center flex-shrink-0 text-on-black-red">
                  {isCommittee ? (
                    <SettingsIcon className="w-5 h-5" />
                  ) : (
                    <ShieldIcon className="w-5 h-5" />
                  )}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-white">
                    {isCommittee ? 'Committee panel' : 'Admin'}
                  </span>
                  <span className="block text-2xs text-on-brand-muted truncate">
                    {isCommittee
                      ? 'Post notices, handle faults, run the AGM'
                      : 'Manage reports and residents'}
                  </span>
                </span>
                <ChevronRightIcon className="w-4 h-4 flex-shrink-0 text-white/40" />
              </Link>
            ) : null}

            <MoreSection isCommittee={isCommittee} isAdmin={isAdmin} />

            <RefreshRow onRefresh={feed.refresh} busy={feed.refreshing} />
          </>
        )}
      </main>
    </div>
  );
}

/* ── Pieces used only by this screen ──────────────────────────────────────── */

function HomeFeedLoading() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <div className="sx-skeleton rounded-card h-24" />
      <div>
        <div className="sx-skeleton rounded-tile h-3 w-28 mb-2.5" />
        <div className="sx-skeleton rounded-card h-32" />
      </div>
      <div>
        <div className="sx-skeleton rounded-tile h-3 w-20 mb-2.5" />
        <div className="space-y-2">
          <div className="sx-skeleton rounded-card h-20" />
          <div className="sx-skeleton rounded-card h-20" />
        </div>
      </div>
    </div>
  );
}

function OfflineNotice({ onRetry, busy }: { onRetry: () => void; busy: boolean }) {
  return (
    <div className="rounded-card border border-warn-line bg-warn-bg px-4 py-3 flex items-start gap-2.5">
      <AlertTriangleIcon className="w-5 h-5 flex-shrink-0 mt-0.5 text-warn" strokeWidth={2} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-strong">We could not reach the server</p>
        <p className="text-xs text-body mt-0.5">
          You are seeing whatever was already loaded. Check your signal and try again.
        </p>
      </div>
      <Button size="sm" variant="secondary" onClick={onRetry} disabled={busy}>
        {busy ? 'Trying…' : 'Try again'}
      </Button>
    </div>
  );
}

function RefreshRow({ onRefresh, busy }: { onRefresh: () => void; busy: boolean }) {
  return (
    <div className="pt-1 flex justify-center">
      <Button
        variant="ghost"
        size="sm"
        onClick={onRefresh}
        disabled={busy}
        leading={<RefreshIcon className="w-4 h-4" />}
      >
        {busy ? 'Refreshing…' : 'Refresh'}
      </Button>
    </div>
  );
}

/* ── Signed-out landing ───────────────────────────────────────────────────── */

function Landing() {
  return (
    <div className="min-h-dvh flex flex-col lg:flex-row lg:items-stretch bg-surface-brand">
      <div className="flex-1 flex flex-col items-center justify-center px-6 pt-16 pb-0 text-center relative overflow-hidden">
        <div className="mb-4 bg-white rounded-sheet px-6 py-4 shadow-brand">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG wordmark */}
          <img
            src="/sx7ra-logo.svg"
            alt="SX7RA — Sundowner Ext 7 Residents Association"
            className="w-60 h-auto"
            draggable={false}
          />
        </div>

        <p className="text-on-brand-muted text-sm max-w-xs leading-relaxed mt-2">
          &ldquo;Working towards making SX7 a suburb of choice&rdquo;
        </p>

        <div className="absolute bottom-0 left-0 right-0 select-none pointer-events-none">
          <JoburgSkyline className="w-full" fill="var(--sx-black-soft)" />
        </div>
      </div>

      <div className="bg-surface-card rounded-t-sheet lg:rounded-none lg:w-96 lg:flex-shrink-0 px-6 pt-8 pb-10 lg:py-16 lg:px-12 shadow-lifted relative z-10 flex flex-col justify-center">
        <h2 className="text-2xl font-extrabold text-strong mb-1">Welcome back</h2>
        <p className="text-muted text-sm mb-6">Sign in, or join your neighbourhood.</p>

        <div className="space-y-3">
          <Button href="/auth/login" size="lg" block>
            Sign in
          </Button>
          <Button href="/auth/signup" size="lg" variant="secondary" block>
            Join the association
          </Button>
        </div>

        <p className="text-center text-2xs text-muted mt-5 leading-relaxed">
          Report potholes and streetlights, read the noticeboard, and see what the committee is
          doing about it.
        </p>
      </div>
    </div>
  );
}
