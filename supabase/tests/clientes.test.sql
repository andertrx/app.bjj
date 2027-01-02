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

-- ------------------------------------------------------------ preço por quantidade de alunos
create function t.preco(campo text, quem text default 'A') returns text language sql as $$ select a ->> campo from jsonb_array_elements(central_precos() -> 'academias') a where a ->> 'id' = t.id(quem)::text $$;
create function t.meses(antes2 int, antes1 int) returns void language plpgsql as $$
declare m date := date_trunc('month', privado.hoje_central())::date;
begin
  delete from academia_meses where academia_id = t.id('A');
  insert into academia_meses select t.id('A'), (m - interval '2 months')::date, antes2 where antes2 is not null;
  insert into academia_meses select t.id('A'), (m - interval '1 month')::date, antes1 where antes1 is not null;
  update assinaturas set fechado_em = (m - interval '1 month')::date where academia_id = t.id('A');
  perform privado.avaliar_assinaturas();
end $$;
create function t.base() returns int language sql security definer as $$ select base from assinaturas where academia_id = t.id('A') $$;
grant execute on function t.preco(text, text) to authenticated;

select is((select array_agg(privado.preco_de(n) order by n) from unnest(array[0, 49, 50, 99, 100, 199, 200, 399, 400, 5000]) n), array[7900, 7900, 11900, 11900, 17900, 17900, 27900, 27900, 39700, 39700], 'cada quantidade cai na faixa certa');
select is((select teste_ate from assinaturas where academia_id = t.id('A')), privado.hoje_central() + 30, 'academia nova começa com 30 dias grátis');
select t.entrar('dona');
select throws_ok('select central_precos()', '42501', null, 'dono não vê os preços das outras');
select throws_ok($$ select central_salvar_precos('[{"de": 0, "valor": 0}]', 30) $$, '42501', null, 'dono não muda a tabela');
select throws_ok(format('select central_salvar_assinatura(%L, current_date, 0)', t.id('A')), '42501', null, 'dono não se isenta');
select throws_ok(format('select central_conferir_cobranca(%L, 7900)', t.id('A')), '42501', null, 'nem marca a cobrança');
select throws_ok('select * from assinaturas', '42501', null, 'ninguém lê a tabela direto');
select is(ver_assinatura(t.id('A')) ->> 'valor', '7900', 'a dona vê o preço da academia dela');
select ok((ver_assinatura(t.id('A')) ->> 'em_teste')::boolean, 'e que está no período grátis');
select t.entrar('prof');
select throws_ok(format('select ver_assinatura(%L)', t.id('A')), '42501', null, 'professor não vê quanto a academia paga');
select t.entrar('fora');
select throws_ok(format('select ver_assinatura(%L)', t.id('A')), '42501', null, 'nem quem é de fora');

select t.entrar('admin');
select is(central_precos() ->> 'por_mes', '0', 'em teste, nada a receber');
select is(central_precos() ->> 'depois_do_teste', '7900', 'mas mostra quanto virá; demonstração fica de fora');
select throws_ok(format('select central_conferir_cobranca(%L, 7900)', t.id('A')), 'P0001', 'Esta academia ainda não é cobrada.', 'no teste não há o que cobrar');
select lives_ok(format('select central_salvar_assinatura(%L, privado_hoje.d - 1) from (select (now() at time zone %L)::date as d) privado_hoje', t.id('A'), 'America/Sao_Paulo'), 'a administração encerra o teste');
select is(central_precos() ->> 'por_mes', '7900', 'acabou o teste: entra na receita do mês');
select is(t.preco('conferido'), null, 'e falta criar a cobrança');
select throws_ok(format('select central_conferir_cobranca(%L, 100)', t.id('A')), 'P0001', 'O preço mudou. Confira o valor novo.', 'não anota um valor que não é o atual');
select lives_ok(format('select central_conferir_cobranca(%L, 7900)', t.id('A')), 'anota que já cobra o valor certo');
select is(t.preco('conferido'), '7900', 'e a pendência some');
select t.sair();

