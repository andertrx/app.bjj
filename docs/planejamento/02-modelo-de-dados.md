# 2. Modelo de dados

Postgres no Supabase. Nomes em português, sem acento.

## Decisões de base

1. **Toda tabela de academia tem `academia_id`**, inclusive as filhas. As ligações entre tabelas usam o par `(academia_id, id)`, então o próprio banco recusa, por exemplo, uma presença da academia A apontando para um aluno da academia B.
2. **Login é separado de pessoa.** Uma criança pode ser aluna sem ter login, e a mesma conta pode ser dona numa academia e aluna em outra.
3. **Papéis se acumulam.** Professor que também treina tem os dois, sem cadastro duplicado.
4. **Dado sensível fica em tabela própria.** A segurança do banco trabalha por linha, não por coluna. Por isso CPF, endereço, saúde e financeiro não ficam na tabela de alunos que o professor consulta.
5. **Dinheiro em centavos inteiros.** Horários com fuso; vencimentos são datas simples no fuso da academia.
6. **Histórico não se apaga.** Graduação, pagamento e auditoria só recebem linhas novas; correção é um novo registro que anula o anterior.
7. **Regra de negócio mora no servidor.** Aptidão, check-in, baixa e multa são funções do banco, usadas igualmente pela web e pelo celular.

8. **Um esporte por academia.** Quem cria escolhe jiu-jitsu, judô ou muay thai (`academias.esporte`; no muay thai, também a escala, em `sistema`), e recebe a graduação pronta dele. Quem ensina dois cria duas academias, cada uma com a sua mensalidade. A tabela `modalidades` continua existindo, com um registro por academia: custa pouco agora e permite unir os aplicativos depois sem migrar dados.

## Visão geral

```mermaid
erDiagram
  academias ||--o{ unidades : tem
  academias ||--o{ vinculos : tem
  contas ||--o{ vinculos : acessa
  vinculos ||--o{ vinculo_papeis : recebe
  academias ||--o{ pessoas : cadastra
  contas |o--o{ pessoas : "pode ser"
  pessoas ||--o| alunos : "é"
  alunos ||--o{ responsabilidades : "tem responsável"
  pessoas ||--o{ responsabilidades : "é responsável"
  modalidades ||--o{ turmas : agrupa
  turmas ||--o{ turma_horarios : "repete em"
  turmas ||--o{ aulas : gera
  turmas ||--o{ turma_alunos : inscreve
  alunos ||--o{ turma_alunos : participa
  aulas ||--o{ reservas : recebe
  aulas ||--o{ presencas : registra
  alunos ||--o{ presencas : tem
  modalidades ||--o{ trilhas : define
  trilhas ||--o{ niveis : ordena
  niveis ||--o{ exigencias : pede
  alunos ||--o{ graduacoes : conquista
  planos ||--o{ contratos : vende
  alunos ||--o{ contratos : assina
  cobrancas ||--|{ cobranca_itens : detalha
  contratos ||--o{ cobranca_itens : origina
  cobrancas ||--o{ pagamentos : recebe
  pagamentos ||--o{ estornos : devolve
```

## Tabelas por assunto

### Plataforma, acesso e permissões (F1)

| Tabela | Guarda | Observações |
|---|---|---|
| `academias` | nome, CNPJ, logo, cor de destaque, fuso, situação | raiz do isolamento |
| `unidades` | nome, endereço, situação | ao menos uma por academia |
| `contas` | nome e preferências do login | 1 para 1 com o usuário do Supabase |
| `administradores_plataforma` | quem libera academias | sem acesso a dados internos |
| `vinculos` | conta + academia + situação | único por par |
| `vinculo_papeis` | dono, gestor, professor, recepção, aluno, responsável | vários por vínculo |
| `vinculo_unidades` | unidades em que a pessoa atua | vazio = todas |
| `permissoes` | catálogo fixo de ações | ver documento 3 |
| `papel_permissoes` | ajuste do dono por papel | começa com os padrões |
| `vinculo_permissoes` | exceção para uma pessoa (concede ou retira) | |
| `convites` | e-mail, papel, validade, uso | guarda só o resumo criptográfico do código |
| `configuracoes_academia` | regras de presença, cobrança, retenção | campos com tipo e limite, não texto livre |
| `auditoria` | quem, quando, o quê, antes e depois | só inclusão; ninguém edita, nem o dono |

