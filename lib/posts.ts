// Post content model. Keep in sync with server/src/posts.ts, which validates it.

import { API_URL } from '@/lib/api';

export type Accent = 'crimson' | 'blue' | 'storm';

export type Block =
  | { type: 'heading'; text: string; level: 2 | 3 }
  | { type: 'text'; text: string }
  | { type: 'image'; uploadId: string; alt: string; caption: string; width: 'inline' | 'wide' | 'full'; url?: string }
  | { type: 'gallery'; images: { uploadId: string; alt: string; url?: string }[]; layout: 'grid' | 'carousel' }
  | { type: 'quote'; text: string; attribution: string }
  | { type: 'button'; label: string; url: string; style: 'crimson' | 'outline' }
  | { type: 'callout'; tone: 'crimson' | 'blue' | 'storm' | 'cream'; title: string; text: string }
  | { type: 'video'; url: string; caption: string }
  | { type: 'stats'; items: { value: string; label: string }[] }
  | { type: 'event'; title: string; date: string; time: string; location: string; url: string }
  | { type: 'columns'; left: string; right: string }
  | { type: 'divider' };

export type BlockType = Block['type'];

export type Post = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  category: string;
  accent: Accent;
  cover: { id: string; url: string; alt: string } | null;
  blocks: Block[];
  status: 'draft' | 'published';
  pinned: boolean;
  author: string | null;
  publishedAt: string | null;
  /** "Hide after": past this time the post drops out of /api/posts lists, but /api/posts/:slug still returns it. */
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export const CATEGORIES = ['News', 'Event recap', 'Opportunity', 'Project', 'Announcement', 'Spotlight'];

export const BLOCK_LABELS: Record<BlockType, string> = {
  heading: 'Heading',
  text: 'Text',
  image: 'Image',
  gallery: 'Gallery',
  quote: 'Quote',
  button: 'Button',
  callout: 'Callout',
  video: 'Video',
  stats: 'Stats',
  event: 'Event',
  columns: 'Two columns',
  divider: 'Divider',
};

export function emptyBlock(type: BlockType): Block {
  switch (type) {
    case 'heading':
      return { type, text: '', level: 2 };
    case 'text':
      return { type, text: '' };
    case 'image':
      return { type, uploadId: '', alt: '', caption: '', width: 'wide' };
    case 'gallery':
      return { type, images: [], layout: 'grid' };
    case 'quote':
      return { type, text: '', attribution: '' };
    case 'button':
      return { type, label: '', url: 'https://', style: 'crimson' };
    case 'callout':
      return { type, tone: 'crimson', title: '', text: '' };
    case 'video':
      return { type, url: '', caption: '' };
    case 'stats':
      return { type, items: [{ value: '', label: '' }] };
    case 'event':
      return { type, title: '', date: new Date().toISOString().slice(0, 10), time: '', location: '', url: '' };
    case 'columns':
      return { type, left: '', right: '' };
    case 'divider':
      return { type };
  }
}

const YOUTUBE_ID = /^[\w-]{6,20}$/;
const VIMEO_ID = /^\d{1,12}$/;

/**
 * Turns a YouTube or Vimeo page link into its privacy-friendly embed URL. The embed address is
 * always rebuilt from a checked video id, so a link can't point the iframe anywhere else.
 */
export function videoEmbedUrl(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.replace(/^www\./, '');
  const parts = parsed.pathname.split('/').filter(Boolean);
  let id: string | undefined;
  if (host === 'youtu.be') id = parts[0];
  else if (host === 'youtube.com') id = parsed.searchParams.get('v') ?? parts.at(-1);
  if (id !== undefined) return YOUTUBE_ID.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  if (host === 'vimeo.com') id = parts[0];
  else if (host === 'player.vimeo.com' && parts[0] === 'video') id = parts[1];
  return id !== undefined && VIMEO_ID.test(id) ? `https://player.vimeo.com/video/${id}?dnt=1` : null;
}

/**
 * Links officers may use: https://, mailto: and pages on this site ("/events"). "//host" and
 * "/\host" start with a slash but browsers read them as another site, so they're refused.
 * Keep in step with safeUrl in server/src/posts.ts.
 */
export function isSafeHref(href: string) {
  return /^(https:\/\/|mailto:|\/(?![/\\]))/i.test(href);
}

/** An image address from the API, or '' for anything else, so posts can only show uploaded photos. */
export function safeImageUrl(url: string | undefined | null) {
  if (!url || !API_URL) return '';
  try {
    return new URL(url).origin === new URL(API_URL).origin ? url : '';
  } catch {
    return '';
  }
}

/** True once a post's "hide after" time has passed. */
export function isExpired(post: Pick<Post, 'expiresAt'>, at = Date.now()) {
  return post.expiresAt !== null && Date.parse(post.expiresAt) <= at;
}

export function formatPostDate(iso: string | null) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'long', day: 'numeric', year: 'numeric' }).format(
    new Date(iso),
  );
}
