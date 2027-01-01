-- Alunos em risco, mensagens prontas e contatos. Roda numa transação e desfaz tudo.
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
create function t.cob(x text, atraso int default null) returns uuid language sql security definer as $$
  select c.id from public.cobrancas c join public.cobranca_itens i on i.cobranca_id = c.id where i.aluno_id = t.id(x) order by c.numero desc limit 1 $$;
create function t.sit(x text) returns text language sql security definer as $$ select situacao::text from public.cobrancas where id = t.cob(x) $$;
create function t.ct(pl text, pag text, v int, prox date, ds jsonb default '[]') returns jsonb language sql as $$ select jsonb_build_object('plano', t.id(pl), 'pagador', t.id(pag), 'valor', v, 'proximo', prox, 'descontos', ds) $$;
create function t.dia(n int) returns date language sql stable security definer as $$ select least(extract(day from privado.hoje(t.id('A')) + n), 28)::int - extract(day from privado.hoje(t.id('A')) + n)::int + privado.hoje(t.id('A')) + n $$;
create function t.hj() returns date language sql stable security definer as $$ select privado.hoje(t.id('A')) $$;
create function t.regra(p jsonb) returns jsonb language sql as $$ select '{"multa_pct":0,"juros_mes_pct":0,"carencia_dias":0,"gerar_antes_dias":10,"bloqueia":false,"bloqueio_dias":15,"junta_familia":false}'::jsonb || p $$;
-- Cobrança avulsa já vencida, criada por dentro para os testes de atraso.
create function t.vencida(al text, pag text, dias int, v int) returns uuid language plpgsql security definer as $$
declare c uuid := privado.nova_cobranca(t.id('A'), t.id(pag), privado.hoje(t.id('A')) - dias, v, false);
begin insert into public.cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) values (t.id('A'), c, t.id(al), 'Avulsa', v); return c; end $$;
grant execute on all functions in schema t to authenticated, anon;

insert into t.v (n, id) select n, gen_random_uuid() from unnest(array['dono', 'gestor', 'recepcao', 'prof', 'mae', 'adulto']) n;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente and te.tipo in ('uso', 'privacidade');
select t.entrar('dono');
insert into t.v (n, id) values ('A', criar_academia('Academia A', 'Recife', '#22b196', 'Centro'));
select t.sair();
with v as (insert into vinculos (academia_id, conta_id) select t.id('A'), id from t.v where n in ('gestor', 'recepcao', 'prof', 'mae', 'adulto') returning id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select t.id('A'), v.id, case x.n when 'prof' then 'professor' when 'mae' then 'responsavel' when 'adulto' then 'aluno' else x.n end::papel from v join t.v x on x.id = v.conta_id;
with n as (insert into pessoas (academia_id, nome, nascimento) select t.id('A'), x, d from (values ('mae', '1985-01-01'::date), ('pai', '1984-01-01'), ('ana', '1990-01-01'), ('caio', current_date - 3650), ('bia', current_date - 3000), ('davi', '1992-01-01')) v(x, d) returning id, nome)
  insert into t.v (n, id) select 'p_' || nome, id from n;
insert into alunos (id, academia_id, unidade_id, matricula, inicio) select v.id, t.id('A'), (select id from unidades where academia_id = t.id('A')), row_number() over (order by n), '2024-01-01' from t.v v where n in ('p_ana', 'p_caio', 'p_bia', 'p_davi');
insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco) select t.id('A'), t.id(a), t.id(r), 'Resp' from (values ('p_caio', 'p_mae'), ('p_caio', 'p_pai'), ('p_bia', 'p_mae')) v(a, r);
update pessoas set conta_id = t.id('mae') where id = t.id('p_mae');
update pessoas set conta_id = t.id('adulto') where id = t.id('p_ana');
insert into pessoa_privado (pessoa_id, academia_id, telefone) values (t.id('p_pai'), t.id('A'), '81999990000');


