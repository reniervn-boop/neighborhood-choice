/**
 * Johannesburg Water's WordPress feed, parsed — SERVER ONLY.
 *
 * Their official notices: planned Rand Water shutdowns, restriction levels,
 * customer notices, the daily "System Updates" bulletin.
 *
 * ── Which feed ──────────────────────────────────────────────────────────────
 * The live one is `/feed/`. The interruptions category everybody reaches for
 * (`/blog/category/interruptions/feed/`) was abandoned in April 2023 and
 * `/category/interruptions/feed/` is empty. See WATER_NOTICES in
 * lib/data/cityConfig.ts.
 *
 * ── On parsing XML with regular expressions ─────────────────────────────────
 * The build contract forbids new dependencies, so there is no XML parser and
 * `DOMParser` does not exist on the server. WordPress emits a flat, machine-
 * generated RSS 2.0 document: no nested `<item>`, every field CDATA-wrapped or
 * entity-escaped. That is the one shape this is safe on. Anything that does
 * not parse is skipped rather than guessed at, and nothing here is executed or
 * rendered as HTML — tags are stripped to text before the value is used.
 */

import { WATER_NOTICES } from '@/lib/data/cityConfig';
import type {
  WaterNotice,
  WaterNoticeKind,
  WaterNoticesView,
  WaterRelevance,
} from '@/lib/types/city';

/** Decode the handful of entities WordPress emits, then strip markup. */
function toText(raw: string): string {
  return raw
    .replace(/^\s*<!\[CDATA\[/, '')
    .replace(/\]\]>\s*$/, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#8217;|&#8216;|&rsquo;|&lsquo;/g, '’')
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block: string, name: string): string | null {
  const match = block.match(
    new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'),
  );
  return match ? toText(match[1]) : null;
}

/**
 * What kind of notice is this?
 *
 * Ordered most specific first. A restoration notice usually also mentions the
 * burst it is restoring from, so "restored" has to be tested before "burst" or
 * every fixed pipe would be reported as a new one.
 */
function classify(text: string): WaterNoticeKind {
  const s = text.toLowerCase();
  if (/restor(ed|ation)|back to normal|supply has been restored|resolved/.test(s)) {
    return 'restored';
  }
  if (/restriction|level [123]|water shedding|throttl/.test(s)) return 'restriction';
  if (/planned|scheduled (shutdown|maintenance)|shutdown taking place/.test(s)) {
    return 'planned';
  }
  if (/burst|leak|pipe failure|unplanned|major burst/.test(s)) return 'burst';
  if (/system update|customer notice|status update/.test(s)) return 'update';
  return 'other';
}

/**
 * Does this notice concern this suburb, the whole city, or somewhere else?
 *
 * `hasDetail` is the honesty switch. Nine of the ten items in this feed are
 * daily bulletins with an empty `<description>`, whose affected-suburb list
 * lives in JPEG screenshots on the post page. Matching a title against suburb
 * names and then reporting `elsewhere` would be inventing a finding: we did
 * not read anything. Those come back `unknown`, and the UI says so.
 */
function relevanceOf(
  text: string,
  hasDetail: boolean,
): { relevance: WaterRelevance; matched: string[] } {
  const s = text.toLowerCase();
  const matched = WATER_NOTICES.localTerms.filter((term) => s.includes(term));
  if (matched.length > 0) return { relevance: 'local', matched };
  if (WATER_NOTICES.cityWideTerms.some((term) => s.includes(term))) {
    return { relevance: 'city-wide', matched: [] };
  }
  return { relevance: hasDetail ? 'elsewhere' : 'unknown', matched: [] };
}

/** Title-case the matched term for display: "randburg" → "Randburg". */
function pretty(term: string): string {
  return term.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Keep a summary short enough to read on a phone without truncating mid-word. */
function trim(text: string, max = 240): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : max).trimEnd()}…`;
}

export function parseWaterFeed(xml: string, fetchedAt: number): WaterNoticesView {
  const notices: WaterNotice[] = [];

  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const block = match[1];
    const title = tag(block, 'title');
    const link = tag(block, 'link');
    const pubDate = tag(block, 'pubDate');
    if (!title || !link || !pubDate) continue;

    const publishedAt = Date.parse(pubDate);
    if (!Number.isFinite(publishedAt)) continue;

    // `content:encoded` is what a full-text WordPress feed would carry; this
    // one does not emit it, so in practice this is the `description` excerpt,
    // and for the daily bulletins that is the empty string.
    const body = tag(block, 'content:encoded') ?? tag(block, 'description') ?? '';
    const hasDetail = body.length > 0;
    const haystack = `${title} ${body}`;
    const { relevance, matched } = relevanceOf(haystack, hasDetail);

    // Their own taxonomy, which survives where the body does not: a
    // "Media Statements" post is a real notice, a "System Updates" post is the
    // daily bulletin whose content is a picture.
    const categories = [...block.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)]
      .map((c) => toText(c[1]))
      .filter((c) => c.length > 0);

    notices.push({
      id: tag(block, 'guid') ?? link,
      title,
      summary: trim(body) || title,
      publishedAt,
      url: link,
      kind: classify(haystack),
      relevance,
      matchedAreas: matched.map(pretty),
      categories,
      hasDetail,
    });
  }

  // Local first, then city-wide, then everything else; newest first inside each
  // band. A resident scanning this wants their own street before a bulletin
  // about Soweto, however recent that bulletin is.
  const rank: Record<WaterRelevance, number> = {
    local: 0,
    'city-wide': 1,
    // Above `elsewhere`: an unread bulletin might be about this street, and a
    // notice we did read and that named Soweto only is not.
    unknown: 2,
    elsewhere: 3,
  };
  notices.sort(
    (a, b) => rank[a.relevance] - rank[b.relevance] || b.publishedAt - a.publishedAt,
  );

  const newestAt = notices.reduce<number | null>(
    (newest, n) => (newest === null || n.publishedAt > newest ? n.publishedAt : newest),
    null,
  );

  const shown = notices.slice(0, WATER_NOTICES.maxItems);

  return {
    status: notices.length > 0 ? 'ok' : 'problem',
    problem: notices.length > 0 ? null : 'unreachable',
    notices: shown,
    newestAt,
    headlineOnlyCount: shown.filter((n) => !n.hasDetail).length,
    fetchedAt,
    sourceUrl: WATER_NOTICES.siteUrl,
  };
}

/** Filter a list to notices naming a given area. Exported for reuse and tests. */
export function filterBySuburb(notices: WaterNotice[], suburb: string): WaterNotice[] {
  const needle = suburb.trim().toLowerCase();
  if (!needle) return notices;
  return notices.filter(
    (n) =>
      n.title.toLowerCase().includes(needle) ||
      n.summary.toLowerCase().includes(needle) ||
      n.matchedAreas.some((a) => a.toLowerCase().includes(needle)),
  );
}
