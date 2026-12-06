/**
 * One-off area lookup, so the committee can find Sundowner Ext 7's block from
 * inside the app instead of running curl.
 *
 * Signed-in only. Every call here spends an ESP API credit and, unlike the
 * load-shedding route, there is no shared cache to amortise it across
 * residents — so it is not left open to anonymous traffic that could empty the
 * day's quota.
 *
 *   GET /api/city/areas?text=Sundowner      search by name
 *   GET /api/city/areas?lat=..&lon=..       areas near a point
 *   GET /api/city/areas?id=za_gt_jhb_...    one area, with its schedule ids
 *
 * Authorisation is "signed in", not "committee". Committee membership lives in
 * the Firestore `users` document, and this project has no service-account
 * credential to read it from a route handler (see lib/server/verifyIdToken.ts).
 * The data returned is a public area name and a schedule id, so signed-in is a
 * reasonable gate; the UI only offers the tool to committee members.
 */

import { NextRequest, NextResponse } from 'next/server';
import { SUBURB } from '@/lib/data/cityConfig';
import type { AreaLookupResult, EspArea, EspSchedule } from '@/lib/types/city';
import { verifyRequest } from '@/lib/server/verifyIdToken';
import {
  areasNearby,
  espConfigured,
  fetchArea,
  searchAreas,
} from '../espClient';
import type { EspAreasResponse } from '../espClient';

function toAreas(response: EspAreasResponse): EspArea[] {
  return (response.areas ?? [])
    .filter((area): area is { id: string } & typeof area => Boolean(area.id))
    .map((area) => ({
      id: area.id,
      name: area.name ?? area.id,
      municipality: area.municipality ?? '',
      province: area.province ?? '',
    }));
}

function problem(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: NextRequest) {
  const user = await verifyRequest(request);
  if (!user) return problem('Please sign in first.', 401);

  if (!espConfigured()) {
    return problem(
      'The EskomSePush licence key is not set on the server yet, so there is nothing to look up.',
      503,
    );
  }

  const params = request.nextUrl.searchParams;
  const id = params.get('id')?.trim();
  const text = params.get('text')?.trim();
  const lat = params.get('lat');
  const lon = params.get('lon');

  // ── One area, with its schedules ──────────────────────────────────────────
  if (id) {
    const result = await fetchArea(id);
    if (!result.ok) {
      return problem(`EskomSePush could not be reached (${result.problem}).`, 502);
    }
    const schedules: EspSchedule[] = (result.data.schedules ?? [])
      .filter((schedule): schedule is { id: string } & typeof schedule =>
        Boolean(schedule.id),
      )
      .map((schedule) => ({
        id: schedule.id,
        type: schedule.type ?? 'unknown',
        autoEnabled: schedule.auto_enabled === true,
      }));

    const payload: AreaLookupResult = {
      areas: [
        {
          id: result.data.id ?? id,
          name: result.data.name ?? id,
          municipality: result.data.municipality ?? '',
          province: result.data.province ?? '',
        },
      ],
      schedules,
    };
    return NextResponse.json(payload);
  }

  // ── Areas near a point ────────────────────────────────────────────────────
  if (lat && lon) {
    const latNum = Number.parseFloat(lat);
    const lonNum = Number.parseFloat(lon);
    if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
      return problem('Those coordinates are not valid.', 400);
    }
    const result = await areasNearby(latNum, lonNum);
    if (!result.ok) {
      return problem(`EskomSePush could not be reached (${result.problem}).`, 502);
    }
    const payload: AreaLookupResult = { areas: toAreas(result.data), schedules: [] };
    return NextResponse.json(payload);
  }

  // ── Search by name ────────────────────────────────────────────────────────
  if (text) {
    if (text.length < 2) {
      return problem('Type at least two letters.', 400);
    }
    // Bias toward the suburb so "Sundowner" ranks the Randburg one first
    // rather than a same-named area in another province.
    const result = await searchAreas(text, SUBURB.centre.lat, SUBURB.centre.lon);
    if (!result.ok) {
      return problem(`EskomSePush could not be reached (${result.problem}).`, 502);
    }
    const payload: AreaLookupResult = { areas: toAreas(result.data), schedules: [] };
    return NextResponse.json(payload);
  }

  return problem('Give a search term, an area id, or coordinates.', 400);
}