### Pessoas e alunos (F2)

| Tabela | Guarda | Observações |
|---|---|---|
| `pessoas` | nome, nome social, nascimento, foto | `conta_id` opcional |
| `pessoa_privado` | CPF, telefone, e-mail, endereço, contato de emergência | lido só por função do servidor, com permissão própria; CPF único por academia |
| `alunos` | matrícula, unidade, situação (ativo, trancado, inativo), início | 1 para 1 com pessoa |
| `aluno_situacoes` | histórico de trancamento e saída, com motivo | base do cálculo de evasão |
| `responsabilidades` | responsável + aluno, parentesco, financeiro?, pode ver saúde? | vários responsáveis por aluno |
| `aluno_saude` | respostas, aviso curto para o professor, validade de um ano | **leitura só por função que registra o acesso** |
| `questionarios_saude` | as perguntas, por versão | resposta antiga continua ligada às perguntas da época |
| `saude_acessos` | quem viu, o quê e quando | só inclusão |
| `aluno_documentos` | tipo, arquivo, validade | arquivo privado, link temporário |
| `aluno_observacoes` | texto, autor, visibilidade | interna nunca aparece ao aluno |
| `links_matricula`, `pedidos_matricula` | link da academia e dados enviados por ele | quarentena: só vira aluno após aprovação; recusado perde os dados na hora |
| `convites_pessoa` | acesso de um aluno ou responsável já cadastrado | vale 7 dias, só para o e-mail convidado |
| `links_matricula` | código, unidade, validade | |
| `termos_versoes`, `consentimentos`, `aluno_consentimentos` | texto aceito, versão, data, por quem e em nome de quem | menor: aceite pelo responsável |
| `alunos.exclusao_pedida_em` | pedido de exclusão feito pela família | o dono conclui; sobra um registro sem nome |

### Turmas e agenda (F2)

| Tabela | Guarda | Observações |
|---|---|---|
| `modalidades` | nome, ícone, situação | |
| `turmas` | nome, modalidade, unidade, vagas, faixa etária, se exige reserva | sem reserva, o inscrito tem lugar fixo em toda aula; com reserva, cada aula é pedida. O nível fica no nome da turma |
| `turma_professores` | quem dá a turma | define o que o professor enxerga |
| `turma_horarios` | dia da semana, início, duração | mudar horário não altera o passado |
| `turma_alunos` | inscrição e período | |
| `aulas` | data, hora, duração, substituto, situação e motivo | criadas com 4 semanas de antecedência; únicas por turma e horário |
| `aula_planos` | plano e resumo | F3 |
| `reservas` | aluno, situação, hora do pedido (ordem da fila) | vaga controlada com trava no banco: sem excesso em toques simultâneos |
| `feriados` | data, unidade | cancela as aulas do dia |

### Presença (F3)

`presencas`: aula, aluno, origem (QR, app, professor), situação (pendente, confirmada, recusada, cancelada), horário do check-in, atraso, quem confirmou e quando.

- **Única por aula e aluno**, garantido pelo banco. Repetir o envio devolve o mesmo registro em vez de erro.
- Só presença confirmada conta para graduação. Pendentes e confirmadas contam para o limite do plano.
- A chamada feita sem internet leva um identificador gerado no aparelho, para não duplicar ao sincronizar.
- O QR da aula é um código assinado de curta duração. Uma foto enviada a um colega deixa de valer em instantes.

Como ficou na etapa 3.1:

- `regras_presenca` (uma linha por academia): quando o check-in abre, tolerância de atraso, se o atraso bloqueia, se o QR é obrigatório e quem confirma (professor, QR ou ninguém).
- `chaves_checkin`: chave que assina o QR. Só o servidor lê. O código muda a cada 30 segundos e vale cerca de dois minutos; quem o abre recebe um passe de 5 a 10 minutos, que serve só para aquela conta e aquela aula.
- `aulas` guarda quem encerrou a chamada e quando. Ao encerrar, check-in não confirmado fica recusado.
- `alunos.limite_semana`: limite de treinos de segunda a domingo. Até a fase 4 é definido na ficha; depois, vem do plano. A equipe pode passar do limite pela chamada.
- Chamada sem internet: cada marca leva a hora em que foi feita, e o envio repetido não duplica, porque só existe uma presença por aula e aluno. Entre dois aparelhos vale a marca mais nova. Chamada feita no dia pode chegar até 3 dias depois.
- No aparelho ficam guardadas a última lista e as marcas por enviar. Saúde e nascimento não são guardados. As cópias somem ao sair da conta; as marcas por enviar esperam a mesma conta voltar.
- Aula com presença confirmada não pode ser cancelada.

