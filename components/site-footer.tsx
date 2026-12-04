import { ArrowRight, ArrowUpRight } from 'lucide-react';

import { ChapterLogo } from '@/components/chapter-logo';
import { chapter, socialLinks } from '@/lib/chapter-content';
import { photoList } from '@/lib/photos';
import { sitePath } from '@/lib/site-path';

const footerNav = [
  { href: '/news', label: 'News' },
  { href: '/events', label: 'Events' },
  { href: '/projects', label: 'Projects' },
  { href: '/about', label: 'About' },
  { href: '/sponsors', label: 'Sponsors' },
  { href: '/contact', label: 'Contact' },
];

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-container footer-grid">
        <div className="footer-identity">
          <ChapterLogo className="footer-mark" variant="secondary" spin />
          <p className="footer-wordmark">IEEE Sooners</p>
          <p>The IEEE Student Branch at the University of Oklahoma. Est. 2024.</p>
        </div>

        <div className="footer-column">
          <h2>Explore</h2>
          <nav aria-label="Footer navigation">
            {footerNav.map((item) => (
              <a key={item.href} href={sitePath(item.href)}>
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="footer-column">
          <h2>Keep up</h2>
          <nav aria-label="Social links">
            {socialLinks.slice(0, 5).map((item) => (
              <a key={item.label} href={item.href} target="_blank" rel="noreferrer">
                {item.label}
                <ArrowUpRight aria-hidden="true" />
              </a>
            ))}
          </nav>
        </div>

        <div className="footer-column">
          <h2>Contact</h2>
          <a className="footer-email" href={`mailto:${chapter.email}`}>
            {chapter.email}
          </a>
          <a className="footer-email footer-message" href={sitePath('/contact#message')}>
            Send a message
            <ArrowRight aria-hidden="true" />
          </a>
          <p>
            Gallogly College of Engineering
            <br />
            Norman, Oklahoma
          </p>
        </div>
      </div>

      <div className="site-container footer-credits">
        <p>
          Event photos from the chapter’s collection. Storm photograph:{' '}
          {photoList.map((photo, index) => (
            <span key={photo.credit.page}>
              <a href={photo.credit.page} target="_blank" rel="noreferrer">
                {photo.credit.title}
              </a>{' '}
              by {photo.credit.creator},{' '}
              <a href={photo.credit.licenseUrl} target="_blank" rel="noreferrer">
                {photo.credit.license}
              </a>
              {index < photoList.length - 1 ? '; ' : '. '}
            </span>
          ))}
          Via Wikimedia Commons. IEEE is a registered trademark of IEEE. “Sooners” is a trademark of the University
          of Oklahoma, used in the chapter logo with permission.
        </p>
        <p>
          Run by student officers. This is not an official University of Oklahoma website, and its content does not
          necessarily reflect the views of the University of Oklahoma or IEEE.
        </p>
      </div>

      <div className="footer-bottom">
        <div className="site-container footer-bottom-inner">
          <span>© {new Date().getFullYear()} IEEE Sooners</span>
          <a className="footer-signin" href={sitePath('/privacy')}>
            Privacy &amp; policies
          </a>
          <a className="footer-signin" href={sitePath('/terms')}>
            Terms
          </a>
          <a className="footer-signin" href={sitePath('/privacy#accessibility')}>
            Accessibility
          </a>
          <a className="footer-signin" href={sitePath('/admin')}>
            Officer sign-in
          </a>
        </div>
      </div>
    </footer>
  );
}
