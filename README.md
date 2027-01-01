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
# inclui a tentativa de invasão por todas as funções e as disputas simultâneas por vaga, peça e inscrição
npm run test:banco
```

### Testar o fluxo completo

Percorre o sistema no navegador como dono, gestor, administrador, professor, recepção, responsável e aluno, incluindo turmas, agenda, matrícula online, presença, graduação, financeiro, caixa, loja, vídeos e eventos, em telas de 320 a 1366 px. Não rode `acesso` junto com outro roteiro: ele suspende a academia mais nova pela central. Cria contas de teste e só funciona com o Supabase local. Precisa do Playwright e do `psql`, e do conteúdo de `dist` (gerado por `npm run build:web`) servido por `node testes/site.js`, que usa os mesmos cabeçalhos de proteção da Vercel. Cada tela conferida também passa pelas regras automáticas de acessibilidade (WCAG 2.2 AA). O último roteiro, `volume`, cria cinco academias com 600 alunos cada, mede o servidor, abre todas as telas do dono e apaga a carga no fim.

```bash
npm run test:navegador
```

## Documentos legais e lojas

Os textos ficam em `legal/` e os dados da empresa em `src/dados/identidade.json`. Não edite as migrações de termos: depois de mudar um texto, gere outra versão. Quem já usa o sistema lê e aceita de novo o que mudou.

```bash
npm run legal -- 2027-03
```

Sem a versão, o comando lista o que falta para lançar. Ícones: `npm run icones`. Capturas das lojas: `npm run capturas`. O passo a passo está em [lojas/README.md](lojas/README.md).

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
| `legal` | política de privacidade, termos e autorizações |
| `lojas` | textos, imagens e respostas para a Apple e o Google |
| `assets` | ícones e tela de abertura |
| `scripts` | geradores dos documentos e das imagens |

## Pagamentos pelo Asaas

As funções em `supabase/functions` falam com o Asaas: `asaas` (pedidos do app), `asaas-aviso` (avisos de pagamento) e `asaas-agendado` (cancela, confere e cobra cartões, a cada 15 minutos). A chave de cada academia é colada pelo dono em Ajustes, Receber pelo app, e fica no cofre do Supabase.

Para testar na máquina, com um Asaas simulado (só existe nos testes):

```bash
node testes/asaas-simulado.js
```

```bash
npx supabase functions serve --env-file testes/funcoes.env
```

```bash
node testes/servidor.js
```

Não publique `testes/funcoes.env`: sem ele, as funções usam o endereço verdadeiro do Asaas.
