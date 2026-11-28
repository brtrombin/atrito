import { createHmac } from 'node:crypto';

/** Derive a stable Supabase-only password from server-side material.
 * The public/shared app password can remain short without violating Supabase's
 * minimum password length because this credential is never sent to the client.
 */
export function deriveSupabasePassword(email: string, sharedPassword: string, serverKey: string) {
  return createHmac('sha256', serverKey)
    .update('atrito:supabase-auth:v1\0')
    .update(email.trim().toLowerCase())
    .update('\0')
    .update(sharedPassword)
    .digest('base64url');
}
