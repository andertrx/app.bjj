-- Esporte da academia: graduação pronta, regras de idade e tempo, troca e isolamento.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
create schema t; grant usage on schema t to authenticated;
create table t.v (n text primary key, id uuid); grant select, insert on t.v to authenticated;
create function t.id(x text) returns uuid language sql stable as $$ select id from t.v where n = x $$;
create function t.entrar(q text) returns void language plpgsql as $$ begin perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', json_build_object('sub', t.id(q), 'role', 'authenticated')::text, true); end $$;
create function t.sair() returns void language plpgsql as $$ begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
create function t.erro(q text) returns text language plpgsql as $$ begin execute q; return 'passou'; exception when others then return sqlerrm; end $$;
create function t.niveis(ac text, tr text) returns text language sql security definer as $$ select string_agg(x.nome, '; ' order by x.ordem) from public.niveis x join public.trilhas y on y.id = x.trilha_id where y.academia_id = t.id(ac) and y.nome = tr $$;
create function t.nivel(ac text, tr text, n text) returns uuid language sql security definer as $$ select x.id from public.niveis x join public.trilhas y on y.id = x.trilha_id where y.academia_id = t.id(ac) and y.nome = tr and x.nome = n $$;
create function t.exige(ac text, tr text) returns text language sql security definer as $$ select string_agg(coalesce(e.meses::text, '-') || '/' || coalesce(e.idade::text, '-'), ' ' order by x.ordem) from public.niveis x join public.trilhas y on y.id = x.trilha_id left join public.exigencias e on e.nivel_id = x.id and e.grau = 0 where y.academia_id = t.id(ac) and y.nome = tr $$;
create function t.px(al text) returns jsonb language sql security definer as $$ select privado.situacao_graduacao(t.id(al)) -> 'proximo' $$;
create function t.tudo(ac text) returns bigint language sql security definer as $$ select count(*) from public.niveis where academia_id = t.id(ac) $$;
grant execute on all functions in schema t to authenticated;
insert into t.v select n, gen_random_uuid() from unnest(array['dono', 'outro', 'gestor']) n;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente and te.tipo in ('uso', 'privacidade');

-- ------------------------------------------------------------ criar
select t.entrar('dono');
insert into t.v values ('bjj', criar_academia('Jiu', 'Recife', '#22b196', 'Centro'));
insert into t.v values ('judo', criar_academia('Judô', 'Recife', '#22b196', 'Centro', p_esporte => 'judo'));
insert into t.v values ('khan', criar_academia('Khan', 'Recife', '#22b196', 'Centro', p_esporte => 'muay_thai', p_sistema => 'cbmtt'));
insert into t.v values ('cbmt', criar_academia('Cordas', 'Recife', '#22b196', 'Centro', p_esporte => 'muay_thai', p_sistema => 'cbmt'));
select is(t.erro($$ select criar_academia('X1', 'Recife', '#22b196', 'Centro', p_esporte => 'muay_thai') $$), 'Escolha a escala de cordas da sua academia.', 'muay thai precisa da escala');
select is(t.erro($$ select criar_academia('X1', 'Recife', '#22b196', 'Centro', p_esporte => 'judo', p_sistema => 'cbmt') $$), 'Escolha a escala de cordas da sua academia.', 'e só ele tem escala');
select is((select string_agg((x ->> 'nome') || ':' || (x ->> 'esporte') || ':' || coalesce(x ->> 'sistema', ''), ' ' order by x ->> 'nome') from jsonb_array_elements(meu_acesso() -> 'academias') x), 'Cordas:muay_thai:cbmt Jiu:jiu_jitsu: Judô:judo: Khan:muay_thai:cbmtt', 'o mesmo dono tem uma academia de cada');
select t.sair();
select is((select string_agg(distinct nome, ',' order by nome) from modalidades where academia_id in (select id from t.v)), 'Jiu-jitsu,Judô,Muay thai', 'o certificado leva o nome do esporte');

-- ------------------------------------------------------------ modelos
select is((select string_agg(nome, ',' order by ordem) from trilhas where academia_id = t.id('bjj')), 'Infantil,Adulto', 'o jiu-jitsu continua como era');
select is(t.niveis('judo', 'Desde criança'), 'branca; branca ponta cinza; cinza; cinza ponta azul; azul; azul ponta amarela; amarela; amarela ponta laranja; laranja; verde; roxa; marrom; preta, 1º dan; preta, 2º dan; preta, 3º dan; preta, 4º dan; preta, 5º dan; vermelha e branca, 6º dan; vermelha e branca, 7º dan; vermelha e branca, 8º dan; vermelha, 9º dan; vermelha, 10º dan', 'faixas do judô');
select is(t.exige('judo', 'Desde criança'), '-/- 3/4 3/5 6/6 6/7 6/8 6/9 12/10 12/11 12/12 12/13 12/14 24/16 48/20 60/25 60/30 72/36 72/44 84/52 84/59 96/66 96/74', 'tempos e idades da CBJ');
select is(t.exige('judo', 'Começou com 16 ou mais'), '-/- -/- -/- -/- 12/11 12/12 12/13 12/14 24/16 48/20 60/25 60/30 72/36 72/44 84/52 84/59 96/66 96/74', 'adulto: básicas sem exigência');
select is(t.niveis('khan', 'Khan'), 'branca, 1º khan; amarela, 2º khan; amarela e branca, 3º khan; verde, 4º khan; verde e branca, 5º khan; azul, 6º khan; azul e branca, 7º khan; marrom, 8º khan; marrom e branca, 9º khan; vermelha, 10º khan; vermelha e branca, 11º khan; preta, 12º khan; preta e branca, 13º khan; prata, 14º khan; ouro, 15º khan; ouro e prata, 16º khan', 'os 16 khans');
select is(t.exige('khan', 'Khan'), '-/- 3/- 3/- 3/- 3/- 6/- 6/- 6/- 6/- 6/- 6/18 12/20 24/22 -/- -/- -/-', 'o tempo de cada khan vale para o seguinte');
select is(t.niveis('cbmt', 'Cordas'), 'branca; branca ponta vermelha; vermelha; vermelha ponta azul-clara; azul-clara; azul-clara ponta azul-escura; azul-escura; azul-escura ponta preta; preta; preta ponta branca; preta ponta branca e vermelha', 'as 11 cordas');
select is((select count(*) from exigencias where academia_id = t.id('cbmt')), 0::bigint, 'sem prazo publicado, sem exigência');
select is((select count(*) from nivel_equivalencias where academia_id in (t.id('judo'), t.id('khan'), t.id('cbmt'))), 0::bigint, 'a passagem de trilha do jiu-jitsu não vaza');
select is((select count(*) from niveis x join academias a on a.id = x.academia_id where a.id in (select id from t.v) and x.esporte <> a.esporte), 0::bigint, 'cada nível sabe o esporte');

