export const publicRegistrationRoles = [
  'renter',
  'roommate_seeker',
  'landlord',
  'property_manager',
] as const;

export type PublicRegistrationRole = typeof publicRegistrationRoles[number];
