// BotID check for the inventory magic-link flow (basic, free tier). The client calls this before asking Supabase for a
// sign-in link; a bot verdict blocks the request, anything else (including BotID not being enabled in the Vercel
// dashboard yet) lets it through, so the login never breaks because of this check.
import { checkBotId } from "botid/server"

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 })
  try {
    const verdict = await checkBotId()
    if (verdict.isBot) return Response.json({ ok: false }, { status: 403 })
  } catch {
    // Fail open: BotID unavailable must not lock the owner out.
  }
  return Response.json({ ok: true })
}
