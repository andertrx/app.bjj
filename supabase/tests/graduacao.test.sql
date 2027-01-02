-- Trilhas, aptidão, registro, anulação, certificado, jornada e plano da aula. Roda numa transação e desfaz tudo.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

create schema t;
grant usage on schema t to authenticated, anon;
create table t.v (n text primary key, id uuid, txt text);
grant select, insert, update on t.v to authenticated;
grant select on t.v to anon;
create function t.id(x text) returns uuid language sql stable as $$ select id from t.v where n = x $$;
create function t.txt(x text) returns text language sql stable as $$ select txt from t.v where n = x $$;
create function t.entrar(quem text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', t.id(quem), 'role', 'authenticated')::text, true);
end $$;
create function t.sair() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function t.erro(q text) returns text language plpgsql as $$ begin execute q; return 'passou'; exception when others then return sqlerrm; end $$;
create function t.nivel(tr text, n text) returns uuid language sql security definer as $$ select x.id from public.niveis x join public.trilhas y on y.id = x.trilha_id where y.academia_id = t.id('A') and y.nome = tr and x.nome = n $$;
create function t.item(al text, tr text, n text, g int, j text default null) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('aluno', t.id(al), 'nivel', t.nivel(tr, n), 'grau', g, 'justificativa', j)) $$;
create function t.px(al text) returns jsonb language sql security definer as $$ select privado.situacao_graduacao(t.id(al)) -> 'proximo' $$;
create function t.ultima(al text) returns uuid language sql security definer as $$ select id from public.graduacoes where aluno_id = t.id(al) and anulada_em is null order by data desc, seq desc limit 1 $$;
-- Presenças confirmadas em dias seguidos, a partir de uma data.
create function t.treinar(al text, tu text, de date, n int, s text default 'confirmada') returns void language plpgsql security definer as $$
declare d date; a uuid;
begin
  for d in select de + i from generate_series(0, n - 1) i loop
    select id into a from public.aulas where turma_id = t.id(tu) and data = d;
    if a is null then insert into public.aulas (academia_id, turma_id, data, hora, duracao) values (t.id('A'), t.id(tu), d, '06:00', 60) returning id into a; end if;
    insert into public.presencas (academia_id, aula_id, aluno_id, situacao, origem, checkin_em) values (t.id('A'), a, t.id(al), s::public.situacao_presenca, 'botao', now());
  end loop;
end $$;
grant execute on all functions in schema t to authenticated, anon;

insert into t.v (n, id) select n, gen_random_uuid() from unnest(array['dono', 'gestor', 'recepcao', 'prof', 'outro', 'mae']) n;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente and te.tipo in ('uso', 'privacidade');
select t.entrar('dono');
insert into t.v (n, id) values ('A', criar_academia('Academia A', 'Recife', '#22b196', 'Centro'));
select t.sair();
with v as (insert into vinculos (academia_id, conta_id) select t.id('A'), id from t.v where n in ('gestor', 'recepcao', 'prof', 'outro') returning id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select t.id('A'), v.id, case when x.n in ('prof', 'outro') then 'professor' else x.n end::papel from v join t.v x on x.id = v.conta_id;
-- Ana é a própria professora. Caio (10 anos no ano) é filho da mãe. Teo faz 16 neste ano.
with n as (insert into pessoas (academia_id, nome, nascimento) select t.id('A'), x, d from (values ('mae', '1985-01-01'::date), ('ana', '1990-01-01'), ('caio', make_date(extract(year from (now() at time zone 'America/Sao_Paulo')::date)::int - 10, 12, 31)), ('teo', make_date(extract(year from (now() at time zone 'America/Sao_Paulo')::date)::int - 16, 12, 31)), ('davi', '1992-01-01'), ('eva', '1993-01-01')) v(x, d) returning id, nome)
  insert into t.v (n, id) select 'p_' || nome, id from n;
update pessoas set nome = 'Caio Lima Souza' where id = t.id('p_caio');
insert into alunos (id, academia_id, unidade_id, matricula, inicio) select v.id, t.id('A'), (select id from unidades where academia_id = t.id('A')), row_number() over (order by n), '2024-01-01' from t.v v where n like 'p\_%' and n <> 'p_mae';
insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco) select t.id('A'), t.id('p_caio'), t.id('p_mae'), 'Mãe';
update pessoas set conta_id = t.id('mae') where id = t.id('p_mae');
update pessoas set conta_id = t.id('prof') where id = t.id('p_ana');
insert into turmas (id, academia_id, unidade_id, modalidade_id, nome, vagas) select gen_random_uuid(), t.id('A'), (select id from unidades where academia_id = t.id('A')), (select id from modalidades where academia_id = t.id('A')), n, 20 from unnest(array['Um', 'Dois']) n;
insert into t.v (n, id) select lower(nome), id from turmas where academia_id = t.id('A');
insert into turma_professores (academia_id, turma_id, vinculo_id) select t.id('A'), t.id(tu), (select id from vinculos where conta_id = t.id(p)) from (values ('um', 'prof'), ('dois', 'outro')) v(tu, p);
insert into turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) select t.id('A'), t.id('um'), t.id(x), 'inscrito', '2024-01-01' from unnest(array['p_ana', 'p_caio', 'p_davi', 'p_teo']) x;
insert into turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) values (t.id('A'), t.id('dois'), t.id('p_eva'), 'inscrito', '2024-01-01');

