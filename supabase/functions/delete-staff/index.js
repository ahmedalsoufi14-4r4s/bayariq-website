// Edge Function delete-staff: an owner deletes an account that is already off (the Team screen).
// Deploy: npx.cmd supabase functions deploy delete-staff --no-verify-jwt (docs/admin-setup.md).
import { deleteStaff } from '../_shared/staffActions.js'
import { serveStaffAction } from '../_shared/serve.js'

serveStaffAction(deleteStaff)
