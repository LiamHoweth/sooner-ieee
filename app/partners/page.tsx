import type { Metadata } from 'next';
import { ArrowRight, ArrowUpRight, Mail } from 'lucide-react';

import { PageHero } from '@/components/page-hero';
import { PartnerGrid } from '@/components/partner-grid';
import { PartnershipForm } from '@/components/partnership-form';
import { achievements, chapter, partners } from '@/lib/chapter-content';
import { partnershipFacts, partnershipPacket, partnershipWays } from '@/lib/partnership-packet';
import { chapterPhotos } from '@/lib/photos';
import { sitePath } from '@/lib/site-path';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Partners',
  description:
    'Partner with IEEE Sooners at the University of Oklahoma: host an event, meet engineering students, recruit for internships and full-time roles, or support the chapter.',
};

/** Every link to the packet PDF opens in a new tab and says what it opens. */
const packetLink = {
  href: partnershipPacket.href,
  target: '_blank',
  rel: 'noreferrer',
  type: 'application/pdf',
} as const;

// Figures from the 2026-27 partnership packet (lib/partnership-packet.ts). The number comes
// first on screen; the label stays first for screen readers (globals.css → partners).
const facts = [
  {
    label: 'Active members',
    value: String(partnershipFacts.activeMembers),
    note: `${partnershipFacts.ieeeStudentMembers} also hold IEEE student membership.`,
  },
  {
    // partnershipFacts.eventsPerWeek is 1: "On average, we host one event per week."
    label: 'Events',
    value: 'Weekly',
    note: 'On average, we host one event per week.',
  },
  {
    label: 'Company events',
    value: String(Math.round(partnershipFacts.averageAttendance.company)),
    note: 'Students at an average company event in 2026.',
  },
  {
    label: 'Region 5 awards',
    value: String(partnershipFacts.region5Awards2026),
    note: 'A record, earned at the 2026 IEEE Region 5 Conference.',
  },
];

export default function PartnersPage() {
  return (
    <main id="main-content">
      <PageHero
        title="Partners"
        lead="Partner with the students already leaning in."
        summary="Host an event, recruit for internships and full-time roles, or back our competition teams. There are five ways to work with OU engineering students, and funding is only one of them."
        photo={chapterPhotos.soundWorkshopRoom}
      >
        <a className="button button-light" href="#apply">
          Start a partnership
          <ArrowRight aria-hidden="true" />
        </a>
        <a className="button button-outline-light" {...packetLink}>
          <span>
            Read the partnership packet <span className="button-meta">({partnershipPacket.format})</span>
          </span>
          <ArrowUpRight aria-hidden="true" />
        </a>
      </PageHero>

      {partners.length > 0 && (
        <section className="content-section partners-current" id="current" aria-labelledby="current-title">
          <div className="site-container">
            <div className="section-head" data-reveal>
              <h2 className="display-title" id="current-title">
                Current partners
              </h2>
              <p>Thank you to the companies working with IEEE Sooners students this year.</p>
            </div>
            <PartnerGrid partners={partners} />
          </div>
        </section>
      )}

      <section className="content-section" id="why" aria-labelledby="why-title">
        <div className="site-container why-grid">
          <div data-reveal>
            <h2 className="display-title" id="why-title">
              Why OU IEEE
            </h2>
            <p className="lead-copy">The best partnership starts with something useful for students.</p>
            <p>
              IEEE Sooners is the IEEE student branch at the University of Oklahoma, based in the Gallogly College of
              Engineering in Norman. We work with companies, recruiters, engineers, researchers and technical
              organizations all year, and in 2026 IEEE Region 5 named us its {achievements[0].title}.
            </p>
          </div>
          <dl className="proof-list" data-reveal>
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd className="proof-value">{fact.value}</dd>
                <dd className="proof-note">{fact.note}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="tile-section partner-paths" id="paths" aria-labelledby="paths-title">
        <div className="site-container">
          <div className="partner-paths-head" data-reveal>
            <h2 className="tile-section-title" id="paths-title">
              Ways to partner
            </h2>
            <p>Pick one or combine a few. Funding is one way to partner, not the only one.</p>
          </div>
          <div className="tile-grid" data-reveal>
            {partnershipWays.map((way) => (
              <article className="tile tile-padded" key={way.value}>
                <h3 className="tile-word">{way.word}</h3>
                <p className="tile-lead">{way.title}</p>
                <p className="tile-body">{way.description}</p>
              </article>
            ))}
            <figure className="tile tile-photo">
              <img
                src={chapterPhotos.boardGameNight.image.src}
                width={chapterPhotos.boardGameNight.image.width}
                height={chapterPhotos.boardGameNight.image.height}
                alt={chapterPhotos.boardGameNight.alt}
                style={{ objectPosition: chapterPhotos.boardGameNight.position }}
                loading="lazy"
              />
            </figure>
          </div>
        </div>
      </section>

      {/* On phones the steps drop below the form (globals.css → partnership form). */}
      <section className="content-section apply-section apply-section-partner" id="apply" aria-labelledby="apply-title">
        <div className="site-container apply-layout">
          <div className="apply-intro" data-reveal>
            <h2 className="display-title" id="apply-title">
              Start a partnership
            </h2>
            <p className="lead-copy">Tell us what you have in mind. It takes about two minutes.</p>
            {/* Follows the chapter's 2026-27 partnership packet: five ways to partner, no levels. */}
            <ol className="apply-steps">
              <li>
                <strong>Share your idea</strong>
                Choose one or more ways to partner, or describe something else. A rough idea is plenty.
              </li>
              <li>
                <strong>The officers reply</strong>
                Your inquiry goes straight to the student officers, who email you, usually within a week.
              </li>
              <li>
                <strong>Plan it together</strong>
                Together we settle the details: dates, format and the students you most want to reach.
              </li>
            </ol>
            <p>
              Financial contributions go through the OU Foundation, a 501(c)(3) nonprofit, which sends the receipt.
              They may be tax-deductible as the law allows, less the value of any benefits you receive; ask your tax
              adviser.{' '}
              <a href={chapter.donationGuide} target="_blank" rel="noreferrer">
                OU giving instructions
              </a>
              .
            </p>
            <p>
              Prefer to talk first? Email <a href={`mailto:${chapter.email}`}>{chapter.email}</a> or read the{' '}
              <a {...packetLink}>partnership packet</a> ({partnershipPacket.format}).
            </p>
          </div>
          <div className="apply-form-slot" data-reveal>
            <PartnershipForm />
          </div>
        </div>
      </section>

      <section className="cta-band" aria-labelledby="contact-title">
        <div className="site-container cta-band-inner cta-band-split" data-reveal>
          <div>
            <h2 className="display-title" id="contact-title">
              Start the conversation
            </h2>
            <p>
              Read the 2026–27 partnership packet, then email the student officers about an event, a recruiting visit
              or a contribution.
            </p>
          </div>
          <div className="cta-band-actions cta-band-stack">
            <a className="button button-light" {...packetLink}>
              <span>
                Read the partnership packet <span className="button-meta">({partnershipPacket.format})</span>
              </span>
              <ArrowUpRight aria-hidden="true" />
            </a>
            <a className="button button-outline-light" href={`mailto:${chapter.email}`}>
              <Mail aria-hidden="true" />
              {chapter.email}
            </a>
            <a className="text-link text-link-light" href={sitePath('/contact?topic=Partnership')}>
              Message the officers
              <ArrowRight aria-hidden="true" />
            </a>
            <a className="text-link text-link-light" href={chapter.donationGuide} target="_blank" rel="noreferrer">
              OU giving instructions
              <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
