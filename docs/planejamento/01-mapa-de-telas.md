# 1. Mapa de telas

`F1` a `F7` indicam a fase em que a tela fica pronta. Uma tela só aparece no menu quando funciona; até lá ela não existe no app.

## Como a navegação se adapta

| | Celular (até 767 px) | Tablet (768–1099 px) | Computador (1100 px ou mais) |
|---|---|---|---|
| Navegação | 5 abas embaixo | menu lateral só com ícones | menu lateral completo |
| Listas | cartões | tabela compacta | tabela com filtros e seleção em lote |
| Detalhe | tela inteira | tela inteira | painel ao lado da lista |
| Formulário curto | folha que sobe de baixo | janela central | janela central |

As rotas são as mesmas em todos os formatos, então um link aberto no computador também abre no app.

## Acesso (todos)

| Tela | O que faz | Fase |
|---|---|---|
| Entrar | e-mail e senha, ou código por e-mail | F1 |
| Criar minha academia | cadastro do dono e da academia, com nome, cidade, logo e cor | F1 |
| Recuperar senha | envio de código e nova senha | F1 |
| Convite | aceita convite da academia e cria o acesso | F1 |
| Escolher academia e perfil | só aparece para quem tem mais de um vínculo | F1 |
| Consentimentos | termos, privacidade e uso de imagem, com versão e data | F1 |
| Primeiro acesso guiado | um roteiro por perfil; pode pular e retomar | F1, completado a cada fase |
| Matrícula `/matricula/{código}` | aberta por link ou QR; mostra a academia sem login e pede uma conta para enviar | F2 |
| Conferir certificado `/c/{código}` | página pública que confirma se um certificado é válido | F3 |
| Minha conta | dados, senha, aparelhos, tema, reduzir movimento, exportar dados, excluir conta | F1 |

## Dono e gestor

Abas no celular: **Painel · Alunos · Agenda · Financeiro · Mais**

| Área | Telas | Fase |
|---|---|---|
| Painel | sete indicadores. Cada um abre a lista já filtrada: ativos, recebido no mês, a receber, inadimplência, presenças do dia, em risco, aptos a graduar | cada número entra com a fase que gera o dado: F2, F3, F4, F5 |
| Alunos | lista com busca, filtros e seleção em lote | F2 |
| Ficha do aluno | resumo, responsáveis, turmas, documentos, histórico | F2 |
| | presença e graduação · financeiro · contatos de retenção | F3 · F4 · F5 |
| Importar alunos | planilha com prévia, apontamento de erros e confirmação | F2 |
| Matrículas | pedidos pendentes, aprovar, recusar com motivo; gerar link e QR | F2 |
| Turmas | turmas, vagas, professores, lista de espera | F2 |
| Grade semanal | visão da semana, mudança de horário, cancelamento, professor substituto, feriado | F2 |
| Graduação | modelos, níveis, cores, graus e exigências; prévia da faixa enquanto edita | F3 |
| Financeiro: resumo | recebido, previsto, atrasado, resultado do mês | F4 |
| Financeiro: cobranças | lista, detalhe, nova cobrança, baixa manual, cancelar, estornar | F4 |
| Financeiro: comprovantes | fila de comprovantes enviados para aprovar ou recusar | F4 |
| Financeiro: planos e descontos | planos, limites de treino, desconto família, bolsas | F4 |
| Financeiro: despesas | lançamento, recorrência, categorias, anexo | F4 |
| Financeiro: caixa e fluxo | abrir e fechar caixa, diferença, fluxo realizado e previsto | F4 |
| Financeiro: relatório mensal | fechamento, comparação com o mês anterior, exportar CSV e PDF | F4 |
| Retenção | fila de risco, mensagem pronta, registro do contato e resultado | F5 |
| Comunicados | escrever, escolher público, agendar, ver alcance | F5 |
| Mensagens prontas e lembretes | modelos com variáveis, canal, horário e regra de envio | F5 |
| Loja | produtos, variações por tamanho e cor, estoque, pedidos, entrega | F6 |
| Vídeos · Eventos · Competições | cadastro, público, inscrições e resultados | F6 |
| Configurações | identidade (logo e cor), unidades, dados da academia | F1 |
| | equipe, convites e permissões · auditoria | F1 |
| | regras de presença · graduação · cobrança · canais de mensagem | F3 · F3 · F4 · F5 |

