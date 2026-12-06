'use client';

/**
 * One screen for dealing with the City.
 *
 * Order matters. The things checked daily are at the top — load-shedding, then
 * what is off right now — and the things needed once a month are below. Nobody
 * scrolls past an answer they did not get.
 *
 *   1. Power — load-shedding for this block
 *   2. Reported — what the committee has posted
 *   3. Water — what neighbours report, and what the utility published
 *   4. Fibre — is it the provider, or is it the house
 *   5. Roads — closures, roadworks and flooding within 3 km
 *   6. Who to phone, and how to reach them
 *   7. Bin day
 *   8. How to actually get this fixed
 *   9. Committee: find our block (only for committee members)
 *
 * ── Why every block is folded ───────────────────────────────────────────────
 * This screen grew from three sections to nine, and fully expanded it was
 * several screens of scrolling with the answer somebody came for — "is the
 * water off?" — four thumb-flicks down.
 *
 * Each block now shows its answer in one coloured line and opens for the
 * detail. Anything that is not well opens itself, so a bad morning needs no
 * taps at all and a good one is five short green rows. The rules the summary
 * lines follow, especially the one about never colouring an unknown green,
 * are in components/city/blockSummary.ts.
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
import CityBlock from '@/components/city/CityBlock';
import {
  networkSummary,
  noticesSummary,
  powerSummary,
  roadsSummary,
  waterSummary,
} from '@/components/city/blockSummary';
import {
  BoltIcon,
  ConeIcon,
  DropletIcon,
  LightbulbIcon,
  MegaphoneIcon,
  PhoneIcon,
  WifiIcon,
} from '@/components/icons';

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

      <div className="max-w-lg lg:max-w-3xl mx-auto px-4 lg:px-8 py-5">
        <p
          className="mb-3"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
        >
          {SUBURB.fullName} · Ward {SUBURB.ward}
        </p>

        <div className="space-y-2.5">
          {/* ── 1. Power ────────────────────────────────────────────────── */}
          <CityBlock
            title="Power"
            icon={<BoltIcon className="w-5 h-5" />}
            {...powerSummary(loadShedding.view, loadShedding.loading, loadShedding.failed)}
          >
            <LoadSheddingPanel
              view={loadShedding.view}
              loading={loadShedding.loading}
              failed={loadShedding.failed}
              onRefresh={() => void loadShedding.refresh()}
              isCommittee={isStaff}
            />
            {/*
              The honest footnote to everything above it: City Power's Randburg
              channel is faster than this app will ever be and 36 000 people
              already read it. It sits under Power rather than under the
              committee's notices because load reduction — which nobody
              publishes a schedule for — is announced there and nowhere else.
            */}
            <ChannelFollowCard
              className="mt-3"
              channels={channelsFor('power')}
              heading="Faster than anything here"
            />
          </CityBlock>

          {/* ── 2. What the committee has posted ───────────────────────── */}
          <CityBlock
            title="Reported"
            icon={<MegaphoneIcon className="w-5 h-5" />}
            {...noticesSummary(notices, noticesLoading, noticesError)}
          >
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
          </CityBlock>

          {/* ── 3. Water ───────────────────────────────────────────────── */}
          <CityBlock
            title="Water"
            icon={<DropletIcon className="w-5 h-5" />}
            {...waterSummary(water.reports, water.notices, water.loading, water.failed)}
          >
            <WaterStatusPanel
              reports={water.reports}
              notices={water.notices}
              loading={water.loading}
              failed={water.failed}
              onRefresh={() => void water.refresh()}
              now={now}
            />
          </CityBlock>

          {/* ── 4. Fibre ───────────────────────────────────────────────── */}
          <CityBlock
            title="Fibre"
            icon={<WifiIcon className="w-5 h-5" />}
            {...networkSummary(network.view, network.loading, network.failed)}
          >
            <NetworkStatusPanel
              view={network.view}
              loading={network.loading}
              failed={network.failed}
              onRefresh={() => void network.refresh()}
              now={now}
            />
          </CityBlock>

          {/* ── History: the same groups, counted ───────────────────────── */}
          <Link
            href="/city/history"
            className="block rounded-card border border-hairline shadow-card px-3.5 py-3 bg-white active:scale-[0.99] transition-transform"
          >
            <p className="font-extrabold text-gray-900 text-sm">What&apos;s been happening</p>
            <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
              Six months of the ward WhatsApp groups, counted — which service fails most, which
              streets, and what the City actually fixed.
            </p>
          </Link>

          {/* ── 5. Roads ───────────────────────────────────────────────── */}
          <CityBlock
            title="Roads"
            icon={<ConeIcon className="w-5 h-5" />}
            {...roadsSummary(roads.view, roads.loading, roads.failed)}
          >
            <RoadClosurePanel
              view={roads.view}
              loading={roads.loading}
              failed={roads.failed}
              onRefresh={() => void roads.refresh()}
              now={now}
            />
          </CityBlock>
        </div>

        {/*
          Reference, not status.

          These five never change colour and never open themselves — nothing
          about a phone number is urgent until you need it, and a permanently
          amber "bin day" row would cost the colours above their meaning.
          Grouped under their own heading so the status blocks read as one set.
        */}
        <p
          className="font-bold uppercase mt-6 mb-2.5"
          style={{
            color: 'var(--text-muted)',
            fontSize: 'var(--text-2xs)',
            letterSpacing: 'var(--tracking-eyebrow)',
          }}
        >
          When you need it
        </p>

        <div className="space-y-2.5">
          {/* ── 6. Who to phone ────────────────────────────────────────── */}
          <CityBlock
            title="Who to phone"
            icon={<PhoneIcon className="w-5 h-5" />}
            tone="neutral"
            summary="City Power, Joburg Water, the ward councillor"
            defaultOpen={false}
          >
            <UtilityContacts />
          </CityBlock>

          {/* ── 7. Bin day ─────────────────────────────────────────────── */}
          <CityBlock
            title="Refuse"
            icon={<ConeIcon className="w-5 h-5" />}
            tone="neutral"
            summary="When Pikitup collects, and what they take"
            defaultOpen={false}
          >
            <RefuseCard />
          </CityBlock>

          {/* ── 8. The playbook ────────────────────────────────────────── */}
          <CityBlock
            title="Getting it fixed"
            icon={<LightbulbIcon className="w-5 h-5" />}
            tone="neutral"
            summary="Which number first, and what to do when nothing happens"
            defaultOpen={false}
          >
            <HowToGetItFixed />
          </CityBlock>
        </div>

        {/* ── 9. Committee setup ────────────────────────────────────────── */}
        {isStaff && (
          <div className="mt-2.5">
            <CityBlock
              title="Committee only"
              icon={<BoltIcon className="w-5 h-5" />}
              tone="neutral"
              summary="Find our load-shedding block"
              defaultOpen={false}
            >
              <AreaLookupTool />
            </CityBlock>
          </div>
        )}
      </div>
    </div>
  );
}
