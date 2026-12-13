// The rules for the Team screen's forms (Stage F), in one place for both sides: the panel checks
// the form with them before sending (src/lib/staffRules.js re-exports this file), and the Edge
// Functions check again before any email goes out. The database checks the name, the role and the
// branch a last time (staff_problem in supabase/migrations/20261206150000_team_accounts.sql).
// Plain JavaScript with no imports, so it runs in the browser, in Node (the unit tests) and in
// Deno (the Edge Functions).

export const STAFF_NAME_MAX = 60
export const EMAIL_MAX = 254
// A branch manager sees their branch; an owner sees everything (and has no branch); a delivery
// driver has a branch too, and only the driver's screen (driver.html).
export const STAFF_ROLES = ['manager', 'owner', 'driver']

// A plain email shape: something@something.something, no spaces. The email itself is the real
// check. (The same pattern is in staff_email_for_change, in SQL.)
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// An email as it will be sent: trimmed and in small letters.
export function cleanEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

export function isEmail(email) {
  return email.length <= EMAIL_MAX && EMAIL_SHAPE.test(email)
}

// A name as it will be saved: trimmed.
export function cleanName(name) {
  return typeof name === 'string' ? name.trim() : ''
}

export function isStaffName(name) {
  return name !== '' && name.length <= STAFF_NAME_MAX
}

// The invite form as it will be sent. An owner has no branch; a missing role is a manager (the
// panel's first form had no role).
export function cleanInvite({ email, name, branchId, role }) {
  const cleanRole = role === undefined ? 'manager' : role
  return {
    email: cleanEmail(email),
    name: cleanName(name),
    role: cleanRole,
    branchId:
      cleanRole === 'owner' || typeof branchId !== 'string' ? '' : branchId,
  }
}

// What is wrong with an invite (cleaned with cleanInvite), as a code the panel has a sentence
// for, or null. branchIds: the branches a manager may be given.
export function inviteProblem(invite, branchIds) {
  if (!STAFF_ROLES.includes(invite.role)) return 'invalid_role'
  if (!isStaffName(invite.name)) return 'invalid_name'
  if (!isEmail(invite.email)) return 'invalid_email'
  if (invite.role === 'owner') return null
  if (branchIds && !branchIds.includes(invite.branchId)) return 'unknown_branch'
  if (!branchIds && invite.branchId === '') return 'unknown_branch'
  return null
}

// The codes the database and the Edge Functions answer with, each with a sentence in the panel
// (admin.errors in src/i18n/admin.*.json, checked by a unit test).
export const STAFF_ERROR_CODES = [
  'not_allowed',
  'invalid_name',
  'invalid_email',
  'invalid_role',
  'unknown_branch',
  'unknown_user',
  'unknown_staff',
  'already_staff',
  'email_taken',
  'same_email',
  'not_signed_in',
  'account_off',
  'not_a_manager',
  'not_yourself',
  'last_owner',
  'still_active',
  'invalid_request',
  'invite_failed',
  'change_failed',
  'service_missing',
]