-- ------------------------------------------------------------ graduar
with n as (insert into pessoas (academia_id, nome, nascimento) select t.id(ac), x, d from (values ('judo', 'bia', make_date(extract(year from privado.hoje(t.id('judo')))::int - 7, 12, 31)), ('judo', 'rui', '1990-01-01'), ('khan', 'leo', '1990-01-01')) v(ac, x, d) returning id, nome)
  insert into t.v select nome, id from n;
insert into alunos (id, academia_id, unidade_id, matricula, inicio) select p.id, p.academia_id, (select u.id from unidades u where u.academia_id = p.academia_id), row_number() over (), '2024-01-01' from pessoas p where p.id in (t.id('bia'), t.id('rui'), t.id('leo'));
select is((select nome from trilhas where id = (privado.situacao_graduacao(t.id('bia')) ->> 'trilha')::uuid), 'Desde criança', 'criança começa na trilha completa');
select is((select nome from trilhas where id = (privado.situacao_graduacao(t.id('rui')) ->> 'trilha')::uuid), 'Começou com 16 ou mais', 'adulto, na dele');
select t.entrar('dono');
select definir_permissao_papel(t.id('judo'), 'dono', 'graduacao.registrar', true), definir_permissao_papel(t.id('khan'), 'dono', 'graduacao.registrar', true);
select informar_faixas(t.id('judo'), jsonb_build_array(jsonb_build_object('aluno', t.id('bia'), 'nivel', t.nivel('judo', 'Desde criança', 'cinza ponta azul'), 'grau', 0, 'data', '2026-01-01'), jsonb_build_object('aluno', t.id('rui'), 'nivel', t.nivel('judo', 'Começou com 16 ou mais', 'branca'), 'grau', 0, 'data', '2026-12-01')));
select is((t.px('bia') #>> '{faixa,nome}') || ' ' || (t.px('bia') ->> 'apto'), 'azul true', 'com 7 anos no ano e 6 meses, pode ir para a azul');
select is((t.px('rui') #>> '{faixa,nome}') || ' ' || (t.px('rui') ->> 'livre'), 'cinza true', 'adulto: o professor decide');
select informar_faixas(t.id('khan'), jsonb_build_array(jsonb_build_object('aluno', t.id('leo'), 'nivel', t.nivel('khan', 'Khan', 'verde, 4º khan'), 'grau', 0, 'data', privado_hoje)) ) from (select (now() at time zone 'America/Sao_Paulo')::date as privado_hoje) h;
select is((t.px('leo') ->> 'apto') || ' ' || (t.px('leo') #>> '{faixa,esporte}'), 'false muay_thai', 'sem os 3 meses, ainda não');
select is(t.erro(format('select registrar_graduacoes(%L, %L, (now() at time zone ''America/Sao_Paulo'')::date)', t.id('khan'), jsonb_build_array(jsonb_build_object('aluno', t.id('leo'), 'nivel', t.nivel('judo', 'Desde criança', 'azul'), 'grau', 0)))), 'leo: esta graduação não existe.', 'não recebe faixa de outra academia');

-- ------------------------------------------------------------ trocar
select is(t.erro(format('select mudar_esporte(%L, ''judo'')', t.id('khan'))), 'Já há alunos graduados nesta academia. Para outro esporte, crie outra academia.', 'com graduação, não troca');
select is(t.erro(format('select mudar_esporte(%L, ''muay_thai'')', t.id('bjj'))), 'Escolha a escala de cordas da sua academia.', 'a troca também confere a escala');
select mudar_esporte(t.id('bjj'), 'muay_thai', 'cbmt');
select is(t.tudo('bjj'), 11::bigint, 'a troca deixa só a graduação nova');
select is((select string_agg(x ->> 'nome', ',') from jsonb_array_elements(ver_trilhas(t.id('bjj'))) x), 'Cordas', 'sem sobra da antiga');
select is((select count(*) from ver_auditoria(t.id('bjj')) where tabela = 'esporte'), 1::bigint, 'fica no histórico');
select t.sair(); select is((select nome from modalidades where academia_id = t.id('bjj')), 'Muay thai', 'e o nome acompanha');
select t.entrar('outro');
select is(t.erro(format('select mudar_esporte(%L, ''judo'')', t.id('bjj'))), 'Você não tem permissão para fazer isso.', 'de fora, ninguém troca');
select is(t.erro(format('update academias set esporte = ''judo'' where id = %L', t.id('bjj'))), 'permission denied for table academias', 'nem direto na tabela');
select * from finish();
rollback;
