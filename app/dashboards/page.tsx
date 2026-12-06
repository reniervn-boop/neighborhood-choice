'use client';

/**
 * One place for every dashboard.
 *
 * The screens already existed and were each reachable from the part of the app
 * they belong to — faults from Outages, crime from Security, points from the
 * noticeboard. That is right for a resident, who arrives with a problem and
 * wants the screen for it.
 *
 * It is wrong for somebody running the association. They arrive with a
 * question — "how are we doing?" — and the answer was scattered across six
 * routes with no page that admitted the others existed. This is that page. It
 * adds no new screens; it just stops the existing ones being a secret.
 *
 * Grouped the way the committee actually divides work: the ward (things the
 * City owns), the neighbourhood (things the association owns), and safety.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import { useAuth } from '@/lib/hooks/useAuth';
import {
  AlertTriangleIcon,
  BoltIcon,
  ChevronRightIcon,
  MegaphoneIcon,
  PhoneIcon,
  ShieldIcon,
} from '@/components/icons';

interface Entry {
  href: string;
  title: string;
  blurb: string;
  /** Shown as a small tag — what question the screen answers. */
  answers: string;
  staffOnly?: boolean;
}

interface Group {
  heading: string;
  caption: string;
  icon: React.ReactNode;
  entries: Entry[];
}

const GROUPS: Group[] = [
  {
    heading: 'The ward',
    caption: 'Services the City is responsible for. Evidence for holding them to it.',
    icon: <BoltIcon className="w-4 h-4" />,
    entries: [
      {
        href: '/city/history',
        title: 'Outage history and service metrics',
        blurb:
          'Availability, time-to-restore, time-between-faults, the restoration tail, a map of where faults cluster, and how fast the councillor answers. Five years of the logbook plus six months of the ward groups.',
        answers: 'Is it getting better or worse?',
      },
      {
        href: '/city',
        title: 'Live status',
        blurb: 'Power, water, fibre, roads and what the committee has posted — right now.',
        answers: 'What is broken today?',
      },
      {
        href: '/councillors',
        title: 'Councillors',
        blurb: 'Every elected councillor in the country, searchable by ward, name, party or municipality.',
        answers: 'Who do I phone?',
      },
    ],
  },
  {
    heading: 'Our neighbourhood',
    caption: 'What the association itself is doing, and what it has to show for it.',
    icon: <MegaphoneIcon className="w-4 h-4" />,
    entries: [
      {
        href: '/scoreboard',
        title: 'Fault scoreboard',
        blurb: 'Faults logged, fixed and still open, with the City references attached.',
        answers: 'What have we actually got done?',
      },
      {
        href: '/committee',
        title: 'Chase list',
        blurb:
          'Tickets the City owes us an answer on, split into no-reference-yet, logged-not-fixed and never-sent. Committee only.',
        answers: 'What are we chasing?',
        staffOnly: true,
      },
      {
        href: '/leaderboard',
        title: 'Resident leaderboard',
        blurb: 'Who is reporting and contributing most.',
        answers: 'Who is carrying this?',
      },
      {
        href: '/finance',
        title: 'Finance',
        blurb: 'Subscriptions, donations and what the association is spending.',
        answers: 'Where is the money?',
      },
    ],
  },
  {
    heading: 'Safety',
    caption: 'Crime and security, as residents and the CPF report it.',
    icon: <ShieldIcon className="w-4 h-4" />,
    entries: [
      {
        href: '/crime',
        title: 'Crime reports',
        blurb: 'Incidents reported by residents, with location and type.',
        answers: 'What is happening near me?',
      },
      {
        href: '/security',
        title: 'Security and the CPF',
        blurb: 'Patrols, contacts and how the suburb is covered.',
        answers: 'Who is watching?',
      },
      {
        href: '/city/history',
        title: 'Security incident trend',
        blurb:
          'Six months of safety incidents from the ward groups, counted and dated — inside the outage history page.',
        answers: 'Is crime rising?',
      },
    ],
  },
  {
    heading: 'When you need a person',
    caption: 'Not a dashboard, but the thing people are usually looking for.',
    icon: <PhoneIcon className="w-4 h-4" />,
    entries: [
      {
        href: '/contacts',
        title: 'Who to phone',
        blurb: 'City Power, Joburg Water, JRA, Pikitup, JMPD, the ward councillor — with the escalation numbers.',
        answers: 'Who do I call right now?',
      },
    ],
  },
];

export default function DashboardsPage() {
  const router = useRouter();
  const { user, loading, isStaff } = useAuth();

  useEffect(() => {
    if (!loading && !user) router.replace('/auth/login');
  }, [loading, user, router]);

  if (loading) return <LoadingScreen message="Loading dashboards…" />;
  if (!user) return null;

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Dashboards" showBack backHref="/" />

      <div className="px-4 py-4 space-y-5">
        <p className="text-xs text-gray-500 leading-relaxed">
          Every view in one place. Nothing here is new &mdash; these screens are still where they
          were, this page just stops them being scattered.
        </p>

        {GROUPS.map((g) => {
          const entries = g.entries.filter((e) => !e.staffOnly || isStaff);
          if (entries.length === 0) return null;

          return (
            <section key={g.heading}>
              <div className="flex items-center gap-2 mb-1">
                <span style={{ color: 'var(--text-muted)' }}>{g.icon}</span>
                <h2 className="font-extrabold text-gray-900 text-sm">{g.heading}</h2>
              </div>
              <p className="text-xs text-gray-500 mb-2 leading-relaxed">{g.caption}</p>

              <div className="space-y-2">
                {entries.map((e) => (
                  <Link
                    key={e.href + e.title}
                    href={e.href}
                    className="flex items-start gap-3 bg-white rounded-2xl border border-gray-100 shadow-sm px-3.5 py-3 active:scale-[0.99] transition-transform"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-sm text-gray-900">{e.title}</p>
                        {e.staffOnly && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">
                            COMMITTEE
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">{e.blurb}</p>
                      <p className="text-[11px] mt-1 font-semibold" style={{ color: 'var(--primary)' }}>
                        {e.answers}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className="flex-shrink-0 mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <ChevronRightIcon className="w-5 h-5" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}

        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <div className="flex items-center gap-2 mb-1">
            <span style={{ color: 'var(--text-muted)' }}>
              <AlertTriangleIcon className="w-4 h-4" />
            </span>
            <h2 className="font-extrabold text-gray-900 text-sm">What is not measured yet</h2>
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            Refuse collection has no logbook, so Pikitup cannot be held to a number the way City
            Power can &mdash; only to what residents posted. Water is recorded in days, not hours,
            so it has no availability figure. Both are gaps in the record rather than good news.
          </p>
        </div>
      </div>
    </div>
  );
}