select t.meses(40, 60); select is(t.base(), 40, 'um mês acima não muda a faixa');
select t.meses(60, 70); select is(t.base(), 60, 'dois meses seguidos acima, muda');
select t.entrar('admin'); select is(t.preco('valor') || ' ' || t.preco('conferido'), '11900 7900', 'preço novo, e a cobrança antiga aparece para ajustar'); select t.sair();
select t.meses(70, 130); select is(t.base(), 70, 'um pico não pula duas faixas');
select t.meses(130, 30); select is(t.base(), 30, 'diminuiu: a faixa cai no primeiro mês');
select t.meses(null, 90); select is(t.base(), 30, 'sem o mês anterior, não sobe');
select t.meses(90, null); select is(t.base(), 30, 'sem mês fechado, fica como está');
update assinaturas set base = 10 where academia_id = t.id('A'); select privado.avaliar_assinaturas(); select is(t.base(), 10, 'rodar de novo no mesmo mês não muda nada');
select is((select alunos from academia_meses where academia_id = t.id('A') and mes = date_trunc('month', privado.hoje_central())::date), 1, 'o mês corrente guarda os ativos de hoje');
select is((select count(*)::int from academia_meses where academia_id = t.id('D')), 0, 'demonstração não é contada');

select t.entrar('admin');
select central_salvar_assinatura(t.id('A'), t.preco('teste_ate')::date, 0, null, 'Academia do administrador');
select is(central_precos() ->> 'por_mes' || ' ' || (central_precos() ->> 'pagando'), '0 0', 'isenta não entra na receita');
select central_salvar_assinatura(t.id('A'), t.preco('teste_ate')::date, 5000, (now() at time zone 'America/Sao_Paulo')::date, 'Primeiras academias');
select is(t.preco('valor'), '5000', 'valor combinado vale até o último dia');
select t.sair(); update assinaturas set combinado_ate = privado.hoje_central() - 1 where academia_id = t.id('A'); select t.entrar('admin');
select is(t.preco('valor'), '7900', 'passou do prazo: volta ao preço da tabela');
select throws_ok(format('select central_salvar_assinatura(%L, %L, 5000, %L)', t.id('A'), t.preco('teste_ate'), '2020-01-01'), 'P0001', 'O prazo do valor combinado já passou.', 'prazo no passado não entra');
select throws_ok($$ select central_salvar_precos('[{"de": 10, "valor": 5000}]', 30) $$, 'P0001', 'A primeira faixa começa em zero aluno.', 'a tabela precisa cobrir todo mundo');
select throws_ok($$ select central_salvar_precos('[{"de": 0, "valor": 5000}, {"de": 50, "valor": 4000}]', 30) $$, 'P0001', 'Uma faixa com mais alunos não pode custar menos que a anterior.', 'preço não cai com mais alunos');
select throws_ok($$ select central_salvar_precos('[{"de": 0, "valor": 5000}, {"de": 0, "valor": 6000}]', 30) $$, 'P0001', 'Duas faixas começam no mesmo número de alunos.', 'faixa repetida não entra');
select throws_ok($$ select central_salvar_precos('{}', 30) $$, 'P0001', 'Informe as faixas.', 'nem um formato errado');
select lives_ok($$ select central_salvar_precos('[{"de": 30, "valor": 9000}, {"de": 0, "valor": 6000}]', 15) $$, 'a administração muda a tabela');
select is(t.preco('valor') || ' ' || (central_precos() ->> 'dias_teste'), '6000 15', 'e o novo preço vale para quem não tem valor combinado');
select t.entrar('dona');
select ok(exists (select 1 from auditoria where academia_id = t.id('A') and tabela = 'assinaturas'), 'mudança de valor fica no histórico da academia');
select t.sair();
select * from finish();
rollback;
