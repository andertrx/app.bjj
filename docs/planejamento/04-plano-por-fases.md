# 4. Plano por fases

## Base técnica

| Assunto | Escolha | Motivo |
|---|---|---|
| App | Expo SDK 58, Expo Router, TypeScript estrito | versão estável atual; a 59 ainda está em teste |
| Dados no app | TanStack Query com cache no aparelho | estados de carregamento e uso sem internet |
| Formulários | React Hook Form + Zod | mesma validação na tela e nas funções |
| Visual | componentes próprios com tokens; Reanimated | identidade própria, igual na web e no celular |
| Servidor | Supabase: funções SQL e Edge Functions | regra única para todos os aparelhos |
| Tarefas automáticas | agendador do Supabase | aulas, cobranças, lembretes, risco |
| Testes | pgTAP (banco), Jest (app), Playwright (web), Maestro (celular) | cobre regra, tela e fluxo completo |
| Publicação | EAS (lojas); Vercel (web), Cloudflare depois | gera o app de iPhone sem precisar de Mac |

Pagamento, e-mail e WhatsApp ficam atrás de uma interface própria, para trocar de fornecedor sem mexer nas regras.

## Fase 1 — Base

**Etapa 1.1, com parada para sua aprovação visual:** design system. Cores nos dois temas, tipografia, espaçamentos, ícones, componentes, estados e o **componente de faixa**, numa galeria navegável. Ajustar o visual aqui é barato; depois de 40 telas, não.

**Etapa 1.2:** login, cadastro de academia, central, convites, unidades, papéis, permissões, auditoria, configurações de identidade, minha conta, exclusão de conta e consentimentos.

- *Cuidado:* se a cor escolhida pela academia não tiver contraste suficiente, o sistema ajusta o tom do texto e avisa.
- *Situação:* construída e testada no ambiente local. Falta ligar ao projeto Supabase definitivo, configurar o envio de e-mails e testar em aparelhos Android e iPhone.
- *Ajuste:* os formulários desta etapa são curtos e dispensaram React Hook Form e Zod. A matrícula também ficou sem eles: cada passo tem poucos campos, e quem decide o que é válido é o servidor.
- *Pronto quando:* duas academias convivem, cada perfil entra na sua área, o dono altera uma permissão e o efeito é imediato, e o teste de isolamento passa.

## Fase 2 — Alunos e agenda

Alunos, responsáveis, documentos, saúde, importação por planilha, matrícula online, modalidades, turmas, grade, reservas e lista de espera.

| Etapa | Conteúdo | Situação |
|---|---|---|
| 2.1 | alunos, responsáveis, situação da matrícula, observações, permissões por função | pronta e testada no ambiente local |
| 2.2 | turmas, professores, grade semanal, aulas, reservas e lista de espera; professor passa a ver os alunos das turmas dele | pronta e testada no ambiente local |
| 2.3 | matrícula online com consentimento, saúde (PAR-Q), documentos, foto, importação por planilha, acesso do aluno e do responsável, reserva feita por eles | pronta e testada no ambiente local |

A saúde ficou para a 2.3 porque esse dado exige autorização do aluno ou do responsável, colhida na própria matrícula.

- *Falta conferir:* os textos de autorização são rascunho até a revisão de um advogado, e as perguntas de saúde, até a de um profissional da área.
- *Fica para a fase 5:* avisar por e-mail ou push sobre matrícula aprovada, aula cancelada e vaga aberta. Por enquanto a resposta aparece ao abrir o sistema.

- *Pronto quando:* uma mãe matricula dois filhos pelo celular, a recepção aprova, e ela reserva a aula dos dois. Duas pessoas disputando a última vaga: só uma consegue.

## Fase 3 — Tatame

Check-in por QR e botão, chamada (também sem internet), regras de atraso e limite, graduação, aptos, certificado, jornada e calendário. Modelos iniciais de jiu-jitsu adulto e infantil, marcados "a conferir com a sua federação".

| Etapa | O que entra | Situação |
|---|---|---|
| 3.1 | check-in por botão e QR, chamada com e sem internet, regras de presença, limite por semana, calendário, presenças do dia | pronta e testada no ambiente local; falta testar em Android e iPhone |
| 3.2 | graduação: faixas e exigências, aptos, registro, certificado, jornada; plano e resumo da aula | pronta e testada no ambiente local; falta testar em Android e iPhone e conferir os modelos de faixas com a federação |

- *Pronto quando:* check-in em até 2 toques, chamada em até 3, e a presença confirmada aproxima o aluno da próxima faixa.
- *Observação:* o limite por plano entra aqui como regra e passa a valer com os planos da fase 4.

