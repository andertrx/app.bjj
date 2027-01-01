// Presença: check-in pelo botão e pelo QR, chamada em três toques, e a chamada que continua sem internet.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const prof = await abrir(navegador, 390, 844);
  const mae = await abrir(navegador, 390, 844);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const some = (p, texto) => p.getByText(texto).filter({ visible: true }).first().waitFor({ state: 'detached' });
  const presenca = (nome) => sql(`select p.situacao || ',' || p.origem from presencas p join pessoas x on x.id = p.aluno_id where p.academia_id = '${ac()}' and x.nome = '${nome}' order by p.id desc limit 1`);
  const ate = async (f, esperado) => {
    for (let i = 0; i < 60 && f() !== esperado; i++) await new Promise((r) => setTimeout(r, 250));
    if (f() !== esperado) throw new Error(`esperava ${esperado}, veio ${f()}`);
  };
  /** Conta os toques até o resultado. */
  const toques = async (nome, maximo, lista) => {
    for (const t of lista) await t();
    if (lista.length > maximo) problemas.push(`${nome}: ${lista.length} toques, o limite é ${maximo}`);
  };
  /** Derruba só a conversa com o servidor, como no tatame sem sinal. */
  const rede = (p, ligada) => (ligada ? p.unroute(/:54321\//) : p.route(/:54321\//, (r) => r.abort('internetdisconnected')));
  try {
    await passo('academia com turma acontecendo agora, professor e uma família', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('pdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('pdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      atual = prof;
      await prof.goto(`${SITE}/convite/${como(mail('pdona'), `select criar_convite('${ac()}', '${mail('pprof')}', '{professor}')`)}`);
      await botao(prof, 'Criar minha conta').click();
      await criarConta(prof, 'Paulo Professor', mail('pprof'));
      await aceitar(prof);
      await botao(prof, 'Aceitar convite').click();
      await prof.waitForURL(base);
      // Começa em 10 minutos, todo dia, para o roteiro valer em qualquer hora.
      como(mail('pdona'), `select salvar_turma('${ac()}', null, jsonb_build_object('nome', 'Kids', 'vagas', 20, 'exige_reserva', false, 'unidade_id', (select id from unidades where academia_id = '${ac()}'),
        'professores', (select jsonb_agg(v.id) from vinculos v join contas c on c.id = v.conta_id where v.academia_id = '${ac()}' and c.email = '${mail('pprof')}'),
        'horarios', (select jsonb_agg(jsonb_build_object('dia', d, 'hora', to_char(now() at time zone 'America/Sao_Paulo' + interval '10 minutes', 'HH24:MI'), 'duracao', 60)) from generate_series(0, 6) d)))`);
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) select '${ac()}', x, d::date from (values ('Marta Mãe', '1985-01-01'), ('Caio Lima', '2016-01-01'), ('Lia Lima', '2018-01-01'), ('Davi Souza', '1992-01-01'), ('Eva Nunes', '1993-01-01')) v(x, d) returning id, nome),
        a as (insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), row_number() over (order by nome), '2026-01-01' from n where nome <> 'Marta Mãe' returning id)
        insert into turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) select '${ac()}', t.id, a.id, 'inscrito', '2026-01-01' from a, turmas t where t.academia_id = '${ac()}'`);
      sql(`insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco) select '${ac()}', x.id, m.id, 'Mãe' from pessoas x, pessoas m where x.academia_id = '${ac()}' and m.academia_id = '${ac()}' and m.nome = 'Marta Mãe' and x.nome like '%Lima'`);
      atual = mae;
      await mae.goto(`${SITE}/convite/${como(mail('pdona'), `select convidar_pessoa((select id from pessoas where academia_id = '${ac()}' and nome = 'Marta Mãe'), '${mail('pmae')}')`)}`);
      await botao(mae, 'Criar minha conta').click();
      await criarConta(mae, 'Marta Mãe', mail('pmae'));
      await aceitar(mae);
      await botao(mae, 'Aceitar convite').click();
      await mae.waitForURL(base);
    });

    await passo('a mãe faz o check-in do filho em um toque', async () => {
      atual = mae;
      await ver(mae, 'Aula de hoje');
      await conferir(mae, 'checkin-inicio');
      await toques('check-in', 2, [() => mae.getByRole('button', { name: /^Fazer check-in. Caio/ }).click()]);
      await mae.getByRole('button', { name: /^Aguardando o professor. Caio/ }).waitFor();
      await ate(() => presenca('Caio Lima'), 'pendente,botao');
      await botao(mae, 'Cancelar check-in de Caio').click();
      await mae.getByRole('button', { name: /^Fazer check-in. Caio/ }).click();
      await ate(() => presenca('Caio Lima'), 'pendente,botao');
      await conferir(mae, 'checkin-pendente');
    });

    await passo('o professor mostra o QR e a mãe usa a câmera', async () => {
      atual = prof;
      await prof.goto(base);
      await botao(prof, 'Mostrar QR da aula').click();
      await prof.getByRole('img', { name: 'Código para fazer o check-in' }).waitFor();
      await conferir(prof, 'qr');
      const aula = prof.url().split('/').at(-2);
      const codigo = como(mail('pprof'), `select codigos_checkin('${aula}') #>> '{codigos,0,codigo}'`);
      atual = mae;
      await mae.goto(`${SITE}/checkin/${codigo}`);
      await mae.getByRole('button', { name: /^Aguardando o professor. Caio/ }).waitFor();
      await conferir(mae, 'checkin-qr');
      await mae.getByRole('button', { name: /^Fazer check-in. Lia/ }).click();
      await mae.getByRole('button', { name: /^Aguardando o professor. Lia/ }).waitFor();
      await ate(() => presenca('Lia Lima'), 'pendente,qr');
      await botao(mae, 'Ir para o início').click();
      await mae.waitForURL(base);
    });

    await passo('a chamada sai em três toques', async () => {
      atual = prof;
      await prof.goto(base);
      await ver(prof, /2 esperando confirmação/);
      await conferir(prof, 'inicio-professor');
      await toques('chamada', 3, [() => botao(prof, 'Iniciar chamada').click(), () => botao(prof, 'Confirmar todos (2)').click(), () => botao(prof, 'Encerrar chamada').click()]);
      await ver(prof, 'Chamada encerrada');
      await ate(() => `${presenca('Caio Lima')} ${presenca('Lia Lima')}`, 'confirmada,botao confirmada,qr');
      await ver(prof, 'Por Paulo Professor.');
      await conferir(prof, 'chamada-encerrada');
      atual = mae;
      await mae.goto(base);
      await mae.getByRole('button', { name: /^Presença confirmada. Caio/ }).waitFor();
    });

    await passo('reabre, inclui quem esqueceu e desfaz', async () => {
      atual = prof;
      await botao(prof, 'Reabrir chamada').click();
      await botao(prof, 'Marcar Davi Souza como presente').click();
      await ate(() => presenca('Davi Souza'), 'confirmada,chamada');
      await conferir(prof, 'chamada');
      await botao(prof, /^Ver Davi Souza/).click();
      await botao(prof, 'Abrir ficha e observações').waitFor();
      await conferir(prof, 'ficha-rapida');
      await botao(prof, 'Fechar').click();
      await botao(prof, 'Desfazer presença de Davi Souza').click();
      await ate(() => presenca('Davi Souza'), '');
    });

    await passo('sem internet a chamada continua, sobrevive a fechar o app e chega depois', async () => {
      const antes = problemas.length;
      await rede(prof, false);
      await botao(prof, 'Marcar Davi Souza como presente').click();
      await ver(prof, /1 marcação guardada neste aparelho/);
      await conferir(prof, 'chamada-sem-internet');
      await prof.reload();
      await ver(prof, /1 marcação guardada neste aparelho/);
      await botao(prof, 'Marcar Eva Nunes como presente').click();
      await botao(prof, 'Encerrar chamada').click();
      await ver(prof, 'Chamada encerrada');
      await ver(prof, /2 marcações guardadas/);
      if (presenca('Davi Souza') !== '') throw new Error('não deveria ter chegado ao servidor');
      await rede(prof, true);
      await ate(() => `${presenca('Davi Souza')} ${presenca('Eva Nunes')}`, 'confirmada,chamada confirmada,chamada');
      await some(prof, /guardadas neste aparelho/);
      await ver(prof, 'Por Paulo Professor.');
      // O navegador registra cada conexão perdida no console. Aqui é o que se espera.
      problemas.splice(antes, problemas.length, ...problemas.slice(antes).filter((x) => !/ERR_INTERNET_DISCONNECTED/.test(x)));
      if (sql(`select count(*) from presencas where academia_id = '${ac()}'`) !== '4') throw new Error('presença duplicada');
    });

    await passo('calendário da família, painel e presenças do dia', async () => {
      atual = mae;
      await mae.goto(base);
      await mae.getByRole('button', { name: /Caio Lima/ }).filter({ hasText: 'Matrícula' }).click();
      await mae.getByRole('img', { name: /: treinou/ }).waitFor();
      await conferir(mae, 'calendario');
      await botao(mae, 'Mês anterior').click();
      await mae.getByRole('img', { name: /: treinou/ }).waitFor({ state: 'detached' });
      atual = dona;
      await dona.goto(base);
      await dona.getByRole('button', { name: /^Presenças hoje: 4/ }).click();
      await ver(dona, /4 presentes. Chamada encerrada/);
      await conferir(dona, 'presencas-dia');
      await dona.getByRole('button', { name: /^Davi Souza/ }).click();
      await botao(dona, 'Definir limite por semana').click();
      await dona.getByLabel('Treinos por semana').fill('2');
      await botao(dona, 'Salvar limite').click();
      await botao(dona, 'Limite: 2 por semana').waitFor();
      await conferir(dona, 'ficha-presencas');
    });

    await passo('regras: exigir o QR muda o botão do aluno e fica no histórico', async () => {
      await dona.goto(`${base}/ajustes/presenca`);
      await dona.getByRole('radio', { name: /O QR confirma/ }).click();
      await dona.getByRole('switch', { name: 'Exigir o QR da aula' }).click();
      await conferir(dona, 'ajustes-presenca');
      await botao(dona, 'Salvar regras').click();
      await ver(dona, 'Regras salvas.');
      como(mail('pdona'), `select reabrir_chamada((select aula_id from presencas where academia_id = '${ac()}' limit 1))`);
      sql(`delete from presencas where academia_id = '${ac()}'`);
      atual = mae;
      await mae.goto(base);
      await mae.getByRole('button', { name: /^Ler o QR da aula. Caio/ }).click();
      await ver(mae, /Abra a câmera do celular/);
      await conferir(mae, 'ajuda-qr');
      atual = dona;
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, /Mudou as regras de presença: /);
      await ver(dona, /Encerrou a chamada de Kids/);
      await conferir(dona, 'historico-presenca');
    });

    await passo('código vencido e pessoa de fora não entram', async () => {
      const antes = problemas.length;
      atual = mae;
      await mae.goto(`${SITE}/checkin/${'a'.repeat(8)}-aaaa-4aaa-8aaa-${'a'.repeat(12)}_60000000_${'b'.repeat(24)}`);
      await ver(mae, 'Este código venceu. Aponte de novo para o QR da aula.');
      await conferir(mae, 'qr-vencido');
      await mae.goto(`${base}/presencas`);
      await ver(mae, 'Você não tem acesso a esta área');
      problemas.splice(antes, problemas.length, ...problemas.slice(antes).filter((x) => !/status of 400/.test(x)));
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