insert into turmas (academia_id, unidade_id, modalidade_id, nome, vagas) select t.id('A'), (select id from unidades where academia_id = t.id('A')), (select id from modalidades where academia_id = t.id('A')), n, 30 from unnest(array['Kids', 'Adulto']) n;
insert into t.v (n, id) select nome, id from turmas where academia_id = t.id('A');
insert into turma_professores (academia_id, turma_id, vinculo_id) select t.id('A'), t.id('Kids'), id from vinculos where academia_id = t.id('A') and conta_id = t.id('prof');
insert into turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) select t.id('A'), t.id(tu), t.id(al), 'inscrito', '2024-01-01' from (values ('Kids', 'p_caio'), ('Kids', 'p_bia'), ('Adulto', 'p_ana'), ('Adulto', 'p_davi')) v(tu, al);
insert into aulas (academia_id, turma_id, data, hora, duracao) select t.id('A'), t.id(tu), t.hj() - d, '10:00', 60 from unnest(array['Kids', 'Adulto']) tu, generate_series(0, 60) d;
update alunos set criado_em = now() - interval '90 days' where academia_id = t.id('A') and id <> t.id('p_bia');
create function t.treinou(al text, tu text, dd int[]) returns void language sql security definer as $$
  insert into public.presencas (academia_id, aula_id, aluno_id, situacao, origem, checkin_em) select t.id('A'), a.id, t.id(al), 'confirmada', 'botao', now() from public.aulas a where a.turma_id = t.id(tu) and a.data = any (select t.hj() - x from unnest(dd) x) $$;
create function t.avaliar() returns void language sql security definer as $$ select privado.avaliar_riscos(t.id('A')) $$;
create function t.riscos() returns text language sql security definer as $$ select coalesce(string_agg(split_part(v.n, '_', 2) || ':' || r.motivo, ',' order by v.n), '') from public.riscos r join t.v v on v.id = r.aluno_id where r.fim is null $$;
create function t.nomes(j jsonb) returns text language sql as $$ select coalesce(string_agg(x ->> 'nome', ',' order by x ->> 'nome'), '') from jsonb_array_elements(j) x $$;
grant execute on all functions in schema t to authenticated;

-- ------------------------------------------------------------ quando é risco
select t.avaliar();
select is(t.riscos(), '', 'academia que ainda não usa a chamada não tem ninguém em risco');
select t.treinou('p_davi', 'Adulto', array(select generate_series(0, 55, 2)));
select t.treinou('p_ana', 'Adulto', array[55, 50, 45, 40, 35, 30, 29, 5]);
select t.treinou('p_caio', 'Kids', array[30, 20, 10]);
select t.avaliar();
select is(t.riscos(), 'ana:queda,caio:sem_treino', 'dez dias sem treinar, ou metade dos treinos do mês anterior');
select is((select count(*) from riscos where aluno_id = t.id('p_bia')), 0::bigint, 'quem acabou de ser cadastrado não aparece');
select t.avaliar();
select is((select count(*) from riscos where academia_id = t.id('A')), 2::bigint, 'avaliar de novo não repete');
-- Recesso: ninguém treinou, então a falta não é do aluno.
savepoint recesso;
delete from presencas where aluno_id = t.id('p_davi') and aula_id in (select id from aulas where data > t.hj() - 15);
delete from presencas where aluno_id = t.id('p_ana') and aula_id in (select id from aulas where data > t.hj() - 15);
delete from presencas where aluno_id = t.id('p_caio');
delete from riscos;
select t.avaliar();
select unalike(t.riscos(), '%davi%', 'academia fechada não coloca todo mundo em risco');
rollback to recesso;

