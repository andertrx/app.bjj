// Aula experimental na chamada: a recepção escolhe a aula, o professor responde, a recepção recebe. E a aula cancelada vira aviso.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const prof = await abrir(navegador, 320, 700);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const filtro = (p, nome) => p.getByRole('checkbox', { name: nome }).filter({ visible: true }).last();
  const item = (p, nome) => p.getByRole('button', { name: nome }).filter({ visible: true }).last();
  const veio = () => sql(`select coalesce(veio::text, 'nada') from interessados where academia_id = '${ac()}'`);
  let aula;
  try {
    await passo('academia com uma aula daqui a pouco e um professor', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('exdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('exdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      atual = prof;
      await prof.goto(`${SITE}/convite/${como(mail('exdona'), `select criar_convite('${ac()}', '${mail('exprof')}', '{professor}')`)}`);
      await botao(prof, 'Criar minha conta').click();
      await criarConta(prof, 'Paulo Professor', mail('exprof'));
      await aceitar(prof);
      await botao(prof, 'Aceitar convite').click();
      await prof.waitForURL(base);
      como(mail('exdona'), `select salvar_turma('${ac()}', null, jsonb_build_object('nome', 'Iniciantes', 'vagas', 20, 'exige_reserva', false, 'unidade_id', (select id from unidades where academia_id = '${ac()}'),
        'professores', (select jsonb_agg(v.id) from vinculos v join contas c on c.id = v.conta_id where v.academia_id = '${ac()}' and c.email = '${mail('exprof')}'),
        'horarios', (select jsonb_agg(jsonb_build_object('dia', d, 'hora', to_char(now() at time zone 'America/Sao_Paulo' + interval '10 minutes', 'HH24:MI'), 'duracao', 60)) from generate_series(0, 6) d)))`);
      aula = sql(`select id || '|' || to_char(data, 'DD/MM/YYYY') || '|' || to_char(hora, 'HH24:MI') from aulas where academia_id = '${ac()}' order by data, hora limit 1`).split('|');
    });
    await passo('escolhe a aula ao cadastrar', async () => {
      atual = dona;
      await dona.goto(`${base}/interessados`);
      await botao(dona, 'Guardar o primeiro').click();
      await campo(dona, 'Nome').fill('Vera Visita');
      await campo(dona, 'WhatsApp').fill('81988887777');
      await filtro(dona, 'Instagram').click();
      await campo(dona, 'Dia da experimental').fill(aula[1]);
      await filtro(dona, `${aula[2]} Iniciantes`).click();
      await ver(dona, 'O nome aparece na chamada desta aula.');
      if ((await campo(dona, 'Horário').inputValue()) !== aula[2]) problemas.push('horário não veio da aula');
      await conferir(dona, 'experimental-escolher');
      await botao(dona, 'Guardar interessado').click();
      await ver(dona, new RegExp(`${aula[2]}, Iniciantes`));
    });
    await passo('o professor vê na chamada, responde e desfaz', async () => {
      atual = prof;
      await prof.goto(`${base}/chamada/${aula[0]}`);
      await ver(prof, 'Veio conhecer?');
      await conferir(prof, 'experimental-chamada');
      await botao(prof, 'Vera Visita faltou').click();
      await botao(prof, 'Desfazer resposta de Vera Visita').click();
      await botao(prof, 'Vera Visita veio').click();
      await ver(prof, 'Anotado. A recepção já pode convidar.');
      await botao(prof, 'Desfazer resposta de Vera Visita').waitFor();
      if (veio() !== 'true') problemas.push(`resposta não gravou: ${veio()}`);
      await conferir(prof, 'experimental-veio');
      await prof.goto(`${base}/interessados`);
      await ver(prof, /não tem acesso|sem permissão|não tem permissão/i);
    });
    await passo('a dona recebe a resposta com a mensagem certa', async () => {
      atual = dona;
      await dona.reload();
      await ver(dona, /Fez a experimental/);
      await item(dona, /^Vera Visita/).click();
      if (!(await campo(dona, 'Mensagem').inputValue()).includes('Foi muito bom ter você no tatame')) problemas.push('mensagem de depois da aula não veio');
    });
    await passo('aula cancelada: avisa para remarcar', async () => {
      sql(`update interessados set veio = null where academia_id = '${ac()}'`);
      como(mail('exdona'), `update aulas set situacao = 'cancelada', cancelada_por = 'pessoa' where id = '${aula[0]}'`);
      await dona.goto(base);
      await ver(dona, '1 interessado para chamar');
      await dona.goto(`${base}/interessados`);
      await ver(dona, 'Remarcar');
      await item(dona, /^Vera Visita/).click();
      if (!(await campo(dona, 'Mensagem').inputValue()).includes('não vai mais acontecer nesse horário')) problemas.push('aula cancelada sem a mensagem própria');
      if (await dona.getByRole('button', { name: 'Veio', exact: true }).count()) problemas.push('pergunta se veio numa aula cancelada');
      await conferir(dona, 'experimental-cancelada');
      await botao(dona, 'Editar ou remarcar').click();
      await campo(dona, 'Dia da experimental').fill(sql(`select to_char(data, 'DD/MM/YYYY') from aulas where academia_id = '${ac()}' and situacao = 'agendada' order by data limit 1`));
      await filtro(dona, `${aula[2]} Iniciantes`).click();
      await botao(dona, 'Salvar').click();
      await ver(dona, 'Alterações salvas.');
      await ver(dona, 'Ninguém para chamar agora');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
