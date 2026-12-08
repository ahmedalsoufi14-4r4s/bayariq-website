// What the Edge Functions of the Team screen do (Stage F), without anything of Deno or of the
// network, so the unit tests can run them with stand-ins (staffActions.test.js). serve.js gives
// them their Supabase clients:
//   callerDb:  acts as the person who called (their own login). The database's rules apply to it
//              exactly as in the panel, so only an owner gets anywhere.
//   adminAuth: Supabase Auth with the secret key (auth.admin), for what the panel itself may
//              never do: create a login and send its invite email, block or unblock a login, close
//              one for good, and make a sign-in link.
//   newAuth(): a fresh Supabase Auth client with the publishable key and no login, for one short
//              session (changing an email, below).
// Each gives back { status, body }, where body is { ok: true, ... } or { ok: false, code }.
import {
  STAFF_ERROR_CODES,
  cleanEmail,
  cleanInvite,
  inviteProblem,
  isEmail,
} from './staffRules.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// A blocked login stays blocked for 100 years (until it is turned on again).
const BLOCKED_FOR = '876000h'

function fail(status, code) {
  return { status, body: { ok: false, code } }
}

// The database's refusal as an answer: its code (the functions raise the code itself as the
// message), or 'unknown'.
function refusal(error) {
  const code = STAFF_ERROR_CODES.includes(error?.message)
    ? error.message
    : 'unknown'
  return fail(code === 'unknown' ? 500 : 400, code)
}

function isUserId(value) {
  return typeof value === 'string' && UUID.test(value)
}

// Where an email's link leads: the panel's own address. Supabase also checks it against the
// project's list of redirect URLs (docs/admin-setup.md, step 6).
function isPanelAddress(value) {
  return (
    typeof value === 'string' &&
    value.length <= 500 &&
    /^(https:\/\/|http:\/\/localhost[:/])[^\s]+\/admin\.html$/.test(value)
  )
}

// Supabase's answer when an email already belongs to a login.
function isTaken(error) {
  return error.code === 'email_exists' || error.status === 422
}

async function isOwner(callerDb) {
  const { data, error } = await callerDb.rpc('is_owner')
  return !error && data === true
}

// invite-staff: { email, name, role, branchId, redirectTo } → a new login for a branch manager
// (role 'manager', with a branch) or an owner (role 'owner'), with an invite email (in Arabic, the
// template of docs/admin-setup.md) whose link leads to the panel to choose a password. Asking
// again for someone who has not chosen their password yet sends the email again
// ({ ok: true, resent: true }).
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
    return isTaken(error)
      ? fail(409, 'email_taken')
      : fail(502, 'invite_failed')
  }
  const user = data.user

  const added = await callerDb.rpc('add_staff_member', {
    p_user_id: user.id,
    p_name: invite.name,
    p_branch: invite.role === 'owner' ? null : invite.branchId,
    p_role: invite.role,
  })
  if (!added.error) {
    return { status: 200, body: { ok: true, userId: user.id, resent: false } }
  }
  const answer = refusal(added.error)
  // Invited before and still waiting: the email was just sent again.
  if (answer.body.code === 'already_staff' && !user.last_sign_in_at) {
    return { status: 200, body: { ok: true, userId: user.id, resent: true } }
  }
  // A login made for nothing is taken away again, so the email can be invited once the problem
  // is fixed. Never one that was already staff or that has signed in.
  if (answer.body.code !== 'already_staff' && !user.last_sign_in_at) {
    await adminAuth.deleteUser(user.id)
  }
  return answer
}

// set-staff-active: { userId, active } → the staff row on or off (the database checks the rules:
// an owner only, never yourself, never the last owner), then the login itself blocked or
// unblocked, so someone who is off cannot even sign in.
export async function setStaffActive({ input, callerDb, adminAuth }) {
  const userId = input?.userId
  const active = input?.active
  if (!isUserId(userId)) return fail(400, 'invalid_request')
  if (typeof active !== 'boolean') return fail(400, 'invalid_request')

  const { error } = await callerDb.rpc('set_staff_active', {
    p_user_id: userId,
    p_active: active,
  })
  if (error) return refusal(error)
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

// delete-staff: { userId } → the account marked deleted (the database checks: an owner only, an
// account that is already off, never yourself, never the last owner), then its login closed for
// good. Supabase's soft delete keeps the login's row, so the name stays on old orders and offers.
export async function deleteStaff({ input, callerDb, adminAuth }) {
  const userId = input?.userId
  if (!isUserId(userId)) return fail(400, 'invalid_request')
  const { error } = await callerDb.rpc('delete_staff_member', {
    p_user_id: userId,
  })
  if (error) return refusal(error)
  const closed = await adminAuth.deleteUser(userId, true)
  // Deleted either way (it was already off and blocked); the panel says when the login itself
  // could not be closed.
  return { status: 200, body: { ok: true, loginChanged: !closed.error } }
}

// change-staff-email: { userId, email, redirectTo } → Supabase sends "confirm your new email" to
// the new address; the email changes only when its link is opened. The old address gets
// Supabase's "your email was changed" notice (docs/admin-setup.md, Team).
//
// Supabase changes another person's email only at once and without any confirmation (the admin
// API), so the change is asked for the way the person would ask it: with a short session of
// theirs, made from a one-time sign-in link (made with the secret key, never sent anywhere) and
// closed right after. The database first checks that the caller is an owner and that this
// member's email may change to that address, and gives their current email.
export async function changeStaffEmail({
  input,
  callerDb,
  adminAuth,
  newAuth,
}) {
  const userId = input?.userId
  const email = cleanEmail(input?.email)
  if (!isUserId(userId)) return fail(400, 'invalid_request')
  if (!isEmail(email)) return fail(400, 'invalid_email')
  if (!isPanelAddress(input?.redirectTo)) return fail(400, 'invalid_request')

  const current = await callerDb.rpc('staff_email_for_change', {
    p_user_id: userId,
    p_email: email,
  })
  if (current.error) return refusal(current.error)

  const link = await adminAuth.generateLink({
    type: 'magiclink',
    email: current.data,
  })
  const tokenHash = link.data?.properties?.hashed_token
  if (link.error || !tokenHash) return fail(502, 'change_failed')
  const auth = newAuth()
  const session = await auth.verifyOtp({
    type: 'magiclink',
    token_hash: tokenHash,
  })
  if (session.error) return fail(502, 'change_failed')
  const changed = await auth.updateUser(
    { email },
    { emailRedirectTo: input.redirectTo },
  )
  // The short session ends here, whatever the answer was.
  await auth.signOut({ scope: 'local' })
  if (changed.error) {
    return isTaken(changed.error)
      ? fail(409, 'email_taken')
      : fail(502, 'change_failed')
  }
  return { status: 200, body: { ok: true } }
}
