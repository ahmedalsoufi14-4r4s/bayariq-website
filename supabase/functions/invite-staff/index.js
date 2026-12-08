// Edge Function invite-staff: an owner invites a branch manager or another owner (the Team screen).
// Deploy: npx.cmd supabase functions deploy invite-staff --no-verify-jwt (docs/admin-setup.md).
import { inviteStaff } from '../_shared/staffActions.js'
import { serveStaffAction } from '../_shared/serve.js'

serveStaffAction(inviteStaff)