## Recepção (opcional)

Abas: **Hoje · Alunos · Agenda · Cobranças · Mais**

Usa as mesmas telas do gestor, limitadas pelas permissões. A tela própria é **Hoje** (F2, completada na F3 e F4): aulas do dia, quem está chegando, matrículas a aprovar e pagamentos a receber no balcão.

## Professor

Abas: **Hoje · Turmas · Alunos · Graduação · Mais**

| Tela | O que faz | Fase |
|---|---|---|
| Hoje | próxima aula em destaque e botão **Iniciar chamada**; demais aulas do dia | F2 (agenda), F3 (chamada) |
| Chamada | check-ins pendentes no topo, confirmar todos, incluir quem esqueceu, recusar, encerrar | F3 |
| QR da aula | código em tela cheia que se renova sozinho | F3 |
| Ficha rápida | faixa, frequência, alerta de saúde autorizado, observações | F3 |
| Turmas | alunos da turma, frequência, plano e resumo da aula | F2, F3 |
| Alunos | busca entre os alunos das turmas dele | F2 |
| Aptos a graduar | quem cumpre as exigências e quem está perto, com o que falta | F3 |
| Registrar graduação | individual ou em lote, faixa ou grau, data, observação, certificado | F3 |

**Chamada em 3 toques:** Iniciar chamada → Confirmar todos → Encerrar.
Sem internet, a chamada continua no aparelho e é enviada quando a conexão volta. A tela mostra claramente o que ainda não foi enviado.

## Aluno

Abas: **Início · Agenda · Jornada · Pagamentos · Mais**

| Tela | O que faz | Fase |
|---|---|---|
| Início | botão grande de check-in, próxima aula, faixa com progresso, situação da mensalidade | F3, F4 |
| Ler QR | câmera abre direto no leitor | F3 |
| Agenda | aulas da semana, reservar, cancelar, lista de espera | F2 |
| Presenças | calendário do mês, total e sequência | F3 |
| Jornada | linha do tempo de faixas e graus, o que falta para o próximo, certificados | F3 |
| Pagamentos | próxima cobrança, pagar por Pix, cartão ou boleto, enviar comprovante, recibos | F4 |
| Cartão automático | autorizar e retirar, em Pagamentos; o cartão é digitado na página do Asaas | F4 |
| Avisos | comunicados e notificações, com preferências por canal | F5 |
| Minha ficha | dados, documentos, saúde, consentimentos | F2 |
| Vídeos · Loja · Eventos · Competições | conteúdo por faixa, compras, inscrições | F6 |

**Check-in em 2 toques:** um toque quando há uma única aula possível; dois quando é preciso escolher a aula. Quando não é permitido, o botão já mostra o motivo e o que fazer.

## Responsável

Mesmas abas do aluno, com um seletor de dependente fixo no topo. A tela **Família** (F2, com valores na F4) reúne próxima aula, presença da semana e mensalidade de todos. Se o responsável também treina, ele aparece no seletor como mais um perfil.

## Central (você, dono do sistema)

Área só sua, para acompanhar todas as academias.

| Tela | O que faz | Fase |
|---|---|---|
| Academias | lista de quem se cadastrou, situação, suspender e reativar, uso (quantidade de alunos e unidades) | F1 |

Este perfil **não** enxerga alunos, pagamentos nem dados de saúde das academias.

## Estados que toda tela precisa ter

Carregando (esqueleto com o formato do conteúdo), vazio (com a próxima ação), erro (com tentar de novo), sem internet (mostra o último dado e a hora dele), sem permissão e sucesso. Eles fazem parte do componente-base de tela, então nenhuma tela nasce sem eles.
