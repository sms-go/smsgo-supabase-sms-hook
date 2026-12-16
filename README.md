# Login por SMS no Supabase com a SMSGo

Edge Function pronta para o **Send SMS Hook** do Supabase Auth: o código de login por telefone (`signInWithOtp({ phone })`) sai pela [SMSGo](https://smsgo.com.br), com rota de código e número brasileiro, sem Twilio.

Serve para apps feitos no **Lovable**, **Bolt** ou à mão, desde que usem o Supabase Auth.

## Como funciona

1. O Supabase gera o código e chama a função com o telefone e o código, assinados (Standard Webhooks).
2. A função confere a assinatura, troca a sua chave SMSGo por um token e envia o SMS pela rota de código.
3. A mensagem tem até 160 caracteres e não leva acento, então custa **1 crédito**.

## Instalação (10 minutos)

**1. Chave da SMSGo.** Crie a conta em [smsgo.com.br](https://smsgo.com.br) e copie a **SMSGo-key** em **Minha conta → API**. Para testar sem gastar crédito, use a chave que começa com `test_`: ela não envia de verdade.

**2. Copie a função** para o seu projeto: `supabase/functions/send-sms/index.ts`.

**3. Publique a função.** Ela roda sem JWT porque o Supabase Auth a chama antes de existir usuário logado:

```bash
supabase functions deploy send-sms --no-verify-jwt
```

**4. Ligue o hook.** Em **Authentication → Auth Hooks → Send SMS hook**, escolha **HTTPS**:
- URL: `https://<ref-do-projeto>.supabase.co/functions/v1/send-sms`;
- clique em **Generate secret** e copie o valor (`v1,whsec_...`).

**5. Guarde os segredos:**

```bash
supabase secrets set SMSGO_KEY=sua-chave SEND_SMS_HOOK_SECRET='v1,whsec_...' APP_NAME='Nome do App'
```

`APP_NAME` abre a mensagem: `Nome do App: seu codigo de acesso e 123456. Nao compartilhe.`

**6. Ative o login por telefone** em **Authentication → Sign In / Providers → Phone**.

**7. Teste:** `supabase.auth.signInWithOtp({ phone: '+5511999990000' })`. Com a chave `test_`, o envio aparece como entregue no painel da SMSGo, sem SMS de verdade. Troque pela chave de produção para ir ao ar.

## Prompt para o Lovable ou o Bolt

> Adicione login por telefone com código SMS usando o Supabase Auth (`signInWithOtp` com `phone` e depois `verifyOtp` com `type: 'sms'`). O telefone é brasileiro: aceite o número com DDD e envie no formato +55DDDNUMERO. Não use Twilio: o envio do SMS é feito pela Edge Function `send-sms` deste repositório (https://github.com/sms-go/smsgo-supabase-sms-hook), configurada como Send SMS Hook. Crie o arquivo `supabase/functions/send-sms/index.ts` com o conteúdo desse repositório, sem alterar.

Depois do Lovable criar a tela, faça os passos 3 a 6 acima no Supabase.

## Erros comuns

| Sintoma | Causa |
| --- | --- |
| `Assinatura do hook inválida` | `SEND_SMS_HOOK_SECRET` diferente do gerado no painel, ou sem o prefixo `v1,whsec_`. |
| `SMSGo recusou a chave` | `SMSGO_KEY` errada ou com espaço. |
| `Saldo insuficiente` | Conta sem crédito. Recarregue em smsgo.com.br. |
| O hook passa de 5 s | A primeira chamada depois de um deploy troca a chave pelo token. As seguintes reaproveitam o token. |

## Limites

- Só números do Brasil.
- O texto do SMS é fixo na função. Para mudar, edite a linha `sendSms(...)`.

Licença MIT.
