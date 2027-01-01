# Planejamento

Situação: **aguardando aprovação.** Nenhum código do produto foi escrito.

1. [Mapa de telas](01-mapa-de-telas.md)
2. [Modelo de dados](02-modelo-de-dados.md)
3. [Regras de permissão](03-permissoes.md)
4. [Plano por fases](04-plano-por-fases.md)

## Decisões em aberto

| # | Decisão | Recomendação | O que muda |
|---|---|---|---|
| 1 | Nome do produto | – | identificador nas lojas (definitivo após publicar), domínio, marca |
| 2 | Um app para todas as academias ou um por academia | **Um app**, com logo e cor da academia após o login | um por academia multiplica contas, publicações e manutenção |
| 3 | Quem cria a academia | **Você libera e convida o dono** | cadastro livre exige proteção contra abuso e cobrança da sua assinatura |
| 4 | Conta de pagamento | **Asaas, cada academia com a própria conta**; o dinheiro vai direto para ela | subcontas suas permitem comissão por transação, mas trazem avaliação regulatória e responsabilidade |
| 5 | Login de menores | **Menor de 13: só pelo responsável. De 13 a 17: login próprio opcional, autorizado e vinculado ao responsável** | consentimento, LGPD e ECA Digital |
| 6 | WhatsApp | **Começar abrindo a conversa com a mensagem pronta; API oficial na F5** | a API oficial é paga por mensagem; conexões não oficiais podem ter o número banido |
| 7 | Servidor | **Desenvolver localmente e criar um projeto Supabase novo, em São Paulo**, para você testar | pode ter custo mensal; confirmar o valor antes de criar |

## Assumido, salvo correção

- Entrada por e-mail com senha ou código; sem login por Google ou Apple no início.
- Cobrança separada por aluno, com opção de juntar a família.
- Limite do plano contado por semana, de segunda a domingo; editável.
- Confirmação automática de presença desligada.
- Excluir conta remove ou anonimiza dados pessoais, mas mantém os registros financeiros exigidos por lei.
- Vídeos por link de um serviço externo; hospedagem própria seria decidida na F6.
