export type PlanTier = 'free' | 'premium';

export interface UserProfile {
  id: string;
  displayName: string;
  maskedEmail: string;
  plan?: PlanTier;
}


