-- Isolamento entre academias, permissões, travas e auditoria. Roda numa transação e desfaz tudo.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

create schema t;
grant usage on schema t to authenticated, anon;
create function t.entrar(u uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
end $$;
create function t.sair() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on all functions in schema t to authenticated, anon;

create table t.p (n text primary key, id uuid default gen_random_uuid());
create table t.v (n text primary key, id uuid, txt text);
grant select on t.p to authenticated, anon;
grant select, insert on t.v to authenticated;
create function t.id(x text) returns uuid language sql stable as $$ select id from t.p where n = x union all select id from t.v where n = x $$;
grant execute on function t.id(text) to authenticated, anon;

create function t.novo(x text) returns uuid language sql as $$ insert into t.v (n, id) values (x, gen_random_uuid()) returning id $$;
insert into t.p (n) values ('donoA'), ('donoB'), ('gestorA'), ('profA'), ('admin'), ('novo');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
  select id, lower(n) || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.p;
select is((select count(*)::int from contas where id in (select id from t.p)), 6, 'cada login ganha uma conta');
insert into administradores_plataforma values (t.id('admin'));

-- ------------------------------------------------------------ termos e criação
select t.entrar(t.id('donoA'));
select throws_ok($$ select criar_academia('Academia A', 'Recife', '#22b196', 'Centro') $$, 'P0001', 'Aceite os termos para continuar.', 'sem termos não cria academia');
select t.sair();
insert into consentimentos (conta_id, termo_id) select p.id, te.id from t.p, termos te where te.vigente and p.n <> 'novo';

select t.entrar(t.id('donoA'));
insert into t.v (n, id) values ('A', criar_academia('Academia A', 'Recife', '#22b196', 'Centro'));
select t.entrar(t.id('donoB'));
insert into t.v (n, id) values ('B', criar_academia('Academia B', 'Santos', '#3d7be0', 'Praia'));

-- Preenche todas as tabelas da academia B
insert into t.v (n, txt) values ('cvB', criar_convite(t.id('B'), 'alguem@teste.local', '{professor}'));
select definir_permissao_papel(t.id('B'), 'gestor', 'auditoria.ver', false);
select t.sair();
insert into vinculo_permissoes select academia_id, id, 'auditoria.ver', true from vinculos where academia_id = t.id('B');
insert into acessos (academia_id, conta_id) select academia_id, conta_id from vinculos where academia_id = t.id('B');
insert into academia_meses values (t.id('B'), '2026-01-01', 1);
create function t.aluno(ac text, nome text, nasc date, extra jsonb default '{}', resp jsonb default null) returns uuid language sql as $$
  select salvar_aluno(t.id(ac), null, jsonb_build_object('nome', nome, 'nascimento', nasc, 'inicio', '2026-01-10',
    'unidade_id', (select id from unidades where academia_id = t.id(ac) order by criado_em limit 1)) || extra, resp) $$;
grant execute on function t.aluno(text, text, date, jsonb, jsonb) to authenticated;
select t.entrar(t.id('donoB'));
insert into t.v (n, id) values ('alunoB', t.aluno('B', 'Bia Rocha', '2018-05-01', '{}', '{"nome":"Rui Rocha","parentesco":"Pai","cpf":"529.982.247-25","telefone":"(13) 99999-0000"}'));
select anotar_aluno(t.id('alunoB'), 'Nota da B');
select t.sair();
-- Turma todos os dias às 23:59, para sempre existir aula futura.
create function t.turma(ac text, nome text, extra jsonb default '{}') returns uuid language sql as $$
  select salvar_turma(t.id(ac), null, jsonb_build_object('nome', nome, 'vagas', 2, 'unidade_id', (select id from unidades where academia_id = t.id(ac) order by criado_em limit 1),
    'horarios', (select jsonb_agg(jsonb_build_object('dia', d, 'hora', '23:59', 'duracao', 60)) from generate_series(0, 6) d)) || extra) $$;
create function t.linha(tab text) returns uuid language plpgsql security definer as $$ declare x uuid; begin execute format('select id from public.%I where academia_id = t.id(''B'') limit 1', tab) into x; return x; end $$;
create function t.cobranca(a text) returns uuid language sql security definer as $$ select id from public.cobrancas where academia_id = t.id(a) limit 1 $$;
create function t.trilha(a text) returns uuid language sql security definer as $$ select id from public.trilhas where academia_id = t.id(a) order by ordem limit 1 $$;
create function t.nivel(a text) returns uuid language sql security definer as $$ select id from public.niveis where academia_id = t.id(a) order by ordem limit 1 $$;
create function t.graduacao(a text) returns uuid language sql security definer as $$ select id from public.graduacoes where academia_id = t.id(a) limit 1 $$;
create function t.aula(tu text, dias int default 1) returns uuid language sql security definer as $$
  select id from public.aulas where turma_id = t.id(tu) and data = (now() at time zone 'America/Sao_Paulo')::date + dias $$;
grant execute on all functions in schema t to authenticated;
select t.entrar(t.id('donoB'));
select definir_papeis((select id from vinculos where academia_id = t.id('B')), '{dono,professor}');
insert into t.v (n, id) values ('turmaB', t.turma('B', 'Kids', jsonb_build_object('professores', (select jsonb_agg(id) from vinculos where academia_id = t.id('B')))));
select inscrever_aluno(t.id('turmaB'), t.id('alunoB'));
insert into t.v (n, id) values ('adultoB', t.aluno('B', 'Beto B', '1990-05-01'));
select reservar_aula(t.aula('turmaB'), t.id('adultoB'));
select salvar_feriado(t.id('B'), current_date + 20, 'Folga');
select convidar_pessoa(((ver_aluno(t.id('alunoB')) #>> '{responsaveis,0,id}')::uuid), 'rui@teste.local');
insert into t.v (n, txt) values ('linkB', link_matricula(t.id('B')) ->> 'codigo');
select t.entrar(t.id('admin'));
insert into t.v (n, id) values ('pedidoB', enviar_matricula((select txt from t.v where n = 'linkB'), jsonb_build_object('proprio', true, 'aluno', '{"nome":"Ada Min","nascimento":"1990-01-01","telefone":"13999990000"}'::jsonb,
  'unidade_id', ver_matricula((select txt from t.v where n = 'linkB')) #>> '{unidades,0,id}', 'termo_matricula', (select id from termos where tipo = 'matricula' and vigente))));
select t.sair();
insert into aluno_saude (academia_id, aluno_id, questionario_id, respostas, alerta, valido_ate) select t.id('B'), t.id('alunoB'), id, '{f,f,f,f,f,f,t}', 'Asma', current_date + 9 from questionarios_saude;
insert into saude_acessos (academia_id, aluno_id, conta_id, o_que) values (t.id('B'), t.id('alunoB'), t.id('donoB'), 'questionario');
insert into presencas (academia_id, aula_id, aluno_id, situacao, origem, checkin_em) values (t.id('B'), t.aula('turmaB'), t.id('alunoB'), 'pendente', 'botao', now());
insert into graduacoes (academia_id, aluno_id, nivel_id, grau, tipo, data, codigo) select t.id('B'), t.id('alunoB'), (select id from niveis where academia_id = t.id('B') order by ordem limit 1), 0, 'inicial', '2026-01-01', 'certificadoB';
insert into planos (academia_id, nome, valor) values (t.id('B'), 'Mensal', 15000);
insert into descontos (academia_id, nome, tipo, valor) values (t.id('B'), 'Bolsa', 'percentual', 5000);
insert into contratos (academia_id, aluno_id, plano_id, pagador_id, valor, meses, dia, inicio, proximo) select t.id('B'), t.id('alunoB'), id, t.id('alunoB'), 15000, 1, 10, current_date, current_date + 300 from planos where academia_id = t.id('B');
insert into contrato_descontos (academia_id, contrato_id, desconto_id) select t.id('B'), c.id, d.id from contratos c, descontos d where c.academia_id = t.id('B') and d.academia_id = t.id('B');
insert into cobrancas (academia_id, numero, pagador_id, vencimento, valor) values (t.id('B'), 1, t.id('alunoB'), current_date, 15000);
insert into cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) select t.id('B'), id, t.id('alunoB'), 'Mensal', 15000 from cobrancas where academia_id = t.id('B');
insert into pagamentos (academia_id, cobranca_id, valor, forma, em) select t.id('B'), id, 15000, 'pix', current_date from cobrancas where academia_id = t.id('B');
insert into estornos (academia_id, pagamento_id, tipo, valor, em, motivo) select t.id('B'), id, 'devolucao', 100, current_date, 'motivo' from pagamentos where academia_id = t.id('B');
insert into comprovantes (academia_id, cobranca_id, arquivo) select t.id('B'), id, 'x' from cobrancas where academia_id = t.id('B');
insert into despesas_fixas (academia_id, categoria_id, descricao, valor, dia, proximo) select t.id('B'), id, 'Aluguel', 100, 5, current_date from categorias_despesa where academia_id = t.id('B') limit 1;
insert into despesas (academia_id, categoria_id, descricao, valor, vencimento) select t.id('B'), id, 'Luz', 100, current_date from categorias_despesa where academia_id = t.id('B') limit 1;
insert into caixas (academia_id, unidade_id, abertura) select t.id('B'), id, 100 from unidades where academia_id = t.id('B') limit 1;
insert into caixa_movimentos (academia_id, caixa_id, tipo, valor, descricao) select t.id('B'), id, 'reforco', 1, 'troco' from caixas where academia_id = t.id('B');
insert into contas_provedor (academia_id, ambiente, externa, chave_id) values (t.id('B'), 'teste', 'contaB', gen_random_uuid());
insert into clientes_provedor (conta_id, academia_id, pessoa_id, externo) select id, academia_id, t.id('alunoB'), 'cusB' from contas_provedor where academia_id = t.id('B');
insert into cobrancas_provedor (academia_id, conta_id, cobranca_id) select academia_id, id, (select id from cobrancas where academia_id = t.id('B') limit 1) from contas_provedor where academia_id = t.id('B');
insert into cartoes_salvos (academia_id, conta_id, pessoa_id) select academia_id, id, t.id('alunoB') from contas_provedor where academia_id = t.id('B');
insert into eventos_provedor (conta_id, evento, academia_id, tipo) select id, 'evtB', academia_id, 'PAYMENT_RECEIVED' from contas_provedor where academia_id = t.id('B');
insert into pendencias_provedor (academia_id, tipo, chave) values (t.id('B'), 'contestada', 'b');
insert into comunicados (academia_id, titulo, texto, publico, publicado_em) values (t.id('B'), 'Segredo B', 'Texto da B', 'turmas', now());
insert into comunicado_publicos (academia_id, comunicado_id, turma_id) select t.id('B'), id, t.id('turmaB') from comunicados where academia_id = t.id('B');
insert into avisos (academia_id, conta_id, tipo, chave, titulo, texto, comunicado_id) select t.id('B'), t.id('donoB'), 'comunicado', 'b', 'Segredo B', 'Texto da B', id from comunicados where academia_id = t.id('B');
insert into mensagens (academia_id, conta_id, canal) values (t.id('B'), t.id('donoB'), 'email');
insert into produtos (academia_id, nome, categoria, preco) values (t.id('B'), 'Kimono B', 'kimono', 30000);
insert into produto_variacoes (academia_id, produto_id, tamanho) select academia_id, id, 'A1' from produtos where academia_id = t.id('B');
insert into pedidos (academia_id, numero, aluno_id, pagador_id, cobranca_id, pelo_app, chave) select t.id('B'), 1, t.id('alunoB'), t.id('alunoB'), id, false, gen_random_uuid() from cobrancas where academia_id = t.id('B') limit 1;
insert into pedido_itens (academia_id, pedido_id, variacao_id, nome, tamanho, cor, preco, quantidade) select t.id('B'), d.id, v.id, 'Kimono B', 'A1', '', 30000, 1 from pedidos d, produto_variacoes v where d.academia_id = t.id('B') and v.academia_id = t.id('B');
insert into estoque_movimentos (academia_id, variacao_id, tipo, quantidade) select academia_id, id, 'entrada', 5 from produto_variacoes where academia_id = t.id('B');
insert into videos (academia_id, modalidade_id, titulo, assunto, origem, codigo, para_todos) select academia_id, id, 'Vídeo B', 'Guarda', 'youtube', 'aaaaaaaaaaa', false from modalidades where academia_id = t.id('B');
insert into video_niveis (academia_id, video_id, nivel_id) select t.id('B'), id, t.nivel('B') from videos where academia_id = t.id('B');
with e as (insert into eventos (academia_id, tipo, titulo, local, comeca, publicado_em) values (t.id('B'), 'competicao', 'Evento B', 'Ginásio B', now() + interval '9 days', now()) returning id, academia_id),
  i as (insert into evento_inscricoes (academia_id, evento_id, aluno_id, pelo_app) select e.academia_id, e.id, a.id, false from e, lateral (select id from alunos where academia_id = e.academia_id limit 1) a returning id, academia_id)
  insert into competicao_resultados (academia_id, inscricao_id, categoria, colocacao) select academia_id, id, 'Azul', 'ouro' from i;
insert into modelos_mensagem (academia_id, codigo, texto) values (t.id('B'), 'queda_aluno', 'Mensagem da B');
insert into riscos (academia_id, aluno_id, motivo, inicio) values (t.id('B'), t.id('alunoB'), 'sem_treino', current_date);
insert into contatos_retencao (academia_id, aluno_id, canal, resultado) values (t.id('B'), t.id('alunoB'), 'ligacao', 'outro');
insert into contatos_cobranca (academia_id, pagador_id, canal, resultado, ate) values (t.id('B'), t.id('alunoB'), 'ligacao', 'prometeu', current_date);
insert into interessados (academia_id, nome, telefone, origem) values (t.id('B'), 'Interessada B', '81999990000', 'google');
insert into links_experimental (academia_id, codigo, aberta) values (t.id('B'), 'experimentalb', true);
insert into envios_experimental (academia_id) values (t.id('B'));
insert into registros_federacao (academia_id, aluno_id, federacao_id, numero) values (t.id('B'), t.id('alunoB'), 'jj_ibjjf', 'B-1');
insert into aula_planos (aula_id, academia_id, plano) values (t.aula('turmaB'), t.id('B'), 'segredo');
insert into aluno_consentimentos (academia_id, aluno_id, termo_id, por) select t.id('B'), t.id('alunoB'), id, 'Rui' from termos where tipo = 'saude' and vigente;
insert into aluno_documentos (id, academia_id, aluno_id, tipo, nome, arquivo) values (t.novo('docB'), t.id('B'), t.id('alunoB'), 'atestado', 'Atestado', t.id('B') || '/' || t.id('alunoB') || '/doc-00000001.pdf');
insert into storage.objects (bucket_id, name, owner_id) values ('alunos', t.id('B') || '/' || t.id('alunoB') || '/doc-00000001.pdf', t.id('donoB'));

-- ------------------------------------------------------------ isolamento, tabela por tabela
select is_empty($$ select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity) $$,
  'toda tabela tem proteção por linha ligada e forçada');
select is_empty($$ select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm') $$, 'nenhuma visão contorna a proteção');
select is_empty($$
  select tablename from pg_tables where schemaname = 'public'
    and tablename not in ('academias', 'contas', 'administradores_plataforma', 'permissoes', 'permissoes_padrao', 'termos', 'consentimentos', 'questionarios_saude', 'modelos_graduacao', 'preferencias_contato', 'aparelhos_push', 'canais_envio', 'faixas_preco', 'ajustes_preco', 'federacoes')
    and not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = tablename and c.column_name = 'academia_id')
$$, 'toda tabela nova tem academia_id ou entra nesta lista de propósito');

create function t.isolamento(quem text, academia uuid) returns setof text language plpgsql as $$
declare tab text; col text; n int; r int; falhou boolean;
begin
  for tab in select tablename from pg_tables where schemaname = 'public' and (tablename = 'academias' or exists (
      select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = tablename and c.column_name = 'academia_id')) order by 1 loop
    col := case when tab = 'academias' then 'id' else 'academia_id' end;
    perform t.sair();
    execute format('select count(*) from public.%I where %I = $1', tab, col) into n using academia;
    return next ok(n > 0, format('%s tem dados da outra academia para testar', tab));
    perform t.entrar(t.id(quem));

    begin
      execute format('select count(*) from public.%I where %I = $1', tab, col) into r using academia;
    exception when insufficient_privilege then
      -- Tabela com colunas ocultas: tenta só a coluna da academia.
      r := 0;
    end;
    return next is(r, 0, format('%s não lê %s da outra academia', quem, tab));

    begin
      execute format('update public.%I set %I = %I where %I = $1', tab, col, col, col) using academia;
      get diagnostics r = row_count;
    exception when insufficient_privilege then r := 0; end;
    return next is(r, 0, format('%s não altera %s da outra academia', quem, tab));

    begin
      execute format('delete from public.%I where %I = $1', tab, col) using academia;
      get diagnostics r = row_count;
    exception when insufficient_privilege then r := 0; end;
    return next is(r, 0, format('%s não apaga %s da outra academia', quem, tab));

    begin
      execute format('insert into public.%I (%I) values ($1)', tab, col) using academia;
      falhou := false;
    exception when insufficient_privilege then falhou := true; end;
    return next ok(falhou, format('%s não inclui em %s da outra academia', quem, tab));
  end loop;
  perform t.sair();
end $$;
select t.isolamento('donoA', t.id('B'));
select t.isolamento('admin', t.id('B'));

select t.entrar(t.id('donoA'));
update unidades set nome = 'Invadida' where academia_id = t.id('B');
update academias set nome = 'Invadida' where id = t.id('B');
select throws_ok(format($$ insert into unidades (academia_id, nome) values (%L, 'Invadida') $$, t.id('B')), '42501', null, 'não cria unidade na outra academia');
select throws_ok(format($$ select criar_convite(%L, 'x@teste.local', '{professor}') $$, t.id('B')), '42501', null, 'não convida para a outra academia');
select throws_ok(format($$ select * from ver_auditoria(%L) $$, t.id('B')), '42501', null, 'não vê o histórico da outra academia');
select throws_ok(format($$ select definir_permissao_papel(%L, 'gestor', 'auditoria.ver', true) $$, t.id('B')), '42501', null, 'não muda permissão da outra academia');
select is((select count(*)::int from contas), 1, 'dono vê só contas da própria equipe');
select is(jsonb_array_length(meu_acesso() -> 'academias'), 1, 'meu_acesso traz só a própria academia');
select t.sair();
insert into t.v (n, id) select 'vB', id from vinculos where academia_id = t.id('B');
select is((select count(*)::int from academias where nome = 'Invadida') + (select count(*)::int from unidades where nome = 'Invadida'), 0, 'nada mudou na academia B');
select throws_ok(format($$ insert into vinculo_papeis values (%L, %L, 'gestor') $$, t.id('A'), t.id('vB')), '23503', null, 'o banco recusa ligar registros de academias diferentes');
select t.entrar(t.id('donoA'));
select throws_ok(format($$ select definir_papeis(%L, '{professor}') $$, t.id('vB')), '42501', null, 'não muda função de pessoa da outra academia');
select throws_ok(format($$ select definir_acesso(%L, false) $$, t.id('vB')), '42501', null, 'não retira acesso na outra academia');

-- Alunos da outra academia, função por função
select throws_ok(format('select ver_aluno(%L)', t.id('alunoB')), '42501', null, 'não abre ficha da outra academia');
select throws_ok(format('select listar_alunos(%L)', t.id('B')), '42501', null, 'não lista alunos da outra academia');
select throws_ok(format($$ select * from buscar_responsaveis(%L, 'rui') $$, t.id('B')), '42501', null, 'não busca responsáveis da outra academia');
select throws_ok(format($$ select anotar_aluno(%L, 'x') $$, t.id('alunoB')), '42501', null, 'não anota em aluno da outra academia');
select throws_ok(format($$ select mudar_situacao_aluno(%L, 'inativo') $$, t.id('alunoB')), '42501', null, 'não inativa aluno da outra academia');
select throws_ok(format($$ select salvar_responsavel(%L, null, '{"nome":"Xis","parentesco":"Pai"}') $$, t.id('alunoB')), '42501', null, 'não inclui responsável na outra academia');
select throws_ok(format($$ select salvar_aluno(%L, %L, jsonb_build_object('nome','Xis','nascimento','2000-01-01','inicio','2026-01-01','unidade_id',(select id from unidades limit 1))) $$, t.id('A'), t.id('alunoB')), 'P0001', null, 'não altera aluno de outra academia passando a própria');
select t.sair();
insert into t.v (n, id) select 'respB', responsavel_id from responsabilidades where aluno_id = t.id('alunoB');
insert into t.v (n, id) select 'notaB', id from aluno_observacoes where aluno_id = t.id('alunoB');
select t.entrar(t.id('donoA'));
select throws_ok(format('select remover_responsavel(%L, %L)', t.id('alunoB'), t.id('respB')), '42501', null, 'não remove responsável da outra academia');
select throws_ok(format('select apagar_anotacao(%L)', t.id('notaB')), '42501', null, 'não apaga anotação da outra academia');
select throws_ok(format($$ select t.aluno('A', 'Criança', '2018-01-01', '{}', jsonb_build_object('id', %L, 'parentesco', 'Pai')) $$, t.id('respB')), 'P0001', 'Responsável não encontrado.', 'não usa responsável da outra academia');

-- Matrícula, saúde e documentos da outra academia
select throws_ok($$ select link_matricula(t.id('B')) $$, '42501', null, 'outra academia: link_matricula');
select throws_ok($$ select mudar_link_matricula(t.id('B'), false) $$, '42501', null, 'outra academia: mudar_link_matricula');
select throws_ok($$ select listar_pedidos(t.id('B')) $$, '42501', null, 'outra academia: listar_pedidos');
select throws_ok($$ select ver_pedido(t.id('pedidoB')) $$, '42501', null, 'outra academia: ver_pedido');
select throws_ok($$ select aprovar_pedido(t.id('pedidoB'), current_date) $$, '42501', null, 'outra academia: aprovar_pedido');
select throws_ok($$ select recusar_pedido(t.id('pedidoB')) $$, '42501', null, 'outra academia: recusar_pedido');
select throws_ok($$ select ver_saude(t.id('alunoB')) $$, '42501', null, 'outra academia: ver_saude');
select throws_ok($$ select codigos_checkin(t.aula('turmaB')) $$, '42501', null, 'outra academia: codigos_checkin');
select throws_ok($$ select fazer_checkin(t.aula('turmaB'), t.id('alunoB')) $$, '42501', null, 'outra academia: fazer_checkin');
select throws_ok($$ select cancelar_checkin(t.aula('turmaB'), t.id('alunoB')) $$, '42501', null, 'outra academia: cancelar_checkin');
select throws_ok($$ select salvar_chamada(t.aula('turmaB'), '[]') $$, '42501', null, 'outra academia: salvar_chamada');
select throws_ok($$ select reabrir_chamada(t.aula('turmaB')) $$, '42501', null, 'outra academia: reabrir_chamada');
select throws_ok($$ select ver_chamada(t.aula('turmaB')) $$, '42501', null, 'outra academia: ver_chamada');
select throws_ok($$ select ver_presencas(t.id('alunoB'), current_date) $$, '42501', null, 'outra academia: ver_presencas');
select throws_ok($$ select presencas_do_dia(t.id('B'), current_date) $$, '42501', null, 'outra academia: presencas_do_dia');
select throws_ok($$ select ver_regras_presenca(t.id('B')) $$, '42501', null, 'outra academia: ver_regras_presenca');
select throws_ok($$ select salvar_regras_presenca(t.id('B'), '{}') $$, '42501', null, 'outra academia: salvar_regras_presenca');
select throws_ok($$ select definir_limite(t.id('alunoB'), 2) $$, '42501', null, 'outra academia: definir_limite');
select is(meus_checkins(t.id('B')), '[]', 'outra academia: meus_checkins');
select throws_ok($$ select ver_planos(t.id('B')) $$, '42501', null, 'outra academia: ver_planos');
select throws_ok($$ select salvar_plano(t.id('B'), null, '{}') $$, '42501', null, 'outra academia: salvar_plano');
select throws_ok($$ select salvar_desconto(t.id('B'), null, '{}') $$, '42501', null, 'outra academia: salvar_desconto');
select throws_ok($$ select ver_regras_cobranca(t.id('B')) $$, '42501', null, 'outra academia: ver_regras_cobranca');
select throws_ok($$ select salvar_regras_cobranca(t.id('B'), '{}') $$, '42501', null, 'outra academia: salvar_regras_cobranca');
select throws_ok($$ select ver_financeiro_aluno(t.id('alunoB')) $$, '42501', null, 'outra academia: ver_financeiro_aluno');
select throws_ok($$ select salvar_contrato(t.id('alunoB'), '{}') $$, '42501', null, 'outra academia: salvar_contrato');
select throws_ok($$ select encerrar_contrato(t.id('alunoB'), 'x') $$, '42501', null, 'outra academia: encerrar_contrato');
select throws_ok($$ select criar_cobranca(t.id('alunoB'), t.id('alunoB'), current_date, 'Kimono', 100) $$, '42501', null, 'outra academia: criar_cobranca');
select throws_ok($$ select listar_cobrancas(t.id('B')) $$, '42501', null, 'outra academia: listar_cobrancas');
select throws_ok($$ select ver_cobranca(t.cobranca('B')) $$, '42501', null, 'outra academia: ver_cobranca');
select throws_ok($$ select minhas_cobrancas(t.id('B')) $$, '42501', null, 'outra academia: minhas_cobrancas');
select throws_ok($$ select receber_cobranca(t.cobranca('B'), 'pix', current_date) $$, '42501', null, 'outra academia: receber_cobranca');
select throws_ok($$ select cancelar_cobranca(t.cobranca('B'), 'motivo') $$, '42501', null, 'outra academia: cancelar_cobranca');
select throws_ok($$ select estornar_cobranca(t.cobranca('B'), 'devolucao', 1, 'motivo') $$, '42501', null, 'outra academia: estornar_cobranca');
select throws_ok($$ select enviar_comprovante(t.cobranca('B'), 'x') $$, '42501', null, 'outra academia: enviar_comprovante');
select throws_ok($$ select avaliar_comprovante(t.cobranca('B'), true, current_date) $$, '42501', null, 'outra academia: avaliar_comprovante');
select throws_ok($$ select resumo_financeiro(t.id('B'), current_date) $$, '42501', null, 'outra academia: resumo_financeiro');
select throws_ok($$ select alunos_sem_plano(t.id('B')) $$, '42501', null, 'outra academia: alunos_sem_plano');
select throws_ok($$ select abrir_caixa(t.id('B'), t.id('B'), 0) $$, '42501', null, 'outra academia: abrir_caixa');
select throws_ok($$ select mover_meu_caixa(t.id('B'), 'reforco', 1, 'troco') $$, '42501', null, 'outra academia: mover_meu_caixa');
select throws_ok($$ select fechar_caixa(t.linha('caixas'), 0) $$, '42501', null, 'outra academia: fechar_caixa');
select throws_ok($$ select ver_caixa(t.id('B')) $$, '42501', null, 'outra academia: ver_caixa');
select throws_ok($$ select ver_movimentos_caixa(t.linha('caixas')) $$, '42501', null, 'outra academia: ver_movimentos_caixa');
select throws_ok($$ select ver_despesas(t.id('B'), current_date) $$, '42501', null, 'outra academia: ver_despesas');
select throws_ok($$ select salvar_despesa(t.id('B'), null, '{}') $$, '42501', null, 'outra academia: salvar_despesa');
select throws_ok($$ select pagar_despesa(t.linha('despesas'), current_date, 'pix') $$, '42501', null, 'outra academia: pagar_despesa');
select throws_ok($$ select desfazer_despesa(t.linha('despesas')) $$, '42501', null, 'outra academia: desfazer_despesa');
select throws_ok($$ select excluir_despesa(t.linha('despesas')) $$, '42501', null, 'outra academia: excluir_despesa');
select throws_ok($$ select salvar_despesa_fixa(t.id('B'), null, '{}') $$, '42501', null, 'outra academia: salvar_despesa_fixa');
select throws_ok($$ select salvar_categoria_despesa(t.id('B'), null, 'X') $$, '42501', null, 'outra academia: salvar_categoria_despesa');
select throws_ok($$ select anexar_despesa(t.linha('despesas'), null) $$, '42501', null, 'outra academia: anexar_despesa');
select throws_ok($$ select ver_lancamentos(t.id('B'), current_date) $$, '42501', null, 'outra academia: ver_lancamentos');
select throws_ok($$ select ver_fluxo(t.id('B'), current_date) $$, '42501', null, 'outra academia: ver_fluxo');
select throws_ok($$ select ver_relatorio(t.id('B'), current_date) $$, '42501', null, 'outra academia: ver_relatorio');
select throws_ok($$ select ver_recibo(t.linha('pagamentos')) $$, '42501', null, 'outra academia: ver_recibo');
select throws_ok($$ select ver_graduacao(t.id('B')) $$, '42501', null, 'outra academia: ver_graduacao');
select throws_ok($$ select ver_jornada(t.id('alunoB')) $$, '42501', null, 'outra academia: ver_jornada');
select throws_ok($$ select ver_trilhas(t.id('B')) $$, '42501', null, 'outra academia: ver_trilhas');
select throws_ok($$ select salvar_trilha(t.id('B'), null, '{}') $$, '42501', null, 'outra academia: salvar_trilha');
select throws_ok($$ select mudar_trilha(t.trilha('B'), 'apagar') $$, '42501', null, 'outra academia: mudar_trilha');
select throws_ok($$ select salvar_nivel(t.trilha('B'), null, '{}') $$, '42501', null, 'outra academia: salvar_nivel');
select throws_ok($$ select mudar_nivel(t.nivel('B'), 'apagar') $$, '42501', null, 'outra academia: mudar_nivel');
select throws_ok($$ select registrar_graduacoes(t.id('B'), '[]', current_date) $$, '42501', null, 'outra academia: registrar_graduacoes');
select throws_ok($$ select informar_faixas(t.id('B'), '[]') $$, '42501', null, 'outra academia: informar_faixas');
select throws_ok($$ select anular_graduacao(t.graduacao('B'), 'motivo qualquer') $$, '42501', null, 'outra academia: anular_graduacao');
select throws_ok($$ select ver_plano_aula(t.aula('turmaB')) $$, '42501', null, 'outra academia: ver_plano_aula');
select throws_ok($$ select salvar_plano_aula(t.aula('turmaB'), 'x', null) $$, '42501', null, 'outra academia: salvar_plano_aula');
select throws_ok($$ select responder_saude(t.id('alunoB'), '{}', null) $$, '42501', null, 'outra academia: responder_saude');
select throws_ok($$ select apagar_saude(t.id('alunoB')) $$, '42501', null, 'outra academia: apagar_saude');
select throws_ok($$ select gravar_foto(t.id('alunoB'), null) $$, '42501', null, 'outra academia: gravar_foto');
select throws_ok($$ select registrar_documento(t.id('alunoB'), 'x', 'outro', 'x') $$, '42501', null, 'outra academia: registrar_documento');
select throws_ok($$ select abrir_documento(t.id('docB')) $$, '42501', null, 'outra academia: abrir_documento');
select throws_ok($$ select apagar_documento(t.id('docB')) $$, '42501', null, 'outra academia: apagar_documento');
select throws_ok($$ select ver_minha_ficha(t.id('alunoB')) $$, '42501', null, 'outra academia: ver_minha_ficha');
select throws_ok($$ select atualizar_contato(t.id('alunoB'), '{}') $$, '42501', null, 'outra academia: atualizar_contato');
select throws_ok($$ select pedir_exclusao(t.id('alunoB'), true) $$, '42501', null, 'outra academia: pedir_exclusao');
select throws_ok($$ select excluir_dados_aluno(t.id('alunoB')) $$, '42501', null, 'outra academia: excluir_dados_aluno');
select throws_ok($$ select pendencias(t.id('B')) $$, '42501', null, 'outra academia: pendencias');
select throws_ok($$ select convidar_pessoa(t.id('adultoB'), 'x@teste.local') $$, '42501', null, 'outra academia: convidar_pessoa');
select throws_ok($$ select retirar_acesso_pessoa(t.id('adultoB')) $$, '42501', null, 'outra academia: retirar_acesso_pessoa');
select throws_ok($$ select importar_alunos(t.id('B'), '[{}]') $$, '42501', null, 'outra academia: importar_alunos');
select is(minha_familia(t.id('B')), '[]', 'outra academia: família vazia');
select is((select count(*)::int from minhas_aulas(t.id('B'), current_date)), 0, 'outra academia: nenhuma aula da família');
select is((select count(*)::int from storage.objects where bucket_id = 'alunos'), 0, 'outra academia: nenhum arquivo de aluno');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('alunos', t.id('B') || '/' || t.id('alunoB') || '/foto-12345678.png') $$, '42501', null, 'outra academia: não envia arquivo');
-- Turmas e agenda da outra academia
select t.sair();
insert into t.v (n, id) values ('aulaB', t.aula('turmaB')), ('feriadoB', (select id from feriados where academia_id = t.id('B')));
select t.entrar(t.id('donoA'));
create function pg_temp.negado(cmd text, d text) returns text language sql as $$ select throws_ok(cmd, '42501', null, d) $$;
select pg_temp.negado(format('select listar_turmas(%L)', t.id('B')), 'não lista turmas da outra academia');
select pg_temp.negado(format('select ver_turma(%L)', t.id('turmaB')), 'não abre turma da outra academia');
select pg_temp.negado(format('select ver_agenda(%L, current_date)', t.id('B')), 'não vê a agenda da outra academia');
select pg_temp.negado(format('select ver_aula(%L)', t.id('aulaB')), 'não abre aula da outra academia');
select pg_temp.negado(format('select ver_feriados(%L)', t.id('B')), 'não vê feriados da outra academia');
select pg_temp.negado(format('select listar_professores(%L)', t.id('B')), 'não lista professores da outra academia');
select pg_temp.negado(format('select turmas_do_aluno(%L)', t.id('alunoB')), 'não vê turmas de aluno da outra academia');
select pg_temp.negado(format('select inscrever_aluno(%L, %L)', t.id('turmaB'), t.id('alunoB')), 'não inscreve na outra academia');
select pg_temp.negado(format('select retirar_da_turma(%L, %L)', t.id('turmaB'), t.id('alunoB')), 'não retira na outra academia');
select pg_temp.negado(format('select reservar_aula(%L, %L)', t.id('aulaB'), t.id('alunoB')), 'não reserva na outra academia');
select pg_temp.negado(format('select cancelar_reserva(%L, %L)', t.id('aulaB'), t.id('adultoB')), 'não cancela reserva na outra academia');
select pg_temp.negado(format('select mudar_aula(%L, true)', t.id('aulaB')), 'não cancela aula da outra academia');
select pg_temp.negado(format('select trocar_professor(%L, null)', t.id('aulaB')), 'não troca professor na outra academia');
select pg_temp.negado(format('select ativar_turma(%L, false)', t.id('turmaB')), 'não desativa turma da outra academia');
select pg_temp.negado(format('select remover_feriado(%L)', t.id('feriadoB')), 'não remove feriado da outra academia');
select pg_temp.negado(format($$ select salvar_feriado(%L, current_date + 1, 'x y') $$, t.id('B')), 'não cria feriado na outra academia');
select throws_ok(format($$ select t.turma('A', 'Invasora', jsonb_build_object('professores', jsonb_build_array(%L))) $$, t.id('vB')), 'P0001', 'Escolha professores ativos da equipe.', 'não usa professor da outra academia');
select throws_ok(format($$ select t.turma('A', 'Invasora', jsonb_build_object('unidade_id', (select unidade_id from (select (ver_turma(%L) ->> 'unidade_id')::uuid as unidade_id) x))) $$, t.id('turmaB')), '42501', null, 'não usa unidade da outra academia');

-- Sem login
select t.sair();
select set_config('role', 'anon', true);
select throws_ok('select * from academias', '42501', null, 'sem login não lê academias');
select throws_ok('select meu_acesso()', '42501', null, 'sem login não chama funções');
select is(ver_convite((select 'codigo-errado')), null, 'código errado não revela nada');
select is((select string_agg(k, ', ' order by k) from jsonb_object_keys(precos_publicos()) k), 'dias_teste, faixas', 'sem login, os preços vêm sem nada de academia');
select t.sair();
select is((select string_agg(proname, ', ' order by proname) from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute') and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')),
  'pedir_experimental, precos_publicos, ver_certificado, ver_convite, ver_experimental, ver_matricula', 'sem login, só estas seis funções');

-- Arquivos
select ok(privado.academia_do_arquivo('../x/y') is null and privado.academia_do_arquivo('abc') is null, 'pasta inválida de arquivo é ignorada');
select t.entrar(t.id('donoA'));
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('marca', %L) $$, t.id('A') || '/logo.png'), 'dono envia a própria logo');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('marca', %L) $$, t.id('B') || '/logo.png'), '42501', null, 'dono não envia logo para outra academia');

