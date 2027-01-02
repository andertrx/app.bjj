// Interessados: cadastro, mensagem, retorno, aula experimental, virar aluno, não fechou, origens e mensagens da academia.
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
  const filtro = (p, nome) => p.getByRole('checkbox', { name: nome }).filter({ visible: true }).last();
  const item = (p, nome) => p.getByRole('button', { name: nome }).filter({ visible: true }).last();
  const dia = (n) => sql(`select to_char(privado.hoje('${ac()}') + ${n}, 'DD/MM/YYYY')`);
  const abriu = async (p, inicio) => {
    await p.evaluate(() => { window.abertos = []; window.open = (u) => { window.abertos.push(String(u)); return null; }; });
    await botao(p, 'Abrir no WhatsApp').click();
    const u = decodeURIComponent((await p.evaluate(() => window.abertos[0])) ?? '');
    if (!u.startsWith(`https://wa.me/5581988887777?text=${inicio}`)) problemas.push(`link do WhatsApp errado: ${u}`);
  };
  try {
    await passo('academia com recepção', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('idona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('idona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      atual = rec;
      await rec.goto(`${SITE}/convite/${como(mail('idona'), `select criar_convite('${ac()}', '${mail('irec')}', '{recepcao}')`)}`);
      await botao(rec, 'Criar minha conta').click();
      await criarConta(rec, 'Rita Recepção', mail('irec'));
      await aceitar(rec);
      await botao(rec, 'Aceitar convite').click();
      await rec.waitForURL(base);
    });
    await passo('a recepção guarda o primeiro interessado', async () => {
      await rec.goto(`${base}/ajustes`);
      await item(rec, /^Interessados/).click();
      await ver(rec, 'Ninguém para chamar agora');
      await conferir(rec, 'interessados-vazio');
      if (await rec.getByRole('button', { name: /mensagens para interessados/ }).count()) problemas.push('recepção vê o ajuste das mensagens');
      await botao(rec, 'Guardar o primeiro').click();
      await campo(rec, 'Nome').fill('Rui Lima');
      await botao(rec, 'Guardar interessado').click();
      await ver(rec, 'Informe o WhatsApp com DDD.');
      await campo(rec, 'WhatsApp').fill('81988887777');
      await botao(rec, 'Guardar interessado').click();
      await ver(rec, 'Diga de onde a pessoa veio.');
      await filtro(rec, 'Instagram').click();
      await campo(rec, 'Observação (opcional)').fill('Quer treinar à noite');
      await conferir(rec, 'interessado-novo');
      await botao(rec, 'Guardar interessado').click();
      await ver(rec, 'Interessado na lista.');
      await ver(rec, /Ninguém falou ainda/);
    });
    await passo('manda a mensagem e combina o retorno', async () => {
      await item(rec, /^Rui Lima/).click();
      await ver(rec, 'Quer treinar à noite');
      await conferir(rec, 'interessado-ficha');
      await abriu(rec, 'Oi, Rui! Aqui é da Academia Demonstração. Vi que você tem interesse');
      await filtro(rec, 'Amanhã').click();
      await conferir(rec, 'interessado-retorno');
      await botao(rec, 'Guardar').click();
      await ver(rec, 'Contato anotado.');
      await filtro(rec, /^Aguardando/).click();
      await ver(rec, new RegExp(`Falar em ${dia(1).slice(0, 5)}`));
    });
    await passo('marca a experimental para hoje e ela aparece no início', async () => {
      await item(rec, /^Rui Lima/).click();
      await botao(rec, 'Editar ou marcar aula').click();
      await campo(rec, 'Dia da experimental').fill(dia(0));
      await campo(rec, 'Horário').fill('1930');
      await botao(rec, 'Salvar').click();
      await ver(rec, 'Alterações salvas.');
      atual = dona;
      sql(`insert into interessados (academia_id, nome, telefone, origem) values ('${ac()}', 'Bia Nova', '81988887777', 'google'), ('${ac()}', 'Caio Sumiu', '81988887777', 'google')`);
      await dona.goto(base);
      await ver(dona, 'Rui às 19:30');
      await ver(dona, '2 interessados para chamar');
      await conferir(dona, 'inicio-experimental');
      await item(dona, /^1 aula experimental hoje/).click();
      await ver(dona, 'Aula hoje');
      await conferir(dona, 'interessados-lista');
    });
    await passo('veio: a mensagem muda para o convite', async () => {
      await item(dona, /^Rui Lima/).click();
      if (!(await campo(dona, 'Mensagem').inputValue()).includes('aula experimental, hoje às 19:30.')) problemas.push('lembrete sem o horário');
      await conferir(dona, 'interessado-hoje');
      await botao(dona, 'Veio').click();
      await ver(dona, 'Anotado. Bom momento para convidar.');
      if (!(await campo(dona, 'Mensagem').inputValue()).includes('Foi muito bom ter você no tatame')) problemas.push('depois da aula sem a mensagem própria');
    });
    await passo('vira aluno com o nome e o telefone já preenchidos', async () => {
      await botao(dona, 'Cadastrar como aluno').click();
      await ver(dona, /sai da lista de interessados/);
      if ((await campo(dona, 'Nome completo').inputValue()) !== 'Rui Lima' || (await campo(dona, 'Telefone').inputValue()) !== '(81) 98888-7777') problemas.push('cadastro não veio preenchido');
      await campo(dona, 'Nascimento').fill('01011990');
      await conferir(dona, 'interessado-aluno');
      await botao(dona, 'Cadastrar aluno').click();
      await dona.waitForURL(/\/alunos\/[0-9a-f-]{36}$/);
      const r = sql(`select fim || '|' || (telefone is null) || '|' || (aluno_id = (select id from pessoas where academia_id = '${ac()}' and nome = 'Rui Lima')) from interessados where academia_id = '${ac()}' and nome = 'Rui Lima'`);
      if (r !== 'aluno|true|true') problemas.push(`ligação com o aluno errada: ${r}`);
    });
    await passo('quem não fechou fica com o motivo e pode voltar', async () => {
      await dona.getByRole('link', { name: 'Interessados' }).click();
      await item(dona, /^Caio Sumiu/).click();
      await botao(dona, 'Não fechou').click();
      await botao(dona, 'Encerrar').click();
      await ver(dona, 'Diga o motivo.');
      await filtro(dona, 'Parou de responder').click();
      await conferir(dona, 'interessado-nao-fechou');
      await botao(dona, 'Encerrar').click();
      await ver(dona, 'Encerrado.');
      await filtro(dona, /^Encerrados/).click();
      await ver(dona, /Não fechou: parou de responder/);
      await ver(dona, /Virou aluno/);
      await ver(dona, '1 pessoa. 1 fez a experimental, 1 virou aluno');
      await conferir(dona, 'interessados-encerrados');
      await item(dona, /^Caio Sumiu/).click();
      await botao(dona, 'Chamar de novo').click();
      await ver(dona, 'De volta à lista.');
    });
    await passo('apaga a pedido e marca quem já tem cadastro', async () => {
      await item(dona, /^Caio Sumiu/).click();
      await botao(dona, 'Apagar interessado').click();
      await botao(dona, 'Apagar de vez').click();
      await ver(dona, 'Interessado apagado.');
      await item(dona, /^Bia Nova/).click();
      await botao(dona, 'Já tem cadastro de aluno').click();
      await botao(dona, 'Virou aluno').click();
      await ver(dona, 'Mais um aluno!');
      await ver(dona, 'Ninguém para chamar agora');
    });
    await passo('a dona muda as mensagens, e o histórico conta', async () => {
      await dona.getByRole('button', { name: /mensagens para interessados/ }).click();
      await campo(dona, 'Primeiro contato').fill('Olá, {nome}! Vamos treinar na {academia}?');
      await conferir(dona, 'interessados-mensagens');
      await botao(dona, 'Salvar mensagens').click();
      await ver(dona, 'Mensagens salvas.');
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, 'Apagou um interessado');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
