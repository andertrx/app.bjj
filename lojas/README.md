# Materiais das lojas

Tudo o que a Apple e o Google pedem para publicar, pronto para copiar. O que depende de você está em **Falta preencher**.

Para saber o que ainda falta no projeto:

```bash
npm run legal
```

## Falta preencher

| O quê | Onde |
|---|---|
| Nome do app (até 30 letras), empresa, CNPJ, endereço e e-mail de privacidade | `src/dados/identidade.json`; depois `npm run legal -- rascunho-3` e `npm run icones` |
| Revisão do advogado | editar `legal/*.md`; depois `npm run legal -- 2027-03` (a data da versão aprovada) |
| Nome, identificadores e projeto do Expo | `app.json` |
| Endereço do site na internet | nos links abaixo, no lugar de `SITE` |
| Senhas das contas de demonstração | direto nos painéis das lojas, nunca no repositório |

## Endereços pedidos

- Política de privacidade: `SITE/documentos/privacidade`
- Termos de uso: `SITE/documentos/uso`
- Exclusão de conta e dados: `SITE/excluir-conta`
- Suporte: uma página ou o e-mail de contato. A Apple exige um endereço de site.

## Textos

**Nome (30):** a definir

**Subtítulo na Apple (30):** Academia de jiu-jitsu em dia

**Descrição curta no Google (80):** Alunos, aulas, presença, graduação e mensalidades da academia de jiu-jitsu.

**Palavras-chave na Apple (100):** jiu-jitsu,bjj,academia,tatame,faixa,graduação,presença,chamada,mensalidade,aluno,professor,dojo

**Descrição (4.000):**

> Sua academia de jiu-jitsu em um lugar só, no celular e no computador.
>
> PARA O DONO E A RECEPÇÃO
> • Alunos, responsáveis, turmas e matrícula online
> • Mensalidades, recibos, caixa, despesas e relatório do mês
> • Quem está faltando e precisa de um contato
> • Loja, eventos e comunicados
>
> PARA O PROFESSOR
> • Chamada em poucos toques, mesmo com internet ruim
> • Alerta de saúde na hora do treino
> • Quem já cumpre as exigências do próximo grau. A decisão é sempre sua
>
> PARA O ALUNO E A FAMÍLIA
> • Agenda, reserva e check-in
> • Faixa, graus e histórico de treinos
> • Mensalidades, recibos e avisos
> • Todos os filhos na mesma conta
>
> PRIVACIDADE
> • Cada academia vê só os próprios dados
> • Sem anúncios e sem venda de dados
> • Dados de saúde só com autorização, e cada leitura fica registrada
> • Menores de 13 anos usam pela conta do responsável
>
> O acesso de alunos depende de a sua academia usar o sistema.

**Categoria:** Apple: Negócios (secundária: Esportes). Google: Empresas.

## Imagens

| Arquivo | Uso |
|---|---|
| `assets/icone.png` | ícone do app (o Expo gera os tamanhos) |
| `imagens/google-icone-512.png` | ícone na página do Google |
| `imagens/google-destaque-1024x500.png` | imagem de destaque do Google |
| `imagens/apple-iphone-6.9` | iPhone, 1320 x 2868 |
| `imagens/apple-ipad-13` | iPad, 2064 x 2752 |
| `imagens/google-celular` | celular Android, 1080 x 1920 |

Os ícones e a imagem de destaque são refeitos com `npm run icones`. As telas são refeitas com `npm run capturas`, com o Supabase local e o site no ar. Elas usam a academia de demonstração, com pessoas inventadas. Foram tiradas da versão web: antes de enviar, confira em um aparelho se o app instalado está igual.

## Conta para os revisores

Os revisores precisam entrar sem falar com ninguém.

1. Crie três contas no projeto de verdade: dona, professor e família.
2. Rode `supabase/demonstracao.sql` com os três e-mails.
3. Informe os e-mails e as senhas no painel das lojas.

Texto para a revisão da Apple (em inglês):

> This app is a management tool for jiu-jitsu gyms. There are three demo accounts: gym owner, coach and parent. All people and payments in the demo gym are fictional.
> Payments in the app are for real-world services and goods (gym membership, seminars, kimonos), so they do not use in-app purchase (guideline 3.1.3(e)). The app sells no digital content: class videos are free for students of the gym.
> Account deletion: Minha conta > Excluir minha conta.
> The camera is used only to read the class QR code for check-in.

