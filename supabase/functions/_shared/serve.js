// The part of the Team screen's Edge Functions that runs only on Supabase (Deno): it answers the
// panel's request (and the browser's CORS question before it), makes the clients
// staffActions.js needs, and sends back what the action says.
//
// The secret key never leaves Supabase: the function reads it from the project's secrets
// (STAFF_SECRET_KEY, set by Ahmed with `npx.cmd supabase secrets set`, see docs/admin-setup.md),
// or else from the key Supabase gives every function (SUPABASE_SERVICE_ROLE_KEY). The panel only
// ever sends its own login.
import { createClient } from 'npm:@supabase/supabase-js@2'

// The panel is on GitHub Pages (or localhost), not on supabase.co, so the browser asks first
// whether it may call. Who may actually do something is decided by the login, not by this.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function reply(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } }

export function serveStaffAction(action) {
  Deno.serve(async (request) => {
    if (request.method === 'OPTIONS')
      return new Response('ok', { headers: CORS })
    if (request.method !== 'POST') {
      return reply(405, { ok: false, code: 'invalid_request' })
    }
    const url = Deno.env.get('SUPABASE_URL')
    const secretKey =
      Deno.env.get('STAFF_SECRET_KEY') ??
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    // The panel sends the publishable key with every call, as "apikey".
    const publicKey =
      request.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY')
    const authorization = request.headers.get('Authorization') ?? ''
    if (!url || !secretKey || !publicKey) {
      return reply(500, { ok: false, code: 'service_missing' })
    }
    if (!authorization.startsWith('Bearer ')) {
      return reply(401, { ok: false, code: 'not_allowed' })
    }
    let input
    try {
      input = await request.json()
    } catch {
      return reply(400, { ok: false, code: 'invalid_request' })
    }
    const callerDb = createClient(url, publicKey, {
      ...NO_SESSION,
      global: { headers: { Authorization: authorization } },
    })
    const adminAuth = createClient(url, secretKey, NO_SESSION).auth.admin
    // Without the caller's login: for the one short session of an email change.
    const newAuth = () => createClient(url, publicKey, NO_SESSION).auth
    try {
      const { status, body } = await action({
        input,
        callerDb,
        adminAuth,
        newAuth,
      })
      return reply(status, body)
    } catch (error) {
      console.error(error)
      return reply(500, { ok: false, code: 'unknown' })
    }
  })
}
