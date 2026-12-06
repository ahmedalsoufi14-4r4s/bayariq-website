// Edge Function invite-staff: an owner invites a branch manager (the panel's Users screen).
// Deploy: npx.cmd supabase functions deploy invite-staff (docs/admin-setup.md).
import { inviteStaff } from '../_shared/staffActions.js'
import { serveStaffAction } from '../_shared/serve.js'

serveStaffAction(inviteStaff)
