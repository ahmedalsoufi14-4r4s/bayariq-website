// What the two Edge Functions of the Users screen do (Stage F), without anything of Deno or of the
// network, so the unit tests can run them with stand-ins (staffActions.test.js). serve.js gives
// them two Supabase clients:
//   callerDb:  acts as the person who called (their own login). The database's rules apply to it
//              exactly as in the panel, so only an owner gets anywhere.
//   adminAuth: Supabase Auth with the secret key (auth.admin), for what the panel itself may
//              never do: create a login and send its invite email, and block or unblock a login.
// Each gives back { status, body }, where body is { ok: true, ... } or { ok: false, code }.
import { STAFF_ERROR_CODES, cleanInvite, inviteProblem } from './staffRules.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// A blocked login stays blocked for 100 years (until it is turned on again).
const BLOCKED_FOR = '876000h'

function fail(status, code) {
  return { status, body: { ok: false, code } }
}

// The code of a refusal of the database (the functions raise the code itself as the message).
function refusalCode(error) {
  return STAFF_ERROR_CODES.includes(error?.message) ? error.message : 'unknown'
}

// Where the invite link leads: the panel's own address. Supabase also checks it against the
// project's list of redirect URLs (docs/admin-setup.md, step 6).
function isPanelAddress(value) {
  return (
    typeof value === 'string' &&
    value.length <= 500 &&
    /^(https:\/\/|http:\/\/localhost[:/])[^\s]+\/admin\.html$/.test(value)
  )
}

async function isOwner(callerDb) {
  const { data, error } = await callerDb.rpc('is_owner')
  return !error && data === true
}

// invite-staff: { email, name, branchId, redirectTo } → a new login for a branch manager, with an
// invite email (in Arabic, the template of docs/admin-setup.md) whose link leads to the panel to
// choose a password. Asking again for someone who has not chosen their password yet sends the
// email again ({ ok: true, resent: true }).
export async function inviteStaff({ input, callerDb, adminAuth }) {
  const invite = cleanInvite(input ?? {})
  const problem = inviteProblem(invite)
  if (problem) return fail(400, problem)
  if (!isPanelAddress(input?.redirectTo)) return fail(400, 'invalid_request')
  // Before any email goes out: is the caller an owner who is on?
  if (!(await isOwner(callerDb))) return fail(403, 'not_allowed')

  const { data, error } = await adminAuth.inviteUserByEmail(invite.email, {
    redirectTo: input.redirectTo,
    data: { display_name: invite.name },
  })
  if (error) {
    // Supabase refuses an email that already has a login with a password.
    return error.code === 'email_exists' || error.status === 422
      ? fail(409, 'email_taken')
      : fail(502, 'invite_failed')
  }
  const user = data.user

  const added = await callerDb.rpc('add_staff_member', {
    p_user_id: user.id,
    p_name: invite.name,
    p_branch: invite.branchId,
  })
  if (!added.error) {
    return { status: 200, body: { ok: true, userId: user.id, resent: false } }
  }
  const code = refusalCode(added.error)
  // Invited before and still waiting: the email was just sent again.
  if (code === 'already_staff' && !user.last_sign_in_at) {
    return { status: 200, body: { ok: true, userId: user.id, resent: true } }
  }
  // A login made for nothing is taken away again, so the email can be invited once the problem
  // is fixed. Never one that was already staff or that has signed in.
  if (code !== 'already_staff' && !user.last_sign_in_at) {
    await adminAuth.deleteUser(user.id)
  }
  return fail(code === 'unknown' ? 500 : 400, code)
}

// set-staff-active: { userId, active } → the staff row on or off (the database checks the rules:
// an owner only, never yourself, never the last owner), then the login itself blocked or
// unblocked, so someone who is off cannot even sign in.
export async function setStaffActive({ input, callerDb, adminAuth }) {
  const userId = input?.userId
  const active = input?.active
  if (typeof userId !== 'string' || !UUID.test(userId)) {
    return fail(400, 'invalid_request')
  }
  if (typeof active !== 'boolean') return fail(400, 'invalid_request')

  const { error } = await callerDb.rpc('set_staff_active', {
    p_user_id: userId,
    p_active: active,
  })
  if (error) {
    const code = refusalCode(error)
    return fail(code === 'unknown' ? 500 : 403, code)
  }
  const blocked = await adminAuth.updateUserById(userId, {
    ban_duration: active ? 'none' : BLOCKED_FOR,
  })
  // The row is changed either way, and a login that is off sees nothing; the panel says when the
  // login itself could not be blocked.
  return {
    status: 200,
    body: { ok: true, loginChanged: !blocked.error },
  }
}
