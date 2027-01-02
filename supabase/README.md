# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Ligar e-mails e notificações

A função `mensagens` envia o que está na fila. O banco a chama quando há algo para sair.

1. Publique as funções: `supabase functions deploy`.
2. Guarde as variáveis da função (`supabase secrets set NOME=valor`). Nunca coloque chaves no repositório.
   - `EMAIL_CHAVE`: chave do Resend. Para usar outro fornecedor, mude só `enviarEmail` em `functions/mensagens/index.ts`.
   - `EMAIL_REMETENTE`: só o endereço, de um domínio verificado no fornecedor.
   - `SITE_URL`: endereço do app na web, usado nos links.
   - `EXPO_CHAVE`: opcional, se o projeto no Expo exigir chave para enviar notificações.
   - Não configure `EMAIL_URL_TESTE`, `PUSH_URL_TESTE`, `ASAAS_URL_TESTE` nem `FUNCOES_URL` em produção: servem para os testes.
3. Diga ao banco onde estão as funções, no editor de SQL. Se o Asaas já foi conectado por alguma academia, isso já está feito.

   ```sql
   select vault.create_secret('https://SEU-PROJETO.supabase.co/functions/v1', 'funcoes_url')
   where not exists (select 1 from vault.secrets where name = 'funcoes_url');
   ```

4. Os canais aparecem como ligados na próxima hora cheia. Sem as três variáveis de e-mail, só as notificações ficam ligadas.
5. Para as notificações, o app precisa do `projectId` do Expo em `app.json` (`extra.eas.projectId`) e das credenciais da Apple e do Google cadastradas lá. Sem isso, a tela diz que ainda não está disponível.

## Segurança antes de abrir para academias

O `config.jsonc` vale só para o ambiente local. No projeto de verdade, confira no painel do Supabase:

1. Autenticação: exigir confirmação do e-mail, pedir a senha atual para trocar a senha, senha com pelo menos 8 caracteres, recusar senhas vazadas (plano pago) e os limites de tentativas. Os limites altos do arquivo local são só para os testes.
2. API: expor somente o esquema `public`.
3. Em `vercel.json`, troque `https://*.supabase.co` e `wss://*.supabase.co` pelo endereço do projeto, para o site só conversar com ele.

## Conferir se o projeto de verdade está igual ao local

Rode `supabase/conferir.sql` nos dois bancos e compare. Cada linha resume uma parte do banco (funções, tabelas, regras de acesso, tarefas). Qualquer diferença aparece no código da linha.

## Projeto em uso

Projeto `rjjhhhrelghnootepovx` (organização Bjj Crm, São Paulo). O site da Vercel usa as variáveis `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_KEY` (chave pública), e o `vercel.json` só deixa o site falar com esse endereço. Ao trocar de projeto, mude os dois e também `testes/site.js`.

As quatro funções publicadas apontam para o código deste repositório em uma versão fixa. Mudar o código aqui não muda o que está no ar: é preciso publicar de novo.

### Login neste projeto: o que só se muda no painel

- Sem serviço de e-mail próprio (SMTP), o Supabase só envia para quem é membro da organização. Até lá, crie as contas de teste em Authentication > Users > Add user, com a opção de confirmar o e-mail automaticamente.
- O app pede um código de 6 números. Em Authentication, ajuste o tamanho do código para 6 (o padrão é 8) e cole `templates/codigo.html` nos modelos de confirmação, troca de senha e entrada por código, com os assuntos do `config.jsonc`.
- Endereço do site (Site URL): o da Vercel. Senha com pelo menos 8 caracteres e pedido da senha atual para trocar.

### Endereço provisório

`academia.backstageflow.com.br` mostra a publicação de produção na Vercel e abre sem login. Enviar código para o GitHub só atualiza a prévia (também em `bjj.backstageflow.com.br`, protegida): a produção é publicada à parte. Ao trocar pelo domínio final, mude também o Site URL, o remetente do e-mail (SMTP) e a variável `SITE_URL` das funções, e avise que links e QR Codes antigos precisam ser refeitos.