-- ------------------------------------------------------------ convite
insert into t.v (n, txt) values ('cvG', criar_convite(t.id('A'), 'GestorA@teste.local ', '{gestor}')), ('cvP', criar_convite(t.id('A'), 'profa@teste.local', '{professor}'));
select throws_ok(format($$ select criar_convite(%L, 'z@teste.local', '{aluno}') $$, t.id('A')), 'P0001', null, 'aluno não entra por convite de equipe');
select throws_ok('select codigo_hash from convites', '42501', null, 'o código do convite não pode ser lido');
select t.entrar(t.id('donoB'));
select throws_like(format($$ select aceitar_convite(%L) $$, (select txt from t.v where n = 'cvG')), '%outro e-mail%', 'convite só vale para o e-mail convidado');
select t.entrar(t.id('gestorA'));
select is(aceitar_convite((select txt from t.v where n = 'cvG')), t.id('A'), 'gestor aceita o convite');
select throws_ok(format($$ select aceitar_convite(%L) $$, (select txt from t.v where n = 'cvG')), 'P0001', null, 'convite não vale duas vezes');
select t.entrar(t.id('profA'));
select aceitar_convite((select txt from t.v where n = 'cvP'));
select t.sair();
update convites set expira_em = now() - interval '1 minute' where academia_id = t.id('B');
select is(ver_convite((select txt from t.v where n = 'cvB')), null, 'convite vencido não aparece');
insert into t.v (n, id) select 'v' || p.n, v.id from vinculos v join t.p p on p.id = v.conta_id where v.academia_id = t.id('A');

