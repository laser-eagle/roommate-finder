import type { Reference } from '../../components/References/ReferenceList'

export type SettingsSection = 'profile' | 'housing' | 'notifications' | 'privacy'
export type AccountSection = SettingsSection | 'moderation'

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
  { id: 'moderation', label: 'Moderation', path: '/account/moderation', description: 'Decisions about content you posted, and appeals you can make.' },
]

export const initialAccount: AccountSettings = {
  housing: {
    location: 'Seattle, WA', neighborhoods: 'Ballard, Fremont, Wallingford',
    budget: '1400', moveIn: '2026-10-15', homeType: 'Private room',
  },
  notifications: { messages: true, tours: true, matches: false, frequency: 'Daily' },
  privacy: { profileVisible: true },
}

export const accountReferences: Reference[] = [
  { id: 'jordan-noah', author: 'Noah Kim', relationship: 'Former roommate', date: 'July 2026', text: 'Jordan and I shared an apartment in Wallingford for two years. Jordan kept shared spaces tidy, often cooked for the household, and always paid their share on time.' },
]
