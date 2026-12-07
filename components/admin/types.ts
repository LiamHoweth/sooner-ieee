export type AdminUser = {
  id: number;
  username: string;
  email: string;
  display_name: string;
  role: 'owner' | 'admin';
  created_at: string;
  last_login_at: string | null;
  disabled_at: string | null;
};

/** A partnership inquiry from the Partners page form. The API still calls it a sponsor application (server/src/sponsors.ts). */
export type SponsorApplication = {
  id: number;
  organization: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  interests: string[];
  /** Old applications only: a 2025-26 sponsorship level or an older budget range. The 2026-27 form sends ''. */
  budget: string;
  timeline: string;
  message: string;
  status: 'new' | 'contacted' | 'accepted' | 'declined';
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export const MESSAGE_TOPICS = ['Partnership', 'Membership', 'Events', 'Press', 'Other'] as const;
export type MessageTopic = (typeof MESSAGE_TOPICS)[number];

/** A contact-form message (server/src/messages.ts). */
export type ContactMessage = {
  id: number;
  name: string;
  email: string;
  organization: string;
  /** 'Sponsorship' only on rows saved before the topic was renamed; read it through messageTopic(). */
  topic: MessageTopic | 'Sponsorship';
  message: string;
  createdAt: string;
  readAt: string | null;
  readBy: string | null;
  archivedAt: string | null;
  archivedBy: string | null;
};

/** A pending officer invite (server/src/invites.ts). The link itself is only shown once, when it is created. */
export type AdminInvite = {
  id: number;
  email: string;
  displayName: string;
  role: 'owner' | 'admin';
  createdBy: string | null;
  createdAt: string;
  expiresAt: string;
};

export type InboxCounts = { messages: number; applications: number };

export type UploadItem = {
  id: string;
  url: string;
  original_name: string | null;
  size: number;
  width: number | null;
  height: number | null;
  created_at: string;
};

/** Older messages can still say 'Sponsorship'; they show and filter as Partnership. */
export function messageTopic(message: Pick<ContactMessage, 'topic'>): MessageTopic {
  return message.topic === 'Sponsorship' ? 'Partnership' : message.topic;
}

export function formatDateTime(iso: string | null) {
  if (!iso) return 'Never';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}
