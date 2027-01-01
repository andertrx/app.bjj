# 3. Regras de permissão

## Como a decisão é tomada

Para cada leitura ou gravação, o **banco** responde, nesta ordem:

1. A pessoa tem vínculo ativo com **esta** academia, e a academia está ativa?
2. Algum papel dela inclui esta ação? (padrão + ajuste do dono)
3. Há exceção individual? **Retirar vence conceder.**
4. O registro está no alcance dela? (unidade, turma, próprio ou dependente)

Se qualquer resposta for não, a ação é negada. A tela usa a mesma resposta para esconder botões, mas quem protege é o banco. A permissão é consultada na hora: ao retirar o acesso de alguém, ele cai imediatamente, sem esperar novo login.

## Matriz padrão

✅ sim · 🔸 só no alcance indicado · ⚙️ desligado, o dono pode ligar · ❌ nunca para este papel

| Ação | Dono | Gestor | Recepção | Professor | Aluno | Responsável |
|---|---|---|---|---|---|---|
| **Academia** | | | | | | |
| Identidade, unidades, regras | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Equipe e convites | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Alterar permissões | ✅ | ⚙️ | ❌ | ❌ | ❌ | ❌ |
| Ver auditoria | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Transferir posse ou encerrar academia | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Alunos** | | | | | | |
| Ver ficha básica | ✅ | ✅ | ✅ | 🔸 suas turmas | 🔸 própria | 🔸 dependentes |
| Ver todos os alunos da unidade | ✅ | ✅ | ✅ | ⚙️ | ❌ | ❌ |
| Ver contato, CPF e endereço | ✅ | ✅ | ✅ | ⚙️ só contato | 🔸 próprio | 🔸 dependentes |
| Cadastrar e editar | ✅ | ✅ | ✅ | ⚙️ | 🔸 contato | 🔸 contato |
| Aprovar matrícula | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Inativar aluno | ✅ | ✅ | ⚙️ | ❌ | ❌ | ❌ |
| **Saúde** | | | | | | |
| Ver alerta curto autorizado | ✅ | ✅ | ⚙️ | 🔸 suas turmas | 🔸 próprio | 🔸 dependentes |
| Ver PAR-Q completo (com registro) | ✅ | ⚙️ | ❌ | ⚙️ | 🔸 próprio | 🔸 dependentes |
| **Turmas e aulas** | | | | | | |
| Criar turmas e grade | ✅ | ✅ | ⚙️ | ❌ | ❌ | ❌ |
| Cancelar aula ou trocar professor | ✅ | ✅ | ⚙️ | ⚙️ suas aulas | ❌ | ❌ |
| Reservar vaga | ✅ | ✅ | ✅ | 🔸 suas aulas | 🔸 própria | 🔸 dependentes |
| Plano e resumo da aula | ✅ | ✅ | ❌ | 🔸 suas aulas | ❌ | ❌ |
| **Presença** | | | | | | |
| Fazer check-in (fica pendente) | – | – | – | – | 🔸 próprio | 🔸 dependentes |
| Chamada e confirmação | ✅ | ✅ | ✅ | 🔸 suas aulas | ❌ | ❌ |
| Corrigir presença de dia anterior | ✅ | ✅ | ⚙️ | ⚙️ suas aulas | ❌ | ❌ |
| **Graduação** | | | | | | |
| Configurar níveis e exigências | ✅ | ✅ | ❌ | ⚙️ | ❌ | ❌ |
| Ver aptos a graduar | ✅ | ✅ | ❌ | 🔸 suas turmas | 🔸 próprio | 🔸 dependentes |
| Registrar faixa ou grau | ⚙️ liga para si | ⚙️ | ❌ | 🔸 suas turmas | ❌ | ❌ |
| Anular graduação | ✅ | ⚙️ | ❌ | ⚙️ | ❌ | ❌ |
| **Financeiro** | | | | | | |
| Resumo, fluxo, relatórios e caixas de todos | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Lançar e pagar despesas | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Planos e descontos | ✅ | ✅ | ⚙️ aplicar | ❌ | ❌ | ❌ |
| Ver e criar cobranças | ✅ | ✅ | ✅ | ❌ | 🔸 ver próprias | 🔸 ver as que paga |
| Baixa manual e comprovantes | ✅ | ✅ | ⚙️ | ❌ | 🔸 enviar | 🔸 enviar |
| Abrir e fechar o próprio caixa | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Cancelar cobrança | ✅ | ✅ | ⚙️ | ❌ | ❌ | ❌ |
| Estornar | ✅ | ⚙️ | ❌ | ❌ | ❌ | ❌ |
| Conectar conta do provedor | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Comunicação e retenção** | | | | | | |
| Enviar comunicado | ✅ | ✅ | ⚙️ | ⚙️ suas turmas | ❌ | ❌ |
| Fila de risco e contatos | ✅ | ✅ | ✅ | ⚙️ suas turmas | ❌ | ❌ |
| **Loja, vídeos, eventos** | | | | | | |
| Cadastrar produtos, estoque e abrir a loja | ✅ | ✅ | ⚙️ | ❌ | ❌ | ❌ |
| Vender e entregar | ✅ | ✅ | ✅ | ❌ | 🔸 comprar | 🔸 comprar |
| Publicar vídeos | ✅ | ✅ | ❌ | ⚙️ | 🔸 ver | 🔸 ver |
| Criar eventos, inscrever, presença e resultados | ✅ | ✅ | ⚙️ | ⚙️ | 🔸 inscrever-se | 🔸 inscrever |

