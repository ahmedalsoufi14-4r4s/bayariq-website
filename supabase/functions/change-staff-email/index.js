// Edge Function change-staff-email: an owner changes a member's email; the new address confirms
// it (the Team screen).
// Deploy: npx.cmd supabase functions deploy change-staff-email --no-verify-jwt (docs/admin-setup.md).
import { changeStaffEmail } from '../_shared/staffActions.js'
import { serveStaffAction } from '../_shared/serve.js'

serveStaffAction(changeStaffEmail)
