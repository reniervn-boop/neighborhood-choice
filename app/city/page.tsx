'use client';

/**
 * One screen for dealing with the City.
 *
 * Order matters. The things checked daily are at the top — load-shedding, then
 * what is off right now — and the things needed once a month are below. Nobody
 * scrolls past an answer they did not get.
 *
 *   1. Load-shedding for this block
 *   2. What is off right now (committee notices)
 *   3. Water — what neighbours report, and what the utility published
 *   4. Internet — is it the provider, or is it the house
 *   5. Roads — closures, roadworks and flooding within 3 km
 *   6. Who to phone, and how to reach them
 *   7. Bin day
 *   8. How to actually get this fixed
 *   9. Committee: find our block (only for committee members)
 */

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import AppHeader from '@/components/AppHeader';
import {
  useCityNotices,
  useLoadShedding,
  useNetworkStatus,
  useNow,
  useRoadClosures,
  useWaterStatus,
} from '@/lib/hooks/useCity';
import { SUBURB } from '@/lib/data/cityConfig';
import { channelsFor } from '@/lib/data/whatsappChannels';
import LoadSheddingPanel from '@/components/city/LoadSheddingPanel';
import NetworkStatusPanel from '@/components/city/NetworkStatusPanel';
import WaterStatusPanel from '@/components/city/WaterStatusPanel';
import RoadClosurePanel from '@/components/city/RoadClosurePanel';
import ChannelFollowCard from '@/components/city/ChannelFollowCard';
import CityNoticeList from '@/components/city/CityNoticeList';
import UtilityContacts from '@/components/city/UtilityContacts';
import HowToGetItFixed from '@/components/city/HowToGetItFixed';
import RefuseCard from '@/components/city/RefuseCard';
import AreaLookupTool from '@/components/city/AreaLookupTool';

function SectionHeading({
  children,
  note,
}: {
  children: React.ReactNode;
  note?: string;
}) {
  return (
    <div className="mb-2.5">
      <h2
        className="text-xs font-bold uppercase"
        style={{
          color: 'var(--text-muted)',
          letterSpacing: 'var(--tracking-eyebrow)',
        }}
      >
        {children}
      </h2>
      {note && (
        <p
          className="mt-0.5 leading-snug"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export default function CityPage() {
  const { user, loading: authLoading, isStaff } = useAuth();
  const router = useRouter();

  const loadShedding = useLoadShedding();
  const network = useNetworkStatus();
  const water = useWaterStatus();
  const roads = useRoadClosures();
  // One ticking clock for incident ages; a minute is plenty for "87 days".
  const now = useNow(60_000);
  const { notices, loading: noticesLoading, error: noticesError } = useCityNotices({
    limitCount: 20,
  });

  // Same call as app/contacts/page.tsx: render immediately rather than gating
  // the whole screen on auth. These are the numbers somebody reaches for with a
  // burst pipe at 03:00; making them watch a spinner resolve Firebase first is
  // the wrong trade. Redirect only once auth has settled as signed-out.
  useEffect(() => {
    if (!authLoading && !user) router.replace('/auth/login');
  }, [authLoading, user, router]);

  return (
    <div
      className="min-h-dvh pb-24 lg:pb-8"
      style={{ backgroundColor: 'var(--background)' }}
    >
      <AppHeader title="The City" showBack backHref="/" />

      <div className="max-w-lg lg:max-w-3xl mx-auto px-4 lg:px-8 py-5 space-y-7">
        {/* ── 1. Load-shedding ──────────────────────────────────────────── */}
        <section>
          <SectionHeading note={`${SUBURB.fullName} · Ward ${SUBURB.ward}`}>
            Load-shedding
          </SectionHeading>
          <LoadSheddingPanel
            view={loadShedding.view}
            loading={loadShedding.loading}
            failed={loadShedding.failed}
            onRefresh={() => void loadShedding.refresh()}
            isCommittee={isStaff}
          />
        </section>

        {/* ── 2. What is off right now ──────────────────────────────────── */}
        <section>
          <SectionHeading note="Posted by the committee, with the City's reference number.">
            What is off right now
          </SectionHeading>
          <CityNoticeList
            notices={notices}
            loading={noticesLoading}
            error={noticesError}
            emptyAction={
              <Link
                href="/report"
                className="inline-block font-bold rounded-xl px-4 py-2.5"
                style={{
                  backgroundColor: 'var(--primary-bg)',
                  color: 'var(--primary)',
                  fontSize: 'var(--text-xs)',
                }}
              >
                Report a fault
              </Link>
            }
          />
          {/*
            The honest footnote to the committee's own notices: City Power's
            Randburg channel is faster than this app will ever be, and 36 000
            people already read it. Sending residents there costs this project
            nothing and is the single most useful thing on the screen during a
            real outage.
          */}
          <ChannelFollowCard
            className="mt-3"
            channels={channelsFor('power')}
            heading="Faster than anything here"
          />
        </section>

        {/* ── 3. Water ──────────────────────────────────────────────────── */}
        <section>
          <SectionHeading note="What neighbours are reporting, and what Johannesburg Water has published.">
            Water
          </SectionHeading>
          <WaterStatusPanel
            reports={water.reports}
            notices={water.notices}
            loading={water.loading}
            failed={water.failed}
            onRefresh={() => void water.refresh()}
            now={now}
          />
        </section>

        {/* ── 4. Internet ───────────────────────────────────────────────── */}
        <section>
          <SectionHeading note="Is it the provider, or is it something in the house?">
            Internet
          </SectionHeading>
          <NetworkStatusPanel
            view={network.view}
            loading={network.loading}
            failed={network.failed}
            onRefresh={() => void network.refresh()}
            now={now}
          />
        </section>

        {/* ── 5. Roads ──────────────────────────────────────────────────── */}
        <section>
          <SectionHeading note="Closures, roadworks and flooding on the way out of the suburb.">
            Roads
          </SectionHeading>
          <RoadClosurePanel
            view={roads.view}
            loading={roads.loading}
            failed={roads.failed}
            onRefresh={() => void roads.refresh()}
            now={now}
          />
        </section>

        {/* ── 6. Who to phone ───────────────────────────────────────────── */}
        <section>
          <SectionHeading note="Tap the green button to WhatsApp, the red one to call.">
            Who to phone
          </SectionHeading>
          <UtilityContacts />
        </section>

        {/* ── 7. Bin day ────────────────────────────────────────────────── */}
        <section>
          <SectionHeading>Refuse collection</SectionHeading>
          <RefuseCard />
        </section>

        {/* ── 8. The playbook ───────────────────────────────────────────── */}
        <section>
          <SectionHeading note="Which number first, what to demand, and what to do when nothing happens.">
            How to actually get this fixed
          </SectionHeading>
          <HowToGetItFixed />
        </section>

        {/* ── 9. Committee setup ────────────────────────────────────────── */}
        {isStaff && (
          <section>
            <SectionHeading note="Committee only — residents do not see this.">
              Setting up load-shedding
            </SectionHeading>
            <AreaLookupTool />
          </section>
        )}
      </div>
    </div>
  );
}
