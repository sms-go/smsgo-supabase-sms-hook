<img src="smsgo.svg" alt="SMSGo" width="72" height="72">

# Login por SMS no Supabase com a SMSGo

Edge Function pronta para o **Send SMS Hook** do Supabase Auth: o código de login por telefone (`signInWithOtp({ phone })`) sai pela [SMSGo](https://smsgo.com.br), com rota de código e número brasileiro, sem Twilio.

Serve para apps feitos no **Lovable**, **Bolt** ou à mão, desde que o projeto esteja conectado a uma conta sua do Supabase, onde o hook é configurado. O login por telefone gerenciado pelo próprio Lovable só aceita os provedores da lista deles.

## Como funciona

1. O Supabase gera o código e chama a função com o telefone e o código, assinados (Standard Webhooks).
2. A função confere a assinatura, troca a sua chave SMSGo por um token e envia o SMS pela rota de código.
3. A mensagem não leva acento e fica abaixo de 160 caracteres, então custa **1 crédito**. Isso vale se o `APP_NAME` também for curto e sem acento: um acento ou emoji muda a contagem para 70 caracteres por crédito.

## Instalação (10 minutos)

**1. Chave da SMSGo.** Crie a conta em [smsgo.com.br](https://smsgo.com.br) e copie a **SMSGo-key** em **Minha conta → API**. Para testar sem gastar crédito, use a chave que começa com `test_`: ela não envia de verdade.

**2. Copie a função** para o seu projeto: `supabase/functions/send-sms/index.ts`.

**3. Publique a função.** Ela roda sem JWT porque o Supabase Auth a chama antes de existir usuário logado:

```bash
supabase functions deploy send-sms --no-verify-jwt
```

**4. Ligue o hook.** Em **Authentication → Hooks → Send SMS hook**, escolha **HTTPS**:
- URL: `https://<ref-do-projeto>.supabase.co/functions/v1/send-sms`;
- clique em **Generate secret** e copie o valor (`v1,whsec_...`).

**5. Guarde os segredos:**

```bash
supabase secrets set SMSGO_KEY=sua-chave SEND_SMS_HOOK_SECRET='v1,whsec_...' APP_NAME='Nome do App'
```

`APP_NAME` abre a mensagem: `Nome do App: seu codigo de acesso e 123456. Nao compartilhe.`

**6. Ative o login por telefone** em **Authentication → Sign In / Providers → Phone**.

**7. Teste:** `supabase.auth.signInWithOtp({ phone: '+5511999990000' })`. A troca de telefone (`updateUser({ phone })`) também passa pelo hook, e o código vai para o número novo. Com a chave `test_`, o envio aparece como entregue no painel da SMSGo, sem SMS de verdade. Para ir ao ar, troque pela chave de produção e publique a função de novo.

## Prompt para o Lovable ou o Bolt

> Adicione login por telefone com código SMS usando o Supabase Auth (`signInWithOtp` com `phone` e depois `verifyOtp` com `type: 'sms'`). O telefone é brasileiro: aceite o número com DDD e envie no formato +55DDDNUMERO. Não use Twilio: o envio do SMS é feito pela Edge Function `send-sms` deste repositório (https://github.com/sms-go/smsgo-supabase-sms-hook), configurada como Send SMS Hook. Crie o arquivo `supabase/functions/send-sms/index.ts` com o conteúdo desse repositório, sem alterar.

Depois do Lovable criar a tela, faça os passos 3 a 6 acima no Supabase.

## Erros comuns

A mensagem aparece no erro do `signInWithOtp` e em **Edge Functions → send-sms → Logs**.

| Sintoma | Causa |
| --- | --- |
| `Assinatura do hook inválida` | `SEND_SMS_HOOK_SECRET` diferente do gerado no painel. Cole o valor inteiro, como o painel mostra. |
| `Invalid credentials` | `SMSGO_KEY` errada ou com espaço. |
| `Saldo insuficiente` | Conta sem crédito. Recarregue em smsgo.com.br. |
| O login falha por tempo | O Supabase dá 5 s ao hook. A função corta as chamadas em 4,5 s e devolve erro, mas o SMS pode já ter saído: confira em Envios no painel antes de pedir para reenviar. |

## Antes de abrir para o público

- O Supabase começa com **30 SMS por hora** no projeto inteiro. Aumente em **Authentication → Rate Limits**.
- Ligue o CAPTCHA em **Authentication → Attack Protection** e envie o `captchaToken` no `signInWithOtp`.
- Confira a validade do código (SMS OTP Expiry) no provedor Phone.

## Limites

- Só números do Brasil.
- O texto do SMS é fixo na função. Para mudar, edite a linha `sendSms(...)`.

Licença MIT.
