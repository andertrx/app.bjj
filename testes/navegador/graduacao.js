// Graduação: faixa de chegada, presença que aproxima, aptos, lote, justificativa, certificado público, exigências e plano da aula.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const prof = await abrir(navegador, 390, 844);
  const mae = await abrir(navegador, 390, 844);
  const rua = await abrir(navegador, 390, 844);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const pessoa = (nome) => sql(`select id from pessoas where academia_id = '${ac()}' and nome = '${nome}'`);
  const faixa = (nome) => sql(`select f ->> 'nome' || ',' || (f ->> 'grau') from privado.faixa_de('${pessoa(nome)}') f`);
  const igual = (veio, esperado) => {
    if (veio !== esperado) throw new Error(`esperava ${esperado}, veio ${veio}`);
  };
  const entrarPelo = async (p, nome, email, link) => {
    atual = p;
    await p.goto(`${SITE}/convite/${link}`);
    await botao(p, 'Criar minha conta').click();
    await criarConta(p, nome, email);
    await aceitar(p);
    await botao(p, 'Aceitar convite').click();
    await p.waitForURL(base);
  };
  const marca = (p, nome) => p.getByRole('radio', { name: nome, exact: true }).filter({ visible: true }).last();
  try {
    await passo('academia com turma, professor e uma família', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('gdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('gdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      const convite = como(mail('gdona'), `select criar_convite('${ac()}', '${mail('gprof')}', '{professor}')`);
      await entrarPelo(prof, 'Paulo Professor', mail('gprof'), convite);
      como(mail('gdona'), `select salvar_turma('${ac()}', null, jsonb_build_object('nome', 'Livre', 'vagas', 20, 'exige_reserva', false, 'unidade_id', (select id from unidades where academia_id = '${ac()}'),
        'professores', (select jsonb_agg(v.id) from vinculos v join contas c on c.id = v.conta_id where v.academia_id = '${ac()}' and c.email = '${mail('gprof')}'),
        'horarios', (select jsonb_agg(jsonb_build_object('dia', d, 'hora', to_char(now() at time zone 'America/Sao_Paulo' + interval '10 minutes', 'HH24:MI'), 'duracao', 60)) from generate_series(0, 6) d)))`);
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) select '${ac()}', x, d::date from (values ('Marta Mãe', '1985-01-01'), ('Caio Lima', '${new Date().getFullYear() - 10}-03-01'), ('Davi Souza', '1992-01-01'), ('Eva Nunes', '1993-01-01'), ('Gil Prado', '1994-01-01')) v(x, d) returning id, nome),
        a as (insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), row_number() over (order by nome), '2025-01-01' from n where nome <> 'Marta Mãe' returning id)
        insert into turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) select '${ac()}', t.id, a.id, 'inscrito', '2025-01-01' from a, turmas t where t.academia_id = '${ac()}'`);
      sql(`insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco) values ('${ac()}', '${pessoa('Caio Lima')}', '${pessoa('Marta Mãe')}', 'Mãe')`);
      await entrarPelo(mae, 'Marta Mãe', mail('gmae'), como(mail('gdona'), `select convidar_pessoa('${pessoa('Marta Mãe')}', '${mail('gmae')}')`));
      await ver(mae, 'A faixa ainda não foi informada.');
    });

    await passo('o professor informa a faixa de vários de uma vez', async () => {
      atual = prof;
      await prof.goto(`${base}/graduacao`);
      await ver(prof, 'Ninguém aqui');
      await prof.getByRole('checkbox', { name: /^Sem faixa, 4/ }).click();
      await ver(prof, 'Faixa não informada');
      await conferir(prof, 'graduacao-sem-faixa');
      for (const n of ['Davi Souza', 'Eva Nunes', 'Gil Prado']) await prof.getByRole('checkbox', { name: `Selecionar ${n}` }).click();
      await botao(prof, 'Informar faixa de 3').click();
      await marca(prof, 'Branca').click();
      await campo(prof, 'Aulas desde que recebeu a faixa').fill('29');
      await conferir(prof, 'graduacao-informar');
      await botao(prof, 'Salvar faixa').click();
      await ver(prof, 'Faixa informada para 3 alunos.');
      igual(faixa('Gil Prado'), 'branca,0');
    });

    await passo('pela ficha, informa a faixa de uma criança', async () => {
      await prof.goto(`${base}/alunos/${pessoa('Caio Lima')}`);
      await botao(prof, 'Informar a faixa atual').click();
      await marca(prof, 'Cinza e branca').click();
      await botao(prof, 'Aumentar graus').click();
      await botao(prof, 'Salvar faixa').click();
      await ver(prof, 'Faixa cinza e branca, 1 grau');
      igual(faixa('Caio Lima'), 'cinza e branca,1');
    });

    await passo('a presença confirmada na chamada aproxima do próximo grau', async () => {
      await prof.goto(`${base}/graduacao?grupo=perto`);
      await ver(prof, 'Falta 1 aula');
      await conferir(prof, 'graduacao-perto');
      await prof.goto(base);
      await botao(prof, 'Iniciar chamada').click();
      await ver(prof, 'Faixa branca, sem graus');
      await conferir(prof, 'chamada-com-faixa');
      for (const n of ['Davi Souza', 'Eva Nunes', 'Gil Prado']) await botao(prof, `Marcar ${n} como presente`).click();
      for (let i = 0; i < 60 && sql(`select count(*) from presencas where academia_id = '${ac()}' and situacao = 'confirmada'`) !== '3'; i++) await prof.waitForTimeout(200);
      await prof.goto(`${base}/graduacao`);
      await prof.getByRole('checkbox', { name: /^Aptos, 3/ }).waitFor();
      await ver(prof, 'Apto: 1º grau');
      await conferir(prof, 'graduacao-aptos');
    });

    await passo('gradua dois de uma vez e recebe os certificados', async () => {
      await prof.getByRole('checkbox', { name: 'Selecionar Eva Nunes' }).click();
      await prof.getByRole('checkbox', { name: 'Selecionar Gil Prado' }).click();
      await botao(prof, 'Graduar 2').click();
      await conferir(prof, 'graduar-lote');
      await botao(prof, 'Registrar 2 graduações').click();
      await ver(prof, '2 graduações registradas');
      await conferir(prof, 'graduar-pronto');
      igual(faixa('Eva Nunes') + ' ' + faixa('Gil Prado'), 'branca,1 branca,1');
      await botao(prof, 'Concluir').click();
      await prof.getByRole('checkbox', { name: /^Aptos, 1/ }).waitFor();
    });

    await passo('fora das exigências, pede a justificativa', async () => {
      await prof.goto(`${base}/alunos/${pessoa('Davi Souza')}`);
      await botao(prof, 'Graduar').click();
      await ver(prof, 'Cumpre as exigências');
      await botao(prof, 'Escolher outra faixa ou grau').click();
      await marca(prof, 'Azul').click();
      await botao(prof, 'Registrar graduação').click();
      await ver(prof, 'Escreva por que está graduando agora.');
      await conferir(prof, 'graduar-justificativa');
      await campo(prof, 'Justificativa').fill('Campeão estadual na faixa branca');
      await campo(prof, 'Observação (opcional)').fill('Parabéns!');
      await botao(prof, 'Registrar graduação').click();
      await ver(prof, 'Graduação registrada.');
      await botao(prof, 'Concluir').click();
      await ver(prof, 'Justificativa: Campeão estadual');
      await conferir(prof, 'ficha-jornada');
      igual(faixa('Davi Souza'), 'azul,0');
    });

    const codigo = sql(`select codigo from graduacoes where aluno_id = '${pessoa('Davi Souza')}' and tipo = 'promocao'`);
    await passo('qualquer pessoa confere o certificado, sem entrar', async () => {
      atual = rua;
      await rua.goto(`${SITE}/c/${codigo}`);
      await ver(rua, 'Davi Souza');
      await ver(rua, /^Válido em/);
      await conferir(rua, 'certificado');
      if (process.env.FOTOS) await rua.pdf({ path: `${process.env.FOTOS}/certificado.pdf`, preferCSSPageSize: true });
      await botao(rua, 'Enviar').click();
      await ver(rua, `${SITE}/c/${codigo}`);
      await rua.goto(`${SITE}/c/naoexiste`);
      await ver(rua, 'Certificado não encontrado');
    });

    await passo('a mãe acompanha a faixa do filho', async () => {
      atual = mae;
      await mae.goto(base);
      await ver(mae, 'Faixa cinza e branca, 1 grau');
      await ver(mae, 'faltam 20 aulas');
      await conferir(mae, 'inicio-familia-faixa');
      await mae.goto(`${base}/familia/${pessoa('Caio Lima')}`);
      await ver(mae, 'Faixa informada ao entrar no sistema');
      await conferir(mae, 'familia-jornada');
      if (await mae.getByRole('button', { name: 'Graduar' }).count()) problemas.push('a família vê o botão Graduar');
    });

    await passo('a dona anula e o certificado deixa de valer', async () => {
      atual = dona;
      await dona.goto(`${base}/alunos/${pessoa('Davi Souza')}`);
      await botao(dona, 'Anular a última').click();
      await campo(dona, 'Motivo').fill('Registrada no aluno errado');
      await conferir(dona, 'anular');
      await botao(dona, 'Anular graduação').click();
      await ver(dona, 'Graduação anulada.');
      igual(faixa('Davi Souza'), 'branca,0');
      await rua.goto(`${SITE}/c/${codigo}`);
      await ver(rua, 'Certificado anulado');
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, /Anulou a graduação de Davi Souza: faixa azul/);
    });

    await passo('a dona confere o modelo e muda uma exigência', async () => {
      await dona.goto(`${base}/graduacao`);
      await ver(dona, /precisam ser conferidas/);
      await botao(dona, 'Conferir faixas e exigências').click();
      await ver(dona, 'A conferir com a sua federação');
      await conferir(dona, 'ajustes-graduacao');
      await botao(dona, 'Já conferi a trilha Adulto').click();
      await ver(dona, /^Conferida em/);
      await dona.getByRole('button', { name: /^Branca.*4 graus/ }).filter({ visible: true }).last().click();
      await ver(dona, 'Editar faixa');
      await campo(dona, '1º grau: aulas').fill('40');
      await conferir(dona, 'editar-faixa');
      await botao(dona, 'Salvar faixa').click();
      await ver(dona, 'Faixa salva.');
      igual(sql(`select privado.situacao_graduacao('${pessoa('Davi Souza')}') #>> '{proximo,exige,aulas}'`), '40');
    });

    await passo('cria uma faixa nova, com a prévia, e retira', async () => {
      await dona.goto(`${base}/ajustes/graduacao`);
      await botao(dona, 'Nova faixa em Adulto').click();
      await campo(dona, 'Nome da faixa').fill('laranja');
      await marca(dona, 'Tecido: Laranja').click();
      await dona.getByRole('img', { name: 'Faixa laranja, 1 grau' }).filter({ visible: true }).waitFor();
      await botao(dona, 'Salvar faixa').click();
      await dona.getByRole('button', { name: /^Laranja.*Sem exigência/ }).filter({ visible: true }).last().click();
      await botao(dona, 'Retirar faixa').click();
      await botao(dona, 'Retirar faixa').click();
      await ver(dona, 'Faixa retirada da trilha.');
      igual(sql(`select count(*) from niveis where academia_id = '${ac()}' and nome = 'laranja'`), '1');
    });

    await passo('a dona só gradua depois de liberar para si', async () => {
      await dona.goto(`${base}/graduacao`);
      await botao(dona, 'Abrir permissões').click();
      await dona.getByRole('switch', { name: 'Registrar faixa ou grau' }).filter({ visible: true }).first().click();
      await ver(dona, /liberado para Dono/);
      await dona.goto(`${base}/alunos/${pessoa('Gil Prado')}`);
      await botao(dona, 'Graduar').waitFor();
    });

    await passo('o professor escreve o plano da aula', async () => {
      atual = prof;
      const aula = sql(`select id from aulas where academia_id = '${ac()}' order by data, hora limit 1`);
      await prof.goto(`${base}/agenda/${aula}`);
      await campo(prof, 'Plano').fill('Passagem de guarda e treino livre');
      await conferir(prof, 'plano-da-aula');
      await botao(prof, 'Salvar plano e resumo').click();
      await ver(prof, 'Salvo por Paulo Professor');
      igual(sql(`select plano from aula_planos where aula_id = '${aula}'`), 'Passagem de guarda e treino livre');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
