import type { ProfileDTO } from '../shared/types.ts';

export interface HandleDirectoryEntry {
  id: string;
  handle: string;
  displayName: string;
  email: string;
  avatarColor: string;
  roleTitle: string;
  isBusiness: boolean;
  verified: boolean;
  category?: string;
  website?: string;
  bio: string;
  quickReplies?: string[];
  linkedUserId?: string;
}

export interface MessageRequestItem {
  id: string;
  senderName: string;
  handle: string;
  avatarColor: string;
  isBusiness: boolean;
  category?: string;
  preview: string;
  sentAt: string;
}

export const BUSINESS_ACCOUNTS: HandleDirectoryEntry[] = [
  {
    id: 'biz-videsigns',
    handle: 'videsigns',
    displayName: 'ViDesigns',
    email: 'hello@videsigns.uk',
    avatarColor: '#4F46E5',
    roleTitle: 'Brand & Web Studio',
    isBusiness: true,
    verified: true,
    category: 'Design Agency',
    website: 'https://videsigns.uk',
    bio: 'Webflow sites, brand systems, and chat-first onboarding flows. Message @videsigns directly — phone number optional.',
    quickReplies: ['What services do you offer?', 'Share pricing guide', 'Book a quick intro call'],
  },
  {
    id: 'biz-lumina',
    handle: 'luminalabs',
    displayName: 'Lumina Labs',
    email: 'team@luminalabs.io',
    avatarColor: '#0F172A',
    roleTitle: 'SaaS Product Team',
    isBusiness: true,
    verified: true,
    category: 'Software',
    website: 'https://luminalabs.io',
    bio: 'Real-time product analytics and customer feedback tools for fast-moving teams.',
    quickReplies: ['Request a demo', 'Integration docs', 'Enterprise plans'],
  },
  {
    id: 'biz-roastery',
    handle: 'amberroast',
    displayName: 'Amber Roast Co.',
    email: 'care@amberroast.co',
    avatarColor: '#D97706',
    roleTitle: 'Direct-to-Consumer Coffee',
    isBusiness: true,
    verified: true,
    category: 'Retail & Support',
    website: 'https://amberroast.co',
    bio: 'Instant order help, wholesale inquiries, and roast drops—straight through @amberroast.',
    quickReplies: ['Track my order', 'Wholesale catalog', 'Subscription help'],
  },
];

export const INITIAL_REQUESTS: MessageRequestItem[] = [
  {
    id: 'req-1',
    senderName: 'ViDesigns',
    handle: 'videsigns',
    avatarColor: '#4F46E5',
    isBusiness: true,
    category: 'Design Agency',
    preview: 'Hey! Saw your portfolio—would love to share our branding deck.',
    sentAt: '12m ago',
  },
  {
    id: 'req-2',
    senderName: 'Arjun Mehta',
    handle: 'arjun.creates',
    avatarColor: '#0D9488',
    isBusiness: false,
    preview: 'Hi! Found your @handle from the community board. Quick question about your launch.',
    sentAt: '1h ago',
  },
  {
    id: 'req-3',
    senderName: 'Amber Roast Co.',
    handle: 'amberroast',
    avatarColor: '#D97706',
    isBusiness: true,
    category: 'Retail & Support',
    preview: 'Your wholesale inquiry is ready—reply here anytime via @amberroast.',
    sentAt: '3h ago',
  },
];

export function toHandle(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9._]+/g, '.')
      .replace(/\.{2,}/g, '.')
      .replace(/^[._]+|[._]+$/g, '') || 'member'
  );
}

export function getProfileHandle(profile: { handle?: string | null; displayName: string } | null | undefined): string {
  if (!profile) return 'you';
  return profile.handle && profile.handle.trim() ? profile.handle.trim().toLowerCase() : toHandle(profile.displayName);
}

export function mergeDirectory(profiles: ProfileDTO[]): HandleDirectoryEntry[] {
  const people: HandleDirectoryEntry[] = profiles.map((p) => {
    const h = getProfileHandle(p);
    return {
      id: `dir-${p.id}`,
      handle: h,
      displayName: p.displayName,
      email: p.email,
      avatarColor: p.avatarColor,
      roleTitle: p.roleTitle,
      isBusiness: p.accountType === 'business',
      verified: Boolean(p.isSeededDemo || p.accountType === 'business'),
      bio: p.bio?.trim() || `${p.roleTitle} · Message directly via @${h} — no phone required to chat.`,
      linkedUserId: p.id,
    };
  });
  return [...BUSINESS_ACCOUNTS, ...people];
}