-- ------------------------------------------------------------ matriz de permissões
create function t.permissoes_de(quem text) returns text[] language plpgsql as $$
declare r text[];
begin
  perform t.entrar(t.id(quem));
  select array(select jsonb_array_elements_text(meu_acesso() -> 'academias' -> 0 -> 'permissoes') order by 1) into r;
  perform t.sair();
  return r;
end $$;
grant execute on function t.permissoes_de(text) to authenticated;
select is(t.permissoes_de('donoA'), '{academia.editar,alunos.contato,alunos.editar,alunos.situacao,alunos.ver,auditoria.ver,aulas.gerenciar,aulas.planejar,caixa.operar,cobrancas.cancelar,cobrancas.estornar,cobrancas.receber,cobrancas.ver,comunicados.enviar,despesas.gerenciar,equipe.gerenciar,eventos.publicar,financeiro.contratos,financeiro.planos,financeiro.ver,graduacao.anular,graduacao.configurar,graduacao.ver,interessados.gerenciar,loja.gerenciar,loja.vender,permissoes.gerenciar,presenca.chamada,presenca.corrigir,provedor.conectar,reservas.gerenciar,retencao.ver,saude.alerta,saude.ver,turmas.gerenciar,unidades.gerenciar,videos.publicar}', 'dono tem tudo');
select is(t.permissoes_de('gestorA'), '{academia.editar,alunos.contato,alunos.editar,alunos.situacao,alunos.ver,auditoria.ver,aulas.gerenciar,aulas.planejar,caixa.operar,cobrancas.cancelar,cobrancas.receber,cobrancas.ver,comunicados.enviar,despesas.gerenciar,equipe.gerenciar,eventos.publicar,financeiro.contratos,financeiro.planos,financeiro.ver,graduacao.configurar,graduacao.ver,interessados.gerenciar,loja.gerenciar,loja.vender,presenca.chamada,presenca.corrigir,reservas.gerenciar,retencao.ver,saude.alerta,turmas.gerenciar,unidades.gerenciar,videos.publicar}', 'gestor começa sem alterar permissões');
select is(t.permissoes_de('profA'), '{aulas.planejar,graduacao.registrar,graduacao.ver,presenca.chamada,reservas.gerenciar}', 'professor começa só com reservas das turmas dele');

