// The rules for inviting a branch manager (Stage F), in one place for both sides: the panel's
// Users screen checks the form with them before sending (src/lib/staffRules.js re-exports this
// file), and the Edge Function invite-staff checks again before it sends any email. The database
// checks the name and the branch a last time (staff_problem in
// supabase/migrations/20261206120000_staff_users.sql). Plain JavaScript with no imports, so it
// runs in the browser, in Node (the unit tests) and in Deno (the Edge Functions).

export const STAFF_NAME_MAX = 60
export const EMAIL_MAX = 254

// A plain email shape: something@something.something, no spaces. The invite email itself is the
// real check.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// The form as it will be sent: the email trimmed and in small letters, the name trimmed.
export function cleanInvite({ email, name, branchId }) {
  return {
    email: typeof email === 'string' ? email.trim().toLowerCase() : '',
    name: typeof name === 'string' ? name.trim() : '',
    branchId: typeof branchId === 'string' ? branchId : '',
  }
}

// What is wrong with an invite (cleaned with cleanInvite), as a code the panel has a sentence
// for, or null. branchIds: the branches a manager may be given.
export function inviteProblem(invite, branchIds) {
  if (invite.name === '' || invite.name.length > STAFF_NAME_MAX) {
    return 'invalid_name'
  }
  if (invite.email.length > EMAIL_MAX || !EMAIL_SHAPE.test(invite.email)) {
    return 'invalid_email'
  }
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
  'unknown_branch',
  'unknown_user',
  'unknown_staff',
  'already_staff',
  'email_taken',
  'not_a_manager',
  'not_yourself',
  'last_owner',
  'invalid_request',
  'invite_failed',
  'service_missing',
]
