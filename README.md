# Loja Stars & Ateliê

Site estático (HTML/CSS/JS) conectado ao Supabase (projeto `stars-atelie-loja`).

## Publicar na Vercel
1. Crie um repositório no GitHub e envie todos os arquivos desta pasta (todos ficam na raiz, sem subpastas).
2. Em vercel.com → Add New → Project → importe o repositório.
3. Framework Preset: **Other**. Sem comando de build. Output Directory: deixe em branco (raiz). Clique em Deploy.

Alternativa sem GitHub: instale a Vercel CLI (`npm i -g vercel`), entre nesta pasta e rode `vercel --prod`.

## Depois de publicar (no painel do Supabase)
- Authentication → URL Configuration → **Site URL**: coloque o endereço da Vercel (ex.: https://stars-atelie.vercel.app) e adicione o mesmo em Redirect URLs. Sem isso, o link de confirmação de e-mail aponta para localhost.
- O envio de e-mails do Supabase gratuito é limitado (poucos por hora). Para a loja crescer, configure um SMTP próprio em Authentication → Emails, ou desative "Confirm email" se preferir.

## Primeiro acesso da administradora
Crie sua conta no site, abra **Minha conta** e clique em **Ativar painel de administração**. O botão só funciona uma vez: a primeira conta que ativar vira a dona da loja. Faça isso logo após publicar.

## Frete (Frenet)
A função `frete` (Supabase Edge Function) consulta o endereço pelo ViaCEP e cota o frete na Frenet.
1. Crie a conta em painel.frenet.com.br e ative as transportadoras que quer usar.
2. Copie o Token em Dados Cadastrais.
3. No Supabase: Edge Functions → Secrets → adicione `FRENET_TOKEN` com o token.
   Opcional: `FRENET_COMPRIMENTO`, `FRENET_LARGURA`, `FRENET_ALTURA` (cm da caixa; padrão 16 × 11 × 4).
Sem o token (ou se a Frenet falhar), o site usa a tabela de estimativa do Painel → Tabela de frete.
