export type PlanTier = 'free' | 'premium';

export interface UserProfile {
  id: string;
  displayName: string;
  accountUsername?: string;
  maskedEmail: string;
  avatarUrl?: string | null;
  plan?: PlanTier;
  isPro?: boolean;
  downloadCount?: number;
}
