// ─── Ward & Councillor Configuration ──────────────────────────────────────────
// Single source of truth for ward / councillor details used across fault
// escalation, the Ward page and petitions. Brainmap: "Ward Number (Ward 134)
// CouncillorName Contact Details", "Link to IEC Website And WA".
//
// ⚠️ COMMITTEE ACTION: everything marked TODO(committee) below is blank on
// purpose. Nothing in this app invents a councillor's phone number or an email
// address — a wrong number on a public page is worse than an empty one. Fill a
// value in and the app starts using it; leave it blank and the app says, out
// loud, that it has not been set up yet.
//
// The one thing that stops working while `councillor.email` is blank is the
// automatic hand-over to the councillor when the City runs out of time
// (app/api/cron/escalate). Until then the sweep still chases the agency and
// flags the fault for the committee, and says so.

export interface WardConfig {
  wardNumber: number;
  /** e.g. "Sundowner Ext 7" */
  suburb: string;
  councillor: {
    name: string;
    party?: string;
    phone?: string;
    email?: string;
    /** WhatsApp number in international format for wa.me links, e.g. 27821234567 */
    whatsApp?: string;
    /** Where and when residents can see the councillor in person, if announced. */
    officeHours?: string;
  };
  /** IEC "Find your councillor / ward" lookup */
  iecUrl: string;
  /** Community WhatsApp group invite link */
  whatsAppGroupUrl?: string;
  /**
   * Addresses copied on every escalation email, e.g. the ward committee or the
   * Association's own records address.
   */
  escalationCc?: string[];
  /** Shown on the public Scoreboard so journalists and residents can ask questions. */
  publicContactEmail?: string;
}

export const WARD: WardConfig = {
  wardNumber: 134,
  suburb: 'Sundowner Ext 7',
  councillor: {
    // TODO(committee): confirm the current Ward 134 councillor details.
    name: 'Ward 134 Councillor',
    party: '',
    phone: '',
    email: '',
    whatsApp: '',
    officeHours: '',
  },
  iecUrl: 'https://www.elections.org.za/',
  // TODO(committee): paste the community WhatsApp group invite link.
  whatsAppGroupUrl: '',
  // TODO(committee): addresses to copy on escalation emails.
  escalationCc: [],
  // TODO(committee): a monitored address for the public Scoreboard page.
  publicContactEmail: '',
};

/** Human label, e.g. "Ward 134". */
export const WARD_LABEL = `Ward ${WARD.wardNumber}`;

/** Full councillor label used in escalation templates. */
export const WARD_COUNCILLOR_LABEL = `${WARD.councillor.name} — ${WARD_LABEL}`;

/** True once the councillor has a name the committee actually confirmed. */
export function hasNamedCouncillor(): boolean {
  return WARD.councillor.name.trim().length > 0 && WARD.councillor.name !== 'Ward 134 Councillor';
}

/** True when the app can email the councillor by itself. */
export function canEmailCouncillor(): boolean {
  return !!WARD.councillor.email?.includes('@');
}

/** Any way at all for a resident to reach the councillor. */
export function hasCouncillorContact(): boolean {
  const c = WARD.councillor;
  return !!(c.phone?.trim() || c.email?.trim() || c.whatsApp?.trim());
}

/**
 * What the committee still has to fill in, in plain words. Rendered on the Ward
 * page for committee members so the blanks are a visible task, not a mystery.
 */
export function wardConfigGaps(): string[] {
  const gaps: string[] = [];
  if (!hasNamedCouncillor()) gaps.push("the councillor's name");
  if (!hasCouncillorContact()) gaps.push('a phone number, email or WhatsApp for the councillor');
  if (!canEmailCouncillor()) gaps.push("the councillor's email, so faults can be handed over automatically");
  if (!WARD.whatsAppGroupUrl?.trim()) gaps.push('the community WhatsApp group link');
  if (!WARD.publicContactEmail?.trim()) gaps.push('a contact address for the public Scoreboard page');
  return gaps;
}