**Atenção:** o app não pode vender acesso a vídeo nem qualquer conteúdo digital sem usar a compra das lojas. E, se um dia a academia pagar o sistema por dentro do app, isso também precisa ser avaliado antes.

## Privacidade na Apple

Nada é usado para rastrear. Tudo fica ligado à pessoa e serve para o funcionamento do app.

| Tipo | Coletado? |
|---|---|
| Nome, e-mail, telefone, endereço | sim |
| Outros dados de contato (contato de emergência) | sim |
| Saúde | sim, só com autorização |
| Informações de pagamento | sim: bandeira e quatro últimos números; o número completo fica no Asaas |
| Outras informações financeiras (cobranças) | sim |
| Histórico de compras (loja e eventos) | sim |
| Fotos (aluno, comprovante) e outros conteúdos (documentos, observações) | sim |
| Identificador da pessoa e do aparelho (código de notificação) | sim |
| Outros dados (nascimento, CPF, presença e graduação) | sim |
| Localização, agenda de contatos, navegação, buscas, anúncios, diagnóstico | não |

Os vídeos abrem no player do YouTube ou do Vimeo. Confira no painel se a Apple pede para declarar o que esses players coletam.

## Segurança dos dados no Google

- Coleta dados: sim. Envio protegido: sim. A pessoa pode pedir a exclusão: sim, no app e em `SITE/excluir-conta`.
- Vende ou usa para anúncio: não.
- Mesmos tipos da tabela acima. Finalidade: funcionamento do app e gerenciamento da conta. Opcionais: saúde, foto, documentos.
- Compartilhamento: Supabase, Resend, Expo e Vercel trabalham para nós. O Asaas recebe dados quando a pessoa paga. Confira no formulário se isso conta como compartilhamento; não consegui abrir a página oficial daqui.

## Público e classificação etária

- **Conteúdo:** sem violência, sexo, drogas, apostas, conversa entre usuários, conteúdo público de usuários, anúncios ou navegação livre. Há questionário de saúde, sem orientação médica. Resultado esperado: livre (4+ na Apple). Quem decide é o questionário da loja.
- **Público-alvo no Google:** marcar **13 a 15, 16 a 17 e 18 ou mais**. O app não é feito para crianças usarem sozinhas: antes dos 13, só o responsável tem conta. Incluir menores de 13 aciona a política para famílias do Google.
- **Na Apple:** não escolher a categoria Crianças.

## Proteção de crianças na internet (Lei 15.211/2025)

A lei vale desde 17 de março de 2026 para produtos usados por menores. Isto é um resumo para o advogado, não um parecer.

| Ponto da lei | Como o sistema está |
|---|---|
| Configuração mais protetora por padrão (art. 7º) | sem perfil público, sem conversa, sem anúncio, sem localização |
| Conta de até 16 anos ligada a um responsável (art. 24) | antes dos 13 não há conta; dos 13 aos 17, só o responsável libera e pode retirar |
| Supervisão dos responsáveis (arts. 17 e 18) | o responsável vê treinos, avisos e pagamentos. **Não há** limite nem medição de tempo de uso |
| Sinal de idade das lojas (arts. 12 e 14) | **não é lido** pelo app. A idade vem da matrícula, feita por adulto |
| Canal de denúncia (art. 28) | e-mail citado nos termos; depende de você informar o endereço |
| Representante no Brasil (art. 40) | a própria empresa |

**Perguntas para o advogado**

1. Os dois itens marcados com "não" são exigidos de um app como este? O artigo 39 ajusta as obrigações ao tipo e ao tamanho do serviço.
2. Nada impede um menor de criar sozinho uma conta vazia, sem academia. Precisamos pedir a idade na criação da conta?
3. A divisão entre controladora e operadora está correta? É preciso um contrato de tratamento de dados com cada academia?
4. Por quantos anos guardar pagamentos, autorizações e histórico?
5. Os contratos com Supabase, Vercel, Resend e Expo atendem às regras de envio de dados ao exterior (Resolução 19/2024 da ANPD)?
6. Precisamos indicar um encarregado? Empresas pequenas podem ser dispensadas, mas tratamos dados de saúde e de menores.
7. As cópias de segurança somem mesmo em até 30 dias no plano contratado do Supabase?
