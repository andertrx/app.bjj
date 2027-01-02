// Cinco academias grandes (600 alunos, um ano de presenças e cobranças cada): mede o servidor, procura consultas que leem
// dados de todas as academias e abre todas as telas do dono no tema claro.
const { chromium, SITE, fs, mail, sql, problemas, abrir, conferir, ver, criarConta, aceitar, passo, fim } = require('./apoio');
const path = require('path');

const LIMITE_MS = 500; // por consulta, no servidor
const TELA_MS = 4000;
// A maior tabela. Lê-la inteira, em vez de só a parte da academia, fica mais lento a cada cliente novo.
const GRANDES = ['presencas'];

(async () => {
  const navegador = await chromium.launch();
  const p = await abrir(navegador, 1366, 768);
  let erro;
  const como = (q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${mail('vdona')}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  let ac;
  const todas = [];
  try {
    await passo('academia com 600 alunos', async () => {
      await p.goto(`${SITE}/criar-conta`);
      await criarConta(p, 'Vera Volume', mail('vdona'));
      await aceitar(p);
      for (let i = 0; i < 5; i += 1) {
      ac = como(`select criar_academia('Academia Demonstração Grande ${i + 1}', 'Recife', '#3d7be0', 'Centro')`);
      todas.push(ac);
      const un = sql(`select id from unidades where academia_id = '${ac}'`);
      const mod = sql(`select id from modalidades where academia_id = '${ac}' limit 1`);
      sql(`begin;
        -- Carga direta: os gatilhos ficam desligados só aqui.
        set local session_replication_role = replica;
        create temp table n as select gen_random_uuid() id, i from generate_series(1, 600) i;
        insert into pessoas (id, academia_id, nome, nascimento) select id, '${ac}', 'Aluno ' || lpad(i::text, 3, '0') || ' de Demonstração', date '1970-01-01' + (i * 29) from n;
        insert into pessoa_privado (pessoa_id, academia_id, telefone) select id, '${ac}', '819' || lpad(i::text, 8, '0') from n;
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac}', '${un}', i, current_date - 400 from n;
        create temp table tu as select gen_random_uuid() id, i from generate_series(1, 24) i;
        insert into turmas (id, academia_id, unidade_id, modalidade_id, nome, vagas) select id, '${ac}', '${un}', '${mod}', 'Turma ' || i, 40 from tu;
        insert into turma_horarios (academia_id, turma_id, dia, hora, duracao) select '${ac}', id, d, time '06:00' + (i % 16) * interval '1 hour', 60 from tu, generate_series(1, 5) d where (d + i) % 2 = 0;
        insert into turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) select '${ac}', tu.id, n.id, 'inscrito', current_date - 400 from n join tu on tu.i = n.i % 24 + 1;
        insert into aulas (academia_id, turma_id, data, hora, duracao, chamada_encerrada_em) select '${ac}', tu.id, d::date, h.hora, 60, case when d < current_date then now() end
          from tu join turma_horarios h on h.turma_id = tu.id, generate_series(current_date - 365, current_date + 28, interval '1 day') d where extract(dow from d) = h.dia;
        insert into presencas (academia_id, aula_id, aluno_id, situacao, origem, checkin_em) select '${ac}', a.id, ta.aluno_id, 'confirmada', 'chamada', a.data + a.hora
          from aulas a join turma_alunos ta on ta.turma_id = a.turma_id where a.academia_id = '${ac}' and a.data < current_date and hashtext(a.id::text || ta.aluno_id) % 4 <> 0;
        insert into graduacoes (academia_id, aluno_id, nivel_id, grau, tipo, data, codigo) select '${ac}', n.id, v.id, 0, 'inicial', current_date - 400, 'v' || n.id from n, lateral (select ni.id from niveis ni join trilhas t on t.id = ni.trilha_id where ni.academia_id = '${ac}' order by (n.i * 7 + ni.ordem) % 5, ni.id limit 1) v;
        with pl as (insert into planos (academia_id, nome, valor) values ('${ac}', 'Mensal', 18000) returning id)
          insert into contratos (academia_id, aluno_id, plano_id, pagador_id, valor, meses, dia, inicio, proximo) select '${ac}', n.id, pl.id, n.id, 18000, 1, 10, current_date - 400, current_date + 20 from n, pl;
        create temp table c as select gen_random_uuid() id, n.id aluno, m, row_number() over () num from n, generate_series(0, 11) m;
        insert into cobrancas (id, academia_id, numero, pagador_id, vencimento, valor, situacao, automatica) select id, '${ac}', num, aluno, current_date - 5 - m * 30, 18000, (case when m = 0 and num % 5 = 0 then 'aberta' else 'paga' end)::situacao_cobranca, true from c;
        insert into cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) select '${ac}', id, aluno, 'Mensalidade', 18000 from c;
        insert into pagamentos (academia_id, cobranca_id, valor, forma, em) select '${ac}', id, 18000, 'pix', current_date - 5 - m * 30 from c where not (m = 0 and num % 5 = 0);
        drop table n, tu, c;
        commit;`);
      }
      sql(`analyze pessoas, alunos, turma_alunos, aulas, presencas, graduacoes, contratos, cobrancas, cobranca_itens, pagamentos;`);
      console.log('  ', sql(`select (select count(*) from presencas where academia_id = '${ac}') || ' presenças, ' || (select count(*) from cobrancas where academia_id = '${ac}') || ' cobranças, ' || (select count(*) from aulas where academia_id = '${ac}') || ' aulas'`));
    });

    const um = (tab, extra = '') => sql(`select id from ${tab} where academia_id = '${ac}' ${extra} limit 1`);
    const aluno = um('alunos');
    const aula = um('aulas', 'and data = current_date - 1') || um('aulas', 'and data < current_date');
    const cobranca = um('cobrancas', `and situacao = 'aberta'`);
    await passo('o servidor responde rápido', async () => {
      const lento = [];
      const medir = (q) => {
        // A segunda medida vale: a primeira inclui o aquecimento da conexão.
        const t = sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${mail('vdona')}'), 'role', 'authenticated')::text, false); create temp table t0 (x timestamptz); do $$ begin perform ${q}; insert into t0 values (clock_timestamp()); perform ${q}; end $$;
          select round(extract(epoch from clock_timestamp() - x) * 1000) || '|' || coalesce((select string_agg(relname || ' ' || seq_tup_read, ', ') from pg_stat_xact_user_tables where schemaname = 'public' and relname = any('{${GRANDES}}') and seq_tup_read >= (select reltuples from pg_class where oid = relid)), '') from t0`).split('\n').pop();
        const [tempo, inteiras] = t.split('|');
        if (process.env.MEDIR) console.log('  ', tempo.padStart(5), 'ms', q, inteiras && `<< lê inteira: ${inteiras}`);
        const geral = /_todas/.test(q); // tarefa da madrugada, de todas as academias
        if (!geral && Number(tempo) > LIMITE_MS) lento.push(`${q}: ${tempo} ms`);
        if (inteiras && !geral) lento.push(`${q} lê a tabela inteira: ${inteiras}`);
      };
      const A = `'${ac}'`;
      ['meu_acesso()', `listar_alunos(${A})`, `listar_alunos(${A}, 'aluno 3')`, `pendencias(${A})`, `presencas_do_dia(${A}, current_date - 1)`, `listar_turmas(${A})`, `ver_agenda(${A}, current_date, 7)`, `resumo_financeiro(${A}, current_date)`, `listar_cobrancas(${A}, 'abertas')`, `listar_cobrancas(${A}, 'pagas')`,
        `ver_relatorio(${A}, current_date)`, `ver_fluxo(${A}, current_date)`, `ver_lancamentos(${A}, current_date)`, `ver_despesas(${A}, current_date)`, `alunos_sem_plano(${A})`, `ver_graduacao(${A})`, `ver_retencao(${A})`, `ver_atrasados(${A})`, `ver_interessados(${A})`, `ver_atestados(${A})`, `privado.avaliar_riscos(${A})`, `privado.gerar_cobrancas(${A})`, `privado.lembrar(${A})`, `ver_auditoria(${A})`, `ver_eventos(${A})`, `ver_videos(${A})`,
        `prever_comunicado(${A}, 'todos')`, `ver_aluno('${aluno}')`, `ver_presencas('${aluno}', current_date)`, `ver_jornada('${aluno}')`, `ver_financeiro_aluno('${aluno}')`, `ver_chamada('${aula}')`, `ver_cobranca('${cobranca}')`, 'privado.avaliar_todas()'].forEach(medir);
      lento.forEach((l) => problemas.push(`servidor lento: ${l}`));
    });

    await passo('todas as telas do dono, no tema claro', async () => {
      await p.goto(`${SITE}/a/${ac}/conta`);
      await p.getByRole('radio', { name: 'Claro' }).click();
      const raiz = path.join(__dirname, '../../src/app/a/[academia]');
      const ids = { '[aluno]': aluno, '[aula]': aula, '[cobranca]': cobranca, '[turma]': um('turmas'), '[trilha]': um('trilhas') };
      const telas = fs.readdirSync(raiz, { recursive: true }).filter((f) => f.endsWith('.tsx') && !f.includes('_layout')).map((f) => f.replace(/(^|\/)index\.tsx$/, '').replace(/\.tsx$/, '').replace(/^(.*)$/, '$1')).filter((f) => !/\[(pedido|produto|video|evento|comunicado)\]|^familia|^pagamentos|ler-qr|^loja/.test(f));
      // Duas abas dividem as telas, para caber em cerca de um minuto.
      const q = await p.context().newPage();
      q.setDefaultTimeout(8000);
      q.on('console', (m) => ['error', 'warning'].includes(m.type()) && problemas.push(`console ${new URL(q.url()).pathname}: ${m.text().slice(0, 200)}`));
      q.on('pageerror', (e) => problemas.push(`erro ${q.url()}: ${e.message.slice(0, 200)}`));
      const fila = [...telas];
      const visitar = async (aba) => {
        for (let t = fila.shift(); t !== undefined; t = fila.shift()) {
          const url = `${SITE}/a/${ac}/${t.replace(/\[\w+\]/g, (x) => ids[x])}`;
          const inicio = Date.now();
          await aba.goto(url);
          await aba.getByRole('heading', { level: 1 }).filter({ visible: true }).first().waitFor();
          await aba.waitForFunction(() => !document.querySelector('[aria-label="Carregando"]'));
          const ms = Date.now() - inicio;
          if (process.env.MEDIR) console.log('  ', String(ms).padStart(5), 'ms', t || 'início');
          if (ms > TELA_MS) problemas.push(`tela lenta ${t}: ${ms} ms`);
          if (await aba.getByText(/^(Não deu certo|Sem internet|Você não tem permissão)/).filter({ visible: true }).count()) problemas.push(`tela com erro: ${t}`);
          await conferir(aba, `volume-${t.replace(/[^a-z]+/g, '-') || 'inicio'}`);
        }
      };
      await Promise.all([visitar(p), visitar(q)]);
      console.log('  ', telas.length, 'telas');
    });
  } catch (e) {
    erro = e;
  }
  // A carga é grande: sai do banco de testes no fim.
  for (const a of todas) sql(`begin; set local session_replication_role = replica; do $$ declare t text; begin for t in select c.table_name from information_schema.columns c join pg_tables p on p.tablename = c.table_name and p.schemaname = 'public' where c.table_schema = 'public' and c.column_name = 'academia_id' loop execute format('delete from public.%I where academia_id = %L', t, '${a}'); end loop; end $$; delete from academias where id = '${a}'; commit;`);
  await fim(navegador, erro, p);
})();
