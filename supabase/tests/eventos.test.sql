-- Eventos: quem cria, quem vê, vagas, pagamento, cancelamento, presença, resultado e isolamento. Roda numa transação e desfaz tudo.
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

grant execute on all functions in schema t to authenticated, anon;
insert into t.v (n, id) values ('estranho', gen_random_uuid());
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) values (t.id('estranho'), 'estranho@teste.local', now(), '{"nome":"estranho"}', 'authenticated', 'authenticated');
insert into consentimentos (conta_id, termo_id) select t.id('estranho'), id from termos where vigente and tipo in ('uso', 'privacidade');
create function t.dia(n int) returns text language sql security definer as $$ select to_char(privado.hoje(t.id('A')) + n, 'YYYY-MM-DD') $$;
create function t.dados(titulo text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('tipo', 'seminario', 'titulo', titulo, 'local', 'Tatame central', 'comeca', t.dia(10) || ' 09:00', 'publicado', true) || extra $$;
create function t.ve() returns text language sql as $$ select coalesce(string_agg(x ->> 'titulo', ',' order by x ->> 'titulo'), '') from jsonb_array_elements(public.ver_eventos(t.id('A'))) x $$;
create function t.insc(ev text, quem text) returns uuid language sql security definer as $$ select id from public.evento_inscricoes where evento_id = t.id(ev) and aluno_id = t.id(quem) order by criado_em desc, (situacao = 'inscrito') desc limit 1 $$;
create function t.estado(ev text, quem text) returns text language sql security definer as $$ select i.situacao || '/' || coalesce(c.situacao::text, 'livre') from public.evento_inscricoes i left join public.cobrancas c on c.id = i.cobranca_id where i.id = t.insc(ev, quem) $$;
create function t.cob(ev text, quem text) returns uuid language sql security definer as $$ select cobranca_id from public.evento_inscricoes where id = t.insc(ev, quem) $$;
create function t.avisos(quem text, chave_ text) returns int language sql security definer as $$ select count(*)::int from public.avisos where conta_id = t.id(quem) and chave like chave_ || '%' $$;
grant execute on all functions in schema t to authenticated, anon;

-- ------------------------------------------------------------ quem cria
select t.entrar('recepcao');
select throws_ok($$ select salvar_evento(t.id('A'), null, t.dados('X1')) $$, '42501', null, 'recepção só cuida se o dono liberar');
select t.entrar('prof');
select throws_ok($$ select salvar_evento(t.id('A'), null, t.dados('X1')) $$, '42501', null, 'professor só cuida se o dono liberar');
select t.entrar('mae');
select throws_ok($$ select salvar_evento(t.id('A'), null, t.dados('X1')) $$, '42501', null, 'família não cria');
select t.entrar('gestor');
select is(t.erro($$ select salvar_evento(t.id('A'), null, t.dados(' ')) $$), 'Dê um nome ao evento, com até 100 letras.', 'sem nome');
select is(t.erro($$ select salvar_evento(t.id('A'), null, t.dados('X1', '{"local":""}')) $$), 'Informe o local.', 'sem local');
select is(t.erro($$ select salvar_evento(t.id('A'), null, t.dados('X1', '{"comeca":null}')) $$), 'Informe o tipo, o dia e a hora.', 'sem data');
select is(t.erro($$ select salvar_evento(t.id('A'), null, t.dados('X1', jsonb_build_object('comeca', t.dia(-1) || ' 09:00'))) $$), 'Escolha um dia e uma hora que ainda não passaram.', 'data que passou');
select is(t.erro($$ select salvar_evento(t.id('A'), null, t.dados('X1', jsonb_build_object('termina', t.dia(9) || ' 09:00'))) $$), 'O fim precisa ser depois do começo.', 'fim antes do começo');
select is(t.erro($$ select salvar_evento(t.id('A'), null, t.dados('X1', jsonb_build_object('inscricoes_ate', t.dia(11)))) $$), 'O prazo de inscrição vai até o dia do evento.', 'prazo depois do evento');
select is(t.erro($$ select salvar_evento(t.id('A'), null, t.dados('X1', '{"idade_min":18,"idade_max":10}')) $$), 'Confira as idades.', 'idades trocadas');
select throws_ok($$ select salvar_evento(t.id('A'), null, t.dados('X1', '{"link":"javascript:alert(1)"}')) $$, '23514', null, 'link que não é de site');
select throws_ok($$ select salvar_evento(t.id('A'), null, t.dados('X1', '{"preco":-5}')) $$, '23514', null, 'preço negativo');

-- ------------------------------------------------------------ quem vê
insert into t.v (n, id) values ('livre', salvar_evento(t.id('A'), null, t.dados('1 livre', '{"avisar":true}')));
insert into t.v (n, id) values ('adultos', salvar_evento(t.id('A'), null, t.dados('2 adultos', '{"idade_min":18,"avisar":true}')));
insert into t.v (n, id) values ('rasc', salvar_evento(t.id('A'), null, t.dados('3 rascunho', '{"publicado":false,"avisar":true}')));
insert into t.v (n, id) values ('pago', salvar_evento(t.id('A'), null, t.dados('4 pago', '{"preco":9000,"vagas":2,"tipo":"competicao"}')));
select is(t.ve(), '1 livre,2 adultos,3 rascunho,4 pago', 'quem cuida vê tudo');
select t.entrar('prof');
select is(t.ve(), '1 livre,2 adultos,4 pago', 'a equipe vê os publicados');
select is(ver_evento(t.id('livre')) -> 'lista', 'null', 'mas não a lista de inscritos');
select t.entrar('mae');
select is(t.ve(), '1 livre,4 pago', 'a família vê o que serve para a idade dos filhos');
select throws_ok($$ select ver_evento(t.id('adultos')) $$, '42501', null, 'nem pelo endereço');
select throws_ok($$ select ver_evento(t.id('rasc')) $$, '42501', null, 'rascunho também não');
select is(jsonb_array_length(ver_evento(t.id('livre')) -> 'pessoas'), 2, 'pode inscrever os dois filhos');
select is(t.avisos('mae', 'evento:'), 1, 'aviso só do evento que serve');
select is(t.avisos('adulto', 'evento:'), 2, 'o adulto recebe os dois');

-- ------------------------------------------------------------ inscrição de graça
select lives_ok($$ select inscrever_no_evento(t.id('livre'), t.id('p_caio'), 0) $$, 'a mãe inscreve o filho');
select is(inscrever_no_evento(t.id('livre'), t.id('p_caio'), 0), t.insc('livre', 'p_caio'), 'repetir não duplica');
select is(t.estado('livre', 'p_caio'), 'inscrito/livre', 'sem cobrança');
select throws_ok($$ select inscrever_no_evento(t.id('livre'), t.id('p_ana'), 0) $$, '42501', null, 'não inscreve quem não é da família');
select is(t.erro($$ select inscrever_no_evento(t.id('adultos'), t.id('p_caio'), 0) $$), 'Fora da idade deste evento.', 'idade conferida no servidor');
select throws_ok($$ select inscrever_no_evento(t.id('rasc'), t.id('p_caio'), 0) $$, '42501', null, 'rascunho não aceita inscrição');
select lives_ok($$ select cancelar_inscricao(t.insc('livre', 'p_caio')) $$, 'a mãe desiste');
select is(t.estado('livre', 'p_caio'), 'cancelado/livre', 'saiu');
select lives_ok($$ select inscrever_no_evento(t.id('livre'), t.id('p_caio'), 0) $$, 'e pode voltar');
select t.entrar('adulto');
select throws_ok($$ select cancelar_inscricao(t.insc('livre', 'p_caio')) $$, '42501', null, 'outra pessoa não cancela');
select throws_ok($$ select marcar_no_evento(t.insc('livre', 'p_caio'), true) $$, '42501', null, 'nem marca presença');
select throws_ok($$ select buscar_para_evento(t.id('livre'), '') $$, '42501', null, 'nem procura alunos');

-- ------------------------------------------------------------ vaga e pagamento
select t.entrar('mae');
select is(t.erro($$ select inscrever_no_evento(t.id('pago'), t.id('p_caio'), 100) $$), 'O preço mudou. Confira o novo valor.', 'preço conferido no servidor');
select lives_ok($$ select inscrever_no_evento(t.id('pago'), t.id('p_caio'), 9000) $$, 'inscrição paga');
select is(t.estado('pago', 'p_caio'), 'inscrito/aberta', 'gera cobrança');
select is(ver_cobranca(t.cob('pago', 'p_caio')) #>> '{evento,titulo}', '4 pago', 'a cobrança aponta para o evento');
select is((ver_cobranca(t.cob('pago', 'p_caio')) ->> 'valor')::int, 9000, 'no valor certo');
select t.entrar('gestor');
select is(t.erro($$ select inscrever_pela_equipe(t.id('pago'), t.id('p_ana'), t.id('p_mae'), 9000) $$), 'Quem paga precisa ser o próprio aluno adulto ou um responsável dele.', 'pagador de fora');
select lives_ok($$ select inscrever_pela_equipe(t.id('pago'), t.id('p_ana'), t.id('p_ana'), 9000) $$, 'a equipe inscreve');
select is(t.erro($$ select inscrever_pela_equipe(t.id('pago'), t.id('p_davi'), t.id('p_davi'), 9000) $$), 'As vagas acabaram.', 'nem a equipe passa das vagas');
select is(t.erro($$ select salvar_evento(t.id('A'), t.id('pago'), t.dados('4 pago', '{"preco":9000,"vagas":1,"tipo":"competicao"}')) $$), 'Já há 2 inscritos. As vagas não podem ser menos que isso.', 'vagas abaixo dos inscritos');
select is(t.erro($$ select salvar_evento(t.id('A'), t.id('pago'), t.dados('4 pago', '{"publicado":false}')) $$), 'Já houve inscrições. Em vez de esconder, cancele o evento.', 'não some com inscritos');
select is(t.erro($$ select apagar_evento(t.id('pago')) $$), 'Já houve inscrições. Em vez de apagar, cancele o evento.', 'nem se apaga');
select lives_ok($$ select receber_cobranca(t.cob('pago', 'p_caio'), 'pix', t.dia(0)::date, false, null) $$, 'recebeu do Caio');
select t.entrar('mae');
select is(t.erro($$ select cancelar_inscricao(t.insc('pago', 'p_caio')) $$), 'Esta inscrição já foi paga. Devolva o pagamento, e a inscrição sai junto.', 'paga não se cancela sozinha');
select t.entrar('adulto');
select lives_ok($$ select cancelar_inscricao(t.insc('pago', 'p_ana')) $$, 'sem pagar, desiste');
select is(t.estado('pago', 'p_ana'), 'cancelado/cancelada', 'a cobrança cai junto');
select lives_ok($$ select inscrever_no_evento(t.id('pago'), t.id('p_ana'), 9000) $$, 'a vaga voltou');
select t.sair();
select is(privado.bloqueado(t.id('p_ana')), false, 'em dia');
insert into regras_cobranca (academia_id) values (t.id('A')) on conflict do nothing;
update regras_cobranca set bloqueia = true, bloqueio_dias = 1 where academia_id = t.id('A');
update cobrancas set vencimento = privado.hoje(academia_id) - 4 where id = t.cob('pago', 'p_ana');
select is(privado.bloqueado(t.id('p_ana')), false, 'dívida de evento não impede de treinar');
select privado.cuidar_eventos();
select is(t.estado('pago', 'p_ana'), 'cancelado/cancelada', 'sem pagar no prazo, a vaga é solta');
select is(t.avisos('adulto', 'saiu:'), 1, 'e a pessoa fica sabendo');
select is(t.estado('pago', 'p_caio'), 'inscrito/paga', 'quem pagou continua');

-- ------------------------------------------------------------ mudança, véspera, cancelamento
select t.entrar('gestor');
select lives_ok($$ select salvar_evento(t.id('A'), t.id('livre'), t.dados('1 livre', '{"local":"Ginásio novo"}')) $$, 'muda o local');
select is(t.avisos('mae', 'mudou:'), 1, 'inscrito recebe a mudança');
select is(t.avisos('adulto', 'mudou:'), 0, 'quem não se inscreveu, não');
select t.sair();
update eventos set comeca = now() + interval '20 hours' where id = t.id('livre');
select privado.cuidar_eventos(); select privado.cuidar_eventos();
select is(t.avisos('mae', 'vespera:'), 1, 'lembrete uma vez só');
select t.entrar('gestor');
insert into t.v (n, id) values ('cai', salvar_evento(t.id('A'), null, t.dados('5 cai', '{"preco":5000}')));
select lives_ok($$ select inscrever_pela_equipe(t.id('cai'), t.id('p_caio'), t.id('p_mae'), 5000) $$, 'um vai pagar');
select lives_ok($$ select inscrever_pela_equipe(t.id('cai'), t.id('p_ana'), t.id('p_ana'), 5000) $$, 'outro não');
select lives_ok($$ select receber_cobranca(t.cob('cai', 'p_caio'), 'pix', t.dia(0)::date, false, null) $$, 'pagou');
select is(t.erro($$ select cancelar_evento(t.id('cai'), '') $$), 'Escreva o motivo. Quem se inscreveu vai ler.', 'cancelar pede motivo');
select lives_ok($$ select cancelar_evento(t.id('cai'), 'O convidado adoeceu.') $$, 'cancela');
select is(t.estado('cai', 'p_ana'), 'cancelado/cancelada', 'cobrança em aberto cai');
select is(t.estado('cai', 'p_caio'), 'inscrito/paga', 'o pago espera a devolução');
select is(t.avisos('mae', 'cancelou:') + t.avisos('adulto', 'cancelou:'), 2, 'os dois são avisados');
select is(t.erro($$ select inscrever_pela_equipe(t.id('cai'), t.id('p_davi'), t.id('p_davi'), 5000) $$), 'O evento foi cancelado.', 'não recebe mais ninguém');
select t.entrar('dono');
select lives_ok($$ select estornar_cobranca(t.cob('cai', 'p_caio'), 'devolucao', 5000, 'Evento cancelado') $$, 'devolve');
select is(t.estado('cai', 'p_caio'), 'cancelado/estornada', 'e a inscrição se encerra');
select t.entrar('mae');
select is(t.ve(), '1 livre,4 pago,5 cai', 'quem se inscreveu continua vendo o cancelado');

-- ------------------------------------------------------------ presença e resultado
select t.entrar('gestor');
select is(t.erro($$ select salvar_resultado(t.insc('pago', 'p_caio'), null, 'Mirim', 'ouro') $$), 'Dá para marcar a partir do dia do evento.', 'resultado antes da hora');
select t.sair(); update eventos set comeca = now() - interval '2 hours' where id in (t.id('pago'), t.id('livre'));
select t.entrar('gestor');
select lives_ok($$ select marcar_no_evento(t.insc('livre', 'p_caio'), true) $$, 'presença');
select is(t.erro($$ select salvar_resultado(t.insc('livre', 'p_caio'), null, 'Mirim', 'ouro') $$), 'Só competição tem resultado.', 'seminário não tem medalha');
select is(t.erro($$ select salvar_resultado(t.insc('pago', 'p_caio'), null, ' ', 'ouro') $$), 'Informe a categoria, com até 80 letras.', 'sem categoria');
select lives_ok($$ select salvar_resultado(t.insc('pago', 'p_caio'), null, 'Mirim leve', 'ouro') $$, 'ouro');
select is(t.erro($$ select salvar_resultado(t.insc('pago', 'p_caio'), null, 'mirim  LEVE', 'prata') $$), 'Esta categoria já tem resultado para essa pessoa.', 'categoria repetida');
select lives_ok($$ select salvar_resultado(t.insc('pago', 'p_caio'), null, 'Absoluto', 'bronze') $$, 'duas categorias');
select is(t.erro($$ select marcar_no_evento(t.insc('pago', 'p_caio'), false) $$), 'Quem tem resultado esteve presente. Apague o resultado antes.', 'medalha de quem faltou');
select is(t.erro($$ select cancelar_inscricao(t.insc('pago', 'p_caio')) $$), 'Esta inscrição já tem resultado. Apague o resultado antes.', 'não sai com resultado');
select is(t.erro($$ select salvar_evento(t.id('A'), t.id('pago'), t.dados('4 pago', '{"preco":9000}')) $$), 'Esta competição já tem resultados.', 'competição com resultado não vira seminário');
select t.entrar('mae');
select is(jsonb_array_length(ver_competicoes(t.id('p_caio')) #> '{0,resultados}'), 2, 'a mãe vê as medalhas do filho');
select is(t.erro($$ select cancelar_inscricao(t.insc('livre', 'p_caio')) $$), 'O evento já começou. Fale com a academia.', 'depois de começar, fala com a academia');
select ok(exportar_meus_dados()::text like '%Mirim leve%', 'sai na exportação de dados');
select t.entrar('adulto');
select throws_ok($$ select ver_competicoes(t.id('p_caio')) $$, '42501', null, 'resultado de criança de outra família, não');
select t.entrar('dono');
select lives_ok($$ select estornar_cobranca(t.cob('pago', 'p_caio'), 'devolucao', 9000, 'Cortesia ao campeão') $$, 'devolução depois do evento');
select is(t.estado('pago', 'p_caio'), 'inscrito/estornada', 'não apaga a participação');
select lives_ok($$ select apagar_resultado((select (r ->> 'id')::uuid from jsonb_array_elements(ver_competicoes(t.id('p_caio')) #> '{0,resultados}') r where r ->> 'categoria' = 'Absoluto')) $$, 'apaga um resultado');
select lives_ok($$ select apagar_evento(t.id('rasc')) $$, 'apaga rascunho');

-- ------------------------------------------------------------ isolamento
select t.entrar('estranho');
insert into t.v (n, id) values ('B', criar_academia('Academia B', 'Olinda', '#22b196', 'Centro'));
select is(jsonb_array_length(ver_eventos(t.id('B'))), 0, 'outra academia começa vazia');
select throws_ok($$ select ver_eventos(t.id('A')) $$, '42501', null, 'não lista');
select throws_ok($$ select ver_evento(t.id('pago')) $$, '42501', null, 'não abre');
select throws_ok($$ select salvar_evento(t.id('B'), t.id('pago'), t.dados('Roubo')) $$, '42501', null, 'não edita pela própria academia');
select throws_ok($$ select cancelar_evento(t.id('pago'), 'porque sim') $$, '42501', null, 'não cancela');
select throws_ok($$ select inscrever_pela_equipe(t.id('pago'), t.id('p_davi'), t.id('p_davi'), 9000) $$, '42501', null, 'não inscreve');
select throws_ok($$ select salvar_resultado(t.insc('pago', 'p_caio'), null, 'Falso', 'ouro') $$, '42501', null, 'não lança resultado');
insert into t.v (n, id) values ('evB', salvar_evento(t.id('B'), null, t.dados('Da B')));
select throws_ok($$ select inscrever_pela_equipe(t.id('evB'), t.id('p_davi'), null, 0) $$, '42501', null, 'não puxa aluno de outra academia');
select throws_ok($$ select * from eventos $$, '42501', null, 'tabela fechada');
select t.sair();
select ok((select count(*) from auditoria where academia_id = t.id('A') and tabela in ('eventos', 'evento_inscricoes', 'competicao_resultados')) > 12, 'tudo fica no histórico');
select * from finish();
rollback;
