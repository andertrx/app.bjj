// Cobrança de atrasados: fila por quem paga, mensagem pronta, promessa, promessa vencida no início, texto da academia e atestados.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const rec = await abrir(navegador, 320, 700);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const pessoa = (nome) => sql(`select id from pessoas where academia_id = '${ac()}' and nome = '${nome}'`);
  const filtro = (p, nome) => p.getByRole('checkbox', { name: nome }).filter({ visible: true }).last();
  const item = (p, nome) => p.getByRole('button', { name: nome }).filter({ visible: true }).last();
  const dia = (n) => sql(`select to_char(privado.hoje('${ac()}') + ${n}, 'DD/MM/YYYY')`);
  try {
    await passo('academia com recepção, uma mãe de dois filhos e um adulto em atraso', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('adona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('adona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      atual = rec;
      await rec.goto(`${SITE}/convite/${como(mail('adona'), `select criar_convite('${ac()}', '${mail('arec')}', '{recepcao}')`)}`);
      await botao(rec, 'Criar minha conta').click();
      await criarConta(rec, 'Rita Recepção', mail('arec'));
      await aceitar(rec);
      await botao(rec, 'Aceitar convite').click();
      await rec.waitForURL(base);
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) select '${ac()}', x, d::date from (values ('Marta Mãe', '1985-01-01'), ('Caio Lima', '2016-03-01'), ('Bia Lima', '2018-03-01'), ('Davi Souza', '1992-01-01')) v(x, d) returning id, nome)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), row_number() over (order by nome), '2025-01-01' from n where nome <> 'Marta Mãe'`);
      sql(`insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco, financeiro) select '${ac()}', id, '${pessoa('Marta Mãe')}', 'Mãe', true from pessoas where academia_id = '${ac()}' and nome like '% Lima';
        insert into pessoa_privado (pessoa_id, academia_id, telefone) values ('${pessoa('Marta Mãe')}', '${ac()}', '81999990000');
        update regras_cobranca set pix_chave = 'pix@teste.local', pix_nome = 'Academia' where academia_id = '${ac()}'`);
    });
    await passo('sem atraso, a tela explica', async () => {
      await rec.goto(`${base}/financeiro`);
      await item(rec, /^Cobrar atrasados/).click();
      await ver(rec, 'Nenhuma cobrança vencida.');
      await conferir(rec, 'atrasados-vazio');
      for (const [aluno, pagador, atraso, valor] of [['Caio Lima', 'Marta Mãe', 20, 15000], ['Bia Lima', 'Marta Mãe', 5, 12000], ['Davi Souza', 'Davi Souza', 3, 18000]])
        sql(`with c as (select privado.nova_cobranca('${ac()}', '${pessoa(pagador)}', privado.hoje('${ac()}') - ${atraso}, ${valor}, false) as id) insert into cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) select '${ac()}', id, '${pessoa(aluno)}', 'Mensalidade', ${valor} from c`);
    });
    await passo('a recepção manda a mensagem e anota a promessa', async () => {
      await rec.goto(`${base}/financeiro/atrasados`);
      await ver(rec, '2 cobranças, há 20 dias. Bia Lima, Caio Lima');
      await ver(rec, /R\$\s450,00/);
      await conferir(rec, 'atrasados-fila');
      if (await rec.getByRole('button', { name: /mensagens de cobrança/ }).count()) problemas.push('recepção vê o ajuste das mensagens');
      await item(rec, /^Marta Mãe/).click();
      const texto = await campo(rec, 'Mensagem').inputValue();
      if (!/^Oi, Marta! Aqui é da Academia Demonstração\. Consta em aberto R\$\s270,00, com vencimento em \d\d\/\d\d\/\d{4}\./.test(texto) || !texto.endsWith('Chave Pix: pix@teste.local (Academia)')) problemas.push(`mensagem montada errado: ${texto}`);
      await conferir(rec, 'atrasados-mensagem');
      // Não sai para a internet: só guarda o endereço que seria aberto.
      await rec.evaluate(() => { window.abertos = []; window.open = (u) => { window.abertos.push(String(u)); return null; }; });
      await botao(rec, 'Abrir no WhatsApp').click();
      if (!(await rec.evaluate(() => window.abertos[0]))?.startsWith('https://wa.me/5581999990000?text=Oi')) problemas.push('link do WhatsApp errado');
      await botao(rec, 'Guardar contato').click();
      await ver(rec, 'Diga qual foi o resultado.');
      await filtro(rec, 'Prometeu pagar').click();
      await botao(rec, 'Guardar contato').click();
      await ver(rec, 'Dia combinado: use dia/mês/ano.');
      await campo(rec, 'Dia combinado').fill(dia(-2));
      await botao(rec, 'Guardar contato').click();
      await ver(rec, 'A promessa precisa ser de hoje até três meses.');
      // A recusa provocada acima aparece no console como 400, de propósito.
      const de400 = problemas.findIndex((x) => x.includes('status of 400'));
      if (de400 >= 0) problemas.splice(de400, 1);
      await campo(rec, 'Dia combinado').fill(dia(3));
      await campo(rec, 'Observação (opcional)').fill('Recebe na sexta');
      await conferir(rec, 'atrasados-promessa');
      await botao(rec, 'Guardar contato').click();
      await ver(rec, 'Promessa anotada.');
      await filtro(rec, /^Aguardando/).click();
      await ver(rec, `Prometeu pagar em ${dia(3).slice(0, 5)}`);
    });
    await passo('sem telefone, dá para registrar e falar depois', async () => {
      await filtro(rec, /^Falar agora/).click();
      await item(rec, /^Davi Souza/).click();
      await ver(rec, 'Sem telefone no cadastro.');
      await botao(rec, 'Já falei, só registrar').click();
      await filtro(rec, 'Pessoalmente').click();
      await filtro(rec, 'Não respondeu').click();
      await filtro(rec, 'Amanhã').click();
      await conferir(rec, 'atrasados-retorno');
      await botao(rec, 'Guardar contato').click();
      await ver(rec, 'Contato registrado.');
      await ver(rec, 'Ninguém para cobrar agora');
    });
    await passo('promessa vencida e atestado aparecem no início da dona', async () => {
      atual = dona;
      sql(`update contatos_cobranca set ate = privado.hoje('${ac()}') - 1 where academia_id = '${ac()}' and resultado = 'prometeu';
        insert into aluno_documentos (academia_id, aluno_id, tipo, nome, arquivo, validade) values ('${ac()}', '${pessoa('Davi Souza')}', 'atestado', 'Atestado', '${ac()}/x', privado.hoje('${ac()}') - 2), ('${ac()}', '${pessoa('Caio Lima')}', 'atestado', 'Atestado', '${ac()}/y', privado.hoje('${ac()}') + 7)`);
      await dona.goto(base);
      await ver(dona, '1 promessa de pagamento vencida');
      await conferir(dona, 'inicio-precisa');
      await item(dona, /^2 atestados vencidos/).click();
      await ver(dona, 'Davi Souza');
      await ver(dona, /daqui a 7 dias/);
      await conferir(dona, 'atestados');
      await dona.goto(base);
      await item(dona, /^1 promessa/).click();
      await ver(dona, /Prometeu para \d\d\/\d\d e não pagou/);
      await conferir(dona, 'atrasados-vencida');
      await item(dona, /^Marta Mãe/).click();
      if (!(await campo(dona, 'Mensagem').inputValue()).includes('tinha combinado o pagamento para')) problemas.push('promessa vencida sem a mensagem própria');
      await ver(dona, 'Recebe na sexta');
      if (await dona.getByRole('button', { name: /^Apagar contato/ }).count()) problemas.push('a dona apaga o registro de outra pessoa');
      await conferir(dona, 'atrasados-vencida-folha');
    });
    await passo('pagou: sai da fila e conta como recuperado', async () => {
      for (const v of [15000, 12000]) como(mail('adona'), `select receber_cobranca((select id from cobrancas where academia_id = '${ac()}' and valor = ${v}), 'pix', privado.hoje('${ac()}'))`);
      await dona.goto(`${base}/financeiro/atrasados`);
      await ver(dona, 'Recuperado');
      await ver(dona, /R\$\s270,00/);
      if (await dona.getByText('Marta Mãe').filter({ visible: true }).count()) problemas.push('quem pagou continua na fila');
    });
    await passo('a dona muda o texto das mensagens', async () => {
      await dona.getByRole('button', { name: /mensagens de cobrança/ }).click();
      await campo(dona, 'Cobrança atrasada').fill('Olá, {nome}! Falta {valor}, tudo certo?');
      await conferir(dona, 'mensagens-cobranca');
      await botao(dona, 'Salvar mensagens').click();
      await ver(dona, 'Mensagens salvas.');
      // Financeiro e início usam memórias separadas: ir e voltar não pode quebrar nenhum dos dois.
      await dona.getByRole('link', { name: 'Financeiro' }).first().click();
      await ver(dona, 'Cobrar atrasados');
      await dona.getByRole('link', { name: 'Início' }).first().click();
      await ver(dona, /^Olá, Dora/);
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