## Fase 4 — Financeiro em modo de teste

Planos, contratos, descontos, cobranças, Pix, cartão recorrente, boleto, baixa por aviso do provedor, dinheiro, comprovantes, estorno, multa, juros, carência, bloqueio, despesas, caixa, fluxo, relatório e exportação.

| Etapa | O que entra | Situação |
|---|---|---|
| 4.1 | planos, contratos, descontos, mensalidades automáticas, cobrança avulsa, baixa manual, comprovantes, estorno, multa, juros, carência, bloqueio | pronta e testada no ambiente local; falta testar em Android e iPhone |
| 4.2 | despesas, caixa, fluxo, relatório mensal, recibo, exportação em CSV e PDF | pronta e testada no ambiente local; falta testar em Android e iPhone |
| 4.3 | Pix, cartão recorrente e boleto pelo Asaas, baixa por aviso validado, devolução, conferência diária | pronta e testada contra um Asaas simulado, que segue a documentação oficial; **falta testar na conta de teste real do Asaas**, com chave e endereço público |

Multa e juros nascem desligados e têm teto de 2% e 1% ao mês; a academia só deve ligar se estiverem no contrato com o aluno. O teto precisa da conferência do advogado.

- *Pronto quando:* o ciclo completo funciona no ambiente de teste, um aviso repetido não gera baixa dupla e um aviso falso é recusado.

## Fase 5 — Relacionamento

Início completo do aluno e do responsável, push, e-mail, WhatsApp, comunicados, lembretes, fila de risco e contatos.

| Etapa | O que entra | Situação |
|---|---|---|
| 5.1 | comunicados com público, agendamento e alcance; avisos dentro do app (aula cancelada, vaga, graduação, pagamento); Início completo do aluno e do responsável | pronta e testada no ambiente local; falta testar em Android e iPhone |
| 5.2 | fila de risco, mensagem pronta aberta no WhatsApp da própria pessoa, registro do contato e do resultado, contatos na ficha, aviso no Início, regra e textos ajustáveis | pronta e testada no ambiente local; falta testar o WhatsApp em Android e iPhone |
| 5.3 | lembretes automáticos, modelos, e-mail e push, com horário permitido e preferências por canal; WhatsApp oficial só se for contratado | pronta e testada com serviços simulados; para enviar de verdade, faltam o serviço de e-mail e as contas Apple e Google. WhatsApp oficial não entrou |

Como ligar o e-mail e as notificações: [supabase/README.md](../../supabase/README.md).

- *Cuidado:* limite de horário para envio, respeito à preferência de cada pessoa e nenhum envio repetido.

## Fase 6 — Loja e conteúdo

Loja com estoque, vídeos por faixa, eventos e competições.

| Etapa | O que entra | Situação |
|---|---|---|
| 6.1 | produtos com tamanho, cor e foto; estoque com entrada, contagem e perda; loja no app; venda no balcão; separar, entregar, trocar e devolver; cancelamento automático sem pagamento | pronta e testada no ambiente local; falta testar em Android e iPhone |
| 6.2 | vídeos por modalidade e faixa, incluídos para alunos; link do YouTube ou Vimeo, assunto, rascunho e vídeos no Início | pronta e testada no ambiente local, com o YouTube simulado; falta tocar um vídeo de verdade no navegador, em Android e iPhone |
| 6.3 | seminários, encontros e competições; inscrição grátis ou paga, vagas, prazo e idade; presença, medalhas na ficha, avisos de mudança, véspera e cancelamento | pronta e testada no ambiente local; falta testar em Android e iPhone |

- *Limites da 6.1:* vende só para alunos cadastrados, com retirada na academia. A troca é por outro tamanho ou cor de mesmo preço. Devolver só uma parte do pedido é manual: estorno parcial na cobrança e entrada no estoque.

- *Limite da 6.2:* vídeo “não listado” não aparece nas buscas, mas abre para quem tiver o link. Hospedagem própria, que fecha isso, tem custo mensal e fica para quando for decidida.
- *Limites da 6.3:* só alunos cadastrados se inscrevem; não há lista de espera; a inscrição oficial na federação é feita no site do organizador. Devolver dinheiro de evento cancelado é sempre uma decisão da academia, em cada cobrança.
- *Cuidado:* vídeos incluídos para alunos, **sem venda avulsa no app**. Conteúdo digital vendido no app exige a compra própria da Apple e do Google.

## Fase 7 — Lançamento

