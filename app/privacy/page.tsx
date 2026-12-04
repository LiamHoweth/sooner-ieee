import type { Metadata } from 'next';

import { chapter } from '@/lib/chapter-content';
import { sitePath } from '@/lib/site-path';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Privacy & site policies',
  description:
    'What IEEE Sooners collects through this website, who can see it, how long it is kept, and how to ask for a correction, removal or accessible format.',
};

// Keep every statement here true to the code: server/src/db.ts (purgeOldInbox), server/src/app.ts
// (alerts, exports), server/src/auth.ts (throttles), lib/api.ts (browser storage), lib/posts.ts (embeds).
// Update this page in the same change as any of those.
const UPDATED = 'December 3, 2026';

export default function PrivacyPage() {
  const email = (
    <a href={`mailto:${chapter.email}`}>{chapter.email}</a>
  );

  return (
    <main id="main-content">
      <article className="post-article">
        <header className="post-masthead">
          <div className="site-container post-masthead-inner">
            <h1>Privacy &amp; site policies</h1>
            <p className="post-summary">
              What this site collects, who sees it, how long it stays, and how to reach us about it.
            </p>
            <p className="post-byline">Last updated {UPDATED}</p>
          </div>
        </header>

        <div className="site-container post-body">
          <div className="rich-text">
            <p>
              IEEE Sooners is the IEEE Student Branch at the University of Oklahoma. Student officers run the branch
              and this website. It is not an official website of the University of Oklahoma. Content here is written
              by student officers and does not necessarily reflect the views of the University of Oklahoma or IEEE.
            </p>
          </div>

          <h2 className="pb-heading" id="privacy">
            Privacy
          </h2>
          <div className="rich-text">
            <p>
              <strong>Browsing.</strong> The site has no analytics, advertising or tracking scripts, and it sets no
              cookies. Fonts and photos are served from this site. Our hosting providers (Cloudflare for the website,
              Railway for the forms and news) keep standard request logs, such as IP addresses, under their own
              policies.
            </p>
            <p>
              <strong>Embedded content.</strong> The Events page shows a Google Calendar, and some news posts include
              YouTube or Vimeo videos. When those load, your browser connects to Google or Vimeo, which apply their own
              privacy policies. We use YouTube’s privacy-enhanced mode and ask Vimeo not to track viewers.
            </p>
            <p>
              <strong>Contact form.</strong> We collect your name, email, optional organization, topic and message,
              and use them only to reply. The message is stored on our server and a copy is emailed to the chapter
              inbox ({chapter.email}) so an officer can answer.
            </p>
            <p>
              <strong>Sponsor application.</strong> We collect your organization, name, work email, optional phone and
              website, and what you have in mind. Officers use it to reply and to arrange the sponsorship, including
              with the chapter treasurer and the OU Foundation if you give. A copy is emailed to the chapter inbox.
            </p>
            <p>
              <strong>Who sees it.</strong> Only the student officers with an officer account, and the providers that
              run the site for us: Railway (server and database), Cloudflare (website), Google (the chapter’s email
              relay) and the University of Oklahoma’s email system. We never sell your details or use them for
              marketing.
            </p>
            <p>
              <strong>How long we keep it.</strong> Contact messages are deleted two years after officers archive
              them, and declined sponsor applications two years after they are declined. Other applications are kept
              as a record of the sponsorship conversation. Copies can remain in the chapter inbox and in backups until
              those are cleared. IP addresses are used only to block spam and are deleted after 24 hours.
            </p>
            <p>
              <strong>Officer sign-in.</strong> Officer accounts store a username, email, display name and a hashed
              password. Signing in keeps a token in your browser’s storage until you sign out or the session ends.
            </p>
            <p>
              <strong>Your choices.</strong> To see, correct or delete what you sent us, email {email} from the same
              address. As an IEEE unit, the branch also follows the{' '}
              <a href="https://privacy.ieee.org/policies" target="_blank" rel="noreferrer">
                IEEE Privacy Policy
              </a>
              .
            </p>
          </div>

          <h2 className="pb-heading" id="photos">
            Photos and removal requests
          </h2>
          <div className="rich-text">
            <p>
              Event photos come from the chapter’s own collection. If you appear in a photo or are
              named on the site and want it taken down, or you think something here is wrong or uses your work without
              permission, email {email} or use the <a href={sitePath('/contact#message')}>contact form</a>. We review
              every request and take the item down when it should not be here. Copies already saved by other sites or browsers are outside
              our control.
            </p>
          </div>

          <h2 className="pb-heading" id="accessibility">
            Accessibility
          </h2>
          <div className="rich-text">
            <p>
              We want everyone to be able to use this site. We aim for the Web Content Accessibility Guidelines (WCAG)
              2.1 at level AA, and we test pages with a keyboard and a screen reader. Animations stop when your device
              asks for reduced motion.
            </p>
            <p>
              If something is hard to use, or you need information in another format, email {email} or use the{' '}
              <a href={sitePath('/contact#message')}>contact form</a> and tell us the page and the problem. We will
              reply and fix it or get you the information another way.
            </p>
            <p>
              Need an accommodation to attend a chapter event? Email {email} ahead of the event and we will work with
              you.
            </p>
          </div>

          <h2 className="pb-heading" id="trademarks">
            Trademarks and links
          </h2>
          <div className="rich-text">
            <p>
              IEEE and the IEEE name are registered trademarks of IEEE. “Sooners” and other University of Oklahoma
              names and marks belong to the University of Oklahoma; the chapter logo uses “Sooners” with the
              University’s permission. Other names belong to their owners and appear here
              only to identify them.
            </p>
            <p>
              Links to other websites are provided for convenience. We don’t control those sites and aren’t
              responsible for their content.
            </p>
          </div>
        </div>
      </article>
    </main>
  );
}
