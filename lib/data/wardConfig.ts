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
    // Supplied by Renier on 2026-12-06. Contact details are still blank on
    // purpose — a name the committee gave us is not a phone number we can
    // assert, and a wrong number on a public page is worse than no number.
    name: 'Moses Sadiki',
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
  const name = WARD.councillor.name.trim();
  // The old check compared against the literal placeholder 'Ward 134
  // Councillor'. Keeping a generic-placeholder test rather than that one
  // string means a future ward added with a blank name is also caught.
  return name.length > 0 && !/^ward\s*\d*\s*councillor$/i.test(name);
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

// ═══════════════════════════════════════════════════════════════════════════
// Every ward a resident can log a fault against
// ═══════════════════════════════════════════════════════════════════════════
//
// Why this exists: a fault is not always at the reporter's own house. A
// resident drives past a pothole two suburbs over, or the Association logs on
// behalf of someone in a neighbouring ward, and the escalation has to carry
// THAT ward's councillor or it lands on the wrong desk.
//
// ⚠️ Nothing here is guessed. Ward 134 is below because Renier confirmed the
// councillor's name. Other wards are deliberately absent rather than listed
// with invented names: `OTHER_WARD` lets a resident type any ward number, and
// the app then says plainly that it has no councillor on file for it instead
// of inventing one. Add a ward here the moment the committee confirms it.

import { JHB_WARD_COUNCILLORS } from './jhbWardCouncillors';

export interface WardOption {
  wardNumber: number;
  /** Suburbs this ward covers, for the picker's subtitle. */
  suburbs: string[];
  councillor: WardConfig['councillor'];
}

// All 135 City of Johannesburg wards, from the IEC's elected-councillor list
// (see lib/data/jhbWardCouncillors.ts). Our own ward keeps the committee's
// hand-captured entry, because that is the only one with any contact detail
// to add — the IEC list records who was elected and nothing more.
export const WARDS: WardOption[] = Object.entries(JHB_WARD_COUNCILLORS)
  .map(([ward, councillor]) => {
    const wardNumber = Number(ward);
    if (wardNumber === WARD.wardNumber) {
      return {
        wardNumber,
        suburbs: [WARD.suburb, 'Sundowner', 'Honeydew'],
        councillor: { ...WARD.councillor, party: councillor.party },
      };
    }
    return { wardNumber, suburbs: [], councillor: { name: councillor.name, party: councillor.party } };
  })
  .sort((a, b) => a.wardNumber - b.wardNumber);

/** The ward pre-selected on every form. */
export const DEFAULT_WARD_NUMBER = WARD.wardNumber;

/** Sentinel for "a ward we have not captured", so the picker still works. */
export const OTHER_WARD = -1;

export function wardByNumber(wardNumber: number): WardOption | null {
  return WARDS.find((w) => w.wardNumber === wardNumber) ?? null;
}

/**
 * The councillor to print on a ticket for a given ward.
 *
 * Returns null rather than a placeholder when the ward is unknown. Every
 * caller must render that as "not on file" — writing "Ward 97 Councillor"
 * into an email to the City would be asserting a person who may not exist.
 */
export function councillorNameFor(wardNumber: number): string | null {
  const name = wardByNumber(wardNumber)?.councillor.name?.trim();
  if (!name) return null;
  return /^ward\s*\d*\s*councillor$/i.test(name) ? null : name;
}

/** "Ward 134 — Moses Sadiki", or "Ward 97 — councillor not on file". */
export function wardCouncillorLine(wardNumber: number): string {
  if (wardNumber === OTHER_WARD || Number.isNaN(wardNumber)) {
    return 'Ward not specified — councillor not on file';
  }
  const name = councillorNameFor(wardNumber);
  return `Ward ${wardNumber} — ${name ?? 'councillor not on file'}`;
}
