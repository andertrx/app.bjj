// Comunicados, avisos automáticos, agendamento e o Início da família.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const mae = await abrir(navegador, 320, 700);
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
  const sino = (p, nome) => p.getByRole('button', { name: nome, exact: true }).filter({ visible: true }).last();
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
    await passo('academia com professor, mãe de dois e um adulto sem acesso', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('vdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('vdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      await entrarPelo(prof, 'Paulo Prof', mail('vprof'), como(mail('vdona'), `select criar_convite('${ac()}', '${mail('vprof')}', '{professor}')`));
      const u = sql(`select id from unidades where academia_id = '${ac()}'`);
      const v = sql(`select v.id from vinculos v join contas c on c.id = v.conta_id where v.academia_id = '${ac()}' and c.email = '${mail('vprof')}'`);
      const horarios = JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, hora: '23:30', duracao: 20 })));
      for (const [nome, p] of [['Kids', `["${v}"]`], ['Adulto', '[]']]) como(mail('vdona'), `select salvar_turma('${ac()}', null, '{"nome":"${nome}","unidade_id":"${u}","vagas":20,"professores":${p},"horarios":${horarios}}')`);
      const resp = JSON.stringify({ nome: 'Marta Silva', parentesco: 'Mãe', financeiro: true });
      como(mail('vdona'), `select salvar_aluno('${ac()}', null, '{"nome":"Caio Silva","nascimento":"2016-05-01","unidade_id":"${u}","inicio":"2025-01-01"}', '${resp}')`);
      const marta = pessoa('Marta Silva');
      como(mail('vdona'), `select salvar_aluno('${ac()}', null, '{"nome":"Bia Silva","nascimento":"2018-05-01","unidade_id":"${u}","inicio":"2025-01-01"}', '${JSON.stringify({ id: marta, nome: 'Marta Silva', parentesco: 'Mãe', financeiro: true })}')`);
      como(mail('vdona'), `select salvar_aluno('${ac()}', null, '{"nome":"Davi Souza","nascimento":"1992-01-01","unidade_id":"${u}","inicio":"2025-01-01"}')`);
      for (const [t, a] of [['Kids', 'Caio Silva'], ['Kids', 'Bia Silva'], ['Adulto', 'Davi Souza']]) como(mail('vdona'), `select inscrever_aluno('${turma(t)}', '${pessoa(a)}', true)`);
      await entrarPelo(mae, 'Marta Silva', mail('vmae'), como(mail('vdona'), `select convidar_pessoa('${marta}', '${mail('vmae')}')`));
    });

    await passo('a dona escreve, vê o alcance e envia', async () => {
      atual = dona;
      await dona.goto(base);
      await dona.getByRole('link', { name: 'Comunicados' }).click();
      await ver(dona, 'Nenhum comunicado ainda');
      await conferir(dona, 'avisos-comunicados-vazio');
      await botao(dona, 'Escrever o primeiro').click();
      await botao(dona, 'Enviar agora').click();
      await ver(dona, 'Dê um título de 3 a 80 letras.');
      await campo(dona, 'Título').fill('Seminário no sábado');
      await campo(dona, 'Comunicado').fill('Sábado às 10h, aberto a todas as faixas.\nTraga o quimono e chegue quinze minutos antes para a pesagem e as fotos da turma.');
      await ver(dona, /Vai chegar a 1 pessoa\. 1 aluno fica de fora/);
      await filtro(dona, 'Turmas').click();
      await botao(dona, 'Enviar agora').click();
      await ver(dona, 'Escolha quem vai receber.');
      await filtro(dona, 'Adulto').click();
      await ver(dona, 'Ninguém deste público tem acesso ao app ainda.');
      await botao(dona, 'Enviar agora').click();
      await ver(dona, /Ninguém receberia agora/);
      await filtro(dona, 'Kids').click();
      await ver(dona, /Vai chegar a 1 pessoa/);
      await conferir(dona, 'avisos-escrever');
      await botao(dona, 'Enviar agora').click();
      await ver(dona, /não dá para mudar o texto/);
      await conferir(dona, 'avisos-confirmar');
      await botao(dona, 'Enviar comunicado').click();
      await ver(dona, 'Comunicado enviado.');
      await ver(dona, /Chegou a 1 pessoa\. Ninguém leu ainda/);
    });

    await passo('a mãe recebe um aviso só, no Início e no sino', async () => {
      atual = mae;
      await mae.goto(base);
      await sino(mae, 'Avisos, 1 novo').waitFor();
      await ver(mae, 'Seminário no sábado');
      await ver(mae, 'Treinos deste mês');
      await conferir(mae, 'avisos-inicio-familia');
      await item(mae, /Seminário no sábado/).click();
      await ver(mae, /pesagem e as fotos da turma/);
      await conferir(mae, 'avisos-aberto');
      await botao(mae, 'Fechar').click();
      await sino(mae, 'Avisos').waitFor();
    });

    await passo('a dona vê quem leu e quem ficou de fora', async () => {
      atual = dona;
      await item(dona, /Seminário no sábado/).click();
      await ver(dona, 'Quem recebeu');
      await dona.reload();
      await ver(dona, /Leu em/);
      await ver(dona, 'Não foi possível avisar');
      await ver(dona, 'Davi Souza');
      await conferir(dona, 'avisos-alcance');
    });

    await passo('agenda, edita, sai na hora e cancela outro', async () => {
      await dona.goto(`${base}/comunicados/escrever`);
      await campo(dona, 'Título').fill('Graduação');
      await campo(dona, 'Comunicado').fill('A graduação será no fim do mês.');
      await dona.getByRole('switch', { name: /Agendar para depois/ }).click();
      await campo(dona, 'Dia').fill('01012020');
      await botao(dona, 'Agendar').click();
      await ver(dona, 'Escolha um horário que ainda não passou.');
      const amanha = sql(`select to_char((now() at time zone 'America/Sao_Paulo')::date + 1, 'DD/MM/YYYY')`);
      await campo(dona, 'Dia').fill(amanha);
      await campo(dona, 'Hora').fill('08:15');
      await conferir(dona, 'avisos-agendar');
      await botao(dona, 'Agendar').click();
      await ver(dona, 'Comunicado agendado.');
      await ver(dona, `Sai em ${amanha} às 08:15`);
      await conferir(dona, 'avisos-comunicados');
      await item(dona, /^Graduação/).click();
      await botao(dona, 'Editar').click();
      await ver(dona, 'Editar comunicado');
      await campo(dona, 'Título').fill('Graduação de verão');
      await botao(dona, 'Agendar').click();
      await ver(dona, 'Graduação de verão');
      sql(`update comunicados set publicar_em = now() - interval '1 minute' where academia_id = '${ac()}' and titulo = 'Graduação de verão'; select privado.publicar_agendados(); select privado.publicar_agendados()`);
      const n = sql(`select count(*) from avisos where academia_id = '${ac()}' and titulo = 'Graduação de verão'`);
      if (n !== '1') problemas.push(`comunicado agendado gerou ${n} avisos, e não 1`);
      const id = como(mail('vdona'), `select salvar_comunicado('${ac()}', null, '{"titulo":"Engano","texto":"Apagar","publico":"todos","alvos":[],"data":"${sql(`select (now() at time zone 'America/Sao_Paulo')::date + 3`)}","hora":"10:00"}')`);
      await dona.goto(`${base}/comunicados/${id}`);
      await botao(dona, 'Cancelar envio').click();
      await botao(dona, 'Cancelar envio').click();
      await ver(dona, 'Envio cancelado.');
    });

    await passo('professor liberado fala só com a turma dele', async () => {
      atual = prof;
      await prof.goto(`${base}/ajustes`);
      await ver(prof, 'Mais');
      if (await item(prof, /^Comunicados/).count()) problemas.push('professor vê Comunicados sem permissão');
      como(mail('vdona'), `select definir_permissao_papel('${ac()}', 'professor', 'comunicados.enviar', true)`);
      await prof.reload();
      await item(prof, /^Comunicados/).click();
      await ver(prof, 'Nenhum comunicado ainda');
      await botao(prof, 'Escrever').click();
      await campo(prof, 'Título').fill('Treino de quinta');
      if (await filtro(prof, 'Equipe').count()) problemas.push('professor pode escolher a equipe');
      await filtro(prof, 'Kids').click();
      if (await filtro(prof, 'Adulto').count()) problemas.push('professor vê a turma de outro');
      await campo(prof, 'Comunicado').fill('Na quinta o treino será sem quimono.');
      await ver(prof, /Vai chegar a 1 pessoa/);
      await conferir(prof, 'avisos-escrever-professor');
      await botao(prof, 'Enviar agora').click();
      await botao(prof, 'Enviar comunicado').click();
      await ver(prof, 'Comunicado enviado.');
    });

    await passo('aula cancelada e pagamento viram avisos', async () => {
      const aula = sql(`select id from aulas where turma_id = '${turma('Kids')}' and data > (now() at time zone 'America/Sao_Paulo')::date order by data limit 1`);
      como(mail('vdona'), `select mudar_aula('${aula}', true, 'Tatame em manutenção')`);
      const cob = como(mail('vdona'), `select criar_cobranca('${pessoa('Caio Silva')}', '${pessoa('Marta Silva')}', (now() at time zone 'America/Sao_Paulo')::date, 'Kimono', 25000)`);
      atual = mae;
      await mae.goto(base);
      await ver(mae, /Kimono: R\$/);
      como(mail('vdona'), `select receber_cobranca('${cob}', 'pix', (now() at time zone 'America/Sao_Paulo')::date)`);
      await mae.reload();
      await ver(mae, 'Pagamentos em dia');
      await sino(mae, 'Avisos, 4 novos').click();
      await ver(mae, 'Aula cancelada');
      await ver(mae, /Tatame em manutenção/);
      await ver(mae, /Recebemos R\$ 250,00/);
      await conferir(mae, 'avisos-lista');
      await item(mae, /^Pagamento confirmado/).click();
      await botao(mae, 'Ver pagamento').click();
      await mae.waitForURL(/\/pagamentos\//);
      await mae.goto(`${base}/avisos`);
      await botao(mae, 'Marcar todos como lidos').click();
      await ver(mae, 'Tudo lido.');
      if (await botao(mae, 'Marcar todos como lidos').count()) problemas.push('o botão de marcar continuou depois de ler tudo');
    });

    await passo('retirado some para a mãe; histórico e menu de quem é da equipe', async () => {
      atual = dona;
      await dona.goto(`${base}/comunicados`);
      await item(dona, /^Seminário no sábado/).click();
      await botao(dona, 'Retirar comunicado').click();
      await botao(dona, 'Retirar comunicado').click();
      await ver(dona, 'Comunicado retirado.');
      await ver(dona, 'Retirado em');
      await mae.reload();
      await ver(mae, 'Aula cancelada');
      if (await mae.getByText('Seminário no sábado').filter({ visible: true }).count()) problemas.push('comunicado retirado continua na lista da mãe');
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, /Retirou o comunicado "Seminário no sábado"/);
      await ver(dona, /Agendou o comunicado "Graduação"/);
      if (await dona.getByText('Fez uma alteração').count()) problemas.push('histórico sem descrição');
      await dona.goto(`${base}/avisos`);
      await ver(dona, 'Nenhum aviso');
      await conferir(dona, 'avisos-vazio');
      await dona.setViewportSize({ width: 1366, height: 480 });
      await dona.getByRole('link', { name: 'Conta' }).click();
      await dona.waitForURL(/\/conta$/);
      await dona.setViewportSize({ width: 1366, height: 768 });
      await mae.goto(`${base}/comunicados`);
      await ver(mae, 'Você não tem acesso a esta área');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
