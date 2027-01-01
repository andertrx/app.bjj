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
