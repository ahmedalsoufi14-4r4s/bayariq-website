// Where the backend is. Vite puts the values from .env.local (on Ahmed's computer) or the GitHub
// Actions variables (for the live site) into the build: only the project URL and the publishable
// key, which are meant to be public. Row Level Security in the database decides what that key may
// do. The secret key never comes here.
//   VITE_SUPABASE_URL       https://<project>.supabase.co
//   VITE_SUPABASE_ANON_KEY  sb_publishable_…
//   VITE_BACKEND            "mock" for the Playwright build (.env.e2e), else empty

export const backendUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(
  /\/+$/,
  '',
)
export const backendKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
export const usesMockBackend = import.meta.env.VITE_BACKEND === 'mock'

// The public address of a picture in the storage bucket offer-images (the path is
// "<folder>/<id>.webp", see src/lib/offerImage.js). The bucket is public to read, so no key is
// needed, and the shop's pages load the pictures like any other image.
export function offerImageUrl(path) {
  return `${backendUrl}/storage/v1/object/public/offer-images/${path}`
}

// Without a URL and key (a fresh copy of the project) the site simply works as before: no order
// is saved, and the static files give every setting.
export function isBackendConfigured() {
  return usesMockBackend || (backendUrl !== '' && backendKey !== '')
}