-- ------------------------------------------------------------ modelos
select is((select count(*) from trilhas where academia_id = t.id('A')), 2::bigint, 'a academia nasce com adulto e infantil');
select is((select count(*) from trilhas where academia_id = t.id('A') and conferida_em is not null), 0::bigint, 'os modelos nascem como não conferidos');
select is((select count(*) from niveis x join trilhas y on y.id = x.trilha_id where y.academia_id = t.id('A') and y.nome = 'Infantil'), 13::bigint, 'treze faixas infantis');
select is((select string_agg(p.nome, ',' order by p.ordem) from nivel_equivalencias q join niveis p on p.id = q.para_nivel where q.de_nivel = t.nivel('Infantil', 'verde')), 'azul,roxa', 'a verde pode virar azul ou roxa');
select is((select count(*) from auditoria where academia_id = t.id('A') and tabela in ('trilhas', 'niveis')), 0::bigint, 'copiar o modelo não enche o histórico');

-- ------------------------------------------------------------ faixa de chegada
select t.entrar('prof');
select is(t.erro($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'azul', 0), (now() at time zone 'America/Sao_Paulo')::date) $$), 'davi: informe antes a faixa atual.', 'sem faixa informada não gradua');
select lives_ok($$ select informar_faixas(t.id('A'), jsonb_build_array(jsonb_build_object('aluno', t.id('p_davi'), 'nivel', t.nivel('Adulto', 'branca'), 'grau', 0, 'data', '2026-01-01', 'aulas_grau', 25))) $$, 'o professor informa a faixa de chegada');
select throws_ok($$ select informar_faixas(t.id('A'), jsonb_build_array(jsonb_build_object('aluno', t.id('p_davi'), 'nivel', t.nivel('Adulto', 'azul'), 'grau', 0))) $$, 'P0001', 'davi já tem faixa registrada.', 'não informa duas vezes');
select throws_ok($$ select informar_faixas(t.id('A'), jsonb_build_array(jsonb_build_object('aluno', t.id('p_eva'), 'nivel', t.nivel('Adulto', 'branca'), 'grau', 0))) $$, '42501', null, 'não informa aluno de outra turma');
select throws_ok($$ select informar_faixas(t.id('A'), jsonb_build_array(jsonb_build_object('aluno', t.id('p_ana'), 'nivel', t.nivel('Adulto', 'preta'), 'grau', 0))) $$, '42501', null, 'o professor não informa a própria faixa');
select t.entrar('dono');
select lives_ok($$ select informar_faixas(t.id('A'), jsonb_build_array(jsonb_build_object('aluno', t.id('p_ana'), 'nivel', t.nivel('Adulto', 'marrom'), 'grau', 4, 'data', '2026-01-01', 'faixa_desde', '2020-01-01', 'aulas_faixa', 400), jsonb_build_object('aluno', t.id('p_eva'), 'nivel', t.nivel('Adulto', 'azul'), 'grau', 4, 'data', (now() at time zone 'America/Sao_Paulo')::date - 10, 'faixa_desde', (now() at time zone 'America/Sao_Paulo')::date - 60, 'aulas_faixa', 500), jsonb_build_object('aluno', t.id('p_teo'), 'nivel', t.nivel('Infantil', 'verde'), 'grau', 2, 'data', '2026-01-01'))) $$, 'o dono informa vários');