select t.entrar(t.id('profA'));
update academias set nome = 'Do professor' where id = t.id('A');
select is((select nome from academias), 'Academia A', 'professor não edita a academia');
select is((select count(*)::int from contas), 1, 'professor não lê dados da equipe');
select is((select count(*)::int from auditoria), 0, 'professor não lê o histórico');
select throws_ok(format($$ select definir_papeis(%L, '{dono}') $$, t.id('vprofA')), '42501', null, 'professor não se promove');

select t.entrar(t.id('gestorA'));
update academias set cidade = 'Olinda' where id = t.id('A');
select is((select cidade from academias), 'Olinda', 'gestor edita a academia');
select throws_ok(format($$ update academias set situacao = 'suspensa' where id = %L $$, t.id('A')), '42501', null, 'ninguém muda a situação direto');
select throws_ok(format($$ select definir_papeis(%L, '{dono}') $$, t.id('vgestorA')), '42501', null, 'gestor não se promove');
select throws_ok(format($$ select definir_papeis(%L, '{dono}') $$, t.id('vprofA')), '42501', null, 'gestor não cria dono');
select throws_ok(format($$ select definir_acesso(%L, false) $$, t.id('vdonoA')), '42501', null, 'gestor não retira o dono');
select throws_ok(format($$ select criar_convite(%L, 'z@teste.local', '{dono}') $$, t.id('A')), '42501', null, 'gestor não convida dono');
select throws_ok(format($$ select definir_permissao_papel(%L, 'gestor', 'permissoes.gerenciar', true) $$, t.id('A')), '42501', null, 'gestor não se dá permissão');
select lives_ok(format($$ select definir_papeis(%L, '{professor,recepcao}') $$, t.id('vprofA')), 'gestor muda função de professor');

