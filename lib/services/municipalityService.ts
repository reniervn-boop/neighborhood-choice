import { ReportCategory } from '@/lib/types';
import {
  WARD,
  WARD_LABEL,
  WARD_COUNCILLOR_LABEL,
  wardCouncillorLine,
} from '@/lib/data/wardConfig';

// ─── Authority Definitions ────────────────────────────────────────────────────

export type SubmissionMethod = 'email' | 'dialer' | 'portal';

export interface Authority {
  id: string;
  name: string;
  shortName: string;
  method: SubmissionMethod;
  email?: string;
  /** Primary phone number (used for tel: link) */
  phone?: string;
  /** Additional / alternate numbers shown in UI but not used for dialing */
  phoneAlt?: string;
  portalUrl?: string;
  portalLabel?: string;
  categories: ReportCategory[];
  color: string;
  icon: string;
  description: string;
  methodNote: string;
  /**
   * Whether this fault is handled by the City of Joburg ('municipal') or
   * Gauteng Provincial Government ('provincial'). Brainmap: provincial roads
   * and robots are logged separately via the PotholeFix app.
   */
  jurisdiction?: 'municipal' | 'provincial';
}

export const AUTHORITIES: Authority[] = [
  // ── JRA covers: Roads, Stormwater, Traffic Lights ─────────────────────────
  {
    id: 'JRA',
    name: 'Johannesburg Roads Agency',
    shortName: 'JRA',
    method: 'email',
    email: 'hotline@jra.org.za',
    phone: '0860562874',          // 0860 562 874 — option 5
    phoneAlt: '0860 562 874 (press 5)',
    categories: ['Pothole', 'Pavement', 'Stormwater', 'Traffic Light'],
    color: '#E65100',
    icon: '🛣',
    description: 'Responsible for roads, potholes, pavements, stormwater drains and traffic light faults.',
    methodNote: 'An email will be sent to hotline@jra.org.za with the full fault details, GPS pin and photos. You can also call 0860 562 874 and select option 5.',
  },

  // ── Joburg Water: Water outages, leaks, sewer ─────────────────────────────
  {
    id: 'JohannesburgWater',
    name: 'Joburg Water',
    shortName: 'Joburg Water',
    method: 'email',
    email: 'fault@jwater.co.za',
    phone: '0116881400',          // 011 688 1400
    phoneAlt: '011 688 1400',
    portalUrl: 'https://customer.forcelink.net/joburg_water/login',
    portalLabel: 'Joburg Water Self-Service Portal',
    categories: ['Water Main'],
    color: '#1565C0',
    icon: '💦',
    description: 'Handles water outages, burst pipes, leaks, and sewer blockages.',
    methodNote: 'An email will be sent to fault@jwater.co.za with GPS location and fault details. You can also log via their online portal or call 011 688 1400.',
  },

  // ── City Power: Streetlights, power outages ───────────────────────────────
  {
    id: 'CityPower',
    name: 'City Power',
    shortName: 'City Power',
    method: 'dialer',
    phone: '0114907484',          // (011) 490-7484
    phoneAlt: '(011) 490-7484',
    portalUrl: 'https://citypower.mobi/login',
    portalLabel: 'City Power Self-Service Portal',
    categories: ['Power Outage', 'Streetlight'],
    color: '#F9A825',
    icon: '💡',
    description: 'Manages electricity supply, power outages and streetlight faults.',
    methodNote: 'Call (011) 490-7484 or log your fault via the City Power self-service portal. Your report details are pre-formatted below — copy and use them when prompted.',
  },

  // ── City Parks: Graffiti, parks ───────────────────────────────────────────
  {
    id: 'CityParks',
    name: 'City Parks & Zoo',
    shortName: 'City Parks',
    method: 'dialer',
    phone: '0113755555',          // 011 375-5555 (primary)
    phoneAlt: '011 375-5555 / 0860 562 874',
    categories: ['Graffiti'],
    color: '#2E7D32',
    icon: '🍃',
    description: 'Manages parks, public open spaces, and graffiti removal.',
    methodNote: 'Call 011 375-5555 or 0860 562 874 to log a parks and graffiti fault. Your script is pre-filled below.',
  },

  // ── JMPD: Traffic enforcement, bylaws ────────────────────────────────────
  {
    id: 'JMPD',
    name: 'Joburg Metro Police Dept.',
    shortName: 'JMPD',
    method: 'dialer',
    phone: '0113755911',          // (011) 375-5911
    phoneAlt: '(011) 375-5911',
    categories: [],               // Not mapped to a category — selected manually
    color: '#1B5E20',
    icon: '🚔',
    description: 'Handles bylaw enforcement, traffic violations and public safety.',
    methodNote: 'Call (011) 375-5911 to report bylaw infringements or traffic enforcement issues. Your script is pre-filled below.',
  },

  // ── Revenue / Billing ─────────────────────────────────────────────────────
  {
    id: 'Revenue',
    name: 'Revenue Department',
    shortName: 'Revenue',
    method: 'dialer',
    phone: '0860562874',          // 0860 562 874
    phoneAlt: '0860 562 874',
    portalUrl: 'https://www.e-joburg.org.za',
    portalLabel: 'e-Joburg Billing & Services Portal',
    categories: ['Other'],
    color: '#4A148C',
    icon: '🧾',
    description: 'Revenue, billing, and general City of Joburg services.',
    methodNote: 'Call 0860 562 874 for billing and revenue queries, or use the e-Joburg online portal for self-service.',
  },

  // ── Gauteng Provincial Roads (PotholeFix) ─────────────────────────────────
  // Provincial roads and traffic signals ("robots") on provincial routes are
  // NOT handled by the City — they are logged with the Gauteng Government via
  // the PotholeFix app.
  {
    id: 'GautengProvincial',
    name: 'Gauteng Dept. of Roads & Transport',
    shortName: 'Gauteng (PotholeFix)',
    method: 'portal',
    portalUrl: 'https://www.potholefixgauteng.co.za/',
    portalLabel: 'PotholeFix Gauteng',
    phone: '0800203712',
    phoneAlt: '0800 203 712 (Gauteng hotline)',
    categories: [],               // selected manually when the road is provincial
    color: '#00695C',
    icon: '🛞',
    description: 'Potholes and traffic signals ("robots") on PROVINCIAL roads (e.g. major arterials). Logged via the PotholeFix app, not the City.',
    methodNote: 'For provincial roads and robots, log your fault in the PotholeFix Gauteng app or portal. Use this only if the road is a provincial route — otherwise use JRA.',
    jurisdiction: 'provincial',
  },
];

