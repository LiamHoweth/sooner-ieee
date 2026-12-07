import type { StaticImageData } from 'next/image';

import chevronLogo from '@/assets/partners/chevron.svg';
import nvidiaLogo from '@/assets/partners/nvidia.svg';
import texasInstrumentsLogo from '@/assets/partners/texas-instruments.svg';
import amenFtirich from '@/assets/photos/officers/amen-ftirich.webp';
import draydenVo from '@/assets/photos/officers/drayden-vo.webp';
import hebaAssi from '@/assets/photos/officers/heba-assi.webp';
import loganTanner from '@/assets/photos/officers/logan-tanner.webp';
import nathanSchultz from '@/assets/photos/officers/nathan-schultz.webp';
import swargaRibhu from '@/assets/photos/officers/swarga-ribhu.webp';
import thawngMung from '@/assets/photos/officers/thawng-mung.webp';

export type SocialLink = {
  label: string;
  href: string;
  description: string;
};

export type Officer = {
  name: string;
  role: string;
  major?: string;
  email?: string;
  /** A 4:5 portrait (`.src` of an imported WebP); without one the tile shows initials. */
  image?: string;
};

export type Program = {
  title: string;
  category: 'build' | 'connect';
  description: string;
  evidence: string;
};

export type Achievement = {
  title: string;
  detail: string;
  year: number;
  source: string;
};

export type Partner = {
  name: string;
  /** The company's official website. */
  href: string;
  /** Logo URL: the `.src` of an SVG in assets/partners/, imported so the URL is hashed. */
  logo: string;
  /** The SVG's own width and height; their ratio sets the logo's optical size. */
  width: number;
  height: number;
  /** Fine tuning by eye on top of the optical size (1 = as computed; see lib/partner-strip.ts). */
  scale?: number;
};

/** URL and size of an imported SVG. Vinext gives SVG imports `{ src, width, height }`, but
 *  Next's own types call them `any`, so this pins the shape. */
const svgLogo = ({ src, width, height }: StaticImageData) => ({ logo: src, width, height });

export const chapter = {
  name: 'IEEE Sooners',
  formalName: 'IEEE Student Branch at the University of Oklahoma',
  email: 'ieee@ou.edu',
  calendarName: 'OU IEEE Events',
  calendarUrl:
    'https://calendar.google.com/calendar/embed?src=ieee.sooner%40gmail.com&ctz=America%2FChicago',
  calendarIcsUrl:
    'https://calendar.google.com/calendar/ical/ieee.sooner%40gmail.com/public/basic.ics',
  donationGuide:
    'https://docs.google.com/document/d/1BPlVcdX2GiiRd4bgk3Iro6EjOaWSVlJKm4sVdEZcFaQ/edit?tab=t.0',
} as const;

export const socialLinks: SocialLink[] = [
  {
    label: 'Discord',
    href: 'https://discord.gg/uYNjF9tX7D',
    description: 'The chapter’s main day-to-day communication channel.',
  },
  {
    label: 'Instagram',
    href: 'https://instagram.com/ieee_sooners',
    description: 'Event announcements and snapshots from chapter life.',
  },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/company/ieee-sooners',
    description: 'Chapter news, achievements, and professional connections.',
  },
  {
    label: 'OU Engage',
    href: 'https://oklahoma.campusgroups.com/IEEE/club_signup',
    description: 'Join the registered OU student organization.',
  },
  {
    label: 'IEEE Membership',
    href: 'https://www.ieee.org/membership/join',
    description: 'Explore global IEEE membership; it is not required for OU events.',
  },
];

