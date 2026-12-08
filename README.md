# Loja Stars & Ateliê

Site estático (HTML/CSS/JS) conectado ao Supabase (projeto `stars-atelie-loja`).

## Publicar na Vercel
1. Crie um repositório no GitHub e envie esta pasta inteira (index.html, app.js, style.css, config.js, img/, vendor/).
2. Em vercel.com → Add New → Project → importe o repositório.
3. Framework Preset: **Other**. Sem comando de build. Output Directory: deixe em branco (raiz). Clique em Deploy.

Alternativa sem GitHub: instale a Vercel CLI (`npm i -g vercel`), entre nesta pasta e rode `vercel --prod`.

## Depois de publicar (no painel do Supabase)
- Authentication → URL Configuration → **Site URL**: coloque o endereço da Vercel (ex.: https://stars-atelie.vercel.app) e adicione o mesmo em Redirect URLs. Sem isso, o link de confirmação de e-mail aponta para localhost.
- O envio de e-mails do Supabase gratuito é limitado (poucos por hora). Para a loja crescer, configure um SMTP próprio em Authentication → Emails, ou desative "Confirm email" se preferir.

## Primeiro acesso da administradora
Crie sua conta no site, abra **Minha conta** e clique em **Ativar painel de administração**. O botão só funciona uma vez: a primeira conta que ativar vira a dona da loja. Faça isso logo após publicar.

## Frete
A função `frete` (Supabase Edge Function) consulta o endereço pelo ViaCEP e:
- com contrato Correios: usa a API oficial de preço e prazo. Configure em Supabase → Edge Functions → Secrets:
  `CORREIOS_USUARIO`, `CORREIOS_CODIGO_ACESSO`, `CORREIOS_CARTAO_POSTAGEM` (opcionais: `CORREIOS_COD_PAC`, `CORREIOS_COD_SEDEX`).
- sem contrato: usa a tabela de estimativa por região, editável no Painel → Frete.
