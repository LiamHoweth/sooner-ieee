import type { Metadata } from 'next';

import { chapter } from '@/lib/chapter-content';
import { sitePath } from '@/lib/site-path';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'The terms for using the IEEE Sooners website and its contact and partnership forms.',
};

const UPDATED = 'December 6, 2026';

export default function TermsPage() {
  const email = <a href={`mailto:${chapter.email}`}>{chapter.email}</a>;

  return (
    <main id="main-content">
      <article className="post-article">
        <header className="post-masthead">
          <div className="site-container post-masthead-inner">
            <h1>Terms of use</h1>
            <p className="post-summary">The ground rules for using this website.</p>
            <p className="post-byline">Last updated {UPDATED}</p>
          </div>
        </header>

        <div className="site-container post-body">
          <div className="rich-text">
            <p>
              This website is run by the student officers of IEEE Sooners, the IEEE Student Branch at the University
              of Oklahoma. By using it you agree to these terms. Our{' '}
              <a href={sitePath('/privacy')}>Privacy &amp; site policies</a> explain how we handle what you send us.
            </p>
          </div>

          <h2 className="pb-heading" id="content">
            Our content
          </h2>
          <div className="rich-text">
            <p>
              Text, photos and logos on this site belong to the chapter, its members or the people credited, and the
              IEEE and University of Oklahoma marks belong to their owners. You’re welcome to link to any page and to
              share posts with credit. Please don’t reuse photos or logos for anything else without asking us first.
            </p>
            <p>
              We work to keep event times, programs and other details accurate, but plans change. Check the chapter
              calendar or ask an officer before relying on a detail. The site is provided as is, without warranties
              of any kind.
            </p>
          </div>

          <h2 className="pb-heading" id="forms">
            Using the forms
          </h2>
          <div className="rich-text">
            <p>
              Use the contact and partnership forms for real questions and offers. Don’t send spam, anything unlawful or
              harassing, or other people’s personal information. We may ignore or delete messages that break these
              rules, and the forms limit how often they can be used.
            </p>
            <p>
              Sending a partnership inquiry doesn’t create an agreement. Partnership terms are agreed by email with
              the officers, and gifts are made through the OU Foundation.
            </p>
          </div>

          <h2 className="pb-heading" id="officers">
            Officer accounts
          </h2>
          <div className="rich-text">
            <p>
              The officer sign-in is only for current chapter officers with an invitation. Don’t try to get into it
              otherwise, or to interfere with the site or its server.
            </p>
          </div>

          <h2 className="pb-heading" id="links">
            Other websites
          </h2>
          <div className="rich-text">
            <p>
              Links to Discord, Instagram, LinkedIn, Google Calendar, IEEE, the University of Oklahoma and other
              sites are provided for convenience. Those sites have their own terms, and we aren’t responsible for
              them.
            </p>
          </div>

          <h2 className="pb-heading" id="changes">
            Changes and questions
          </h2>
          <div className="rich-text">
            <p>
              We may update these terms; the date at the top shows the latest version. Questions, or something here
              you think is wrong or uses your work without permission? Email {email} or use the{' '}
              <a href={sitePath('/contact#message')}>contact form</a>.
            </p>
          </div>
        </div>
      </article>
    </main>
  );
}
