export type PlanTier = 'free' | 'premium';
export type VisibilityLevel = 'public' | 'friends' | 'private';

export interface UserProfile {
  id: string;
  displayName: string;
  maskedEmail: string;
  plan: PlanTier;
  favoriteQari: string;
  visibility: VisibilityLevel;
}