## Pontos que exigiram interpretação

- **"Quem gradua é o professor."** Dono e gestor começam sem essa ação. Dono que também dá aula recebe o papel de professor.
- **Professor e financeiro.** O dono ajusta permissões, mas o papel de professor nunca recebe o financeiro. Se um professor também cuida do caixa, ele ganha o papel de recepção ou gestor, e isso fica registrado.
- **Aluno bloqueado por atraso.** O professor vê apenas "Encaminhar à recepção", sem valor nem motivo.
- **Central.** Você vê a lista de academias, a situação e as quantidades, mas não lê alunos, pagamentos nem saúde. Suporte que precise ver dados será um acesso temporário, autorizado pelo dono e registrado. Isso fica fora da primeira versão.

## Travas que ninguém desliga

- Ninguém amplia as próprias permissões nem concede o que não tem.
- A academia sempre mantém ao menos um dono ativo.
- Ninguém edita ou apaga auditoria, registro de acesso à saúde ou eventos do provedor.
- Aluno não confirma a própria presença nem altera a própria graduação, mesmo sendo também professor.

## Aplicação técnica

- Row Level Security ligada e **forçada** em todas as tabelas; sem regra, o acesso é negado.
- As funções de permissão ficam num esquema que o app não consegue chamar diretamente.
- Ações delicadas (check-in, graduação, baixa, estorno, leitura de saúde) são funções do servidor; a gravação direta nessas tabelas é bloqueada.
- A chave de administrador do Supabase existe só nas funções de servidor. Nunca vai para o app.
- Matrícula online: quem envia precisa de conta com e-mail confirmado, o que barra robôs e liga o pedido à pessoa. Há limite de pedidos abertos por conta, e a página pública só mostra dados da academia.
- Respostas de saúde e atestados: cada abertura por alguém da equipe grava quem viu e quando, e a família também vê essa lista.

## Teste que prova o isolamento

Duas academias com dados em todas as tabelas. Para **cada tabela do banco**, descoberta automaticamente, o teste tenta ler, incluir, alterar e apagar como usuário da outra academia e exige que falhe. Uma tabela nova sem proteção, ou sem dados de teste, reprova a verificação. O mesmo vale para arquivos e para funções do servidor. Um segundo conjunto confere cada célula da matriz acima.