### Graduação (F3)

| Tabela | Guarda | Observações |
|---|---|---|
| `trilhas` | modalidade, nome (ex.: adulto, infantil), critério de idade | idade completa **ou** idade no ano corrente |
| `niveis` | ordem, nome, cores e desenho da faixa, quantidade de graus | o desenho inclui listra central, ponteira e cor dos graus |
| `exigencias` | nível + grau: mínimo de aulas, tempo e idade | qualquer uma pode ficar vazia |
| `nivel_equivalencias` | passagem entre trilhas | ex.: verde infantil → opções no adulto |
| `aluno_modalidades` | aluno + modalidade + trilha + aulas anteriores ao sistema | uma por modalidade |
| `graduacoes` | nível, grau, data, professor, motivo, cópia das exigências da época | só inclusão; anulação com justificativa |
| `certificados` | código público, arquivo | |
| `modelos_graduacao` | modelos iniciais da plataforma | copiados para a academia, que edita a própria cópia |

O nível atual é a última graduação não anulada. Mudar uma exigência afeta o próximo cálculo, nunca o histórico. O professor pode graduar quem ainda não está apto, mas precisa justificar.

Como ficou na etapa 3.2:

- `aluno_modalidades` e `certificados` não viraram tabelas. A faixa de chegada, com as aulas de antes do sistema, é a primeira linha de `graduacoes` (tipo `inicial`); o código do certificado é uma coluna da própria graduação. O certificado é uma página, que imprime ou salva em PDF.
- Para receber uma faixa, aulas e meses contam desde a faixa anterior. Para um grau, desde a última graduação. A aula do dia da promoção conta para o passo anterior.
- Só a última graduação pode ser anulada, para a sequência continuar fazendo sentido. Ela continua no histórico.
- Lote é tudo ou nada: se um aluno não puder, ninguém é graduado pela metade.
- Ninguém informa a própria faixa nem gradua a si, nem quem é professor ou dono.
- No certificado público, menor de idade aparece só com o primeiro nome e a inicial do último. Ao excluir os dados do aluno, o certificado deixa de existir.
- Faixa usada por alguém não se apaga: sai da lista de novas graduações e continua no histórico.

### Financeiro (F4)

| Tabela | Guarda | Observações |
|---|---|---|
| `regras_cobranca` | multa, juros, carência, bloqueio, chave Pix, junção da família | uma linha por academia |
| `planos` | valor, periodicidade, limite de treinos | limite por semana ou livre |
| `contratos` | aluno, plano, pagador, dia de vencimento, valor combinado, situação | reajuste do plano não muda contrato sem ação do dono |
| `descontos`, `contrato_descontos` | tipo, valor, validade, regra família | |
| `cobrancas` | pagador, vencimento, valor, situação, referência no provedor | pagador pode ser o responsável |
| `cobranca_itens` | aluno, contrato, mês, valor, desconto | permite **uma cobrança para a família** ou uma por aluno |
| `pagamentos` | valor, forma, origem (provedor, dinheiro, comprovante), tarifa | |
| `estornos` | valor, motivo, situação | total ou parcial |
| `comprovantes` | arquivo, situação, quem avaliou | |
| `cartoes_salvos` | autorização de quem paga, código do Asaas, bandeira, 4 últimos dígitos | **nunca número, validade ou código de segurança**; retirar a autorização apaga o código |
| `clientes_provedor` | pessoa ↔ cadastro dela no Asaas | vão ao Asaas só nome e CPF |
| `cobrancas_provedor` | cobrança ↔ pagamento no Asaas, situação, link, Pix, boleto, devolução em andamento | uma aberta por cobrança |
| `contas_provedor` | ambiente (teste ou produção), titular, quando ligou e desligou | uma ligada por academia; a chave fica no cofre do Supabase, fora do alcance do app |
| `eventos_provedor` | identificador e tipo do aviso | identificador único = aviso repetido é ignorado; só inclusão; não guarda o conteúdo |
| `pendencias_provedor` | o que a conferência achou e precisa de uma pessoa | pago em dobro, valor menor, contestação, devolução negada, avisos parados, chave recusada |
| `categorias_despesa`, `despesas` | valor, vencimento, pagamento, anexo | paga não muda nem se exclui: é preciso desfazer o pagamento |
| `despesas_fixas` | valor, dia, próxima data, ativa | cada uma gera no máximo uma despesa por mês |
| `caixas`, `caixa_movimentos` | abertura, contagem, esperado, diferença | um caixa aberto por pessoa na academia; fechado não muda; movimento não se apaga |

