// Loja: produto, estoque, compra da mãe, separar, trocar, entregar, balcão, cancelamento e permissões.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const rec = await abrir(navegador, 390, 844);
  const mae = await abrir(navegador, 320, 700);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const pessoa = (nome) => sql(`select id from pessoas where academia_id = '${ac()}' and nome = '${nome}'`);
  const igual = (veio, esperado) => {
    if (veio !== esperado) throw new Error(`esperava ${esperado}, veio ${veio}`);
  };
  const cobrancas = () => sql(`select string_agg(valor || ':' || situacao, ' ' order by numero) from cobrancas where academia_id = '${ac()}'`);
  const entrarPelo = async (p, nome, email, link) => {
    atual = p;
    await p.goto(`${SITE}/convite/${link}`);
    await botao(p, 'Criar minha conta').click();
    await criarConta(p, nome, email);
    await aceitar(p);
    await botao(p, 'Aceitar convite').click();
    await p.waitForURL(base);
  };
  const filtro = (p, nome) => p.getByRole('checkbox', { name: nome }).filter({ visible: true }).last();
  try {
    await passo('academia com recepção e uma mãe com dois filhos', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('jdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('jdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      await entrarPelo(rec, 'Rita Recepção', mail('jrec'), como(mail('jdona'), `select criar_convite('${ac()}', '${mail('jrec')}', '{recepcao}')`));
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) select '${ac()}', x, d::date from (values ('Marta Mãe', '1985-01-01'), ('Caio Lima', '2016-03-01'), ('Bia Lima', '2018-03-01'), ('Davi Souza', '1992-01-01')) v(x, d) returning id, nome)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), row_number() over (order by nome), '2025-01-01' from n where nome <> 'Marta Mãe'`);
      sql(`insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco, financeiro) select '${ac()}', id, '${pessoa('Marta Mãe')}', 'Mãe', true from pessoas where academia_id = '${ac()}' and nome like '% Lima'`);
      await entrarPelo(mae, 'Marta Mãe', mail('jmae'), como(mail('jdona'), `select convidar_pessoa('${pessoa('Marta Mãe')}', '${mail('jmae')}')`));
      await mae.goto(`${base}/pagamentos`);
      await ver(mae, 'Nenhuma cobrança');
    });

    await passo('a dona cadastra um kimono com tamanhos, cores e estoque', async () => {
      atual = dona;
      await dona.goto(`${base}/vendas`);
      await ver(dona, 'Nada para separar');
      await botao(dona, 'Produtos e estoque').click();
      await botao(dona, 'Cadastrar o primeiro').click();
      await botao(dona, 'Continuar').click();
      await ver(dona, 'Dê um nome ao produto.');
      await campo(dona, 'Nome do produto').fill('Kimono trançado');
      await filtro(dona, 'Kimonos').click();
      await campo(dona, 'Preço (R$)').pressSequentially('35000');
      await campo(dona, 'Descrição (opcional)').fill('Algodão, gramatura 450. Encolhe um pouco na primeira lavagem.');
      await conferir(dona, 'produto-novo');
      await botao(dona, 'Continuar').click();
      await botao(dona, 'Informar tamanhos e cores').click();
      await campo(dona, 'Tamanhos').fill('M2, A1, A2');
      await campo(dona, 'Cores').fill('Branco, Azul');
      await ver(dona, '6 combinações');
      await botao(dona, 'Criar').click();
      await ver(dona, '6 opções criadas.');
      await botao(dona, 'Chegou mercadoria').click();
      await campo(dona, 'M2, Branco').fill('2');
      await campo(dona, 'A1, Branco').fill('1');
      await conferir(dona, 'produto-entrada');
      await botao(dona, 'Somar 3 peças').click();
      await ver(dona, 'Estoque atualizado.');
      const escolha = dona.waitForEvent('filechooser');
      await botao(dona, 'Pôr foto').click();
      await (await escolha).setFiles({ name: 'k.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
      await botao(dona, 'Tirar foto').waitFor();
      await conferir(dona, 'produto');
    });

    await passo('acerta contagem, registra perda e abre a loja', async () => {
      await dona.getByRole('button', { name: /^M2, Branco/ }).filter({ visible: true }).last().click();
      await campo(dona, 'Quantas há na prateleira').fill('5');
      await conferir(dona, 'produto-opcao');
      await botao(dona, 'Salvar').click();
      await ver(dona, '5 livres');
      await dona.getByRole('button', { name: /^M2, Branco/ }).filter({ visible: true }).last().click();
      await dona.getByRole('radio', { name: 'Perda' }).click();
      await campo(dona, 'Quantas saíram').fill('9');
      await botao(dona, 'Salvar').click();
      await ver(dona, /Só há 5 no estoque/);
      await campo(dona, 'Quantas saíram').fill('1');
      await campo(dona, 'Motivo').fill('Veio manchado');
      await botao(dona, 'Salvar').click();
      await ver(dona, '4 livres');
      await ver(dona, /Veio manchado/);
      await dona.goto(`${base}/ajustes/loja`);
      await dona.getByRole('switch', { name: 'Vender pelo app' }).click();
      await campo(dona, 'Recado da loja (opcional)').fill('Retirada na recepção, das 16h às 21h.');
      await conferir(dona, 'ajustes-loja');
      await botao(dona, 'Salvar').click();
      await ver(dona, 'Loja salva.');
    });

    await passo('a mãe compra para um dos filhos', async () => {
      atual = mae;
      await mae.goto(base);
      await mae.getByRole('link', { name: 'Loja' }).or(mae.getByRole('button', { name: 'Loja', exact: true })).or(mae.getByRole('tab', { name: 'Loja' })).filter({ visible: true }).last().click();
      await ver(mae, 'Retirada na recepção, das 16h às 21h.');
      await conferir(mae, 'loja');
      await mae.getByRole('button', { name: /^Kimono trançado/ }).filter({ visible: true }).last().click();
      await botao(mae, 'Pôr no carrinho').click();
      await ver(mae, 'Escolha o tamanho.');
      await filtro(mae, 'M2').click();
      await botao(mae, 'Mais Kimono trançado').click();
      await conferir(mae, 'loja-produto');
      await botao(mae, 'Pôr no carrinho: Kimono trançado, M2, Branco').click();
      await botao(mae, 'Carrinho, 2 peças').click();
      await botao(mae, 'Fazer pedido').click();
      await ver(mae, 'Escolha para quem é.');
      await filtro(mae, 'Caio Lima').click();
      await conferir(mae, 'loja-carrinho');
      await botao(mae, 'Fazer pedido').click();
      await ver(mae, 'Pedido 1');
      await ver(mae, 'R$ 700,00');
      await ver(mae, /^Pague até/);
      await conferir(mae, 'loja-pedido');
      await botao(mae, 'Pagar').click();
      await ver(mae, 'Como pagar');
      await ver(mae, /^Loja: Kimono trançado \(2\)/);
      igual(sql(`select string_agg(tamanho || cor || ':' || privado.saldo(id), ' ' order by ordem) from produto_variacoes where academia_id = '${ac()}' and cor = 'Branco'`), 'M2Branco:2 A1Branco:1 A2Branco:0');
    });

    await passo('a recepção vê o pedido; a dona recebe e ele vai para separar', async () => {
      atual = rec;
      await rec.goto(`${base}/ajustes`);
      await rec.getByRole('button', { name: /^Loja/ }).filter({ visible: true }).last().click();
      await rec.getByRole('button', { name: /^Caio Lima/ }).filter({ visible: true }).last().waitFor();
      await conferir(rec, 'vendas');
      await rec.goto(`${base}/ajustes/loja`);
      await ver(rec, 'Você não tem acesso a esta área');
      como(mail('jdona'), `select receber_cobranca((select cobranca_id from pedidos where academia_id = '${ac()}' and numero = 1), 'pix', (now() at time zone 'America/Sao_Paulo')::date)`);
      await rec.goto(base);
      await rec.getByRole('button', { name: /^1 pedido da loja para separar/ }).click();
      await rec.getByRole('button', { name: /^Caio Lima/ }).filter({ visible: true }).last().click();
      await botao(rec, 'Está separado').click();
      await ver(rec, 'Separado. Quem comprou foi avisado.');
      await conferir(rec, 'venda-pedido');
    });

    await passo('a mãe é avisada, a recepção entrega e depois troca o tamanho', async () => {
      atual = mae;
      await mae.goto(base);
      await ver(mae, 'Pedido pronto para retirar');
      atual = rec;
      await botao(rec, 'Entregar').click();
      await ver(rec, 'Entregue.');
      await botao(rec, 'Trocar tamanho ou cor: Kimono trançado M2, Branco').click();
      await filtro(rec, 'A1, Branco').click();
      await conferir(rec, 'venda-troca');
      await botao(rec, 'Confirmar troca').click();
      await ver(rec, 'Troca feita.');
      await ver(rec, 'A1, Branco');
      igual(sql(`select string_agg(tamanho || ':' || privado.saldo(id), ' ' order by ordem) from produto_variacoes where academia_id = '${ac()}' and cor = 'Branco'`), 'M2:3 A1:0 A2:0');
    });

    await passo('venda no balcão', async () => {
      await rec.goto(`${base}/vendas`);
      await botao(rec, 'Nova venda').click();
      await botao(rec, 'Registrar venda').click();
      await ver(rec, 'Escolha para quem é a venda.');
      await rec.getByRole('button', { name: /^Escolher o aluno/ }).click();
      await rec.getByLabel('Nome ou matrícula').fill('davi');
      await rec.getByRole('button', { name: /^Davi Souza/ }).filter({ visible: true }).last().click();
      await ver(rec, 'Quem paga');
      await botao(rec, 'Escolher produto').click();
      await rec.getByRole('button', { name: /^Kimono trançado/ }).filter({ visible: true }).last().click();
      await filtro(rec, 'M2').click();
      await botao(rec, 'Pôr no carrinho: Kimono trançado, M2, Branco').click();
      await conferir(rec, 'venda-nova');
      await botao(rec, 'Registrar venda').click();
      await ver(rec, 'Venda registrada. Falta receber.');
      await ver(rec, 'Pedido 2');
      igual(sql(`select string_agg(situacao::text, ' ' order by numero) from pedidos where academia_id = '${ac()}'`), 'entregue entregue');
    });

    await passo('a mãe cancela um pedido que não pagou, e as peças voltam', async () => {
      atual = mae;
      const v = sql(`select id from produto_variacoes where academia_id = '${ac()}' and tamanho = 'M2' and cor = 'Branco'`);
      const id = como(mail('jmae'), `select comprar('${pessoa('Bia Lima')}', '[{"variacao":"${v}","quantidade":1}]', 35000, gen_random_uuid())`);
      await mae.goto(`${base}/loja/pedidos/${id}`);
      await botao(mae, 'Cancelar pedido').click();
      await botao(mae, 'Cancelar pedido').click();
      await ver(mae, 'Pedido cancelado.');
      await ver(mae, 'Cancelado por quem comprou.');
      igual(sql(`select privado.saldo('${v}')`), '2');
      await mae.goto(`${base}/loja/pedidos`);
      await ver(mae, 'Seus pedidos');
      await mae.getByRole('button', { name: /^Pedido 3/ }).filter({ visible: true }).last().waitFor();
      await conferir(mae, 'loja-pedidos');
    });

    await passo('tudo fica no histórico', async () => {
      atual = dona;
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, /Cancelou o pedido 3 da loja/);
      await ver(dona, /Trocou no pedido 1 da loja: Kimono trançado, de M2, Branco para A1, Branco/);
      await ver(dona, /Registrou perda de 1 peça de Kimono trançado, M2, Branco/);
      if (await dona.getByText('Fez uma alteração').count()) problemas.push('histórico sem frase para alguma ação');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
