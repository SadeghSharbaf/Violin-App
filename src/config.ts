declare const __APP_VERSION__: string

export const APP_VERSION = __APP_VERSION__
export const APP_NAME = 'Crescendo'
export const APP_SUBTITLE = 'دفتر تمرین ویولن'
export const TIME_ZONE = 'Asia/Tehran'
export const LOCALE = 'fa-IR-u-ca-persian-nu-arabext'

function readSupabaseConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_PUBLIC_KEY?.trim()
  if (!url || !key) return null

  try {
    const endpoint = new URL(url)
    if (!['https:', 'http:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) {
      return null
    }

    if (key.startsWith('sb_publishable_') && key.length > 'sb_publishable_'.length) {
      return { url, key }
    }

    const segments = key.split('.')
    if (segments.length === 3 && segments[1]) {
      const claims: unknown = JSON.parse(atob(segments[1].replace(/-/g, '+').replace(/_/g, '/')))
      if (typeof claims === 'object' && claims !== null && 'role' in claims && claims.role === 'anon') {
        return { url, key }
      }
    }
  } catch {
    return null
  }

  return null
}

export const supabaseConfig = readSupabaseConfig()
