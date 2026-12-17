// Supabase Auth "Send SMS" hook: entrega o código de login por telefone pela SMSGo.
// Docs do hook: https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0'

const API = 'https://api.smsgo.com.br'
const SMS_TYPE_TOKEN = 2 // rota de código (GET /v1/sms-types); id inválido cai no padrão, sem erro

let cachedToken: { value: string; expiresAt: number } | null = null

// O Supabase dá 5 s ao hook inteiro e não repete 500: as duas chamadas dividem 4,5 s.
function budget(deadline: number): AbortSignal {
  return AbortSignal.timeout(Math.max(300, deadline - Date.now()))
}

async function accessToken(deadline: number, refresh = false): Promise<string> {
  if (!refresh && cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value
  const res = await fetch(`${API}/v1/auth/token`, {
    headers: { 'SMSGo-key': Deno.env.get('SMSGO_KEY') ?? '' },
    signal: budget(deadline),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.token) throw new Error(body.message ?? `SMSGo recusou a chave (${res.status})`)
  // O token vale 48h; renova antes.
  cachedToken = { value: body.token, expiresAt: Date.now() + 47 * 3600 * 1000 }
  return cachedToken.value
}

async function sendSms(phone: string, message: string, deadline: number): Promise<void> {
  for (const refresh of [false, true]) {
    const res = await fetch(`${API}/v1/sms/send/single`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await accessToken(deadline, refresh)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ phone, message, sms_type_id: SMS_TYPE_TOKEN }),
      signal: budget(deadline),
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

// O Supabase Auth só lê o corpo em 200/202: o erro vai com 200 para a mensagem chegar ao app,
// e vai também para o log da função (Edge Functions → Logs).
function fail(httpCode: number, message: string): Response {
  console.error(`send-sms: ${message}`)
  return json({ error: { http_code: httpCode, message } })
}

Deno.serve(async (req) => {
  const deadline = Date.now() + 4500
  const payload = await req.text()
  let user: { phone?: string }
  let sms: { otp: string; phone?: string }
  try {
    const secret = (Deno.env.get('SEND_SMS_HOOK_SECRET') ?? '').replace('v1,whsec_', '')
    ;({ user, sms } = new Webhook(secret).verify(payload, Object.fromEntries(req.headers)) as {
      user: { phone?: string }
      sms: { otp: string; phone?: string }
    })
  } catch {
    return fail(401, 'Assinatura do hook inválida.')
  }

  // Na troca de telefone o destino é o número novo, que vem em sms.phone; user.phone ainda é o antigo.
  const phone = (sms.phone || user.phone || '').replace(/\D/g, '')
  if (!phone) return fail(400, 'Telefone ausente no payload do hook.')

  const appName = Deno.env.get('APP_NAME') ?? 'Seu app'
  try {
    await sendSms(`+${phone}`, `${appName}: seu codigo de acesso e ${sms.otp}. Nao compartilhe.`, deadline)
    return json({})
  } catch (error) {
    return fail(500, (error as Error).message)
  }
})