-- Efeito imediato e prioridade da exceção
select t.entrar(t.id('donoA'));
select definir_permissao_papel(t.id('A'), 'gestor', 'academia.editar', false);
select ok(not ('academia.editar' = any (t.permissoes_de('gestorA'))), 'retirar do papel vale na hora');
select t.entrar(t.id('donoA'));
select definir_permissao_pessoa(t.id('vgestorA'), 'academia.editar', true);
select ok('academia.editar' = any (t.permissoes_de('gestorA')), 'exceção da pessoa concede');
select t.entrar(t.id('donoA'));
select definir_permissao_papel(t.id('A'), 'gestor', 'academia.editar', true);
select definir_permissao_pessoa(t.id('vgestorA'), 'academia.editar', false);
select ok(not ('academia.editar' = any (t.permissoes_de('gestorA'))), 'exceção da pessoa retira, mesmo com o papel liberado');
select t.entrar(t.id('donoA'));
select throws_ok(format($$ select definir_permissao_papel(%L, 'professor', 'equipe.gerenciar', true) $$, t.id('A')), 'P0001', null, 'permissão fora do papel não pode ser ligada');
select throws_ok(format($$ select definir_permissao_papel(%L, 'dono', 'equipe.gerenciar', false) $$, t.id('A')), 'P0001', null, 'permissão do dono é fixa');
select definir_permissao_papel(t.id('A'), 'gestor', 'permissoes.gerenciar', true);
select t.entrar(t.id('gestorA'));
select throws_ok(format($$ select definir_permissao_papel(%L, 'gestor', 'auditoria.ver', false) $$, t.id('A')), '42501', null, 'gestor com permissões ainda não altera o próprio papel');
select throws_ok(format($$ select definir_permissao_pessoa(%L, 'academia.editar', true) $$, t.id('vgestorA')), '42501', null, 'gestor não altera a própria exceção');

-- ------------------------------------------------------------ alunos
select t.entrar(t.id('donoA'));
select throws_ok($$ select t.aluno('A', 'Caio Lima', '2017-03-02') $$, 'P0001', 'Aluno menor de 18 anos precisa de um responsável.', 'menor exige responsável');
insert into t.v (n, id) values ('caio', t.aluno('A', 'Caio Lima', '2017-03-02', '{}', '{"nome":"Márcia Lima","parentesco":"Mãe","cpf":"52998224725","financeiro":true}'));
select pass('o mesmo CPF pode existir em academias diferentes');
insert into t.v (n, id) select 'marcia', id from buscar_responsaveis(t.id('A'), 'marcia');
insert into t.v (n, id) values ('lia', t.aluno('A', 'Lia Lima', '2019-03-02', '{}', jsonb_build_object('id', t.id('marcia'), 'parentesco', 'Mãe')));
select is((select detalhe from buscar_responsaveis(t.id('A'), 'MARCIA')), 'Responsável por Caio Lima, Lia Lima', 'irmãos dividem a mesma responsável');
select throws_ok($$ select t.aluno('A', 'caio lima', '2017-03-02', '{}', '{"nome":"Outra","parentesco":"Tia"}') $$, 'P0001', 'Já existe um aluno com este nome e data de nascimento.', 'evita cadastro repetido');
select throws_ok($$ select t.aluno('A', 'Davi Sá', '1990-01-01', '{"cpf":"11111111111"}') $$, 'P0001', 'CPF inválido. Confira os números.', 'CPF inválido é recusado no servidor');
select throws_ok($$ select t.aluno('A', 'Davi Sá', '1990-01-01', '{"cpf":"52998224725"}') $$, 'P0001', 'Este CPF já está cadastrado nesta academia.', 'CPF não se repete na academia');
select throws_ok($$ select t.aluno('A', 'Davi Sá', '2090-01-01') $$, 'P0001', null, 'nascimento no futuro é recusado');
insert into t.v (n, id) values ('davi', t.aluno('A', 'Davi Sá', '1990-01-01', '{"cpf":"111.444.777-35","telefone":"(81) 98888-7777"}'));
select is((ver_aluno(t.id('davi')) ->> 'matricula')::int, 3, 'matrícula segue a ordem, sem falhas dos cadastros recusados');
select is(ver_aluno(t.id('davi')) -> 'privado' ->> 'telefone', '81988887777', 'telefone é guardado só com números');
select throws_ok(format('select remover_responsavel(%L, %L)', t.id('caio'), t.id('marcia')), 'P0001', null, 'menor não fica sem responsável');
select throws_ok(format($$ select salvar_responsavel(%L, %L, '{"parentesco":"Irmã"}') $$, t.id('davi'), t.id('lia')), 'P0001', 'O responsável precisa ser maior de idade.', 'menor não é responsável');
insert into t.v (n, id) values ('tio', salvar_responsavel(t.id('caio'), null, '{"nome":"Tio Zé","parentesco":"Tio"}'));
select remover_responsavel(t.id('caio'), t.id('tio'));
select is((select count(*)::int from buscar_responsaveis(t.id('A'), 'tio ze')), 0, 'responsável sem dependente não fica guardado');
select is(jsonb_array_length(listar_alunos(t.id('A'), 'MÁRCIA') -> 'alunos'), 2, 'busca por responsável, sem acento nem maiúscula');
select mudar_situacao_aluno(t.id('davi'), 'trancado', 'Viagem');
select mudar_situacao_aluno(t.id('davi'), 'trancado', 'Repetido');
select is(jsonb_array_length(ver_aluno(t.id('davi')) -> 'situacoes'), 2, 'repetir a situação não duplica o histórico');
select is(listar_alunos(t.id('A')) -> 'contagem', '{"ativo":2,"trancado":1,"inativo":0}'::jsonb, 'contagem por situação');

select definir_papeis(t.id('vprofA'), '{recepcao}');
select t.entrar(t.id('profA'));
select is(listar_alunos(t.id('A'), 'davi') -> 'alunos' -> 0 ->> 'nome', 'Davi Sá', 'recepção encontra o aluno');
select throws_ok(format($$ select mudar_situacao_aluno(%L, 'inativo') $$, t.id('davi')), '42501', null, 'recepção não inativa por padrão');
select t.entrar(t.id('donoA'));
select definir_papeis(t.id('vprofA'), '{professor}');

