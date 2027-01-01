// Alunos em risco: lista, mensagem pronta, registro do contato e retorno.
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
      await criarConta(dona, 'Dora Dono', mail('rdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('rdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      await entrarPelo(prof, 'Paulo Prof', mail('rprof'), como(mail('rdona'), `select criar_convite('${ac()}', '${mail('rprof')}', '{professor}')`));
      const u = sql(`select id from unidades where academia_id = '${ac()}'`);
      const v = sql(`select v.id from vinculos v join contas c on c.id = v.conta_id where v.academia_id = '${ac()}' and c.email = '${mail('rprof')}'`);
      const horarios = JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, hora: '23:30', duracao: 20 })));
      for (const [nome, p] of [['Kids', `["${v}"]`], ['Adulto', '[]']]) como(mail('rdona'), `select salvar_turma('${ac()}', null, '{"nome":"${nome}","unidade_id":"${u}","vagas":20,"professores":${p},"horarios":${horarios}}')`);
      const resp = JSON.stringify({ nome: 'Marta Silva', parentesco: 'Mãe', financeiro: true });
      como(mail('rdona'), `select salvar_aluno('${ac()}', null, '{"nome":"Caio Silva","nascimento":"2016-05-01","unidade_id":"${u}","inicio":"2025-01-01"}', '${resp}')`);
      const marta = pessoa('Marta Silva');
      como(mail('rdona'), `select salvar_aluno('${ac()}', null, '{"nome":"Bia Silva","nascimento":"2018-05-01","unidade_id":"${u}","inicio":"2025-01-01"}', '${JSON.stringify({ id: marta, nome: 'Marta Silva', parentesco: 'Mãe', financeiro: true })}')`);
      como(mail('rdona'), `select salvar_aluno('${ac()}', null, '{"nome":"Davi Souza","nascimento":"1992-01-01","unidade_id":"${u}","inicio":"2025-01-01"}')`);
      for (const [t, a] of [['Kids', 'Caio Silva'], ['Kids', 'Bia Silva'], ['Adulto', 'Davi Souza']]) como(mail('rdona'), `select inscrever_aluno('${turma(t)}', '${pessoa(a)}', true)`);
      sql(`insert into pessoa_privado (pessoa_id, academia_id, telefone) values ('${marta}', '${ac()}', '81999990000') on conflict (pessoa_id) do update set telefone = excluded.telefone`);
      await entrarPelo(rec, 'Rita Recepção', mail('rrec'), como(mail('rdona'), `select criar_convite('${ac()}', '${mail('rrec')}', '{recepcao}')`));
    });

    await passo('antes da primeira chamada, explica o que falta', async () => {
      atual = dona;
      await dona.goto(base);
      await dona.getByRole('link', { name: 'Em risco' }).click();
      await ver(dona, 'Falta a presença');
      await conferir(dona, 'risco-sem-presenca');
      // Três meses de treinos: Davi vem sempre, Caio parou, Bia caiu.
      sql(`update alunos set criado_em = now() - interval '90 days' where academia_id = '${ac()}';
        update aluno_situacoes set criado_em = now() - interval '90 days' where academia_id = '${ac()}';
        insert into aulas (academia_id, turma_id, data, hora, duracao) select '${ac()}', id, (now() at time zone 'America/Sao_Paulo')::date - d, '10:00', 60 from turmas, generate_series(1, 55) d where academia_id = '${ac()}'`);
      const treinou = (nome, t, dias) => sql(`insert into presencas (academia_id, aula_id, aluno_id, situacao, origem, checkin_em) select '${ac()}', id, '${pessoa(nome)}', 'confirmada', 'botao', now() from aulas where turma_id = '${turma(t)}' and (now() at time zone 'America/Sao_Paulo')::date - data = any (array[${dias}])`);
      treinou('Davi Souza', 'Adulto', Array.from({ length: 27 }, (_, i) => 2 * i + 1));
      treinou('Caio Silva', 'Kids', [40, 30, 20, 14]);
      treinou('Bia Silva', 'Kids', [54, 50, 46, 42, 38, 34, 30, 3]);
      sql('select privado.avaliar_todas()');
      await dona.goto(base);
      await item(dona, /^Em risco/).click();
      await ver(dona, 'Sem treinar há 14 dias');
      await ver(dona, 'Caiu de 7 para 1 treino');
      if (await dona.getByText('Davi Souza').filter({ visible: true }).count()) problemas.push('quem treina sempre apareceu em risco');
      await conferir(dona, 'risco-lista');
    });

    await passo('a dona muda os dias e o texto', async () => {
      await botao(dona, 'Ajustar').click();
      await campo(dona, 'Parou de treinar, para o responsável').fill('oi');
      await botao(dona, 'Salvar ajustes').click();
      await ver(dona, /ao menos 10 letras/);
      await campo(dona, 'Parou de treinar, para o responsável').fill('Oi, {nome}! Cadê {aluno}? Um abraço, {academia}.');
      await conferir(dona, 'risco-ajustes');
      await botao(dona, 'Salvar ajustes').click();
      await ver(dona, 'Ajustes salvos.');
    });

    await passo('a recepção manda a mensagem e registra', async () => {
      atual = rec;
      await rec.goto(`${base}/ajustes`);
      await item(rec, /^Alunos em risco/).click();
      await item(rec, /^Caio Silva/).click();
      await ver(rec, 'Marta Silva, (81) 99999-0000');
      const texto = await campo(rec, 'Mensagem').inputValue();
      if (texto !== 'Oi, Marta! Cadê Caio? Um abraço, Academia Demonstração.') problemas.push(`mensagem montada errado: ${texto}`);
      await conferir(rec, 'risco-mensagem');
      // Não sai para a internet: só guarda o endereço que seria aberto.
      await rec.evaluate(() => { window.abertos = []; window.open = (u) => { window.abertos.push(String(u)); return null; }; });
      await botao(rec, 'Abrir no WhatsApp').click();
      const aberto = await rec.evaluate(() => window.abertos[0]);
      if (!aberto || !decodeURIComponent(aberto).startsWith('https://wa.me/5581999990000?text=Oi, Marta! Cadê Caio?')) problemas.push(`link do WhatsApp errado: ${aberto}`);
      await botao(rec, 'Guardar contato').click();
      await ver(rec, 'Diga qual foi o resultado.');
      await filtro(rec, 'Vai voltar').click();
      await campo(rec, 'Observação (opcional)').fill('Semana de provas');
      await conferir(rec, 'risco-registro');
      await botao(rec, 'Guardar contato').click();
      await ver(rec, 'Contato registrado.');
      await filtro(rec, /^Aguardando/).click();
      await ver(rec, /Falar em \d\d\/\d\d\. Vai voltar/);
      await conferir(rec, 'risco-aguardando');
      if (await botao(rec, 'Ajustar').count()) problemas.push('recepção vê o botão de ajustar');
    });

    await passo('o contato fica na ficha, e só quem registrou apaga', async () => {
      await item(rec, /^Caio Silva/).click();
      await botao(rec, 'Ver a ficha').click();
      await ver(rec, 'WhatsApp: vai voltar');
      await ver(rec, /Semana de provas/);
      await conferir(rec, 'risco-ficha');
      atual = dona;
      await dona.goto(`${base}/alunos/${pessoa('Caio Silva')}`);
      await ver(dona, 'WhatsApp: vai voltar');
      if (await dona.getByRole('button', { name: /^Apagar contato/ }).count()) problemas.push('a dona pode apagar o contato de outra pessoa');
      await dona.goto(`${base}/alunos/${pessoa('Davi Souza')}`);
      await ver(dona, 'Nenhum contato registrado.');
      await botao(dona, 'Novo contato').click();
      await ver(dona, 'Davi não tem telefone no cadastro.');
      await botao(dona, 'Já falei, só registrar').click();
      if (await dona.getByText('Falar de novo', { exact: true }).filter({ visible: true }).count()) problemas.push('pede retorno de quem não está em risco');
      await filtro(dona, 'Pessoalmente').click();
      await filtro(dona, 'Outro').click();
      await botao(dona, 'Guardar contato').click();
      await ver(dona, 'Pessoalmente: outro');
      await dona.getByRole('button', { name: /^Apagar contato/ }).click();
      await botao(dona, 'Apagar contato').click();
      await ver(dona, 'Contato apagado.');
    });

    await passo('professor liberado vê só os alunos dele, sem telefone', async () => {
      atual = prof;
      await prof.goto(`${base}/retencao`);
      await ver(prof, 'Você não tem acesso a esta área');
      como(mail('rdona'), `select definir_permissao_papel('${ac()}', 'professor', 'retencao.ver', true)`);
      await prof.reload();
      await item(prof, /^Bia Silva/).click();
      await ver(prof, /não tem permissão para ver telefones/);
      await conferir(prof, 'risco-professor');
      if (await botao(prof, 'Abrir no WhatsApp').count()) problemas.push('professor sem permissão pode abrir o WhatsApp');
    });

    await passo('voltou a treinar: sai da lista sozinho', async () => {
      sql(`insert into presencas (academia_id, aula_id, aluno_id, situacao, origem, checkin_em) select '${ac()}', id, '${pessoa('Caio Silva')}', 'confirmada', 'botao', now() from aulas where turma_id = '${turma('Kids')}' and data = (now() at time zone 'America/Sao_Paulo')::date - 1`);
      atual = dona;
      await dona.goto(`${base}/retencao`);
      await filtro(dona, /^Encerrados/).click();
      await ver(dona, /1 pessoa voltou a treinar em 30 dias, 1 depois de um contato/);
      await ver(dona, /Voltou a treinar em/);
      await conferir(dona, 'risco-encerrados');
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, /Mudou o aviso de alunos em risco/);
      if (await dona.getByText('Fez uma alteração').count()) problemas.push('histórico sem descrição');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
