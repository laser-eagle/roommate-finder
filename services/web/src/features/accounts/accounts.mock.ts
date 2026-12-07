export type AccountSection = 'profile' | 'housing' | 'notifications' | 'privacy'

export interface HousingPreferences {
  location: string
  cityId?: string
  neighborhoods: string
  budget: string
  moveIn: string
  homeType: string
}

export interface AccountNotifications {
  messages: boolean
  tours: boolean
  matches: boolean
  frequency: string
}

export interface AccountSettings {
  housing: HousingPreferences
  notifications: AccountNotifications
  privacy: { profileVisible: boolean }
}

export const accountSections: { id: AccountSection; label: string; path: string; description?: string }[] = [
  { id: 'profile', label: 'Personal details', path: '/account/personal' },
  { id: 'housing', label: 'Housing preferences', path: '/account/preferences', description: 'Set your budget, location, and move-in date.' },
  { id: 'notifications', label: 'Notifications', path: '/account/notifications', description: 'Choose which updates you receive by email.' },
  { id: 'privacy', label: 'Security & privacy', path: '/account/security', description: 'Review your sign-in method and profile visibility.' },
]

export const initialAccount: AccountSettings = {
  housing: {
    location: 'Seattle, WA', neighborhoods: 'Ballard, Fremont, Wallingford',
    budget: '1400', moveIn: '2026-10-15', homeType: 'Private room',
  },
  notifications: { messages: true, tours: true, matches: false, frequency: 'Daily' },
  privacy: { profileVisible: true },
}
