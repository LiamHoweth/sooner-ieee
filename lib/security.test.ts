// Regression tests for the 2026-12-03 security audit fixes (website side).
import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseChapterCalendar } from '@/lib/calendar';
import { isSafeHref, videoEmbedUrl } from '@/lib/posts';

describe('isSafeHref', () => {
  it('allows https, mailto and pages on this site', () => {
    for (const href of ['https://forms.gle/x', 'mailto:ieee@ou.edu', '/events', '/post?slug=a', '/']) expect(isSafeHref(href)).toBe(true);
  });

  it('refuses other schemes and links that only look local', () => {
    for (const href of ['javascript:alert(1)', 'data:text/html,x', 'http://example.com', '//evil.example/login', '/\\evil.example', 'events']) {
      expect(isSafeHref(href)).toBe(false);
    }
  });
});

describe('videoEmbedUrl', () => {
  it('rebuilds the embed address from a checked id', () => {
    expect(videoEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(videoEmbedUrl('https://player.vimeo.com/video/76979871?h=abc')).toBe('https://player.vimeo.com/video/76979871?dnt=1');
  });

  it('refuses ids that would point the frame somewhere else', () => {
    expect(videoEmbedUrl('https://www.youtube.com/watch?v=../../x?foo')).toBeNull();
    expect(videoEmbedUrl('https://youtu.be/abc%2F..%2Fx')).toBeNull();
    expect(videoEmbedUrl('http://player.vimeo.com/video/42')).toBeNull();
    expect(videoEmbedUrl('https://player.vimeo.com/elsewhere/42')).toBeNull();
    expect(videoEmbedUrl('https://vimeo.com/not-a-number')).toBeNull();
  });
});

describe('safeImageUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('only allows images served by the API', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example');
    vi.resetModules();
    const { safeImageUrl } = await import('@/lib/posts');
    expect(safeImageUrl('https://api.example/uploads/abc.png')).toBe('https://api.example/uploads/abc.png');
    expect(safeImageUrl('https://evil.example/tracker.png')).toBe('');
    expect(safeImageUrl('data:image/svg+xml,<svg/>')).toBe('');
    expect(safeImageUrl(undefined)).toBe('');
  });
});

describe('calendar links', () => {
  it('only keeps https event links', () => {
    const ics = (url: string) =>
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VEVENT',
        'UID:1',
        'SUMMARY:GBM',
        'DTSTART:20991201T230000Z',
        'DTEND:20991202T000000Z',
        `URL:${url}`,
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n');
    const first = (url: string) => parseChapterCalendar(ics(url), new Date('2099-11-01T00:00:00Z')).upcoming[0];
    expect(first('https://example.com/rsvp').calendarUrl).toBe('https://example.com/rsvp');
    expect(first('javascript:alert(1)').calendarUrl).not.toContain('javascript');
  });
});
