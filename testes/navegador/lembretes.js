// Lembretes da academia, escolhas de cada pessoa e o link do e-mail para quem ainda não entrou.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const rec = await abrir(navegador, 320, 700);
  const prof = await abrir(navegador, 390, 844);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const pessoa = (nome) => sql(`select id from pessoas where academia_id = '${ac()}' and nome = '${nome}'`);
  const turma = (nome) => sql(`select id from turmas where academia_id = '${ac()}' and nome = '${nome}'`);
  const filtro = (p, nome) => p.getByRole('checkbox', { name: nome }).filter({ visible: true }).last();
  const item = (p, nome) => p.getByRole('button', { name: nome }).filter({ visible: true }).last();
  const entrarPelo = async (p, nome, email, link) => {
    atual = p;
    await p.goto(`${SITE}/convite/${link}`);
    await botao(p, 'Criar minha conta').click();
    await criarConta(p, nome, email);
    await aceitar(p);
    await botao(p, 'Aceitar convite').click();
    await p.waitForURL(base);
  };
  try {
    await passo('academia com professor, recepção, duas crianças e um adulto', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('ldona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('ldona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      await entrarPelo(prof, 'Paulo Prof', mail('lprof'), como(mail('ldona'), `select criar_convite('${ac()}', '${mail('lprof')}', '{professor}')`));
      const u = sql(`select id from unidades where academia_id = '${ac()}'`);
      const v = sql(`select v.id from vinculos v join contas c on c.id = v.conta_id where v.academia_id = '${ac()}' and c.email = '${mail('lprof')}'`);
      const horarios = JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, hora: '23:30', duracao: 20 })));
      for (const [nome, p] of [['Kids', `["${v}"]`], ['Adulto', '[]']]) como(mail('ldona'), `select salvar_turma('${ac()}', null, '{"nome":"${nome}","unidade_id":"${u}","vagas":20,"professores":${p},"horarios":${horarios}}')`);
      const resp = JSON.stringify({ nome: 'Marta Silva', parentesco: 'Mãe', financeiro: true });
      como(mail('ldona'), `select salvar_aluno('${ac()}', null, '{"nome":"Caio Silva","nascimento":"2016-05-01","unidade_id":"${u}","inicio":"2025-01-01"}', '${resp}')`);
      const marta = pessoa('Marta Silva');
      como(mail('ldona'), `select salvar_aluno('${ac()}', null, '{"nome":"Bia Silva","nascimento":"2018-05-01","unidade_id":"${u}","inicio":"2025-01-01"}', '${JSON.stringify({ id: marta, nome: 'Marta Silva', parentesco: 'Mãe', financeiro: true })}')`);
      como(mail('ldona'), `select salvar_aluno('${ac()}', null, '{"nome":"Davi Souza","nascimento":"1992-01-01","unidade_id":"${u}","inicio":"2025-01-01"}')`);
      for (const [t, a] of [['Kids', 'Caio Silva'], ['Kids', 'Bia Silva'], ['Adulto', 'Davi Souza']]) como(mail('ldona'), `select inscrever_aluno('${turma(t)}', '${pessoa(a)}', true)`);
      sql(`insert into pessoa_privado (pessoa_id, academia_id, telefone) values ('${marta}', '${ac()}', '81999990000') on conflict (pessoa_id) do update set telefone = excluded.telefone`);
      await entrarPelo(rec, 'Rita Recepção', mail('lrec'), como(mail('ldona'), `select criar_convite('${ac()}', '${mail('lrec')}', '{recepcao}')`));
    });

    await passo('a dona liga os lembretes', async () => {
      atual = dona;
      sql('delete from canais_envio');
      await dona.goto(`${base}/ajustes`);
      await item(dona, /^Lembretes/).click();
      await ver(dona, /Ainda não ligado neste sistema: e-mail e notificação no celular/);
      await ver(dona, '0 e-mails e 0 notificações em 30 dias.');
      const chave = (nome) => dona.getByRole('switch', { name: nome }).filter({ visible: true }).last();
      await chave(/^Antes de vencer/).click();
      await chave(/^Aula reservada/).click();
      await filtro(dona, 'Quando: 5 dias antes').click();
      await campo(dona, 'Texto: Antes de vencer').fill('oi');
      await botao(dona, 'Salvar lembretes').click();
      await ver(dona, /Antes de vencer: escreva ao menos 10 letras/);
      await campo(dona, 'Texto: Antes de vencer').fill('{nome}, a cobrança de {valor} vence em {vencimento}.');
      await filtro(dona, 'A partir de: 9h').click();
      await conferir(dona, 'lembretes-ajustes');
      await botao(dona, 'Salvar lembretes').click();
      await ver(dona, 'Lembretes salvos.');
      const guardado = sql(`select string_agg(tipo || ':' || ligado || ':' || quando, ',' order by tipo) from regras_lembrete where academia_id = '${ac()}'`);
      if (guardado !== 'atrasada:false:7,aula:true:3,vence:true:5,venceu:false:1') problemas.push(`regras guardadas: ${guardado}`);
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, /Mudou os lembretes\. Ligados: aula reservada, antes de vencer\. Envios das 9h às 20h/);
    });

    await passo('mostra quantos saíram e o que falhou', async () => {
      sql(`insert into canais_envio values ('email', now()), ('push', now()) on conflict (canal) do update set visto_em = now();
        insert into mensagens (academia_id, conta_id, canal, situacao, erro) select '${ac()}', id, 'email', 'falhou', 'O endereço de e-mail não foi aceito' from contas where email = '${mail('lrec')}';
        insert into mensagens (academia_id, conta_id, canal, situacao, enviada_em) select '${ac()}', id, 'email', 'enviada', now() from contas where email = '${mail('lprof')}'`);
      await dona.goto(`${base}/ajustes/lembretes`);
      await ver(dona, '1 e-mail e 0 notificações em 30 dias. 1 sem sucesso.');
      await ver(dona, /não foi aceito/);
      if (await dona.getByText(/Ainda não ligado/).count()) problemas.push('diz que falta ligar um canal que está ligado');
      await dona.getByText(/não foi aceito/).scrollIntoViewIfNeeded();
      await conferir(dona, 'lembretes-envios');
    });

    await passo('cada pessoa escolhe o que recebe', async () => {
      atual = rec;
      await rec.goto(`${base}/conta`);
      await item(rec, /^Notificações/).click();
      await ver(rec, `Para ${mail('lrec')}`);
      await ver(rec, /tocam no aplicativo do celular/);
      await conferir(rec, 'notificacoes');
      await rec.getByRole('switch', { name: /^Comunicados/ }).filter({ visible: true }).first().click();
      await rec.waitForTimeout(500);
      await rec.reload();
      await ver(rec, `Para ${mail('lrec')}`);
      const ligado = await rec.getByRole('switch', { name: /^Comunicados/ }).filter({ visible: true }).first().getAttribute('aria-checked');
      if (ligado !== 'false') problemas.push('a escolha não ficou guardada');
      sql(`insert into aparelhos_push (conta_id, codigo, plataforma, nome) select id, 'ExponentPushToken[${mail('lrec')}]', 'android', 'Moto G' from contas where email = '${mail('lrec')}'`);
      await rec.reload();
      await botao(rec, 'Remover Moto G').click();
      await botao(rec, 'Remover celular').click();
      await ver(rec, 'Celular removido.');
      await rec.goto(`${base}/ajustes/lembretes`);
      await ver(rec, 'Você não tem acesso a esta área');
    });

    await passo('o link do e-mail leva à tela certa depois de entrar', async () => {
      atual = prof;
      await prof.goto(`${base}/conta`);
      await item(prof, 'Sair deste aparelho').click();
      await campo(prof, 'E-mail').waitFor();
      await prof.goto(`${base}/agenda`);
      await campo(prof, 'E-mail').fill(mail('lprof'));
      await campo(prof, 'Senha').fill('senha-forte-1');
      await botao(prof, 'Entrar').click();
      await prof.waitForURL(`${base}/agenda`);
      // Endereço de uma academia que não é dela: cai no início, sem ficar dando voltas.
      await prof.goto(`${base}/conta`);
      await item(prof, 'Sair deste aparelho').click();
      await campo(prof, 'E-mail').waitFor();
      await prof.goto(base.replace(/[^/]+$/, '00000000-0000-4000-8000-000000000000'));
      await campo(prof, 'E-mail').fill(mail('lprof'));
      await campo(prof, 'Senha').fill('senha-forte-1');
      await botao(prof, 'Entrar').click();
      await prof.waitForURL(base);
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
