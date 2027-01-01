# App de jiu-jitsu (nome provisório)

Gestão para academias de jiu-jitsu. Um só código para web, Android e iOS, com Expo e TypeScript.

- [Planejamento e decisões](docs/planejamento/README.md)

## Rodar

```bash
npm install
```

O app precisa de um Supabase. Para usar um local (exige Docker):

```bash
npx supabase start
```

Copie `.env.example` para `.env.local` e preencha com o endereço e a chave **pública** que o comando mostrou. Nunca use a chave secreta. Os e-mails do ambiente local aparecem em http://127.0.0.1:54324.

```bash
npm run web
```

Sem essa configuração, o app mostra um aviso com acesso à galeria de demonstração (`/galeria`).

### Liberar o acesso à central

Não existe botão para isso, de propósito. Depois que a pessoa criar a conta, rode no banco:

```sql
insert into administradores_plataforma select id from contas where email = 'pessoa@exemplo.com';
```

## Conferir

```bash
npm run typecheck
```

```bash
npm test
```

Isolamento entre academias, permissões e auditoria, direto no banco local:

```bash
# inclui 20 pedidos simultâneos disputando 5 vagas
npm run test:banco
```

### Testar o fluxo completo

Percorre o sistema no navegador como dono, gestor, administrador, professor, recepção, responsável e aluno, incluindo turmas, agenda, matrícula online, presença, graduação, financeiro e caixa, em telas de 320 a 1366 px. Não rode `acesso` junto com outro roteiro: ele suspende a academia mais nova pela central. Cria contas de teste e só funciona com o Supabase local. Precisa do Playwright e do `psql`, e do conteúdo de `dist` (gerado por `npm run build:web`) servido em http://localhost:4173, com todas as rotas caindo em `index.html`.

```bash
npm run test:navegador
```

## Organização

| Pasta | Conteúdo |
|---|---|
| `src/tema` | cores, tipografia, espaçamentos e contraste |
| `src/ui` | componentes usados em todas as telas |
| `src/app` | rotas |
| `src/telas` | telas usadas em mais de uma rota |
| `src/dados` | sessão, consultas, erros e validações |
| `supabase` | tabelas, regras de acesso, funções e testes do banco |
| `src/galeria` | galeria do design system, com dados de demonstração |
| `testes` | testes automáticos |