-- Permissões: professor nada; gestor com contato bloqueado não vê nem apaga o CPF
select t.entrar(t.id('profA'));
select is(listar_alunos(t.id('A')) -> 'alunos', '[]'::jsonb, 'professor sem turma não vê aluno nenhum');
select throws_ok(format('select ver_aluno(%L)', t.id('davi')), '42501', null, 'professor não abre a ficha por padrão');
select is((select count(*)::int from unidades), 1, 'professor continua com o acesso básico');
select t.entrar(t.id('donoA'));
select definir_permissao_papel(t.id('A'), 'gestor', 'alunos.contato', false);
select t.entrar(t.id('gestorA'));
select is(ver_aluno(t.id('davi')) -> 'privado', 'null'::jsonb, 'sem permissão, o contato não sai do servidor');
select salvar_aluno(t.id('A'), t.id('davi'), jsonb_build_object('nome', 'Davi Sá Neto', 'nascimento', '1990-01-01', 'inicio', '2026-01-10', 'cpf', '', 'unidade_id', (select id from unidades limit 1)));
select anotar_aluno(t.id('davi'), 'Nota do gestor');
select t.entrar(t.id('donoA'));
select is(ver_aluno(t.id('davi')) -> 'privado' ->> 'cpf', '11144477735', 'quem não vê o contato não consegue apagá-lo');
select is(ver_aluno(t.id('davi')) ->> 'nome', 'Davi Sá Neto', 'mas a edição permitida foi gravada');
select ok((select string_agg(coalesce(depois::text, '') || coalesce(antes::text, ''), '') from auditoria where tabela in ('pessoas', 'pessoa_privado', 'alunos', 'responsabilidades')) !~ '(11144477735|52998224725|88887777|Davi)', 'o histórico de alunos não guarda dado pessoal');
select ok(exists (select 1 from ver_auditoria(t.id('A')) where tabela = 'alunos' and alvo = 'Davi Sá Neto' and depois ->> 'situacao' = 'trancado'), 'mudança de situação fica no histórico');
select throws_ok('select cpf from pessoa_privado', '42501', null, 'nem o dono lê a tabela de dados pessoais direto');

-- ------------------------------------------------------------ turmas e agenda
-- Alunos: caio (9 anos), lia (7), davi (adulto, trancado). Professor: profA.
select mudar_situacao_aluno(t.id('davi'), 'ativo');
insert into t.v (n, id) values ('eva', t.aluno('A', 'Eva', '1992-01-01')), ('fabio', t.aluno('A', 'Fábio', '1993-01-01')), ('gil', t.aluno('A', 'Gil', '1994-01-01'));
insert into t.v (n, id) values ('kids', t.turma('A', 'Kids', jsonb_build_object('idade_min', 5, 'idade_max', 12, 'professores', jsonb_build_array(t.id('vprofA')))));
insert into t.v (n, id) values ('livre', t.turma('A', 'Livre', '{"exige_reserva":true}'));
select is(jsonb_array_length(ver_agenda(t.id('A'), (now() at time zone 'America/Sao_Paulo')::date + 1) -> 'aulas'), 14, 'duas turmas diárias geram 14 aulas na semana');
select is(jsonb_array_length(ver_agenda(t.id('A'), (now() at time zone 'America/Sao_Paulo')::date + 50) -> 'aulas'), 14, 'semana distante é criada ao abrir');
select is(jsonb_array_length(ver_agenda(t.id('A'), (now() at time zone 'America/Sao_Paulo')::date + 50) -> 'aulas'), 14, 'abrir de novo não duplica');
select throws_ok($$ select t.turma('A', 'kids ') $$, 'P0001', null, 'nome de turma não repete na unidade');
select throws_ok($$ select t.turma('A', 'Vazia', '{"horarios":[]}') $$, 'P0001', 'Informe ao menos um horário.', 'turma precisa de horário');

-- Lugar fixo (2 vagas) e espera da turma
select throws_ok(format('select inscrever_aluno(%L, %L)', t.id('kids'), t.id('davi')), 'P0001', 'O aluno está fora da faixa de idade da turma.', 'faixa de idade é conferida');
select is(inscrever_aluno(t.id('kids'), t.id('caio'))::text, 'inscrito', 'primeira vaga');
select is(reservar_aula(t.aula('kids', 1), t.id('eva'), true)::text, 'confirmada', 'aula avulsa usa a vaga que sobrou');
select is(reservar_aula(t.aula('kids', 1), t.id('fabio'), true)::text, 'espera', 'aula cheia manda para a espera');
select is(inscrever_aluno(t.id('kids'), t.id('lia'))::text, 'espera', 'inscrição nova não passa por cima de aula já lotada');
select is((ver_aula(t.aula('kids', 1)) ->> 'ocupadas')::int, 2, 'aula nunca passa das vagas');
select throws_ok(format('select reservar_aula(%L, %L)', t.aula('kids', 1), t.id('caio')), 'P0001', 'O aluno já tem lugar fixo nesta turma.', 'quem tem lugar fixo não reserva');
select is(cancelar_reserva(t.aula('kids', 1), t.id('eva')), '{Fábio}', 'quem esperava ganha a vaga');
select is(retirar_da_turma(t.id('kids'), t.id('caio')), '{Lia Lima}', 'quem esperava a turma entra quando alguém sai');
select is((ver_aula(t.aula('kids', 1)) ->> 'ocupadas')::int, 2, 'lugar fixo e avulso somam certo');
select is(inscrever_aluno(t.id('kids'), t.id('caio'))::text, 'espera', 'volta para o fim da fila');

-- Reserva por aula
select is(inscrever_aluno(t.id('livre'), t.id(x))::text, 'inscrito', 'turma com reserva não limita inscritos') from unnest(array['davi', 'eva', 'fabio', 'gil']) x;
select is((ver_aula(t.aula('livre', 1)) ->> 'ocupadas')::int, 0, 'inscrito não ocupa lugar sem reservar');
select is(array[reservar_aula(t.aula('livre', 1), t.id('davi')), reservar_aula(t.aula('livre', 1), t.id('eva')), reservar_aula(t.aula('livre', 1), t.id('fabio')), reservar_aula(t.aula('livre', 1), t.id('gil'))]::text[],
  '{confirmada,confirmada,espera,espera}', 'lota e forma fila');
select throws_ok(format('select reservar_aula(%L, %L)', t.aula('livre', 1), t.id('gil')), 'P0001', 'O aluno já está nesta aula.', 'não reserva duas vezes');
select is((select array_agg(x ->> 'nome') from jsonb_array_elements(ver_aula(t.aula('livre', 1)) -> 'alunos') x where x ->> 'tipo' = 'espera'), '{Fábio,Gil}', 'fila na ordem do pedido');
select mudar_situacao_aluno(t.id('davi'), 'trancado');
select is((select array_agg(x ->> 'nome') from jsonb_array_elements(ver_aula(t.aula('livre', 1)) -> 'alunos') x where x ->> 'tipo' = 'reserva'), '{Eva,Fábio}', 'trancar a matrícula libera a vaga para a fila');
select throws_ok(format('select reservar_aula(%L, %L)', t.aula('livre', 2), t.id('davi')), 'P0001', 'A matrícula deste aluno não está ativa.', 'matrícula trancada não reserva');
select t.sair();
create function t.mudar(tu text, parte jsonb) returns uuid language sql as $$
  select salvar_turma(t.id('A'), t.id(tu), jsonb_build_object('nome', x ->> 'nome', 'vagas', x -> 'vagas', 'unidade_id', x -> 'unidade_id', 'exige_reserva', x -> 'exige_reserva', 'idade_min', x -> 'idade_min', 'idade_max', x -> 'idade_max', 'horarios', x -> 'horarios', 'professores', x -> 'professores_id') || parte)
  from (select ver_turma(t.id(tu)) as x) y $$;
grant execute on function t.mudar(text, jsonb) to authenticated;
select t.entrar(t.id('donoA'));
select throws_ok($$ select t.mudar('livre', '{"vagas":1}') $$, 'P0001', 'Há aulas marcadas com mais alunos do que essas vagas.', 'não reduz vagas abaixo do que já foi reservado');
select lives_ok($$ select t.mudar('livre', '{"vagas":3}') $$, 'aumentar vagas é permitido');
select is((ver_aula(t.aula('livre', 1)) ->> 'espera')::int, 0, 'e chama a fila na hora');

-- Feriado e cancelamento
select salvar_feriado(t.id('A'), (now() at time zone 'America/Sao_Paulo')::date + 3, 'Folga');
select is(ver_aula(t.aula('kids', 3)) ->> 'motivo', 'Folga', 'feriado cancela as aulas do dia');
select throws_ok(format('select reservar_aula(%L, %L)', t.aula('livre', 3), t.id('eva')), 'P0001', 'Esta aula foi cancelada.', 'não reserva em aula cancelada');
select mudar_aula(t.aula('kids', 4), true, 'Campeonato');
select salvar_feriado(t.id('A'), (now() at time zone 'America/Sao_Paulo')::date + 4, 'Folga 2');
select remover_feriado(id) from ver_feriados(t.id('A'));
select is(ver_aula(t.aula('kids', 3)) ->> 'situacao', 'agendada', 'tirar o feriado devolve as aulas');
select is(ver_aula(t.aula('kids', 4)) ->> 'motivo', 'Campeonato', 'mas não o que uma pessoa cancelou');
select mudar_aula(t.aula('kids', 4), false);
select is(ver_aula(t.aula('kids', 4)) ->> 'situacao', 'agendada', 'aula cancelada pode ser reaberta');

-- Mudança de grade
insert into t.v (n, id) values ('aulaVelha', t.aula('livre', 1));
select t.mudar('livre', '{"horarios":[{"dia":1,"hora":"23:58","duracao":60},{"dia":3,"hora":"23:58","duracao":60}]}');
select is(ver_aula(t.id('aulaVelha')) ->> 'situacao', 'cancelada', 'horário que sai da grade com reservas fica visível como cancelado');
select throws_ok(format('select mudar_aula(%L, false)', t.id('aulaVelha')), 'P0001', null, 'e não reabre fora da grade');
select throws_ok(format('update unidades set ativa = false where academia_id = %L', t.id('A')), 'P0001', null, 'unidade com turma ativa não é desativada');

-- Passado não muda
select t.sair();
insert into aulas (academia_id, turma_id, data, hora, duracao) values (t.id('A'), t.id('livre'), current_date - 10, '10:00', 60);
insert into t.v (n, id) select 'passada', id from aulas where turma_id = t.id('livre') and data = current_date - 10;
select t.entrar(t.id('donoA'));
select ativar_turma(t.id('livre'), false);
select is(ver_aula(t.id('passada')) ->> 'situacao', 'agendada', 'desativar a turma não altera aulas passadas');
select throws_ok(format('select mudar_aula(%L, true)', t.id('passada')), 'P0001', 'Esta aula já terminou.', 'aula passada não é cancelada');
select ativar_turma(t.id('livre'), true);

