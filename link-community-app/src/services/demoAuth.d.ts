export type DemoSession = {
  email: string
  displayName: string
  isDemo: true
  isGuest?: boolean
  createdAt: string
}

export type DemoAuthInput = {
  mode: 'login' | 'register'
  email: string
  password: string
  confirmPassword?: string
}

export type DemoAuthResult =
  | { ok: true; session: DemoSession }
  | { ok: false; error: string }

export function readDemoSession(storage: Storage): DemoSession | null
export function createGuestDemoSession(now?: string): DemoSession
export function authenticateDemo(input: DemoAuthInput, storage: Storage, now?: string): DemoAuthResult
export function clearDemoSession(storage: Storage): void
export function canAccessAppScreen(session: DemoSession | null, screen: 'public' | 'assistant' | string): boolean