-- ------------------------------------------------------------ cálculo
select is(t.px('p_davi') ->> 'grau', '1', 'o próximo passo é o primeiro grau');
select is(t.px('p_davi') #>> '{tem,aulas}', '25', 'as aulas de antes do sistema contam');
select is(t.px('p_davi') ->> 'apto', 'false', 'com 25 de 30 ainda não está apto');
select t.treinar('p_davi', 'um', '2026-02-01', 4);
select t.treinar('p_davi', 'um', '2026-03-01', 3, 'pendente');
select t.treinar('p_davi', 'um', '2026-04-01', 3, 'recusada');
select t.treinar('p_davi', 'um', '2025-12-01', 3);
select is(t.px('p_davi') #>> '{tem,aulas}', '29', 'só conta presença confirmada depois da faixa');
select is((t.px('p_davi') ->> 'progresso')::numeric, 0.967, 'progresso pelas aulas');
select t.treinar('p_davi', 'um', '2026-05-01', 1);
select is(t.px('p_davi') ->> 'apto', 'true', 'com 30 fica apto');
select is(t.px('p_eva') ->> 'apto', 'false', 'aulas sobrando não compensam o tempo mínimo');
select is((t.px('p_eva') ->> 'libera_em')::date, (((now() at time zone 'America/Sao_Paulo')::date - 60) + interval '24 months')::date, 'o tempo conta desde a faixa, não desde o grau');
select is(t.px('p_ana') ->> 'tipo' || ',' || (t.px('p_ana') ->> 'apto'), 'faixa,true', 'marrom com tudo cumprido fica apta à preta');
select is(t.px('p_teo') ->> 'tipo' || ',' || jsonb_array_length(t.px('p_teo') -> 'opcoes'), 'trilha,2', 'quem faz 16 no ano muda de trilha, com duas opções');

-- ------------------------------------------------------------ registrar
select t.entrar('dono');
select throws_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'branca', 1), (now() at time zone 'America/Sao_Paulo')::date) $$, '42501', null, 'o dono começa sem graduar');
select t.entrar('recepcao');
select throws_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'branca', 1), (now() at time zone 'America/Sao_Paulo')::date) $$, '42501', null, 'a recepção não gradua');
select throws_ok($$ select ver_graduacao(t.id('A')) $$, '42501', null, 'a recepção não vê aptos');
select t.entrar('mae');
select throws_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_caio', 'Infantil', 'branca', 1), (now() at time zone 'America/Sao_Paulo')::date) $$, '42501', null, 'a família não gradua');
select throws_ok($$ select ver_graduacao(t.id('A')) $$, '42501', null, 'a família não vê a lista de aptos');
select t.entrar('outro');
select throws_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'branca', 1), (now() at time zone 'America/Sao_Paulo')::date) $$, '42501', null, 'professor de outra turma não gradua');
select is(jsonb_array_length(ver_graduacao(t.id('A'))), 1, 'e só vê os alunos dele');
select t.entrar('prof');
select throws_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_ana', 'Adulto', 'preta', 0), (now() at time zone 'America/Sao_Paulo')::date) $$, '42501', null, 'ninguém gradua a si');
select throws_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'branca', 1), (now() at time zone 'America/Sao_Paulo')::date + 1) $$, 'P0001', 'A data da graduação não pode ser no futuro.', 'data futura não vale');
select is(t.erro($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'azul', 0), (now() at time zone 'America/Sao_Paulo')::date) $$), 'davi: fora das exigências. Escreva a justificativa.', 'pular passo exige justificativa');
select is(t.erro($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'branca', 1) || t.item('p_teo', 'Infantil', 'verde', 3), (now() at time zone 'America/Sao_Paulo')::date) $$), 'teo: fora das exigências. Escreva a justificativa.', 'um do lote fora das exigências barra o lote');
select is((select count(*) from jsonb_array_elements(ver_jornada(t.id('p_davi')) -> 'historico')), 1::bigint, 'e ninguém do lote foi graduado');
insert into t.v (n, txt) select 'cert', registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'branca', 1, 'sobrou'), (now() at time zone 'America/Sao_Paulo')::date, 'Boa!') #>> '{0,codigo}';
select is(t.px('p_davi') ->> 'grau' || ',' || (t.px('p_davi') #>> '{tem,aulas}'), '2,0', 'depois do grau a contagem recomeça');
select is(ver_jornada(t.id('p_davi')) #>> '{historico,0,justificativa}', null, 'dentro das exigências não guarda justificativa');
select t.sair();
select is((select exigencias #>> '{exige,aulas}' from graduacoes where id = t.ultima('p_davi')), '30', 'guarda o que era exigido na época');
select t.entrar('prof');
select throws_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'branca', 1), (now() at time zone 'America/Sao_Paulo')::date) $$, 'P0001', 'davi já tem esta graduação ou uma maior.', 'tocar duas vezes não repete');
select lives_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'azul', 0, 'Campeão estadual'), (now() at time zone 'America/Sao_Paulo')::date) $$, 'com justificativa o professor decide');
select is(t.px('p_davi') #>> '{faixa,nome}' || ',' || (t.px('p_davi') ->> 'grau'), 'azul,1', 'segue da faixa nova');
select lives_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_teo', 'Adulto', 'azul', 0), (now() at time zone 'America/Sao_Paulo')::date) $$, 'a passagem para o adulto não pede justificativa');
select throws_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_davi', 'Adulto', 'branca', 3, 'voltar atrás'), (now() at time zone 'America/Sao_Paulo')::date) $$, 'P0001', 'davi já tem esta graduação ou uma maior.', 'não rebaixa');
select throws_ok($$ insert into graduacoes (academia_id, aluno_id, nivel_id, grau, tipo, data) values (t.id('A'), t.id('p_davi'), t.nivel('Adulto', 'preta'), 0, 'promocao', (now() at time zone 'America/Sao_Paulo')::date) $$, '42501', null, 'ninguém grava direto na tabela');

-- ------------------------------------------------------------ anular
select throws_ok($$ select anular_graduacao(t.ultima('p_davi'), 'motivo qualquer') $$, '42501', null, 'o professor começa sem anular');
select t.entrar('dono');
select throws_ok($$ select anular_graduacao(t.ultima('p_davi'), ' ') $$, 'P0001', 'Escreva o motivo da anulação.', 'anular exige motivo');
select is((ver_jornada(t.id('p_davi')) #>> '{historico,1,grau}'), '1', 'a anterior é o grau');
select throws_ok($$ select anular_graduacao((ver_jornada(t.id('p_davi')) #>> '{historico,1,id}')::uuid, 'motivo qualquer') $$, 'P0001', 'Só a última graduação pode ser anulada.', 'só a última');
select lives_ok($$ select anular_graduacao(t.ultima('p_davi'), 'Aluno errado') $$, 'o dono anula');
select is(ver_jornada(t.id('p_davi')) #>> '{faixa,nome}' || ',' || (ver_jornada(t.id('p_davi')) ->> 'grau'), 'branca,1', 'volta ao que era');
select is(ver_jornada(t.id('p_davi')) #>> '{historico,0,anulada_motivo}', 'Aluno errado', 'a anulada continua no histórico');
select is((select count(*) from ver_auditoria(t.id('A')) where tabela = 'graduacoes' and alvo = 'davi'), 4::bigint, 'informar, graduar e anular ficam na auditoria');
select t.sair();
select throws_ok($$ delete from graduacoes where aluno_id = t.id('p_davi') $$, '42501', null, 'graduação não se apaga');
select throws_ok($$ update graduacoes set grau = 4 where aluno_id = t.id('p_davi') $$, '42501', null, 'nem se altera');

-- ------------------------------------------------------------ exigência nova não muda o passado
select t.entrar('dono');
select lives_ok($$ select salvar_nivel((select (x ->> 'id')::uuid from jsonb_array_elements(ver_trilhas(t.id('A'))) x where x ->> 'nome' = 'Adulto'), t.nivel('Adulto', 'branca'), '{"nome": "branca", "cor": "#f3f1ea", "corPonteira": "#17181a", "corGrau": "#f3f1ea", "grausMaximo": 4, "vira": [], "exigencias": [{"grau": 2, "aulas": 99}]}') $$, 'muda a exigência');
select is(t.px('p_davi') #>> '{exige,aulas}', '99', 'vale para o próximo passo');
select is(ver_jornada(t.id('p_davi')) ->> 'grau', '1', 'e a graduação continua');
select throws_ok($$ select salvar_nivel((select (x ->> 'id')::uuid from jsonb_array_elements(ver_trilhas(t.id('A'))) x where x ->> 'nome' = 'Adulto'), t.nivel('Adulto', 'branca'), '{"nome": "branca", "cor": "#f3f1ea", "corPonteira": "#17181a", "corGrau": "#f3f1ea", "grausMaximo": 0, "vira": [], "exigencias": []}') $$, 'P0001', 'Há alunos com mais graus do que isso nesta faixa.', 'não tira grau que alguém usa');
select lives_ok($$ select mudar_nivel(t.nivel('Adulto', 'branca'), 'apagar') $$, 'retirar faixa usada só a esconde');
select is(ver_jornada(t.id('p_davi')) #>> '{faixa,nome}', 'branca', 'quem tem a faixa continua com ela');
select lives_ok($$ select mudar_nivel(t.nivel('Adulto', 'branca'), 'reativar') $$, 'e dá para voltar');
select lives_ok($$ select mudar_nivel(t.nivel('Adulto', 'roxa'), 'subir') $$, 'muda a ordem');
select throws_ok($$ select mudar_trilha((select (x ->> 'id')::uuid from jsonb_array_elements(ver_trilhas(t.id('A'))) x where x ->> 'nome' = 'Adulto'), 'apagar') $$, 'P0001', 'Há alunos graduados nesta trilha. Ela não pode ser apagada.', 'trilha em uso não se apaga');
select t.entrar('prof');
select throws_ok($$ select mudar_nivel(t.nivel('Adulto', 'branca'), 'apagar') $$, '42501', null, 'o professor começa sem configurar');

-- ------------------------------------------------------------ permissão do dono
select t.entrar('dono');
select definir_permissao_papel(t.id('A'), 'gestor', 'graduacao.registrar', true);
select t.sair();
insert into papel_permissoes values (t.id('A'), 'gestor', 'permissoes.gerenciar', true) on conflict (academia_id, papel, permissao) do update set permitido = true;
select t.entrar('gestor');
select throws_ok($$ select definir_permissao_papel(t.id('A'), 'dono', 'graduacao.registrar', true) $$, '42501', null, 'o gestor não mexe na permissão do dono');
select t.entrar('dono');
select lives_ok($$ select definir_permissao_papel(t.id('A'), 'dono', 'graduacao.registrar', true) $$, 'o dono liga para si');
select lives_ok($$ select registrar_graduacoes(t.id('A'), t.item('p_ana', 'Adulto', 'preta', 0), (now() at time zone 'America/Sao_Paulo')::date) $$, 'e passa a graduar qualquer aluno');

-- ------------------------------------------------------------ família e certificado
select t.entrar('prof');
select informar_faixas(t.id('A'), jsonb_build_array(jsonb_build_object('aluno', t.id('p_caio'), 'nivel', t.nivel('Infantil', 'branca'), 'grau', 0)));
insert into t.v (n, txt) select 'kids', registrar_graduacoes(t.id('A'), t.item('p_caio', 'Infantil', 'branca', 1, 'Evoluiu muito'), (now() at time zone 'America/Sao_Paulo')::date) #>> '{0,codigo}';
select t.entrar('mae');
select is(ver_jornada(t.id('p_caio')) ->> 'grau', '1', 'a mãe vê a jornada do filho');
select is(ver_jornada(t.id('p_caio')) #>> '{historico,0,justificativa}', null, 'mas não a justificativa interna');
select is(ver_jornada(t.id('p_caio')) ->> 'pode', 'false', 'nem os botões');
select throws_ok($$ select ver_jornada(t.id('p_davi')) $$, '42501', null, 'nem a jornada dos outros');
select is(ver_certificado(t.txt('kids')) ->> 'nome', 'Caio Lima Souza', 'quem acompanha vê o nome completo');
select is(jsonb_array_length(exportar_meus_dados() -> 'graduacoes'), 2, 'a exportação leva as graduações');
select t.sair();
select set_config('role', 'anon', true);
select is(ver_certificado(t.txt('kids')) ->> 'nome', 'Caio S.', 'de menor, o público vê só o primeiro nome');
select is(ver_certificado(t.txt('cert')) ->> 'valido', 'true', 'certificado válido');
select is(ver_certificado('naoexiste'), null, 'código errado não revela nada');
select throws_ok($$ select ver_jornada(t.id('p_davi')) $$, '42501', null, 'sem entrar não vê jornada');
select t.sair();
select t.entrar('dono');
select anular_graduacao(t.ultima('p_davi'), 'Teste de certificado');
select t.sair();
select is(ver_certificado(t.txt('cert')) ->> 'valido', 'false', 'anulou, o certificado deixa de valer');

-- ------------------------------------------------------------ plano da aula
insert into t.v (n, id) select 'aula', id from aulas where turma_id = t.id('um') order by data desc limit 1;
insert into t.v (n, id) select 'antes', id from aulas where turma_id = t.id('um') order by data limit 1;
select t.entrar('prof');
select salvar_plano_aula(t.id('antes'), null, 'Raspagem de gancho');
select salvar_plano_aula(t.id('aula'), 'Passagem de guarda', ' ');
select is(ver_plano_aula(t.id('aula')) - 'atualizado_em' - 'anterior', '{"plano": "Passagem de guarda", "resumo": null, "por": "prof"}', 'o professor escreve o plano');
select is(ver_plano_aula(t.id('aula')) #>> '{anterior,resumo}', 'Raspagem de gancho', 'e vê o que foi feito na aula anterior');
select t.entrar('outro');
select throws_ok($$ select ver_plano_aula(t.id('aula')) $$, '42501', null, 'outro professor não vê');
select t.entrar('recepcao');
select throws_ok($$ select salvar_plano_aula(t.id('aula'), 'x', null) $$, '42501', null, 'a recepção não escreve');
select t.entrar('mae');
select throws_ok($$ select ver_plano_aula(t.id('aula')) $$, '42501', null, 'a família não vê');

-- ------------------------------------------------------------ exclusão dos dados
select t.sair();
update alunos set situacao = 'inativo' where id = t.id('p_caio');
select t.entrar('dono');
select lives_ok($$ select excluir_dados_aluno(t.id('p_caio')) $$, 'exclui os dados de quem tem graduação');
select is(ver_certificado(t.txt('kids')), null, 'e o certificado some');
select is(t.erro($$ select listar_alunos(t.id('A')) $$) , 'passou', 'a lista de alunos traz a faixa sem erro');
select is((select x #>> '{faixa,nome}' from jsonb_array_elements(listar_alunos(t.id('A'), 'ana') -> 'alunos') x), 'preta', 'com a faixa certa');

select * from finish();
rollback;