**Uma mensalidade não sai duas vezes:** contrato e mês de referência formam um par único.

**Situações da cobrança**

```mermaid
stateDiagram-v2
  [*] --> aberta
  aberta --> vencida: passou o vencimento (calculado, não gravado)
  aberta --> paga
  vencida --> paga
  aberta --> cancelada
  vencida --> cancelada
  paga --> estornada_parcial
  paga --> estornada
  estornada_parcial --> estornada
  paga --> contestada: cartão contestado
  contestada --> paga
  contestada --> estornada
```

**Como acontece a baixa**

1. *Pelo provedor:* o aviso chega, a origem é validada, o evento é gravado uma única vez e só então a cobrança muda. O valor é conferido com o da cobrança. O app nunca marca como pago só porque o aluno voltou da tela de pagamento.
2. *Em dinheiro ou por comprovante:* não existe aviso do provedor. É uma baixa manual, feita por quem tem permissão e gravada na auditoria. Se houver Pix ou boleto aberto, ele é cancelado no provedor **antes**, para o aluno não pagar duas vezes.
3. *Conferência diária:* o sistema consulta no Asaas as cobranças abertas uma vez por dia (e as pagas, uma vez por semana, por 4 meses), dá a baixa que faltou e aponta o que precisa de uma pessoa.

O aviso serve só para dizer qual cobrança olhar. Valor e situação vêm de uma consulta nossa ao Asaas, com a chave da academia.

### Comunicação e retenção (F5)

| Tabela (5.1) | O que guarda | Cuidado |
|---|---|---|
| `comunicados` | título, texto, público, horário, retirada e retrato do alcance | depois de publicado não muda, só é retirado |
| `comunicado_publicos` | turmas ou unidades escolhidas | |
| `avisos` | o que cada conta recebeu no app e quando leu | uma chave por fato e por conta: nunca avisa duas vezes; some com a exclusão do aluno ou da conta |

Criança recebe pela conta do responsável. Adulto com conta própria recebe sozinho.

| Tabela (5.2) | O que guarda | Cuidado |
|---|---|---|
| `regras_retencao` | dias sem treinar e se avisa queda de frequência | uma linha por academia, com limites |
| `modelos_mensagem` | o texto que a academia mudou | sem linha, vale o texto padrão |
| `riscos` | início, motivo e como terminou (voltou, trancou, saiu) | no máximo um aberto por aluno |
| `contatos_retencao` | canal, resultado, observação, retorno e quem falou | entra na exportação da pessoa e some com a exclusão do aluno |

*Quando há risco:* o aluno ativo passou dos dias sem treinar (padrão: 10) **e** a academia treinou em pelo menos 3 dias nesse período; ou, nas últimas 4 semanas, treinou metade ou menos das 4 anteriores (que precisam ter ao menos 6 treinos), sem que a academia também tenha parado. Conta a partir do último treino, da matrícula, do cadastro ou da reativação, o que for mais recente. É avaliado de hora em hora e termina na hora em que o aluno treina. Atraso de pagamento não entra na regra nem aparece na lista.

Criança: a mensagem é sempre para o responsável. O telefone só chega a quem tem "Ver contato e documentos".

| Tabela (5.3) | O que guarda | Cuidado |
|---|---|---|
| `regras_lembrete` | antes de vencer, depois de vencer, em aberto e aula reservada: ligado, prazo e texto | começam desligados |
| `horarios_envio` | de que hora até que hora a academia envia | entre 6h e 22h, nunca de madrugada |
| `preferencias_contato` | o que cada conta quer por e-mail e no celular | sem linha, vale o padrão; é da pessoa, a academia não muda |
| `aparelhos_push` | celulares que recebem notificação | sai quando a pessoa sai da conta, troca a senha ou remove o app |
| `mensagens` | fila e histórico: canal, situação, tentativas e erro | não guarda o texto nem o endereço; apagada depois de 90 dias |
| `canais_envio` | quais canais a função de envio encontrou configurados | sem canal ligado, nada entra na fila |