-- ------------------------------------------------------------ quem vê
select t.entrar('recepcao');
select is(t.nomes(ver_retencao(t.id('A')) -> 'abertos'), 'ana,caio', 'recepção vê todos');
select is(ver_retencao(t.id('A')) -> 'abertos' -> 1 ->> 'nome', 'caio', 'o que parou há menos tempo vem primeiro');
select is(ver_retencao(t.id('A')) -> 'abertos' -> 1 ->> 'dias', '10', 'com os dias sem treino');
select t.entrar('prof');
select throws_ok($$ select ver_retencao(t.id('A')) $$, '42501', null, 'professor começa sem ver');
select t.entrar('mae');
select throws_ok($$ select ver_retencao(t.id('A')) $$, '42501', null, 'família nunca vê');
select throws_ok($$ select ver_contatos(t.id('p_caio')) $$, '42501', null, 'nem os contatos do próprio filho');
select t.entrar('dono');
select definir_permissao_papel(t.id('A'), 'professor', 'retencao.ver', true);
select t.entrar('prof');
select is(t.nomes(ver_retencao(t.id('A')) -> 'abertos'), 'caio', 'liberado, o professor vê só os alunos dele');
select is(ver_contatos(t.id('p_ana')), null, 'e não recebe nada dos de outro');
select throws_ok($$ select registrar_contato(t.id('p_ana'), '{"canal":"ligacao","resultado":"outro"}') $$, '42501', null, 'nem registra');
select is(ver_contatos(t.id('p_caio')) -> 'pessoas' -> 1 ->> 'telefone', null, 'sem permissão de contato, não recebe telefone');
select is(ver_contatos(t.id('p_caio')) ->> 've_telefone', 'false', 'e a tela sabe o motivo');

-- ------------------------------------------------------------ mensagem pronta
select t.entrar('recepcao');
select is(t.nomes(ver_contatos(t.id('p_caio')) -> 'pessoas'), 'mae,pai', 'criança: fala com os responsáveis, nunca com ela');
select ok(ver_contatos(t.id('p_caio'))::text like '%81999990000%', 'quem pode ver contato recebe o telefone');
select ok(ver_contatos(t.id('p_caio')) -> 'pessoas' -> 0 ->> 'mensagem' like '%falta de {aluno}%', 'texto para responsável');
select is(t.nomes(ver_contatos(t.id('p_ana')) -> 'pessoas'), 'ana', 'adulto: fala com a própria pessoa');
select ok(ver_contatos(t.id('p_ana')) -> 'pessoas' -> 0 ->> 'mensagem' like '%treinado menos%', 'texto conforme o motivo');
select throws_ok($$ select salvar_ajustes_retencao(t.id('A'), '{"dias_sem_treino":20,"avisa_queda":true}') $$, '42501', null, 'recepção não muda as regras');
select throws_ok($$ select ver_ajustes_retencao(t.id('A')) $$, '42501', null, 'nem abre os ajustes');

-- ------------------------------------------------------------ contatos
select is(t.erro($$ select registrar_contato(t.id('p_caio'), '{"canal":"whatsapp"}') $$), 'Diga como foi o contato e o resultado.', 'exige o resultado');
select is(t.erro($$ select registrar_contato(t.id('p_caio'), jsonb_build_object('canal', 'whatsapp', 'resultado', 'outro', 'retorno_em', t.hj())) $$), 'O retorno precisa ser de amanhã até seis meses.', 'retorno no futuro');
insert into t.v (n, id) values ('k', registrar_contato(t.id('p_caio'), jsonb_build_object('canal', 'whatsapp', 'resultado', 'vai_voltar', 'retorno_em', t.hj() + 7)));
select is(ver_retencao(t.id('A')) -> 'abertos' -> 1 ->> 'falar', 'false', 'com retorno marcado, sai da vez');
select is(ver_retencao(t.id('A')) -> 'abertos' -> 1 -> 'contato' ->> 'por', 'recepcao', 'mostra quem falou');
select t.sair();
update contatos_retencao set retorno_em = t.hj() where id = t.id('k');
select t.entrar('gestor');
select is(ver_retencao(t.id('A')) -> 'abertos' -> 1 ->> 'falar', 'true', 'no dia do retorno, volta para a vez');
select is(t.erro($$ select apagar_contato(t.id('k')) $$), 'Só quem registrou pode apagar.', 'gestor não apaga o registro de outro');
insert into t.v (n, id) values ('k2', registrar_contato(t.id('p_davi'), jsonb_build_object('canal', 'pessoalmente', 'resultado', 'outro', 'retorno_em', t.hj() + 7)));
select is((ver_contatos(t.id('p_davi')) -> 'contatos' -> 0 ->> 'retorno_em'), null, 'quem não está em risco pode ter contato, sem retorno na fila');
select apagar_contato(t.id('k2'));
select is(jsonb_array_length(ver_contatos(t.id('p_davi')) -> 'contatos'), 0, 'quem registrou apaga');