export const programs: Program[] = [
  {
    title: 'Robotics & build teams',
    category: 'build',
    description:
      'Work with other students on hands-on engineering challenges, from early prototypes to competition-ready systems.',
    evidence: 'Current chapter robotics program',
  },
  {
    title: 'Regional competitions',
    category: 'build',
    description:
      'Represent OU in circuit design, cybersecurity, presentations, and other IEEE Region 5 challenges.',
    evidence: '2026 IEEE Region 5 results',
  },
  {
    title: 'Technical workshops',
    category: 'build',
    description:
      'Practice with engineering tools and topics outside the classroom through student-led and partner-led sessions.',
    evidence: 'OU IEEE event calendar',
  },
  {
    title: 'Industry connections',
    category: 'connect',
    description:
      'Meet engineers, alumni, recruiters, and technical leaders in focused conversations—not just at career fairs.',
    evidence: 'Chapter speaker and company events',
  },
  {
    title: 'Research connections',
    category: 'connect',
    description:
      'Learn what OU faculty are building and find practical ways to begin contributing as an undergraduate.',
    evidence: 'ECE Research Connect programming',
  },
  {
    title: 'Professional growth',
    category: 'connect',
    description:
      'Strengthen resumes, presentation skills, and peer networks alongside students who are doing the same work.',
    evidence: 'Chapter career programming',
  },
];

const achievementSource =
  'https://www.linkedin.com/posts/logan-larsh-0a895818a_2026-ieee-r5-conference-recap-for-the-university-activity-7444597644733296640-tWdf';

export const achievements: Achievement[] = [
  {
    title: 'Outstanding Large Student Branch',
    detail: 'IEEE Region 5 recognition for a branch with more than 50 members.',
    year: 2026,
    source: achievementSource,
  },
  {
    title: 'Second place · Circuit Design',
    detail: 'Regional competition placement earned by OU student competitors.',
    year: 2026,
    source: achievementSource,
  },
  {
    title: 'Third place · Cyber Challenge',
    detail: 'Regional competition placement earned by OU student competitors.',
    year: 2026,
    source: achievementSource,
  },
  {
    title: 'Third place · Presentation',
    detail: 'Regional competition placement earned by an OU student competitor.',
    year: 2026,
    source: achievementSource,
  },
];

// Add the verified 2026–27 roster here when the chapter supplies it.
// The UI intentionally omits empty collections instead of shipping placeholders.
// 2026-27 officers, from the chapter's officer slides (Nov 2026). Portraits are 4:5 crops
// of the Drive "Officer photoshoot" headshots (Sept 2026), matched to names by Liam; the
// crops are listed in docs/CONTINUE-HERE.md.
export const officers: Officer[] = [
  { name: 'Logan Tanner', role: 'President', major: 'Computer Engineering', image: loganTanner.src },
  { name: 'Nathan Schultz', role: 'Vice President', major: 'Electrical Engineering', image: nathanSchultz.src },
  { name: 'Heba Assi', role: 'Secretary', major: 'Computer Engineering', image: hebaAssi.src },
  { name: 'Drayden Vo', role: 'Treasurer', major: 'Electrical Engineering', image: draydenVo.src },
  { name: 'Amen Ftirich', role: 'Events Coordinator', major: 'Electrical Engineering', image: amenFtirich.src },
  { name: 'Thawng Mung', role: 'Recruitment Coordinator', major: 'Mechanical Engineering', image: thawngMung.src },
  {
    name: 'Swarga Ribhu',
    role: 'External Activities Coordinator',
    major: 'Electrical Engineering',
    image: swargaRibhu.src,
  },
];

// Current partners (2026-27), named in the chapter president's email of Dec 2026, in that order.
// Logos are the official SVGs from Wikimedia Commons (assets/partners/). Show them in full colour
// on white or fog only: never recolour, tint, crop or redraw them, and never put them on crimson.
// TI's thin wordmark reads light and NVIDIA's bold one heavy, hence the scales.
export const partners: Partner[] = [
  {
    name: 'Texas Instruments',
    href: 'https://www.ti.com',
    ...svgLogo(texasInstrumentsLogo),
    scale: 1.1,
  },
  {
    name: 'NVIDIA',
    href: 'https://www.nvidia.com',
    ...svgLogo(nvidiaLogo),
    scale: 0.85,
  },
  {
    name: 'Chevron',
    href: 'https://www.chevron.com',
    ...svgLogo(chevronLogo),
  },
];