*Caminho de um envio:* o fato cria um aviso no app, uma vez só. O aviso cria no máximo um e-mail por conta e uma notificação por celular, conforme a escolha da pessoa. Antes de sair, a fila confere de novo: se a pessoa já leu, pagou, desligou aquele assunto ou saiu da academia, a mensagem é descartada.

*Repetição:* o e-mail leva um código que o fornecedor reconhece, então pode tentar até 4 vezes. A notificação não tem esse recurso: se a resposta se perder, não tenta de novo.

*Horário:* só aula cancelada sai fora do horário permitido. Valor em dinheiro não aparece na notificação, porque ela fica visível com a tela bloqueada. Academia de demonstração nunca envia para fora.

### Loja, conteúdo e eventos (F6)

| Tabela (6.1) | O que guarda | Cuidado |
|---|---|---|
| `lojas` | se vende pelo app, prazo para pagar e recado | começa fechada |
| `produtos` | nome, tipo, preço, foto e quando avisar que está acabando | sai da venda, não é apagado |
| `produto_variacoes` | tamanho, cor, código e preço próprio, se houver | combinação não se repete |
| `estoque_movimentos` | entrada, contagem, perda, pedido e retorno | não muda nem se apaga; o saldo é a soma |
| `pedidos` | número, aluno, quem paga, situação e a cobrança | só existe junto de uma cobrança |
| `pedido_itens` | nome, tamanho, cor e preço no momento da compra | mudar o produto não muda o que foi vendido |

*Estoque:* o pedido já tira as peças do saldo, com trava no banco. Duas pessoas não compram a última peça, e o mesmo pedido enviado duas vezes vira um só.

*Sem pagamento:* três dias depois do prazo o pedido se cancela, a cobrança também, e as peças voltam. A folga existe para o boleto compensar. Comprovante em análise segura o pedido. Cada pessoa tem no máximo 3 pedidos sem pagamento.

*Dinheiro de volta:* devolver o valor inteiro cancela o pedido que ainda não foi entregue. Se já foi entregue, a equipe registra a volta das peças. Dívida da loja não bloqueia treino.

| Tabela (6.2) | O que guarda | Cuidado |
|---|---|---|
| `videos` | título, assunto, descrição, código no YouTube ou Vimeo, se está publicado e se é para todas as faixas | o arquivo não fica aqui; só endereços desses dois serviços são aceitos |
| `video_niveis` | faixas que podem ver | apagar uma faixa da academia não abre o vídeo para todos |

*Quem vê:* aluno ativo, da faixa atual, das anteriores na mesma trilha e das que já recebeu, inclusive infantis. Sem faixa informada, vale a primeira da trilha da idade. A equipe vê os publicados; rascunho, só quem publica. O endereço de um vídeo de outra faixa nunca sai do servidor.

*Privacidade:* a capa vem do YouTube ao abrir a lista; o vídeo só é pedido depois do toque, na versão sem cookies de propaganda. Isso precisa constar na política de privacidade (fase 7).

| Tabela (6.3) | O que guarda | Cuidado |
|---|---|---|
| `eventos` | tipo (seminário, competição, encontro), dia, local, preço, vagas, prazo e idades | competição é um tipo de evento, sem tabela própria; com inscritos não se apaga, só se cancela com motivo |
| `evento_inscricoes` | quem vai, a cobrança e a presença | uma inscrição ativa por pessoa; a última vaga sai para uma pessoa só (`ultima-inscricao.sh`) |
| `competicao_resultados` | categoria e colocação | a mesma pessoa pode ter várias categorias |

Pedidos e inscrições pagas usam as mesmas `cobrancas`. Cobrança cancelada, ou devolvida por inteiro antes do evento, solta a vaga. Dívida de evento não impede de treinar. Sem pagamento, a inscrição feita pelo app se cancela três dias depois do vencimento.

## Arquivos

| Pasta | Acesso |
|---|---|
| `marca` | pública (logo) |
| `fotos`, `documentos`, `comprovantes`, `certificados` | privada, caminho começa com `academia_id`, link temporário |

## Dados de demonstração

A academia de demonstração é marcada com `demonstracao = verdadeiro` e mostra uma faixa fixa "Dados de demonstração". Ela não envia mensagens reais nem usa o provedor em produção.
