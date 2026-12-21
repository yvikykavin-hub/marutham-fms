// Feature flags for password recovery.
//
// RECOVERY_OTP_ENABLED: the "Send code instead" flow needs the Supabase
// "Reset Password" email template to include {{ .Token }}, which requires
// custom SMTP (not available yet). While false, the code UI is hidden and
// /api/auth/recover/verify answers 404. To switch on later: add custom SMTP,
// paste supabase-migrations/reset-password-email-template.html, and set
// NEXT_PUBLIC_RECOVERY_OTP_ENABLED=true in Vercel (and .env.local).
export const RECOVERY_OTP_ENABLED = process.env.NEXT_PUBLIC_RECOVERY_OTP_ENABLED === "true";
