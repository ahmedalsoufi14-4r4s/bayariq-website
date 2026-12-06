// Edge Function set-staff-active: an owner turns a login off or on (the panel's Users screen).
// Deploy: npx.cmd supabase functions deploy set-staff-active (docs/admin-setup.md).
import { setStaffActive } from '../_shared/staffActions.js'
import { serveStaffAction } from '../_shared/serve.js'

serveStaffAction(setStaffActive)