| Etapa | O que entra | Situação |
|---|---|---|
| 7.1 | revisão de segurança, acessibilidade e desempenho, com testes permanentes | pronta e testada no ambiente local; falta repetir no projeto de verdade e em aparelhos |
| 7.2 | política de privacidade, termos e [materiais das lojas](../../lojas/README.md): ícone, abertura, textos, capturas, respostas dos formulários e página de exclusão de conta | pronta como rascunho; faltam nome, dados da empresa, e-mail de privacidade e revisão do advogado |
| 7.3 | publicação na web, Google Play e App Store | a fazer; depende do Supabase ligado e das contas Apple, Google e Expo |

O que a 7.1 deixou valendo:

- *Invasão:* um teste chama todas as funções do servidor com os códigos de outra academia, e também como aluno e professor tentando o que não é deles. Função nova entra sozinha no teste e reprova se não for recusada ou prevista.
- *Senha:* trocar a senha exige a atual. Recuperar a senha tira a conta dos outros aparelhos.
- *Site:* só carrega programas próprios e só conversa com o Supabase, o YouTube e o Vimeo.
- *Acessibilidade:* toda tela conferida pelos roteiros passa pelas regras automáticas do WCAG 2.2 AA. Elas não substituem o teste com VoiceOver e TalkBack em aparelhos.
- *Volume:* cinco academias com 600 alunos e um ano de histórico cada. Toda consulta responde em até meio segundo e toda tela em até quatro, na máquina de testes.
- *Dependências:* os avisos abertos do `npm audit` estão em ferramentas de montagem e de teste, ou na leitura de SVG em texto, que o app não usa. Rever antes de publicar.

## Preço do sistema para as academias

Todas as funções liberadas; o preço acompanha os alunos ativos. Trancados e inativos não contam.

- *Tabela e período grátis:* ficam na Central e mudam por lá. Começa com R$ 79 (até 49 alunos), R$ 119 (50 a 99), R$ 179 (100 a 199), R$ 279 (200 a 399) e R$ 397 (400 ou mais), com 30 dias grátis.
- *Mudança de faixa:* sobe só depois de dois meses fechados seguidos acima, e fica na menor das duas faixas. Desce já no primeiro mês menor. Cadastrar aluno nunca é bloqueado.
- *Exceções por academia:* valor combinado com ou sem prazo, plano anual (paga 10 meses) e isenta. Demonstração e suspensas ficam fora da conta.
- *Cobrança:* criada à mão no Asaas da plataforma. A Central avisa quando criar, mudar ou encerrar, mas não sabe quem pagou. Automatizar quando o número de academias justificar.
- *Quem vê:* só a administração vê as academias; cada dono vê o próprio preço, no site. Nos aplicativos das lojas a tela não aparece, por causa das regras de assinatura delas.

## Cobrança de atrasados

Em Financeiro, Cobrar atrasados. Uma linha por quem paga, somando todas as cobranças vencidas com multa e juros.

- *Fila:* promessa vencida primeiro, depois o atraso mais antigo. Comprovante em análise fica de fora. Só vale conversa feita depois do vencimento da dívida atual.
- *Contato:* a mensagem sai do WhatsApp da própria pessoa, que confirma o envio. Cada contato guarda resultado e data: o dia prometido ou quando falar de novo.
- *Lembrete automático:* para enquanto houver promessa de pé e volta quando ela vence.
- *Quem vê:* quem pode ver cobranças. O telefone exige também a permissão de contato; professor só vê o de quem paga por aluno dele.
- *Dados pessoais:* as conversas saem na cópia de dados da pessoa e são apagadas com a ficha do aluno.
- *Precisa de você:* mostra promessas vencidas e atestados vencidos há até 90 dias ou que vencem em 15.

## Interessados e aula experimental

Quem procurou a academia e ainda não é aluno: nome, WhatsApp, origem, dia da experimental, observação e quando falar de novo. Sem funil em colunas.

- *Falar agora:* quem nunca foi chamado, quem tem retorno para hoje e quem tem experimental hoje ou sem resposta. Depois da aula, marcar "veio" ou "faltou" traz a pessoa de volta com a mensagem certa.
- *Na chamada:* a recepção escolhe a aula, e o nome aparece para quem dá a aula, que responde "veio" ou "faltou". O professor vê só o nome. Se a aula for cancelada ou sair da grade, a pessoa volta para falar agora, para remarcar. A resposta precisa de internet.
- *Formulário público:* link sem login, desligado até a academia abrir. Pede nome, WhatsApp, origem, para quem é e a turma (opcional). Limite por endereço de internet (15 por hora) e por academia (60 por hora, 200 por dia), no servidor; o endereço é guardado embaralhado e some em um dia. Não revela quem já está na lista. O aviso de privacidade fica na própria página; falta citar o formulário na política, na revisão com o advogado.
- *Fim:* cadastrar como aluno já leva nome e telefone para a ficha; quem não fechou fica com o motivo e pode ser chamado de novo.
- *De onde vêm:* nos últimos 90 dias, quantos procuraram, fizeram a experimental e viraram alunos, por origem.
- *Quem vê:* permissão própria. Dono sempre; gestor e recepção já começam com ela; professor, só se o dono liberar.
- *Dados pessoais:* o telefone sai daqui quando a pessoa vira aluno. Encerrados somem em seis meses e parados há um ano também. Dá para apagar na hora, a pedido.

