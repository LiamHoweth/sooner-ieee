/**
 * Facts and choices from the chapter's 2026-27 partnership packet, which replaces the
 * 2025-26 sponsorship packet (no more Crimson/Gold/Diamond levels). The PDF is served at
 * `partnershipPacket.href` from `public/`.
 *
 * The Partners page shows `partnershipWays` as tiles and the partnership form offers them
 * as choices. Each `value` is what the form sends: keep them in step with INTERESTS in
 * server/src/sponsors.ts and the labels in components/admin/inbox-panel.tsx.
 */

export const partnershipPacket = {
  href: '/ieee-sooners-partnership-packet-2026-27.pdf',
  title: 'IEEE Sooners Partnership Packet 2026–27',
  /** Shown beside links so phone visitors know what they are opening. */
  format: 'PDF, 7 MB',
} as const;

export type PartnershipWayValue = 'host-event' | 'collab-event' | 'career-fair' | 'recruiting' | 'financial';

export type PartnershipWay = {
  value: PartnershipWayValue;
  /** One display word for the tile heading. */
  word: string;
  /** The packet's name for this way to partner. */
  title: string;
  /** The packet's description, lightly edited for the web. */
  description: string;
};

/** "Ways to partner", in the packet's order. Financial support is one way among five. */
export const partnershipWays: PartnershipWay[] = [
  {
    value: 'host-event',
    word: 'Host',
    title: 'Host an event',
    description:
      'Connect directly with our members through a guest speaker event, a technical workshop or another professional development session tailored to your company.',
  },
  {
    value: 'collab-event',
    word: 'Collaborate',
    title: 'Collaborative events',
    description:
      'Host a joint event with other student organizations, chosen around your company’s interests and target majors. A past collaboration with five other organizations drew 104 attendees.',
  },
  {
    value: 'career-fair',
    word: 'Meet',
    title: 'Engineering career fairs',
    description: 'Connect with engineering students across campus at OU’s Fall or Spring Engineering Career Fair.',
  },
  {
    value: 'recruiting',
    word: 'Recruit',
    title: 'Recruitment opportunities',
    description:
      'Share internship and full-time openings with our members, or request resumes from students interested in working with your company.',
  },
  {
    value: 'financial',
    word: 'Support',
    title: 'Financial sponsorship',
    description:
      'Support our events, competition teams and conference attendance with a financial contribution that expands what students can take on.',
  },
];

/** "Our impact" and "Student involvement" in the packet (2026 figures). */
export const partnershipFacts = {
  /** Active members on OU Engage. */
  activeMembers: 132,
  /** Members who also hold an IEEE student membership. */
  ieeeStudentMembers: 93,
  /** "On average, we host one event per week." */
  eventsPerWeek: 1,
  /** Average attendees per event, by kind (2026). */
  averageAttendance: { generalBody: 41.4, company: 33.8, social: 18, workshop: 17.7 },
  /** "At the 2026 conference, IEEE Sooners earned a record seven awards." */
  region5Awards2026: 7,
  followers: { instagram: 356, discord: 247, linkedin: 117 },
} as const;