/** Returns the best authority for a given report category */
export function getAuthorityForCategory(category: ReportCategory): Authority {
  return (
    AUTHORITIES.find((a) => a.categories.includes(category)) ??
    AUTHORITIES.find((a) => a.id === 'Revenue')!
  );
}

// ─── Escalation Format ────────────────────────────────────────────────────────

export const WARD_COUNCILLOR = WARD_COUNCILLOR_LABEL;

/** Blank escalation template to fill in after getting a reference number */
export function formatEscalationTemplate(report?: ReportSummary): string {
  return `Escalation
──────────────────────────────
Name:
Cell:
Address:        ${report?.location.address ?? ''}
Ref:
Ref Date & Time logged:
Issue/Problem Statement: ${report ? `${report.category} — ${report.title}` : ''}
Ward Councillor: ${WARD_COUNCILLOR}`;
}

// ─── Email Formatting ─────────────────────────────────────────────────────────

export interface ReportSummary {
  id: string;
  title: string;
  description?: string;
  category: ReportCategory;
  location: { lat: number; lng: number; address?: string };
  photos?: string[];
  createdAt: string | number | Date;
  reporterName?: string;
  reporterBlock?: string;

  // ─── Added 2026-12-06 so the ESCALATION DETAILS block is filled in ────────
  // That block has existed since the first version of this file with every
  // field blank — Name:, Cell:, Ref:, Date & Time logged: — which meant the
  // City received a form asking THEM to fill in details we already held.
  /** The reporter's contact number, read from their profile. */
  reporterCell?: string;
  /** Ward the fault is in. Not always the reporter's own ward. */
  wardNumber?: number;
  /** Councillor for `wardNumber`, or null when none is on file. */
  councillorName?: string | null;
  /** The City's own reference once they give us one, e.g. CPWEB5331998. */
  councilReference?: string;
}

/**
 * The category in the words a council clerk uses, not the app's enum.
 *
 * "Water Main" is a database value; "No water / burst water main" is what the
 * person reading the email is looking for. The enum is kept alongside it so a
 * reference can still be matched back to the app.
 */
function categoryWords(category: ReportCategory): string {
  switch (category) {
    case 'Pothole':
      return 'Pothole / road surface';
    case 'Streetlight':
      return 'Street light out';
    case 'Power Outage':
      return 'No power (not load-shedding)';
    case 'Water Main':
      return 'No water / burst water main';
    case 'Stormwater':
      return 'Blocked storm drain / flooding';
    case 'Traffic Light':
      return 'Traffic signal out';
    case 'Pavement':
      return 'Pavement / kerb damage';
    case 'Graffiti':
      return 'Graffiti';
    default:
      return category;
  }
}

