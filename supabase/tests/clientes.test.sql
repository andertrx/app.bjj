-- Central com dados dos clientes, financeiro do professor em partes e dono que também dá aulas.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
create schema t; grant usage on schema t to authenticated, anon;
create table t.v (n text primary key, id uuid default gen_random_uuid()); grant select, insert on t.v to authenticated;
create function t.id(x text) returns uuid language sql security definer as $$ select id from t.v where n = x $$;
create function t.entrar(x text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', t.id(x), 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create function t.sair() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
grant execute on all functions in schema t to authenticated;

insert into t.v (n) values ('admin'), ('dona'), ('prof'), ('prof2'), ('aluno'), ('fora');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
  select id, n || '-cli@teste.local', now(), jsonb_build_object('nome', 'Pessoa ' || n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente;
insert into administradores_plataforma values (t.id('admin'));
-- Os totais são do sistema inteiro: o que já existia no banco fica de fora das contas daqui.
update academias set situacao = 'suspensa' where situacao = 'ativa';

-- ------------------------------------------------------------ cadastro
select t.entrar('dona');
select throws_ok($$ select criar_academia('Sem DDD', 'Recife', '#22b196', 'Centro', '9999') $$, 'P0001', 'Informe o telefone com DDD.', 'telefone precisa do DDD');
insert into t.v select 'A', criar_academia('Tatame A', 'Recife', '#22b196', 'Centro', '(81) 99999-0000', true);
insert into t.v select 'D', criar_academia('Tatame D', 'Recife', '#22b196', 'Centro', '81999990001');
select is((select telefone from academias where id = t.id('A')), '81999990000', 'guarda só os números do telefone');
select is((select a -> 'papeis' from jsonb_array_elements(meu_acesso() -> 'academias') a where a ->> 'id' = t.id('A')::text), '["dono", "professor"]'::jsonb, 'quem dá aulas entra como dono e professor');
select is((select a -> 'papeis' from jsonb_array_elements(meu_acesso() -> 'academias') a where a ->> 'id' = t.id('D')::text), '["dono"]'::jsonb, 'quem não dá aulas entra só como dono');
select ok((select a -> 'permissoes' ? 'graduacao.registrar' from jsonb_array_elements(meu_acesso() -> 'academias') a where a ->> 'id' = t.id('A')::text), 'dono que dá aulas pode graduar');
select ok(not (select a -> 'permissoes' ? 'graduacao.registrar' from jsonb_array_elements(meu_acesso() -> 'academias') a where a ->> 'id' = t.id('D')::text), 'dono que não dá aulas não gradua');
select lives_ok(format($$ update academias set telefone = '8133330000' where id = %L $$, t.id('A')), 'a dona troca o telefone');
select t.sair();

-- ------------------------------------------------------------ equipe, aluno e cobrança
with v as (insert into vinculos (academia_id, conta_id) select t.id('A'), id from t.v where n in ('prof', 'prof2', 'aluno') returning id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select t.id('A'), v.id, (case when x.n = 'aluno' then 'aluno' else 'professor' end)::papel from v join t.v x on x.id = v.conta_id;
insert into t.v select 'v-' || x.n, v.id from vinculos v join t.v x on x.id = v.conta_id where v.academia_id = t.id('A');
insert into t.v (n) values ('ficha');
insert into pessoas (id, academia_id, nome, nascimento, conta_id) values (t.id('ficha'), t.id('A'), 'Ana Segredo', '1990-01-01', t.id('aluno'));
insert into alunos (id, academia_id, unidade_id, matricula, inicio) select t.id('ficha'), t.id('A'), id, 1, '2025-01-01' from unidades where academia_id = t.id('A');
select t.entrar('dona');
insert into t.v select 'cob', criar_cobranca(t.id('ficha'), t.id('ficha'), (now() at time zone 'America/Sao_Paulo')::date + 5, 'Mensalidade', 20000);

-- ------------------------------------------------------------ professor e financeiro
select t.sair();
create function t.tentar(cmd text) returns text language plpgsql as $$ begin execute cmd; return 'passou'; exception when insufficient_privilege then return 'recusado'; end $$;
create function t.financeiro() returns text language sql as $$
  select concat_ws(',', t.tentar(format('select ver_cobranca(%L)', t.id('cob'))), t.tentar(format('select resumo_financeiro(%L, date_trunc(''month'', (now() at time zone ''America/Sao_Paulo'')::date)::date)', t.id('A'))), t.tentar(format('select ver_despesas(%L, date_trunc(''month'', (now() at time zone ''America/Sao_Paulo'')::date)::date)', t.id('A'))));
$$;
grant execute on all functions in schema t to authenticated;
select t.entrar('prof');
select is(t.financeiro(), 'recusado,recusado,recusado', 'professor começa sem nada do financeiro');
select t.entrar('dona');
select lives_ok(format($$ select definir_permissao_pessoa(%L, 'cobrancas.ver', true), definir_permissao_pessoa(%L, 'cobrancas.receber', true) $$, t.id('v-prof'), t.id('v-prof')), 'a dona libera mensalidades para um professor');
select t.entrar('prof');
select is(t.financeiro(), 'passou,recusado,recusado', 'esse professor vê cobranças, sem faturamento nem despesas');
select is(t.tentar(format($$ select receber_cobranca(%L, 'pix', (now() at time zone 'America/Sao_Paulo')::date) $$, t.id('cob'))), 'passou', 'e dá baixa em uma mensalidade');
select t.entrar('prof2');
select is(t.financeiro(), 'recusado,recusado,recusado', 'o outro professor continua sem acesso');
select throws_ok(format($$ select definir_permissao_papel(%L, 'professor', 'financeiro.ver', true) $$, t.id('A')), '42501', null, 'professor não libera para si mesmo');
select t.entrar('dona');
select definir_permissao_papel(t.id('A'), 'professor', 'financeiro.ver', true);
select t.entrar('prof2');
select is(t.financeiro(), 'recusado,passou,passou', 'liberado para todos, o resumo abre sem abrir as cobranças');
select t.entrar('dona');
select definir_permissao_papel(t.id('A'), 'professor', 'financeiro.ver', false);
select t.entrar('prof2');
select is(t.financeiro(), 'recusado,recusado,recusado', 'a dona retira na hora');

-- ------------------------------------------------------------ acessos
select throws_ok('select * from acessos', '42501', null, 'ninguém lê a tabela de acessos pelo app');
select t.entrar('fora');
select throws_ok(format('select registrar_acesso(%L)', t.id('A')), '42501', null, 'quem é de fora não registra acesso');
select throws_ok('select central_resumo()', '42501', null, 'só a administração vê os totais');
select throws_ok('select * from central_academias()', '42501', null, 'só a administração vê os clientes');
select t.entrar('dona'); select registrar_acesso(t.id('A')); select registrar_acesso(t.id('D')); select registrar_acesso(t.id('A'));
select t.entrar('aluno'); select registrar_acesso(t.id('A'));
select is(jsonb_array_length(exportar_meus_dados() -> 'ultimos_acessos'), 1, 'a pessoa baixa os próprios acessos');
select ok(exportar_meus_dados() ? 'eventos' and exportar_meus_dados() ? 'conta', 'e tudo o que já baixava');
select t.entrar('prof'); select registrar_acesso(t.id('A'));
select t.sair();
update acessos set ultimo_em = now() - interval '40 days' where conta_id = t.id('prof');

-- ------------------------------------------------------------ central
select t.entrar('admin');
select results_eq(format('select telefone, donos, pessoas, ativas, equipe, alunos from central_academias() where id = %L', t.id('A')),
  $$ values ('8133330000', '[{"nome": "Pessoa dona", "email": "dona-cli@teste.local"}]'::jsonb, 4::bigint, 2::bigint, 3::bigint, 1::bigint) $$, 'a central mostra contato, dono e uso');
select is(central_resumo() - 'hoje', '{"academias": 2, "novas": 2, "pessoas": 4, "ativas": 2, "alunos": 1}'::jsonb, 'quem está em duas academias conta uma vez');
select ok((select string_agg(x::text, '') from central_academias() x) !~ 'Segredo|aluno-cli', 'nada do aluno sai na central');
select throws_ok('select * from alunos', '42501', null, 'a administração não alcança a tabela de alunos');
select throws_ok(format('select * from listar_alunos(%L)', t.id('A')), '42501', null, 'nem a lista de alunos da academia');
select is((select count(*)::int from contas where id <> t.id('admin')), 0, 'nem as contas das pessoas');
select t.sair();
update academias set demonstracao = true where id = t.id('D');
update vinculos set ativo = false where id = t.id('v-aluno');
select t.entrar('admin');
select is(central_resumo() - 'hoje', '{"academias": 1, "novas": 1, "pessoas": 3, "ativas": 1, "alunos": 1}'::jsonb, 'demonstração e acesso retirado ficam fora dos totais');
select is(central_evolucao() -> 5 ->> 'clientes', '1', 'gráfico da central: uma cliente hoje, sem a demonstração');
select is(central_evolucao() -> 5 ->> 'novas', '1', 'que é nova neste mês');
select is(central_evolucao() -> 5 ->> 'alunos', '1', 'com um aluno cadastrado');
select is(central_evolucao() -> 4 ->> 'clientes', '0', 'e nenhuma no mês anterior');

-- ------------------------------------------------------------ gráficos da academia
select throws_ok(format('select ver_evolucao(%L)', t.id('A')), '42501', null, 'a administração não vê os gráficos de uma academia');
select t.entrar('fora');
select throws_ok(format('select ver_evolucao(%L)', t.id('A')), '42501', null, 'nem quem é de fora');
select throws_ok('select central_evolucao()', '42501', null, 'só a administração vê os gráficos da central');
select t.entrar('dona');
select definir_permissao_papel(t.id('A'), 'professor', 'financeiro.ver', true);
select is(jsonb_array_length(ver_evolucao(t.id('A')) -> 'presencas'), 8, 'presenças de oito semanas');
select is(jsonb_array_length(ver_evolucao(t.id('A')) -> 'alunos'), 6, 'alunos de seis meses');
select is(ver_evolucao(t.id('A')) -> 'dinheiro' -> 5 ->> 'entrou', '20000', 'o que entrou no mês bate com a baixa');
select is(ver_evolucao(t.id('D')) -> 'dinheiro' -> 5 ->> 'entrou', '0', 'e não se mistura com a outra academia');
select ok(ver_evolucao(t.id('A'))::text !~ 'Ana|Segredo', 'nenhum nome sai nos gráficos');
select t.entrar('prof2');
select is(ver_evolucao(t.id('A')) -> 'dinheiro' -> 5 ->> 'entrou', '20000', 'professor com o financeiro liberado vê o dinheiro');
select t.entrar('dona');
select definir_permissao_papel(t.id('A'), 'professor', 'financeiro.ver', false);
select t.entrar('prof2');
select is(t.tentar(format('select ver_evolucao(%L)', t.id('A'))), 'recusado', 'sem permissão nenhuma, o professor não abre os gráficos');
select t.entrar('dona');
select definir_permissao_pessoa(t.id('v-prof2'), 'alunos.ver', true);
select t.entrar('prof2');
select is(jsonb_typeof(ver_evolucao(t.id('A')) -> 'dinheiro'), 'null', 'vendo só alunos, o dinheiro não vem');
select t.sair();
select * from finish();
rollback;