-- Professor: só as turmas dele
select t.entrar(t.id('profA'));
select is((select array_agg(x ->> 'nome') from jsonb_array_elements(listar_alunos(t.id('A')) -> 'alunos') x), '{Caio Lima,Fábio,Lia Lima}', 'professor vê só os alunos das turmas dele');
select is(ver_aluno(t.id('caio')) -> 'privado', 'null'::jsonb, 'professor abre a ficha, sem o contato');
select throws_ok(format('select ver_aluno(%L)', t.id('gil')), '42501', null, 'professor não abre aluno de outra turma');
select is(ver_turma(t.id('livre')) -> 'alunos', 'null'::jsonb, 'professor não vê a lista de outra turma');
select throws_ok(format('select reservar_aula(%L, %L)', (select (x ->> 'id')::uuid from jsonb_array_elements(ver_agenda(t.id('A'), current_date + 1) -> 'aulas') x where x ->> 'turma' = 'Livre' limit 1), t.id('caio')), '42501', null, 'professor não reserva em aula de outro');
select throws_ok(format('select reservar_aula(%L, %L, true)', t.aula('kids', 2), t.id('gil')), 'P0001', 'Aluno não encontrado.', 'professor não alcança aluno que não é dele pela reserva');
select is(reservar_aula(t.aula('kids', 2), t.id('fabio'), true)::text, 'confirmada', 'professor reserva na própria aula');
select throws_ok(format('select mudar_aula(%L, true)', t.aula('kids', 2)), '42501', null, 'professor não cancela aula por padrão');
select throws_ok(format('select ativar_turma(%L, false)', t.id('kids')), '42501', null, 'professor não mexe na turma');
select t.entrar(t.id('donoA'));
select definir_permissao_papel(t.id('A'), 'professor', 'aulas.gerenciar', true);
insert into t.v (n, id) select 'aulaLivre', (x ->> 'id')::uuid from jsonb_array_elements(ver_agenda(t.id('A'), current_date + 1) -> 'aulas') x where x ->> 'turma' = 'Livre' and x ->> 'situacao' = 'agendada' limit 1;
select t.entrar(t.id('profA'));
select lives_ok(format('select mudar_aula(%L, true)', t.aula('kids', 2)), 'com a permissão, cancela a própria aula');
select throws_ok(format('select mudar_aula(%L, true)', t.id('aulaLivre')), '42501', null, 'mas não a aula dos outros');
select t.entrar(t.id('donoA'));
select trocar_professor(t.id('aulaLivre'), t.id('vprofA'));
select t.entrar(t.id('profA'));
select is((ver_aula(t.id('aulaLivre')) ->> 'minha')::boolean, true, 'substituto passa a ter a aula');
select t.entrar(t.id('donoA'));
select definir_papeis(t.id('vprofA'), '{recepcao}');
select is(ver_turma(t.id('kids')) -> 'professores', '[]'::jsonb, 'quem deixa de ser professor sai das turmas');
select is(ver_aula(t.id('aulaLivre')) ->> 'substituto_id', null, 'e das substituições');
select definir_papeis(t.id('vprofA'), '{professor}');
select ok(exists (select 1 from ver_auditoria(t.id('A')) where tabela = 'aulas' and alvo = 'Kids' and quem = 'profA'), 'cancelamento fica no histórico');

-- ------------------------------------------------------------ último dono
select t.sair();
create function t.testar_dono(cmd text) returns text language plpgsql as $$
begin
  execute cmd;
  set constraints all immediate;
  return 'passou';
exception when raise_exception then
  return sqlerrm;
end $$;
grant execute on function t.testar_dono(text) to authenticated;
select t.entrar(t.id('donoA'));
select is(t.testar_dono(format($$ select definir_papeis(%L, '{gestor}') $$, t.id('vdonoA'))), 'A academia precisa ter ao menos um dono.', 'o último dono não deixa de ser dono');
set constraints all deferred;
select throws_ok('select excluir_minha_conta()', 'P0001', null, 'dono único não exclui a conta sem confirmar o encerramento');

-- ------------------------------------------------------------ retirar acesso
select definir_acesso(t.id('vprofA'), false);
select t.entrar(t.id('profA'));
select is((select count(*)::int from academias), 0, 'quem perde o acesso deixa de ver a academia na hora');
select t.sair();

-- ------------------------------------------------------------ auditoria
select t.entrar(t.id('donoA'));
select ok((select count(*) from ver_auditoria(t.id('A'))) > 8, 'mudanças ficam registradas');
select ok(exists (select 1 from ver_auditoria(t.id('A'), (select max(id) + 1 from auditoria where tabela = 'academias' and depois ->> 'cidade' = 'Olinda')) where quem = 'gestorA' and tabela = 'academias' and antes ->> 'cidade' = 'Recife' and depois ->> 'cidade' = 'Olinda'), 'registra quem mudou, antes e depois');
select ok(not exists (select 1 from ver_auditoria(t.id('A')) where coalesce(antes::text, '') || coalesce(depois::text, '') || coalesce(alvo, '') ~ '(codigo_hash|profa@)'), 'histórico não guarda código nem e-mail completo');
select t.sair();
select throws_ok('update auditoria set acao = null', '42501', null, 'histórico não pode ser alterado');
select throws_ok('delete from auditoria', '42501', null, 'histórico não pode ser apagado');

-- ------------------------------------------------------------ central
select t.entrar(t.id('donoA'));
select throws_ok('select * from central_academias()', '42501', null, 'dono não abre a central');
select throws_ok(format('select central_mudar_situacao(%L, true)', t.id('B')), '42501', null, 'dono não suspende academias');
select t.entrar(t.id('admin'));
select ok((select count(*) from central_academias()) >= 2, 'administrador vê a lista de academias');
select is((select donos -> 0 ->> 'email' from central_academias() where id = t.id('A')), (select lower('donoA@teste.local')), 'a central mostra quem é o dono');
select is((select count(*)::int from contas), 1, 'administrador não lê contas das academias');
select central_mudar_situacao(t.id('A'), true);
select t.entrar(t.id('donoA'));
select is((select count(*)::int from unidades), 0, 'academia suspensa fica inacessível');
select is(meu_acesso() -> 'academias' -> 0 ->> 'situacao', 'suspensa', 'o dono entende que está suspensa');
select throws_ok(format($$ select criar_convite(%L, 'z@teste.local', '{professor}') $$, t.id('A')), '42501', null, 'academia suspensa não opera');
select t.entrar(t.id('admin'));
select central_mudar_situacao(t.id('A'), false);

select t.sair();
-- ------------------------------------------------------------ invasão: toda função pública, com os códigos da academia B
-- Função nova entra aqui sozinha. Se pedir um tipo de código desconhecido, o teste falha até ele ser ensinado.
create function t.impressao(ac uuid) returns text language plpgsql as $$
declare tab text; tudo text := ''; h text;
begin
  for tab in select table_name from information_schema.columns where table_schema = 'public' and column_name = 'academia_id' order by 1 loop
    execute format('select md5(coalesce(string_agg(x::text, %L order by x::text), %L)) from public.%I x where academia_id = $1', '|', '', tab) into h using ac;
    tudo := tudo || h;
  end loop;
  return md5(tudo || (select a::text from public.academias a where id = ac));
end $$;
create function t.argumento(f text, nome text, tipo text, alheia uuid, usada uuid) returns text language plpgsql as $$
declare tab text; x text;
begin
  if nome = 'p_academia' then return quote_literal(usada); end if;
  if tipo = 'uuid' then
    if nome in ('p_chave', 'p_id') then return quote_literal(gen_random_uuid()); end if;
    tab := case nome when 'p_aluno' then 'alunos' when 'p_anotacao' then 'aluno_observacoes' when 'p_aula' then 'aulas' when 'p_caixa' then 'caixas' when 'p_cobranca' then 'cobrancas'
      when 'p_comunicado' then 'comunicados' when 'p_contato' then case f when 'apagar_contato_cobranca' then 'contatos_cobranca' else 'contatos_retencao' end when 'p_convite' then 'convites' when 'p_desconto' then 'descontos' when 'p_despesa' then 'despesas'
      when 'p_categoria' then 'categorias_despesa' when 'p_documento' then 'aluno_documentos' when 'p_evento' then 'eventos' when 'p_feriado' then 'feriados' when 'p_fixa' then 'despesas_fixas'
      when 'p_graduacao' then 'graduacoes' when 'p_inscricao' then 'evento_inscricoes' when 'p_interessado' then 'interessados' when 'p_item' then 'pedido_itens' when 'p_nivel' then 'niveis' when 'p_pagador' then 'pessoas' when 'p_pagamento' then 'pagamentos'
      when 'p_pedido' then case when f in ('ver_pedido', 'retirar_pedido', 'aprovar_pedido', 'recusar_pedido') then 'pedidos_matricula' else 'pedidos' end when 'p_pendencia' then 'pendencias_provedor' when 'p_pessoa' then 'pessoas' when 'p_plano' then 'planos' when 'p_produto' then 'produtos' when 'p_responsavel' then 'pessoas'
      when 'p_resultado' then 'competicao_resultados' when 'p_trilha' then 'trilhas' when 'p_turma' then 'turmas' when 'p_unidade' then 'unidades' when 'p_variacao' then 'produto_variacoes' when 'p_video' then 'videos'
      when 'p_vinculo' then 'vinculos' when 'p_termo' then 'termos' end;
    if tab is null then raise exception 'ensine o teste a preencher %', nome; end if;
    if tab = 'termos' then return (select quote_literal(id) from public.termos where vigente limit 1); end if;
    -- Sempre o aluno de outra família, nunca o de quem está atacando.
    execute format('select id::text from public.%I where academia_id = $1 %s order by id limit 1', tab, case when tab in ('alunos', 'pessoas') then 'and id in (select id from public.pessoas where conta_id is null)' end) into x using alheia;
    if x is null then raise exception 'falta um registro em % para testar', tab; end if;
    return quote_literal(x);
  end if;
  return case
    when tipo = 'uuid[]' then 'array[' || (select quote_literal(id) from public.turmas where academia_id = alheia limit 1) || ']::uuid[]'
    when tipo = 'jsonb' then quote_literal(case when nome in ('p_itens', 'p_linhas', 'p_marcas') then '[]' else '{}' end)
    when tipo = 'boolean' then 'true' when tipo = 'date' then 'current_date' when tipo like 'timestamp%' then 'now()' when tipo in ('integer', 'bigint') then '1'
    when tipo = 'text' then quote_literal(case nome when 'p_email' then 'x@teste.local' when 'p_acao' then 'subir' when 'p_permissao' then 'auditoria.ver' else 'xis' end)
    when tipo = 'bigint[]' then '''{1}''' when tipo = 'text[]' then '''{xis}'''
    when right(tipo, 2) = '[]' then quote_literal('{' || (select enumlabel from pg_enum where enumtypid = (left(tipo, -2))::regtype order by enumsortorder limit 1) || '}')
    else quote_literal((select enumlabel from pg_enum where enumtypid = tipo::regtype order by enumsortorder limit 1)) end || '::' || tipo;