-- ------------------------------------------------------------ fim do risco
select t.sair();
select t.treinou('p_caio', 'Kids', array[0]);
select is((select fim::text from riscos where aluno_id = t.id('p_caio')), 'voltou', 'treinou, saiu do risco na hora');
select t.entrar('recepcao');
select is(ver_retencao(t.id('A')) -> 'encerrados' -> 0 ->> 'contatos', '1', 'e mostra que houve contato antes');
select t.entrar('dono');
select mudar_situacao_aluno(t.id('p_ana'), 'trancado', 'Viagem');
select t.sair();
select is((select fim::text from riscos where aluno_id = t.id('p_ana')), 'trancou', 'trancar encerra o risco');
select t.avaliar();
select is(t.riscos(), '', 'trancado não volta para a fila');
select t.entrar('dono');
select mudar_situacao_aluno(t.id('p_ana'), 'ativo');
select t.avaliar();
select is(t.riscos(), '', 'reativado começa a contar de novo, e a queda não se repete em seguida');

-- ------------------------------------------------------------ ajustes
select is(t.erro($$ select salvar_ajustes_retencao(t.id('A'), '{"dias_sem_treino":2,"avisa_queda":true}') $$), 'Escolha de 5 a 60 dias.', 'limite dos dias');
select is(t.erro($$ select salvar_ajustes_retencao(t.id('A'), '{"dias_sem_treino":10,"avisa_queda":true,"modelos":{"queda_aluno":"oi"}}') $$), 'Cada mensagem precisa ter de 10 a 600 letras.', 'mensagem curta');
select salvar_ajustes_retencao(t.id('A'), '{"dias_sem_treino":20,"avisa_queda":false,"modelos":{"sem_treino_responsavel":"Olá, {nome}. Cadê {aluno}?"}}');
select is(ver_ajustes_retencao(t.id('A')) -> 'modelos' ->> 'sem_treino_responsavel', 'Olá, {nome}. Cadê {aluno}?', 'guarda o texto da academia');
select is(ver_contatos(t.id('p_caio')) -> 'pessoas' -> 0 ->> 'mensagem', 'Olá, {nome}. Cadê {aluno}?', 'e usa nas mensagens');
select salvar_ajustes_retencao(t.id('A'), '{"dias_sem_treino":20,"avisa_queda":false,"modelos":{"sem_treino_responsavel":""}}');
select ok(ver_ajustes_retencao(t.id('A')) -> 'modelos' ->> 'sem_treino_responsavel' like 'Oi,%', 'texto vazio volta ao padrão');
select salvar_ajustes_retencao(t.id('A'), ver_ajustes_retencao(t.id('A')));
select t.sair();
select is((select count(*) from modelos_mensagem where academia_id = t.id('A')), 0::bigint, 'salvar sem mudar não grava cópia do padrão');
select is((select count(*) from auditoria where academia_id = t.id('A') and tabela = 'regras_retencao'), 2::bigint, 'só mudança de verdade vai para o histórico');

-- ------------------------------------------------------------ dados pessoais
insert into contatos_retencao (academia_id, aluno_id, canal, resultado, observacao) values (t.id('A'), t.id('p_ana'), 'ligacao', 'vai_sair', 'Mudou de bairro');
select t.entrar('mae');
select ok(exportar_meus_dados() -> 'contatos_da_academia' @> '[{"aluno":"caio","canal":"whatsapp"}]' and not exportar_meus_dados()::text like '%Mudou de bairro%', 'a mãe recebe os do filho, e só os dele');
select t.entrar('adulto');
select ok(exportar_meus_dados()::text like '%Mudou de bairro%', 'a pessoa recebe os contatos na exportação');
select t.entrar('dono');
select mudar_situacao_aluno(t.id('p_ana'), 'inativo');
select is(excluir_dados_aluno(t.id('p_ana')), '{}', 'exclui os dados');
select t.sair();
select is((select count(*) from contatos_retencao where aluno_id = t.id('p_ana')), 0::bigint, 'e os contatos vão junto');
select * from finish();
rollback;
