/**
 * WhatsApp Channels worth following, and where each one belongs in the app.
 *
 * ── Why channels and not groups ─────────────────────────────────────────────
 * A WhatsApp *group* cannot be read by any supported means. Meta's Groups API
 * caps a group at 8 participants, only sees groups your own business number
 * created, and serves no history at all; the unofficial clients that can read
 * a real group impersonate a WhatsApp user, which breaks WhatsApp's terms and
 * risks a committee member's personal number.
 *
 * A *channel* is different in the way that matters: it is a one-way broadcast
 * from a named, official account to anybody who follows it. Forwarding a
 * channel post onward raises none of the consent questions that forwarding a
 * closed group's messages does — it was published, not confided.
 *
 * ── What is still not possible ──────────────────────────────────────────────
 * Reading a channel automatically. Checked 2026-12-06: the public channel page
 * at whatsapp.com/channel/<id> serves the channel's name, description, avatar
 * and follower count and NOTHING ELSE — no posts, no API call behind it, just
 * a "View in WhatsApp" button. Verified in a browser, not assumed.
 *
 * So the app does the honest thing twice over:
 *   1. It sends residents to the real channel, which is the fastest, most
 *      accurate outage feed in Randburg and costs this project nothing.
 *   2. When the forward-to-our-number inbox is connected, a committee member
 *      forwards the posts worth keeping and they arrive as drafts.
 *
 * Every link below was fetched and its title and follower count read off the
 * live page. Do not add one that has not been.
 */

export type ChannelTopic = 'power' | 'security' | 'water' | 'roads';

export interface WhatsAppChannel {
  id: string;
  /** Exactly the channel's own name, as WhatsApp serves it. */
  name: string;
  /** One line in the app's voice about why a resident would want this. */
  why: string;
  url: string;
  topic: ChannelTopic;
  /** Followers at the time the link was verified — context, not a live count. */
  followersAtCheck: string;
  /** ISO date the link and name were last confirmed against the live page. */
  verifiedOn: string;
  /** Who runs it. Shown so nobody mistakes an official feed for a neighbour. */
  operator: string;
}

export const WHATSAPP_CHANNELS: readonly WhatsAppChannel[] = [
  {
    id: '0029VaLOQIpJZg476G1mpH1J',
    name: 'City Power Randburg SDC Updates',
    why: 'Outages for the Randburg Service Delivery Centre, posted by City Power as they happen — usually well before anything reaches their website.',
    url: 'https://whatsapp.com/channel/0029VaLOQIpJZg476G1mpH1J',
    topic: 'power',
    followersAtCheck: '36K',
    verifiedOn: '2026-12-06',
    operator: 'City Power',
  },
  {
    id: '0029VabUeguK5cD77DXN1F3s',
    name: 'Honeydew Community Police Forum',
    why: 'Crime trends and warnings for the whole Honeydew policing precinct, which covers this suburb.',
    url: 'https://whatsapp.com/channel/0029VabUeguK5cD77DXN1F3s',
    topic: 'security',
    followersAtCheck: '9.9K',
    verifiedOn: '2026-12-06',
    operator: 'Honeydew CPF',
  },
];

export function channelsFor(topic: ChannelTopic): WhatsAppChannel[] {
  return WHATSAPP_CHANNELS.filter((c) => c.topic === topic);
}