end $$;
-- Chama tudo como uma pessoa e devolve o que cada função fez. Cada chamada é desfeita.
create function t.chamar_tudo(quem text, alheia uuid, usada uuid) returns table (funcao text, codigo text, recado text, trouxe text, mexeu boolean) language plpgsql as $$
declare f record; args text; antes text := t.impressao(alheia); r text;
begin
  for f in select p.oid, p.proname, p.proretset, p.proargnames[1:p.pronargs] nomes, array(select format_type(x, null) from unnest(p.proargtypes::oid[]) with ordinality o(x, n) order by n) tipos
      from pg_proc p where pronamespace = 'public'::regnamespace and prokind = 'f' and has_function_privilege('authenticated', p.oid, 'execute') and p.pronargs > 0
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') order by 2 loop
    select string_agg(t.argumento(f.proname, f.nomes[i], f.tipos[i], alheia, usada), ', ' order by i) into args from generate_subscripts(f.nomes, 1) i;
    funcao := f.proname; codigo := 'ok'; recado := null; trouxe := null; mexeu := false;
    begin
      perform t.entrar(t.id(quem));
      execute format('select string_agg(x::text, %L) from public.%I(%s) x', '|', f.proname, args) into r;
      perform t.sair();
      set constraints all immediate;
      mexeu := t.impressao(alheia) <> antes;
      trouxe := r;
      raise exception using errcode = 'ZZ001';
    exception when sqlstate 'ZZ001' then null; when others then codigo := sqlstate; recado := sqlerrm; trouxe := null; mexeu := false; end;
    set constraints all deferred;
    perform t.sair();
    return next;
  end loop;
end $$;

-- Códigos de tudo o que é da academia B, para reconhecer um vazamento em qualquer resposta.
create function t.vazou(texto text, alheia uuid) returns boolean language plpgsql security definer as $$
declare tab text; achou boolean;
begin
  if texto is null then return false; end if;
  if position(alheia::text in texto) > 0 then return true; end if;
  for tab in select c.table_name from information_schema.columns c join information_schema.columns i using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'academia_id' and i.column_name = 'id' and i.udt_name = 'uuid' loop
    execute format('select exists (select 1 from public.%I where academia_id = $1 and position(id::text in $2) > 0)', tab) into achou using alheia, texto;
    if achou then return true; end if;
  end loop;
  return false;
end $$;
create temp table ataque as
  select 'de fora' caso, * from t.chamar_tudo('donoA', t.id('B'), t.id('B')) union all select 'sem academia', * from t.chamar_tudo('novo', t.id('B'), t.id('B'))
  union all select 'códigos trocados', * from t.chamar_tudo('donoA', t.id('B'), t.id('A'));
select cmp_ok((select count(*)::int from ataque), '>', 500, 'o ataque chamou todas as funções');
select is_empty('select caso, funcao from ataque where mexeu', 'invasão: nada da outra academia mudou');
select is_empty($$ select caso, funcao from ataque where t.vazou(trouxe, t.id('B')) $$, 'invasão: nenhuma resposta traz algo da outra academia');
-- O que não é recusado por permissão: só o que trata da própria conta ou depende de um código secreto.
select is_empty($$ select caso, funcao, codigo, recado from ataque where caso <> 'códigos trocados' and codigo <> '42501' and funcao not in ('abrir_checkin', 'aceitar_convite', 'aceitar_termos', 'criar_academia', 'enviar_matricula', 'esquecer_aparelho',
  'excluir_minha_conta', 'link_aberto', 'loja_aberta', 'manter_so_este_aparelho', 'meus_checkins', 'meus_pedidos', 'minha_familia', 'minhas_aulas', 'pedir_experimental', 'registrar_acesso', 'registrar_aparelho', 'retirar_pedido', 'salvar_preferencia', 'treinos_da_familia', 'ver_certificado', 'ver_convite', 'ver_experimental', 'ver_matricula') $$,
  'invasão: o resto é recusado por falta de permissão');

-- Por dentro: aluno e professor sem nenhum vínculo com os alunos da B. Função nova precisa ser recusada ou entrar na lista de propósito.
insert into t.p (n) values ('curioso'), ('profB');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, lower(n) || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.p where n in ('curioso', 'profB');
insert into consentimentos (conta_id, termo_id) select p.id, te.id from t.p, termos te where te.vigente and p.n in ('curioso', 'profB');
with v as (insert into vinculos (academia_id, conta_id) select t.id('B'), id from t.p where n in ('curioso', 'profB') returning id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select t.id('B'), v.id, (case p.n when 'curioso' then 'aluno' else 'professor' end)::papel from v join t.p p on p.id = v.conta_id;
with p as (insert into pessoas (academia_id, nome, nascimento, conta_id) values (t.id('B'), 'Curioso', '1990-01-01', t.id('curioso')) returning id)
  insert into alunos (id, academia_id, unidade_id, matricula, inicio) select p.id, t.id('B'), u.id, 99, '2025-01-01' from p, (select id from unidades where academia_id = t.id('B') limit 1) u;
create temp table dentro as select 'aluno' caso, * from t.chamar_tudo('curioso', t.id('B'), t.id('B')) union all select 'professor', * from t.chamar_tudo('profB', t.id('B'), t.id('B'));
select is_empty($$ select funcao, codigo, recado from dentro where caso = 'aluno' and codigo <> '42501' and funcao not in ('abrir_checkin', 'aceitar_convite', 'aceitar_termos', 'autorizar_cartao', 'criar_academia', 'enviar_matricula', 'esquecer_aparelho',
  'excluir_minha_conta', 'informar_meu_cpf', 'link_aberto', 'listar_turmas', 'loja_aberta', 'manter_so_este_aparelho', 'marcar_avisos', 'meus_checkins', 'meus_pedidos', 'minha_familia', 'minhas_aulas', 'minhas_cobrancas', 'pedir_experimental', 'pendencias',
  'registrar_acesso', 'registrar_aparelho', 'retirar_pedido', 'salvar_preferencia', 'treinos_da_familia', 'ver_agenda', 'ver_aula', 'ver_avisos', 'ver_certificado', 'ver_convite', 'ver_evento', 'ver_eventos', 'ver_experimental', 'ver_loja', 'ver_matricula', 'ver_meu_cartao', 'ver_trilhas', 'ver_turma', 'ver_videos') $$,
  'por dentro: o aluno só alcança o que é dele ou de todos');
select is_empty($$ select funcao, codigo, recado from dentro where caso = 'professor' and codigo <> '42501' and funcao not in ('abrir_checkin', 'aceitar_convite', 'aceitar_termos', 'criar_academia', 'enviar_matricula', 'esquecer_aparelho', 'excluir_minha_conta',
  'informar_faixas', 'link_aberto', 'listar_alunos', 'listar_turmas', 'loja_aberta', 'manter_so_este_aparelho', 'marcar_avisos', 'meus_checkins', 'meus_pedidos', 'minha_familia', 'minhas_aulas', 'minhas_cobrancas', 'pedir_experimental', 'pendencias', 'presencas_do_dia',
  'registrar_acesso', 'registrar_aparelho', 'registrar_graduacoes', 'retirar_pedido', 'salvar_preferencia', 'treinos_da_familia', 'ver_agenda', 'ver_aula', 'ver_avisos', 'ver_certificado', 'ver_convite', 'ver_evento', 'ver_eventos', 'ver_experimental', 'ver_graduacao', 'ver_loja',
  'ver_matricula', 'ver_meu_cartao', 'ver_trilhas', 'ver_turma', 'ver_videos') $$, 'por dentro: o professor não alcança o financeiro nem alunos de outras turmas');
select is_empty($$ select caso, funcao from dentro where trouxe ~ 'Bia Rocha|Rui Rocha|Beto B|52998224725|529\.982' $$, 'por dentro: nome e CPF de outras famílias não aparecem');

-- ------------------------------------------------------------ LGPD
select t.entrar(t.id('gestorA'));
select is(exportar_meus_dados() -> 'conta' ->> 'email', 'gestora@teste.local', 'exporta os próprios dados');
select lives_ok('select excluir_minha_conta()', 'gestor exclui a conta');
select t.entrar(t.id('donoA'));
select ok(exists (select 1 from ver_auditoria(t.id('A')) where quem = 'Conta excluída'), 'o histórico fica, sem o nome');
select lives_ok(format('select excluir_minha_conta(array[%L]::uuid[])', t.id('A')), 'dono único exclui confirmando o encerramento');
set constraints all immediate;
select t.sair();
select is((select situacao::text from academias where id = t.id('A')), 'encerrada', 'a academia foi encerrada');
select is((select count(*)::int from auth.users where id in (t.id('donoA'), t.id('gestorA'))), 0, 'os logins foram apagados');

select * from finish();
rollback;