Testes automáticos são escritos **dentro** de cada fase. A fase 7 revisa o conjunto.

## Ao fim de cada fase você recebe

O que testar, passo a passo por perfil; acesso à versão web; resultado dos testes; e a lista do que ficou pendente.

## O que depende de você

| O quê | Quando |
|---|---|
| Conta Apple Developer e conta Google Play. No nome da empresa, ambas pedem verificação de documentos, que pode demorar: vale começar cedo | antes da F7; ideal já na F1 |
| Conta de teste no provedor de pagamento | início da F4 |
| Número e conta empresarial, se for usar WhatsApp oficial | início da F5 |
| Advogado para termos, política de privacidade e regras de menores | antes do lançamento |
| Conferência dos modelos de graduação por um professor responsável | F3 |

## Riscos e pontos não confirmados

- **Menores (ECA Digital, Lei 15.211/2025).** Em vigor desde 17/03/2026. Vale para aplicativos direcionados a crianças e adolescentes ou de "acesso provável" por eles. O art. 24 pede vínculo da conta de menores de até 16 anos com a do responsável. O texto deixa dúvida se isso se limita a redes sociais. O plano adota o caminho mais protetivo, mas a interpretação precisa de advogado.
- **Graduação.** O site da IBJJF não está acessível neste ambiente. Buscas na internet confirmam idades mínimas (azul e roxa 16, marrom 18, preta 19) e tempos mínimos (azul 2 anos, roxa 1 ano e meio, marrom 1 ano), mas o regulamento não foi lido inteiro. Faixas infantis, graus da preta e faixas acima dela **não foram conferidos**. A quantidade de aulas é sugestão nossa. O app mostra o aviso até a academia marcar que conferiu.
- **Asaas.** Construído a partir da documentação oficial (docs.asaas.com). A confirmar na conta de teste real: se a página de pagamento devolve o código do cartão para as próximas cobranças (em produção, o Asaas precisa liberar a tokenização), o valor mínimo por forma de pagamento (usamos R$ 5,00) e o Pix em cobrança que aceita várias formas. As tarifas são as da conta de cada academia.
- **Endereços.** O teste real precisa de `api-sandbox.asaas.com` liberado na rede e do Supabase publicado, para o Asaas conseguir enviar os avisos.

- **Planos gratuitos.** O Supabase gratuito pausa projetos sem uso e não serve para academias reais. O plano Hobby da Vercel é só para uso não comercial. Os dois precisam de plano pago antes do lançamento.
- **Cloudflare na frente da Vercel.** Dois serviços de entrega em sequência podem atrapalhar o cache em vez de acelerar. Antes de conectar, vale decidir entre usar só o DNS da Cloudflare ou hospedar a web direto nela.

## Fora do escopo

### Esportes

Judô e muay thai entraram no mesmo sistema: o dono escolhe o esporte ao criar a academia, e a graduação vem pronta.

- *Judô:* regulamento de faixas e graus da CBJ (edição 2021). Duas trilhas: quem começou criança segue todas as faixas; quem começou com 16 anos ou mais não tem exigência nas básicas. Não coberto: 1 ano de marrom para quem tem mais de 20 (o professor justifica).
- *Muay thai:* duas escalas, CBMTT (16 khans, com tempo mínimo) e CBMT (11 cordas, sem prazo publicado). Fontes: Wikipédia e guias do setor, não o documento das confederações. Conferir com elas.
- *Troca:* o dono troca o esporte até informar a primeira graduação.
- *Falta:* os textos legais ainda falam só em jiu-jitsu (revisão com o advogado).

### Aviso de pedido pelo formulário

Feito em 02/01/2027. Quem tem a permissão de cuidar de interessados recebe no sino, e por e-mail e celular quando esses canais estiverem ligados. O aviso não leva nome nem telefone. Pedidos seguidos viram um aviso só, até ser lido ou passar uma hora.

Não estavam no pedido e não serão feitos sem você pedir: nota fiscal de serviço (NFS-e), comissão de professores, catraca, e chat entre alunos. Nota fiscal e comissão podem entrar depois sem refazer o modelo.
