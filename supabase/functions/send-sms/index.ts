// Supabase Auth "Send SMS" hook: entrega o código de login por telefone pela SMSGo.
// Docs do hook: https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0'

const API = 'https://api.smsgo.com.br'
const SMS_TYPE_TOKEN = 2 // rota de código (GET /v1/sms-types); id inválido cai no padrão, sem erro

let cachedToken: { value: string; expiresAt: number } | null = null

async function accessToken(refresh = false): Promise<string> {
  if (!refresh && cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value
  const res = await fetch(`${API}/v1/auth/token`, {
    headers: { 'SMSGo-key': Deno.env.get('SMSGO_KEY') ?? '' },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.token) throw new Error(body.message ?? `SMSGo recusou a chave (${res.status})`)
  // O token vale 48h; renova antes.
  cachedToken = { value: body.token, expiresAt: Date.now() + 47 * 3600 * 1000 }
  return cachedToken.value
}

async function sendSms(phone: string, message: string): Promise<void> {
  for (const refresh of [false, true]) {
    const res = await fetch(`${API}/v1/sms/send/single`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await accessToken(refresh)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ phone, message, sms_type_id: SMS_TYPE_TOKEN }),
    })
    if (res.status === 401 && !refresh) continue
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.message ?? `SMSGo respondeu ${res.status}`)
    return
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  const payload = await req.text()
  let user: { phone: string }
  let sms: { otp: string }
  try {
    const secret = (Deno.env.get('SEND_SMS_HOOK_SECRET') ?? '').replace('v1,whsec_', '')
    ;({ user, sms } = new Webhook(secret).verify(payload, Object.fromEntries(req.headers)) as {
      user: { phone: string }
      sms: { otp: string }
    })
  } catch {
    return json({ error: { http_code: 401, message: 'Assinatura do hook inválida.' } }, 401)
  }

  const appName = Deno.env.get('APP_NAME') ?? 'Seu app'
  try {
    await sendSms(`+${user.phone.replace(/\D/g, '')}`, `${appName}: seu codigo de acesso e ${sms.otp}. Nao compartilhe.`)
    return json({})
  } catch (error) {
    return json({ error: { http_code: 500, message: (error as Error).message } }, 500)
  }
})
