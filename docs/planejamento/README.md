# Planejamento

Situação: **aprovado, fase 1 em andamento.** Etapa 1.1 (design system) pronta para aprovação visual.

1. [Mapa de telas](01-mapa-de-telas.md)
2. [Modelo de dados](02-modelo-de-dados.md)
3. [Regras de permissão](03-permissoes.md)
4. [Plano por fases](04-plano-por-fases.md)

## Decisões tomadas

| Assunto | Decisão |
|---|---|
| Modalidade | **Só jiu-jitsu.** Judô e muay thai virão como aplicativos separados, depois; talvez unificados no futuro |
| Academias | Multi-tenant. Cada academia tem o próprio espaço, isolado, com logo e cor. O dono do sistema acompanha tudo pela central |
| Pagamento | Começar com Asaas; a escolha final fica para a fase 4 |
| Servidor | Projeto Supabase novo em São Paulo, criado no início da etapa 1.2 |
| Publicação web | Vercel por enquanto; Cloudflare depois |

## Ainda em aberto

| Assunto | Situação | Precisa estar decidido |
|---|---|---|
| Nome | usando "nome provisório" | antes de publicar nas lojas |
| Forma do aplicativo de cada academia | **entendido como** um app só nas lojas, em que cada academia vê a própria marca. A alternativa é um app por academia nas lojas, com publicação e manutenção separadas | antes da fase 7; não muda o banco |
| Quem cria a academia | entendido como: a pessoa se cadastra e a academia nasce; você vê e pode suspender pela central | início da etapa 1.2 |
| Login de menores | recomendado: menor de 13 só pelo responsável; de 13 a 17 opcional e vinculado | início da etapa 1.2 |
| WhatsApp | recomendado: abrir a conversa pronta; API oficial depois | fase 5 |

## Assumido, salvo correção

- Entrada por e-mail com senha ou código; sem login por Google ou Apple no início.
- Cobrança separada por aluno, com opção de juntar a família.
- Limite do plano contado por semana, de segunda a domingo; editável.
- Confirmação automática de presença desligada.
- Excluir conta remove ou anonimiza dados pessoais, mas mantém os registros financeiros exigidos por lei.
- Vídeos por link do YouTube ou do Vimeo, sem custo (feito assim na 6.2). Hospedagem própria continua possível, com custo mensal.
