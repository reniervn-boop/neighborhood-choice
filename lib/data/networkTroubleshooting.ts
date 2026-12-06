/**
 * "My internet is down" — the steps, in the order that actually finds the fault.
 *
 * Written for the City screen's network card, where somebody has just seen
 * that their provider reports everything operational and now wants to know
 * what to do about the fact that it clearly is not.
 *
 * ── Why the order is what it is ─────────────────────────────────────────────
 * Each step is cheap and rules something out, cheapest first. Checking the
 * provider's status comes first because it is free and ends the exercise when
 * it hits. Rebooting the fibre box comes before rebooting the router because
 * a router reboot cannot fix a dead fibre line, and people reboot the router
 * reflexively and conclude nothing. The indicator-light check is last of the
 * diagnostic steps because it is the one that actually tells you whether to
 * open a line fault or start looking at WiFi — and that is the fork everything
 * else exists to reach.
 *
 * ── What this is not ────────────────────────────────────────────────────────
 * This is not a copy of any ISP's support page. The per-network indicator
 * light meanings are the providers' own published facts and are reproduced
 * because getting them wrong sends somebody down the wrong path; everything
 * else is written for this audience, which is a neighbour on a phone, possibly
 * in the dark, who wants their internet back.
 */

export interface TroubleshootStep {
  id: string;
  title: string;
  /** One or two sentences. Longer than that and nobody reads it. */
  body: string;
  /** Optional concrete detail — the bit people actually need. */
  detail?: string;
}

export const TROUBLESHOOT_STEPS: TroubleshootStep[] = [
  {
    id: 'status',
    title: 'Check whether it is actually your line',
    body:
      'The card above reads your provider’s own status page. If it shows an outage, nothing you do at home will help — wait it out, and tell the neighbours so nobody else spends an hour on it.',
    detail:
      'Fibre networks publish their own status separately from your ISP. Octotel, Frogfoot, Vumatel and Openserve each have their own status pages, and a fault on theirs will not always show on your ISP’s.',
  },
  {
    id: 'cables',
    title: 'Push every cable in until it clicks',
    body:
      'Check the cable from the fibre box to the router, and the fibre cable itself. The router’s WAN port is the one that must go to the fibre box.',
    detail:
      'A fibre patch cable is glass. If it is kinked, bent tight around a corner or pinched behind furniture, it will fail intermittently and look exactly like a network fault.',
  },
  {
    id: 'power',
    title: 'Check both boxes have stable power',
    body:
      'The fibre box and the router both need power. Confirm the power lights are on and steady on both.',
    detail:
      'An ageing UPS or inverter battery is a common cause of problems that come and go, especially after load-shedding. If yours is a few years old, try the devices on wall power for a day.',
  },
  {
    id: 'reboot-ont',
    title: 'Reboot the fibre box first, not the router',
    body:
      'Switch the fibre box (the ONT or CPE — the one the fibre cable goes into) off at the plug, wait, then switch it back on and let it settle.',
    detail:
      'Give it a full five minutes off if you are on Vumatel. Then wait about five minutes for it to finish booting before you judge the lights. Rebooting the router first is the usual mistake: a router reboot cannot fix a dead fibre line, so it tells you nothing.',
  },
  {
    id: 'reboot-router',
    title: 'Now reboot the WiFi router',
    body:
      'Once the fibre box is up and its lights are steady, restart the router and wait for its lights to settle too.',
  },
  {
    id: 'lights',
    title: 'Read the fibre box lights — this is the one that decides',
    body:
      'The lights on the fibre box tell you whether the line itself is down. What to look for depends on which fibre network you are on, not on who you pay.',
    detail:
      'Octotel — a red PON light means a fibre fault.\nFrogfoot — the Broadband light off means a fibre fault.\nVumatel — a green F or orange FX light that is off means a fibre fault.\nOpenserve — a green PON light that is off, or showing red, means a fibre fault.',
  },
];

export interface TroubleshootOutcome {
  id: string;
  title: string;
  body: string;
  /** What to have ready before opening a ticket. Saves a round trip. */
  checklist?: string[];
}

export const TROUBLESHOOT_OUTCOMES: TroubleshootOutcome[] = [
  {
    id: 'line-fault',
    title: 'The lights show a fibre fault',
    body:
      'That is a line fault and it is your ISP’s job to log it with the fibre network. Open a ticket rather than phoning, so there is a written record with a reference you can chase.',
    checklist: [
      'Say you have already rebooted both boxes and checked the cabling',
      'Your name, the street address, and a cellphone number',
      'Which fibre network you are on (Octotel, Frogfoot, Vumatel, Openserve)',
      'What the fibre box lights are doing right now',
    ],
  },
  {
    id: 'slow-cabled',
    title: 'It works, but everything is slow',
    body:
      'Test it properly before reporting it, because a fibre network will reject a speed test run over WiFi. Plug a laptop straight into the fibre box with a network cable and test at speedtest.co.za.',
    checklist: [
      'Use a cable, not WiFi — this is the whole point of the test',
      'Check the laptop has a gigabit port, or you will never see above 100 Mbps',
      'Send a screenshot of the result when you open the ticket',
    ],
  },
  {
    id: 'slow-wifi',
    title: 'Cabled is fine, but WiFi is slow',
    body:
      'Then the line is healthy and the problem is inside the house — distance, walls, or too many devices on one band. That is a WiFi problem, not a fault your ISP can fix remotely, and sending a technician to test WiFi is usually not covered by the monthly fee.',
  },
];
