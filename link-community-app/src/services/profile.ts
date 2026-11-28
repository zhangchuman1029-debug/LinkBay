export type UserProfile = {
  name: string
  englishName: string
  city: string
  avatar: string
  bio: string
  interests: string[]
  pronouns: string
}

export type ProfileStorage = Pick<Storage, 'getItem' | 'setItem'>

const STORAGE_PREFIX = 'baylink.profile.v1.'

export function readUserProfile(storage: ProfileStorage, userId: string, fallback: UserProfile): UserProfile {
  try {
    const stored = storage.getItem(`${STORAGE_PREFIX}${encodeURIComponent(userId)}`)
    if (!stored) return fallback
    const value = JSON.parse(stored) as Partial<UserProfile>
    return {
      name: validText(value.name, 24) ? value.name.trim() : fallback.name,
      englishName: typeof value.englishName === 'string' && value.englishName.length <= 40 ? value.englishName.trim() : fallback.englishName,
      city: validText(value.city, 60) ? value.city.trim() : fallback.city,
      avatar: validText(value.avatar, 1_500_000) ? value.avatar : fallback.avatar,
      bio: typeof value.bio === 'string' && value.bio.length <= 120 ? value.bio : fallback.bio,
      interests: Array.isArray(value.interests) ? normalizeInterests(value.interests) : fallback.interests,
      pronouns: validText(value.pronouns, 12) ? value.pronouns.trim() : fallback.pronouns,
    }
  } catch {
    return fallback
  }
}

export function saveUserProfile(storage: ProfileStorage, userId: string, profile: UserProfile): void {
  storage.setItem(`${STORAGE_PREFIX}${encodeURIComponent(userId)}`, JSON.stringify({
    ...profile,
    name: profile.name.trim(),
    englishName: profile.englishName.trim(),
    city: profile.city.trim(),
    bio: profile.bio.trim(),
    interests: normalizeInterests(profile.interests),
    pronouns: profile.pronouns.trim(),
  }))
}

export function normalizeInterests(interests: unknown[]): string[] {
  return [...new Set(interests.filter((interest): interest is string => typeof interest === 'string')
    .map((interest) => interest.trim()).filter(Boolean))].slice(0, 10)
}

function validText(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength
}
