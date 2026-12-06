/**
 * Service-management metrics for the ward.
 *
 * Computed offline from the association's outage logbook (2022-2026) and six
 * months of the Ward 134 councillor group. Aggregates only — no names, no
 * addresses, no numbers — which is why this can live in a public repository
 * when the underlying records cannot.
 *
 * ── The finding worth taking to a meeting ───────────────────────────────────
 * MTTR falls every year: 25.9h, 12.4h, 11.9h, 10.7h, 9.5h. They fix it faster
 * than they used to. MTBF falls too: 947h, 131h, 718h, 537h, 361h. It breaks
 * more often than it used to. Repair performance is improving and asset
 * reliability is degrading, and only one of those is the councillor's to fix.
 *
 * ── On the councillor response figures ──────────────────────────────────────
 * \Response\ means the next message from Moses or Devon in the group after a
 * resident posted, within 48 hours. It measures ANSWERING, not fixing, and it
 * cannot tell a substantive reply from an acknowledgement. Treat it as
 * responsiveness, which is genuinely what it is, and not as service delivery.
 */

export interface YearMetrics {
  year: number; outages: number; hours: number;
  availability: number; mttr: number; mtbf: number; waterDays: number;
}

export const SERVICE_METRICS = {
  "years": [
    {
      "year": 2022,
      "outages": 9,
      "hours": 233,
      "availability": 97.34,
      "mttr": 25.9,
      "mtbf": 947,
      "waterDays": 0
    },
    {
      "year": 2023,
      "outages": 61,
      "hours": 757,
      "availability": 91.35,
      "mttr": 12.4,
      "mtbf": 131,
      "waterDays": 57
    },
    {
      "year": 2024,
      "outages": 12,
      "hours": 143,
      "availability": 98.37,
      "mttr": 11.9,
      "mtbf": 718,
      "waterDays": 30
    },
    {
      "year": 2025,
      "outages": 16,
      "hours": 170,
      "availability": 98.05,
      "mttr": 10.7,
      "mtbf": 537,
      "waterDays": 16
    },
    {
      "year": 2026,
      "outages": 22,
      "hours": 209,
      "availability": 97.44,
      "mttr": 9.5,
      "mtbf": 361,
      "waterDays": 43
    }
  ],
  "sla": {
    "p50": 7.0,
    "p90": 38.0,
    "p95": 44.0,
    "max": 81.5,
    "n": 117,
    "over4": 79,
    "over8": 53,
    "over24": 20,
    "over48": 3
  },
  "councillor": {
    "replies": 2214,
    "medianHours": 1.4,
    "meanHours": 4.6,
    "within1h": 42,
    "within4h": 72,
    "within24h": 98
  },
  "escalations": {
    "total": 121,
    "withRef": 94
  },
  "pareto": [
    {
      "street": "Puttick",
      "incidents": 31,
      "cumulative": 15.6
    },
    {
      "street": "Honeydew",
      "incidents": 19,
      "cumulative": 25.1
    },
    {
      "street": "Douglas",
      "incidents": 17,
      "cumulative": 33.7
    },
    {
      "street": "Taurus",
      "incidents": 14,
      "cumulative": 40.7
    },
    {
      "street": "Drysdale",
      "incidents": 13,
      "cumulative": 47.2
    },
    {
      "street": "Apollo",
      "incidents": 10,
      "cumulative": 52.3
    },
    {
      "street": "Orion",
      "incidents": 9,
      "cumulative": 56.8
    },
    {
      "street": "Diamond",
      "incidents": 9,
      "cumulative": 61.3
    },
    {
      "street": "Spica",
      "incidents": 6,
      "cumulative": 64.3
    },
    {
      "street": "Calcium",
      "incidents": 5,
      "cumulative": 66.8
    }
  ]
} as const;