export function formatEmailBody(report: ReportSummary, authority: Authority): string {
  const date = new Date(report.createdAt).toLocaleDateString('en-ZA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const mapsUrl = `https://www.google.com/maps?q=${report.location.lat},${report.location.lng}`;

  // The issue line is what a clerk reads first, so it leads with the category
  // in plain words and only then the resident's own wording.
  const issueLine = `${categoryWords(report.category)} — ${report.title}`;

  // Never a placeholder. `councillorNameFor` returns null for a ward nobody
  // has confirmed, and printing "Ward 97 Councillor" into an email to the
  // City would be asserting a person who may not exist.
  const councillorLine =
    report.wardNumber === undefined
      ? WARD_COUNCILLOR_LABEL
      : wardCouncillorLine(report.wardNumber);
  const photosSection =
    report.photos && report.photos.length > 0
      ? `\nPhotos:\n${report.photos.map((url, i) => `  Photo ${i + 1}: ${url}`).join('\n')}`
      : '';

  return `Dear ${authority.shortName},

We are writing on behalf of our Neighbourhood Watch community (${WARD_LABEL}) to report a civic issue requiring your urgent attention.

FAULT DETAILS
─────────────────────────────────────────────────
Category:     ${report.category}
Issue:        ${report.title}
${report.description ? `Description:  ${report.description}\n` : ''}
LOCATION
─────────────────────────────────────────────────
Address:      ${report.location.address || 'See GPS coordinates below'}
GPS:          ${report.location.lat}, ${report.location.lng}
Google Maps:  ${mapsUrl}

DATE REPORTED
─────────────────────────────────────────────────
Reported:     ${date}
${report.reporterBlock ? `Unit / Block: ${report.reporterBlock}` : ''}
${photosSection}

Please action this fault and reply with a reference number.

ESCALATION DETAILS
─────────────────────────────────────────────────
Name:         ${report.reporterName?.trim() || 'Not supplied'}
Cell:         ${report.reporterCell?.trim() || 'Not supplied'}
Address:      ${report.location.address || 'See GPS above'}
Ref:          ${report.councilReference?.trim() || 'Awaiting your reference'}
Date & Time logged: ${date}
Issue:        ${issueLine}
Ward Councillor: ${councillorLine}

Kind regards,
Neighbourhood Watch — ${WARD_LABEL} Community App
Internal Ref: ${report.id}
`;
}

/**
 * Escape text before it goes anywhere near an HTML email.
 *
 * A resident types the title, the description and the street address. Those
 * strings used to be interpolated straight into the HTML body of an email sent
 * from the Association's own address to the City of Johannesburg — so a `<a>`
 * or an `<img>` in a report title became live markup in an official letter.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * The HTML version of the fault email: the plain-text body, escaped, inside a
 * `<pre>`. Deliberately boring — the City's mail client must render it the same
 * way every time, and nothing a resident types may become markup.
 */
export function formatEmailHtml(report: ReportSummary, authority: Authority): string {
  return `<pre style="font-family: monospace; white-space: pre-wrap;">${escapeHtml(
    formatEmailBody(report, authority),
  )}</pre>`;
}

export function formatEmailSubject(report: ReportSummary): string {
  return `[${WARD_LABEL}] Fault Report: ${report.category} — ${report.location.address || `GPS: ${report.location.lat}, ${report.location.lng}`}`;
}

/** Generates a mailto: deep link with pre-filled email */
export function buildMailtoLink(report: ReportSummary, authority: Authority): string {
  const subject = encodeURIComponent(formatEmailSubject(report));
  const body = encodeURIComponent(formatEmailBody(report, authority));
  return `mailto:${authority.email}?subject=${subject}&body=${body}`;
}

/** Generates the tel: deep link — uses the clean digits-only phone string */
export function buildDialerLink(authority: Authority): string {
  return `tel:${authority.phone ?? ''}`;
}

/** Pre-written phone script to read out to the call centre agent */
export function formatCallerScript(report: ReportSummary): string {
  const mapsUrl = `https://maps.google.com?q=${report.location.lat},${report.location.lng}`;
  return `"Good day. I'd like to log a fault for ${WARD_LABEL}.

Category:  ${report.category}
Issue:     ${report.title}${report.description ? `\nDetails:   ${report.description}` : ''}
Address:   ${report.location.address || `GPS: ${report.location.lat}, ${report.location.lng}`}
Maps link: ${mapsUrl}

May I please have a reference number?"

─── After the call, record your reference ───
${formatEscalationTemplate(report)}`;
}

// ─── Chasing and escalation (used by the daily sweep) ─────────────────────────

export interface OutgoingEmail {
  subject: string;
  text: string;
  html: string;
}

/** Wrap already-escaped text in the same boring <pre> the City sees every time. */
function preHtml(text: string): string {
  return `<pre style="font-family: monospace; white-space: pre-wrap;">${escapeHtml(text)}</pre>`;
}

function reportLines(report: ReportSummary, reference?: string): string {
  const mapsUrl = `https://www.google.com/maps?q=${report.location.lat},${report.location.lng}`;

  return [
    `Category:     ${report.category}`,
    `Issue:        ${report.title}`,
    `Address:      ${report.location.address || 'See GPS below'}`,
    `GPS:          ${report.location.lat}, ${report.location.lng}`,
    `Google Maps:  ${mapsUrl}`,
    `Logged:       ${new Date(report.createdAt).toLocaleDateString('en-ZA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })}`,
    reference ? `Your reference: ${reference}` : 'Your reference: none received',
    `Our reference: ${report.id}`,
  ].join('\n');
}

/**
 * A follow-up to the agency on a fault that has gone past the time they are
 * supposed to take. Deliberately factual: dates, the reference, nothing else.
 */
export function formatChaseEmail(
  report: ReportSummary,
  authority: Authority,
  context: { daysOpen: number; dueDays: number; reference?: string; chaseNumber: number },
): OutgoingEmail {
  const subject = `[${WARD_LABEL}] Follow-up ${context.chaseNumber}: ${report.category} still outstanding after ${context.daysOpen} days${
    context.reference ? ` — ref ${context.reference}` : ''
  }`;

  const text = `Dear ${authority.shortName},

This is follow-up number ${context.chaseNumber} on a fault logged by a resident of ${WARD.suburb} (${WARD_LABEL}).

It has been open for ${context.daysOpen} days. The service standard for this category is ${context.dueDays} days.

FAULT DETAILS
─────────────────────────────────────────────────
${reportLines(report, context.reference)}

Please confirm a reference number and an expected date of repair. If we do not
hear from you, this fault is handed to the ward councillor.

Kind regards,
Neighbourhood Watch — ${WARD_LABEL} Community App
`;

  return { subject, text, html: preHtml(text) };
}

/**
 * The hand-over to the ward councillor once the agency has run out of time.
 * One email per fault, so the councillor's office can forward a single item.
 */
export function formatEscalationEmail(
  report: ReportSummary,
  authority: Authority,
  context: { daysOpen: number; dueDays: number; reference?: string; chaseCount: number },
): OutgoingEmail {
  const subject = `[${WARD_LABEL}] Escalation: ${report.category} outstanding ${context.daysOpen} days — ${authority.shortName}`;
  const issueLine = `${categoryWords(report.category)} — ${report.title}`;
  const councillorLine =
    report.wardNumber === undefined
      ? WARD_COUNCILLOR_LABEL
      : wardCouncillorLine(report.wardNumber);

  const text = `Dear ${WARD.councillor.name},

A fault logged by a resident of ${WARD.suburb} (${WARD_LABEL}) has passed the
service standard for its category and has not been repaired. We are escalating
it to your office.

Responsible agency: ${authority.name}
Days open:          ${context.daysOpen}
Service standard:   ${context.dueDays} days
Follow-ups sent:    ${context.chaseCount}

FAULT DETAILS
─────────────────────────────────────────────────
${reportLines(report, context.reference)}

ESCALATION DETAILS
─────────────────────────────────────────────────
Name:         ${report.reporterName?.trim() || 'Not supplied'}
Cell:         ${report.reporterCell?.trim() || 'Not supplied'}
Address:      ${report.location.address || 'See GPS above'}
Ref:          ${context.reference || report.councilReference?.trim() || 'None given by the City'}
Date & Time logged: ${new Date(report.createdAt).toLocaleString('en-ZA')}
Issue:        ${issueLine}
Ward Councillor: ${councillorLine}

The resident who logged it can see this escalation, and its date, in the app.

Kind regards,
Neighbourhood Watch — ${WARD_LABEL} Community App
`;

  return { subject, text, html: preHtml(text) };
}

// ─── Shareable ticket (clipboard and WhatsApp) ────────────────────────────────

/**
 * The ticket as a resident sends it themselves.
 *
 * Why this is not just `formatEmailBody`: the email version is laid out with
 * box-drawing rules and column-aligned labels, which assume a monospace font.
 * WhatsApp renders in a proportional font and collapses runs of spaces, so
 * pasting the email body into a chat produces a ragged mess with stray dashes
 * through it. The committee would have stopped using it after one try.
 *
 * So this builds the same agreed field order — Name, Cell, Address, Ref, Date
 * and Time, Issue, Ward Councillor — in a form that survives the paste. Two
 * styles, because the destinations differ:
 *
 *   whatsapp  `*Label:*` — WhatsApp's own bold markup. Renders bold in the
 *             chat and still reads fine anywhere that shows the asterisks.
 *   plain     No markup, for an SMS, an email the resident writes themselves,
 *             or the City's own web form.
 *
 * Nothing is invented. A field the app does not hold says so in words a call
 * centre agent can act on ("not supplied") rather than being left blank, which
 * is what made the City email us back asking for details we already had.
 */
export function formatTicketForSharing(
  report: ReportSummary,
  options?: { style?: 'whatsapp' | 'plain'; authority?: Authority },
): string {
  const whatsapp = options?.style !== 'plain';
  const b = (label: string) => (whatsapp ? `*${label}:*` : `${label}:`);

  // Only name an agency if one genuinely owns this category.
  //
  // getAuthorityForCategory never returns nothing: anything unclaimed falls
  // back to the Revenue Department. That is fine for an internal lookup and
  // wrong to print on a ticket a resident pastes into a group chat, because a
  // fallback reads exactly like a decision. Add a category tomorrow and forget
  // to map it, and this would tell residents to phone the billing department
  // about it. Silence beats a confidently wrong address.
  //
  // Note this does NOT change today's output for 'Other': Revenue really does
  // claim that category (see AUTHORITIES), so 'Other' faults are routed to
  // billing by design, here and in the email the app sends.
  const claimed = AUTHORITIES.find((a) => a.categories.includes(report.category));
  const authority = options?.authority ?? claimed;
  const councillorLine =
    report.wardNumber === undefined
      ? WARD_COUNCILLOR_LABEL
      : wardCouncillorLine(report.wardNumber);

  const logged = new Date(report.createdAt).toLocaleString('en-ZA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const lines: string[] = [
    whatsapp ? `*FAULT REPORT — ${WARD.suburb}*` : `FAULT REPORT — ${WARD.suburb}`,
    '',
    `${b('Name')} ${report.reporterName?.trim() || 'Not supplied'}`,
    `${b('Cell')} ${report.reporterCell?.trim() || 'Not supplied'}`,
    `${b('Address')} ${report.location.address || 'See map link below'}`,
    `${b('Ref')} ${report.councilReference?.trim() || 'Awaiting your reference'}`,
    `${b('Date & Time logged')} ${logged}`,
    `${b('Issue')} ${categoryWords(report.category)} — ${report.title}`,
    `${b('Ward Councillor')} ${councillorLine}`,
  ];

  // The description only earns a line when the resident actually wrote one.
  const detail = report.description?.trim();
  if (detail) lines.push(`${b('Detail')} ${detail}`);

  lines.push(
    '',
    `${b('Location')} https://www.google.com/maps?q=${report.location.lat},${report.location.lng}`,
  );
  if (authority) lines.push(`${b('Reported to')} ${authority.name}`);
  lines.push(`${b('Our reference')} ${report.id}`);

  if (report.photos?.length) {
    lines.push(
      `${b('Photos')} ${report.photos.length} attached in the resident's app record`,
    );
  }

  lines.push(
    '',
    `Logged via the ${WARD.suburb} Residents' Association app. Please reply with your reference number so we can track it.`,
  );

  return lines.join('\n');
}

/**
 * A `https://wa.me/` link that opens WhatsApp with the ticket already typed.
 *
 * `wa.me` with no number opens the contact picker, which is what we want for a
 * resident sharing to whichever group or agency they choose. Pass `phone` (any
 * format — it is reduced to digits) to aim it at one recipient, e.g. the City
 * Power WhatsApp line.
 */
export function whatsappShareUrl(text: string, phone?: string): string {
  const base = (() => {
    const digits = phone?.replace(/\D/g, '');
    if (!digits) return 'https://wa.me/';

    // wa.me only accepts full international format, with no leading + or 0.
    // Every number in this app is stored the way a South African writes it —
    // `011 490 7484` — and stripping non-digits alone yields `0114907484`,
    // which wa.me reads as an invalid country code and rejects outright. The
    // button looked fine and opened an error page.
    //
    // A leading 0 is the national trunk prefix: drop it and prepend 27.
    // A number already starting 27 is left alone, as is anything else, which
    // is assumed to carry its own country code.
    const msisdn = digits.startsWith('0')
      ? `27${digits.slice(1)}`
      : digits;
    return `https://wa.me/${msisdn}`;
  })();

  return `${base}?text=${encodeURIComponent(text)}`;
}
