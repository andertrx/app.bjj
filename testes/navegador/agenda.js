// Turmas e agenda: criar turma, inscrever, espera, reserva, cancelamento, feriado, substituto e a visão do professor.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

const amanha = () => new Date(Date.now() + 86400000 - 3 * 3600000).toISOString().slice(0, 10);
const br = (iso) => iso.split('-').reverse().join('');

(async () => {
  const navegador = await chromium.launch();
  const p = await abrir(navegador, 390, 844);
  let prof;
  let base = '';
  let atual = p;
  let erro;
  const escolher = async (pg, nome) => {
    await pg.getByRole('button', { name: nome }).or(pg.getByRole('link', { name: nome })).filter({ visible: true }).last().click();
  };
  try {
    await passo('preparar academia e professor', async () => {
      await p.goto(`${SITE}/criar-conta`);
      await criarConta(p, 'Dora Dono', mail('agenda'));
      await aceitar(p);
      await botao(p, 'Criar minha academia').click();
      await campo(p, 'Nome da academia').fill('Academia Demonstração');
      await campo(p, 'Cidade').fill('Recife');
      await botao(p, 'Criar academia').click();
      await p.waitForURL(/\/a\/[0-9a-f-]{36}$/);
      base = p.url();
      const ac = base.split('/').pop();
      prof = await abrir(navegador, 390, 844);
      atual = prof;
      await prof.goto(`${SITE}/criar-conta`);
      await criarConta(prof, 'Rui Professor', mail('prof'));
      await aceitar(prof);
      await botao(prof, 'Criar minha academia').waitFor();
      atual = p;
      sql(`with v as (insert into vinculos (academia_id, conta_id) select '${ac}', id from contas where nome = 'Rui Professor' order by criado_em desc limit 1 returning id, academia_id)
        insert into vinculo_papeis (academia_id, vinculo_id, papel) select academia_id, id, 'professor' from v;
        with n as (insert into pessoas (academia_id, nome, nascimento) select '${ac}', x, d::date from (values ('Ana Demonstração','1990-01-01'), ('Bia Demonstração','1991-01-01'), ('Caio Demonstração','2018-01-01'), ('Davi Demonstração','1992-01-01')) v(x, d) returning id, nome)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac}', (select id from unidades where academia_id = '${ac}'), row_number() over (order by nome), '2026-01-01' from n`);
    });
    await passo('primeira turma, com campos conferidos', async () => {
      await p.goto(base);
      await ver(p, 'Criar a primeira turma');
      await ver(p, 'Nenhuma aula hoje.');
      await conferir(p, 'inicio');
      await p.getByRole('link', { name: 'Agenda' }).filter({ visible: true }).first().waitFor();
      if (await p.getByRole('link', { name: 'Mais' }).filter({ visible: true }).count()) {
        await p.getByRole('link', { name: 'Mais' }).filter({ visible: true }).first().click();
        await p.getByRole('button', { name: /^Turmas/ }).filter({ visible: true }).first().click();
      } else await p.getByRole('link', { name: 'Turmas' }).filter({ visible: true }).first().click();
      await ver(p, 'Nenhuma turma ainda');
      await conferir(p, 'turmas-vazio');
      await botao(p, 'Criar turma').click();
      await campo(p, 'Nome da turma').fill('Adulto noite');
      await botao(p, 'Criar turma').click();
      await ver(p, 'Escolha ao menos um dia.');
      for (const d of ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']) await p.getByRole('checkbox', { name: `${d}, horário 1` }).click();
      await campo(p, 'Começa às').fill('2359');
      await p.getByRole('checkbox', { name: 'Rui Professor' }).click();
      await campo(p, 'Vagas por aula').fill('1');
      await campo(p, 'De').fill('16');
      await conferir(p, 'turma-nova');
      await botao(p, 'Criar turma').click();
      await ver(p, 'Turma criada. As aulas já estão na agenda.');
      await ver(p, '0 de 1 vaga');
    });
    await passo('inscrição, espera e troca automática', async () => {
      const incluir = async (nome) => {
        await botao(p, 'Incluir aluno').click();
        await escolher(p, new RegExp(nome));
      };
      await incluir('Caio');
      await ver(p, 'Fora da faixa de idade');
      await conferir(p, 'fora-da-idade');
      await botao(p, 'Voltar').click();
      await escolher(p, /Ana/);
      await ver(p, 'Ana Demonstração entrou na turma.');
      await incluir('Bia');
      await ver(p, 'Turma sem vaga: Bia Demonstração entrou na espera.');
      await conferir(p, 'turma');
      await botao(p, 'Retirar Ana Demonstração').click();
      await botao(p, 'Retirar').click();
      await ver(p, 'Ana Demonstração saiu da turma. Bia Demonstração saiu da espera e ganhou a vaga.');
    });
    await passo('agenda e aula', async () => {
      await p.goto(`${base}/agenda?dia=${amanha()}`);
      await ver(p, 'Lotada');
      await conferir(p, 'agenda');
      await escolher(p, /Adulto noite/);
      await ver(p, 'Lugar fixo na turma');
    });
    const aula = () => p.url();
    await passo('aula avulsa vai para a espera', async () => {
      await ver(p, /1 de 1 vaga/);
      await botao(p, 'Colocar na espera').click();
      await escolher(p, /Davi/);
      await ver(p, 'Davi Demonstração entrou na espera.');
      await ver(p, /1º da fila/);
      await conferir(p, 'aula');
    });
    await passo('substituto, cancelar e reabrir', async () => {
      await botao(p, 'Trocar professor').click();
      await escolher(p, /Rui Professor/);
      await ver(p, 'Rui Professor (substituto)');
      await botao(p, 'Cancelar aula').click();
      await campo(p, 'Motivo (opcional)').fill('Campeonato');
      await conferir(p, 'cancelar-aula');
      await botao(p, 'Cancelar aula').click();
      await ver(p, 'Motivo: Campeonato');
      await botao(p, 'Reabrir aula').click();
      await ver(p, 'Aula reaberta, com as mesmas reservas.');
      await p.reload();
      await ver(p, 'Lugar fixo na turma');
    });
    await passo('feriado cancela e devolve', async () => {
      const url = aula();
      await p.goto(`${base}/ajustes`);
      await ver(p, 'Feriados e folgas');
      await conferir(p, 'mais');
      await p.goto(`${base}/ajustes/feriados`);
      await botao(p, 'Novo dia').click();
      await campo(p, 'Data').fill(br(amanha()));
      await campo(p, 'Nome').fill('Folga da equipe');
      await botao(p, 'Marcar dia sem aula').click();
      await ver(p, 'Dia marcado. As aulas dele foram canceladas.');
      await conferir(p, 'feriados');
      await p.goto(url);
      await ver(p, 'Motivo: Folga da equipe');
      await p.goto(`${base}/ajustes/feriados`);
      await botao(p, 'Retirar Folga da equipe').click();
      await botao(p, 'Retirar').click();
      await ver(p, 'As aulas voltaram para a agenda.');
    });
    await passo('reserva aula por aula', async () => {
      await p.goto(`${base}/turmas/nova`);
      await campo(p, 'Nome da turma').fill('Treino livre');
      for (const d of ['Segunda', 'Quarta', 'Sexta']) await p.getByRole('checkbox', { name: `${d}, horário 1` }).click();
      await campo(p, 'Começa às').fill('0700');
      await botao(p, 'Outro horário').click();
      await p.getByRole('checkbox', { name: 'Sábado, horário 2' }).click();
      await campo(p, 'Começa às').fill('1000');
      await p.getByRole('switch', { name: /Reservar aula por aula/ }).click();
      await botao(p, 'Criar turma').click();
      await ver(p, 'Seg, Qua, Sex 07:00; Sáb 10:00');
      await ver(p, '30 vagas por aula, com reserva aula por aula.');
      await botao(p, 'Editar').click();
      await campo(p, 'Vagas por aula').fill('12');
      await botao(p, 'Salvar turma').click();
      await ver(p, '12 vagas por aula, com reserva aula por aula.');
      await p.goto(`${base}/turmas`);
      await ver(p, 'Treino livre');
      await conferir(p, 'turmas');
    });
    await passo('histórico legível', async () => {
      await p.goto(`${base}/ajustes/historico`);
      await ver(p, 'Criou a turma Adulto noite');
      await ver(p, /Cancelou a aula de Adulto noite em/);
      await ver(p, /Mudou o professor da aula de Adulto noite/);
      await ver(p, 'Colocou na espera Bia Demonstração na turma Adulto noite');
      await conferir(p, 'historico-turmas');
    });
    await passo('professor vê só o que é dele', async () => {
      atual = prof;
      await prof.goto(base);
      await ver(prof, 'Suas aulas de hoje');
      await ver(prof, 'Adulto noite');
      await conferir(prof, 'professor-inicio');
      await prof.goto(`${base}/alunos`);
      await ver(prof, 'Bia Demonstração');
      if (await prof.getByText('Caio Demonstração').count()) throw new Error('professor viu aluno de fora');
      await conferir(prof, 'professor-alunos');
      await escolher(prof, /Bia/);
      await ver(prof, /Desde \d{2}\/\d{2}\/\d{4}$/);
      await conferir(prof, 'professor-ficha');
      await prof.goto(`${base}/agenda?dia=${amanha()}`);
      await ver(prof, 'Adulto noite');
      await escolher(prof, /Adulto noite/);
      await ver(prof, 'Lugar fixo na turma');
      if (await botao(prof, 'Cancelar aula').count()) throw new Error('professor não devia cancelar aula');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
