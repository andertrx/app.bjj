// Alunos e responsáveis: cadastro, irmãos, busca, edição, situação e observações.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const p = await abrir(navegador, 390, 844);
  let base = '';
  let erro;
  const responsavelNovo = async () => {
    await campo(p, 'Nome do responsável').fill('Márcia Lima');
    await campo(p, 'Telefone do responsável').fill('81988887777');
    await campo(p, 'CPF do responsável (opcional)').fill('52998224725');
    await p.getByRole('checkbox', { name: 'Mãe' }).click();
  };
  try {
    await passo('preparar academia', async () => {
      await p.goto(`${SITE}/criar-conta`);
      await criarConta(p, 'Dora Dono', mail('alunos'));
      await aceitar(p);
      await botao(p, 'Criar minha academia').click();
      await p.getByRole('checkbox', { name: 'Jiu-jitsu', exact: true }).click();
      await campo(p, 'Nome da academia').fill('Academia Demonstração');
      await campo(p, 'Cidade').fill('Recife');
      await campo(p, 'Telefone da academia').fill('81999990000');
      await botao(p, 'Criar academia').click();
      await p.waitForURL(/\/a\/[0-9a-f-]{36}$/);
      base = p.url();
      await ver(p, 'Cadastrar o primeiro aluno');
      await p.getByRole('link', { name: 'Alunos' }).click();
      await ver(p, 'Nenhum aluno ainda');
      await conferir(p, 'alunos-vazio');
    });
    await passo('criança exige responsável', async () => {
      await botao(p, 'Novo aluno').click();
      await campo(p, 'Nome completo').fill('Caio Lima');
      await campo(p, 'Nascimento').fill('31022017');
      await botao(p, 'Cadastrar aluno').click();
      await ver(p, 'Use o formato dia/mês/ano.');
      await campo(p, 'Nascimento').fill('02032017');
      await ver(p, 'Obrigatório para menores de 18 anos. Depois dá para incluir outros.');
      await ver(p, 'Informe o nome.');
      await conferir(p, 'aluno-novo');
      await responsavelNovo();
      await botao(p, 'Cadastrar aluno').click();
      await ver(p, 'Aluno cadastrado.');
      await ver(p, /Mãe\. Responsável financeiro\. \(81\) 98888-7777/);
      await conferir(p, 'ficha-crianca');
    });
    await passo('irmã com a mesma responsável', async () => {
      await p.goto(`${base}/alunos/novo`);
      await campo(p, 'Nome completo').fill('Lia Lima');
      await campo(p, 'Nascimento').fill('05062019');
      await campo(p, 'Já cadastrado? Busque pelo nome').fill('marcia');
      await p.getByText('Responsável por Caio Lima').click();
      await p.getByRole('checkbox', { name: 'Mãe' }).click();
      await conferir(p, 'aluno-irma');
      await botao(p, 'Cadastrar aluno').click();
      await ver(p, 'Matrícula 2. Matriz. Desde');
    });
    await passo('adulto, com recusa de CPF repetido', async () => {
      await p.goto(`${base}/alunos/novo`);
      await campo(p, 'Nome completo').fill('Davi Souza de Albuquerque Cavalcanti Neto');
      await campo(p, 'Nascimento').fill('10101990');
      await campo(p, 'Telefone').fill('8133334444');
      await campo(p, 'CPF (opcional)').fill('52998224725');
      await botao(p, 'Cadastrar aluno').click();
      await ver(p, 'Este CPF já está cadastrado nesta academia.');
      // A recusa provocada acima aparece no console como 400, de propósito.
      problemas.splice(0, problemas.length, ...problemas.filter((x) => !x.includes('status of 400')));
      await campo(p, 'CPF (opcional)').fill('11144477735');
      await botao(p, 'Cadastrar aluno').click();
      await ver(p, /Matrícula 3/);
    });
    await passo('editar, anotar e trancar', async () => {
      await botao(p, 'Editar').click();
      await campo(p, 'Nome social (opcional)').fill('Davi Neto');
      await botao(p, 'Salvar').click();
      await ver(p, 'Nome de registro: Davi Souza de Albuquerque Cavalcanti Neto');
      await campo(p, 'Nova observação').fill('Prefere treinar à noite. Pediu para avisar com antecedência quando a aula das 19h mudar de professor.');
      await botao(p, 'Guardar observação').click();
      await ver(p, /Dora Dono, /);
      await botao(p, 'Trancar matrícula').click();
      await campo(p, 'Motivo (opcional)').fill('Viagem a trabalho');
      await conferir(p, 'trancar');
      await botao(p, 'Trancar matrícula').click();
      await ver(p, /Viagem a trabalho/);
      await conferir(p, 'ficha-adulto');
    });
    await passo('lista: busca e filtros', async () => {
      await p.goto(`${base}/alunos`);
      await p.getByRole('checkbox', { name: 'Ativos, 2' }).waitFor();
      await conferir(p, 'alunos');
      await campo(p, 'Aluno, responsável ou matrícula').fill('MARCIA');
      await p.getByRole('checkbox', { name: 'Trancados, 0' }).waitFor();
      await campo(p, 'Aluno, responsável ou matrícula').fill('');
      await p.getByRole('checkbox', { name: 'Trancados, 1' }).click();
      await ver(p, 'Davi Neto');
    });
    await passo('histórico e mais de 50 alunos', async () => {
      await p.goto(`${base}/ajustes/historico`);
      await ver(p, 'Trancou a matrícula de Davi Neto');
      await conferir(p, 'historico-alunos');
      const ac = base.split('/').pop();
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) select '${ac}', 'Demonstração ' || lpad(i::text, 3, '0'), '1995-01-01' from generate_series(1, 120) i returning id, nome)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac}', (select id from unidades where academia_id = '${ac}'), 100 + right(nome, 3)::int, '2026-01-01' from n`);
      await p.goto(`${base}/alunos`);
      await p.getByRole('checkbox', { name: 'Ativos, 122' }).waitFor();
      await botao(p, 'Ver mais alunos').click();
      await ver(p, 'Demonstração 099');
      await botao(p, 'Ver mais alunos').click();
      await ver(p, 'Lia Lima');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, p);
})();
