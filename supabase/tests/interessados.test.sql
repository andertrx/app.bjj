-- Interessados, aula experimental, virar aluno, mensagens e limpeza. Roda numa transação e desfaz tudo.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
create schema t; grant usage on schema t to authenticated, anon;
create table t.v (n text primary key, id uuid default gen_random_uuid()); grant select, insert on t.v to authenticated;
create function t.id(x text) returns uuid language sql security definer as $$ select id from t.v where n = x $$;
create function t.entrar(x text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', t.id(x), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function t.sair() returns void language plpgsql as $$ begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
create function t.erro(q text) returns text language plpgsql as $$ begin execute q; return 'passou'; exception when others then return sqlerrm; end $$;
create function t.hj() returns date language sql stable security definer as $$ select privado.hoje(t.id('A')) $$;
create function t.salvar(quem text, p jsonb) returns text language sql as $$
  select t.erro(format('select salvar_interessado(%L, %L, %L)', t.id('A'), t.id(quem), '{"telefone":"(81) 99999-0000","origem":"instagram"}'::jsonb || p)) $$;
create function t.ver(nome text) returns jsonb language sql as $$ select x from jsonb_array_elements(ver_interessados(t.id('A')) -> 'abertos') x where x ->> 'nome' = nome $$;
create function t.guardar(n text, nome text) returns void language sql security definer as $$ insert into t.v select n, id from public.interessados i where i.nome = guardar.nome $$;
create function t.mudar(q text) returns void language plpgsql security definer as $$ begin execute q; end $$;

insert into t.v (n) values ('dono'), ('recepcao'), ('prof'), ('mae'), ('fora');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '-int@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente;
grant execute on all functions in schema t to authenticated;
select t.entrar('dono');
insert into t.v select 'A', criar_academia('Academia A', 'Recife', '#22b196', 'Centro');
select t.entrar('fora');
insert into t.v select 'B', criar_academia('Academia B', 'Recife', '#22b196', 'Centro');
select t.sair();
with v as (insert into vinculos (academia_id, conta_id) select t.id('A'), id from t.v where n in ('recepcao', 'prof', 'mae') returning id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select t.id('A'), v.id, case x.n when 'prof' then 'professor' when 'mae' then 'responsavel' else x.n end::papel from v join t.v x on x.id = v.conta_id;
insert into t.v (n) values ('p_ana'), ('p_bia');
insert into pessoas (id, academia_id, nome, nascimento) values (t.id('p_ana'), t.id('A'), 'Ana', '1990-01-01'), (t.id('p_bia'), t.id('B'), 'Bia', '1990-01-01');
insert into alunos (id, academia_id, unidade_id, matricula, inicio) select t.id(p), t.id(a), (select id from unidades where academia_id = t.id(a)), 1, '2024-01-01' from (values ('p_ana', 'A'), ('p_bia', 'B')) x(p, a);

-- ------------------------------------------------------------ cadastro
select t.entrar('recepcao');
select is(ver_interessados(t.id('A')) - 'mensagens', '{"abertos": [], "origens": [], "encerrados": [], "demonstracao": false}'::jsonb, 'começa vazio');
select is(t.salvar(null, '{"nome": " "}'), 'Informe o nome.', 'precisa de nome');
select is(t.salvar(null, '{"nome": "Rui", "telefone": "9999"}'), 'Informe o WhatsApp com DDD.', 'e de telefone');
select is(t.salvar(null, '{"nome": "Rui", "origem": null}'), 'Diga de onde a pessoa veio.', 'e da origem');
select is(t.salvar(null, '{"nome": "Rui", "experimental_hora": "19:00"}'), 'Informe o dia da aula experimental.', 'hora sozinha não vale');
select is(t.salvar(null, jsonb_build_object('nome', 'Rui', 'experimental_em', t.hj() + 91)), 'A aula experimental precisa ser nos próximos três meses.', 'nem data distante');
select is(t.salvar(null, '{"nome": "Rui Lima"}'), 'passou', 'cadastra');
select is(t.salvar(null, '{"nome": "rui lima"}'), 'Esta pessoa já está na lista.', 'não repete');
select is(t.salvar(null, '{"nome": "Irmã do Rui"}'), 'passou', 'mas a família pode usar o mesmo telefone');
select is(t.ver('Rui Lima') ->> 'telefone', '81999990000', 'guarda só os números');
select is((t.ver('Rui Lima') ->> 'falar')::boolean, true, 'sem data nenhuma: falar já');
select t.guardar('rui', 'Rui Lima'); select t.guardar('irma', 'Irmã do Rui');

-- ------------------------------------------------------------ retorno e experimental
select is(t.erro(format('select adiar_interessado(%L, %L)', t.id('rui'), t.hj())), 'Escolha uma data de amanhã até três meses.', 'retorno é a partir de amanhã');
select is(t.erro(format('select adiar_interessado(%L, %L)', t.id('rui'), t.hj() + 3)), 'passou', 'combina o retorno');
select is((t.ver('Rui Lima') ->> 'falar')::boolean, false, 'e sai da lista de agora');
select t.mudar(format('update public.interessados set falar_em = %L where id = %L', t.hj(), t.id('rui')));
select is((t.ver('Rui Lima') ->> 'falar')::boolean, true, 'no dia, volta');
select is(t.erro(format('select marcar_experimental(%L, true)', t.id('rui'))), 'A aula experimental ainda não aconteceu.', 'sem aula não há o que marcar');
select is(t.salvar('rui', jsonb_build_object('nome', 'Rui Lima', 'experimental_em', t.hj() + 2, 'experimental_hora', '19:00')), 'passou', 'marca a experimental');
select is((t.ver('Rui Lima') ->> 'falar') || (t.ver('Rui Lima') ->> 'experimental_hora'), 'false19:00', 'com aula marcada, espera o dia');
select is(t.erro(format('select marcar_experimental(%L, true)', t.id('rui'))), 'A aula experimental ainda não aconteceu.', 'antes do dia não dá para dizer que veio');
select t.mudar(format('update public.interessados set experimental_em = %L where id = %L', t.hj(), t.id('rui')));
select is((t.ver('Rui Lima') ->> 'hoje') || (t.ver('Rui Lima') ->> 'falar'), 'truetrue', 'no dia, aparece como experimental de hoje');
select is(ver_interessados(t.id('A')) -> 'abertos' -> 0 ->> 'nome', 'Rui Lima', 'e vem primeiro');
select marcar_experimental(t.id('rui'), true);
select is((t.ver('Rui Lima') ->> 'hoje') || (t.ver('Rui Lima') ->> 'falar') || (t.ver('Rui Lima') ->> 'veio'), 'falsetruetrue', 'veio: agora é falar com a pessoa');
select is(t.salvar('rui', jsonb_build_object('nome', 'Rui Lima', 'experimental_em', t.hj() + 1)), 'passou', 'remarca');
select is(t.ver('Rui Lima') ->> 'veio', null, 'aula em outro dia zera a resposta');
select is(t.salvar('rui', jsonb_build_object('nome', 'Rui Lima', 'experimental_em', t.hj())), 'passou', 'volta para hoje');
select marcar_experimental(t.id('rui'), true);

-- ------------------------------------------------------------ fim
select is(t.erro(format('select encerrar_interessado(%L, %L)', t.id('irma'), 'desistiu')), 'Diga o motivo.', 'quem não fechou precisa de motivo');
select encerrar_interessado(t.id('irma'), 'desistiu', 'preco');
select is(t.ver('Irmã do Rui'), null, 'sai da lista aberta');
select is(t.erro(format('select adiar_interessado(%L, %L)', t.id('irma'), t.hj() + 1)), 'Este interessado já foi encerrado.', 'encerrado não muda');
select reabrir_interessado(t.id('irma'));
select is((t.ver('Irmã do Rui') ->> 'falar')::boolean, true, 'dá para chamar de novo');
select encerrar_interessado(t.id('irma'), 'desistiu', 'preco');
select is(t.erro(format('select encerrar_interessado(%L, %L, null, %L)', t.id('rui'), 'aluno', t.id('p_bia'))), 'Você não tem permissão para fazer isso.', 'não liga a aluno de outra academia');
select encerrar_interessado(t.id('rui'), 'aluno', null, t.id('p_ana'));
select is(ver_interessados(t.id('A')) -> 'origens', '[{"total": 2, "alunos": 1, "origem": "instagram", "vieram": 1}]'::jsonb, 'conta de onde veio e até onde foi');
select is(t.erro(format('select reabrir_interessado(%L)', t.id('rui'))), 'Só dá para chamar de novo quem não fechou.', 'quem virou aluno não volta');
select t.sair();
select is((select telefone from interessados where id = t.id('rui')), null, 'virou aluno: o telefone fica só na ficha');

-- ------------------------------------------------------------ quem pode
select t.entrar('prof');
select is(t.erro(format('select ver_interessados(%L)', t.id('A'))), 'Você não tem permissão para fazer isso.', 'professor não vê');
select is(t.erro(format('select apagar_interessado(%L)', t.id('irma'))), 'Você não tem permissão para fazer isso.', 'nem apaga');
select t.entrar('mae');
select is(t.erro(format('select ver_interessados(%L)', t.id('A'))), 'Você não tem permissão para fazer isso.', 'família não vê');
select t.entrar('fora');
select is(t.erro(format('select ver_interessados(%L)', t.id('A'))), 'Você não tem permissão para fazer isso.', 'outra academia não vê');
select is(t.erro(format('select reabrir_interessado(%L)', t.id('irma'))), 'Você não tem permissão para fazer isso.', 'nem mexe');
select is(t.erro(format('select salvar_interessado(%L, %L, %L)', t.id('B'), t.id('irma'), '{"nome":"X1","telefone":"81999990000","origem":"google"}')), 'Você não tem permissão para fazer isso.', 'nem puxa para si');
select is(t.erro('select * from interessados'), 'permission denied for table interessados', 'nem lê a tabela');
select t.entrar('dono'); select definir_permissao_papel(t.id('A'), 'professor', 'interessados.gerenciar', true);
select t.entrar('prof');
select is(t.erro(format('select ver_interessados(%L)', t.id('A'))), 'passou', 'o dono pode liberar para o professor');

-- ------------------------------------------------------------ na chamada
select t.entrar('dono'); select definir_permissao_papel(t.id('A'), 'professor', 'interessados.gerenciar', false);
select t.sair();
insert into t.v (n) values ('turma'), ('outra'), ('aula'), ('aula_outra');
insert into turmas (id, academia_id, unidade_id, modalidade_id, nome, vagas) select t.id(x), t.id('A'), (select id from unidades where academia_id = t.id('A')), (select id from modalidades where academia_id = t.id('A') limit 1), x, 20 from unnest(array['turma', 'outra']) x;
insert into turma_professores (academia_id, turma_id, vinculo_id) select t.id('A'), t.id('turma'), id from vinculos where conta_id = t.id('prof');
-- A aula é agora: a chamada só abre perto dela.
insert into aulas (id, academia_id, turma_id, data, hora, duracao) select t.id(a), t.id('A'), t.id(tu), i::date, i::time, 60 from (values ('aula', 'turma'), ('aula_outra', 'outra')) x(a, tu), date_trunc('minute', now() at time zone 'America/Sao_Paulo') i;
create function t.marcada(tu text) returns jsonb language sql stable security definer as $$ select jsonb_build_object('nome', 'Vera Visita', 'experimental_em', data, 'experimental_hora', to_char(hora, 'HH24:MI'), 'turma', t.id(tu)) from public.aulas where id = t.id('aula') $$;
grant execute on function t.marcada(text) to authenticated;
select t.entrar('recepcao');
select is(t.salvar(null, t.marcada('turma') || '{"experimental_hora": "03:33"}'), 'Esta aula não está na agenda. Escolha de novo.', 'só vale aula que existe');
select is(t.salvar(null, t.marcada('turma')), 'passou', 'marca numa aula da agenda');
select is((t.ver('Vera Visita') ->> 'turma') || (t.ver('Vera Visita') ->> 'mudou') || (t.ver('Vera Visita') ->> 'hoje'), 'turmafalsetrue', 'e a lista mostra a turma');
select t.sair();
insert into t.v select 'vera', id from interessados where nome = 'Vera Visita';
select t.entrar('prof');
select is(ver_chamada(t.id('aula')) -> 'visitas', jsonb_build_array(jsonb_build_object('id', t.id('vera'), 'nome', 'Vera Visita', 'veio', null)), 'o professor vê só o nome, na chamada');
select is(t.erro(format('select marcar_experimental(%L, true)', t.id('vera'))), 'Você não tem permissão para fazer isso.', 'mas não cuida dos interessados');
select marcar_visita(t.id('aula'), t.id('vera'), true);
select is(ver_chamada(t.id('aula')) #>> '{visitas,0,veio}', 'true', 'diz que veio');
select is(t.erro(format('select marcar_visita(%L, %L, true)', t.id('aula'), t.id('irma'))), 'Você não tem permissão para fazer isso.', 'não responde por quem não é desta aula');
select is(t.erro(format('select marcar_visita(%L, %L, true)', t.id('aula_outra'), t.id('vera'))), 'Você não tem permissão para fazer isso.', 'nem pela aula de outro professor');
select t.entrar('recepcao');
select is((t.ver('Vera Visita') ->> 'veio') || (t.ver('Vera Visita') ->> 'falar'), 'truetrue', 'a recepção recebe a resposta para convidar');
select adiar_interessado(t.id('vera'), t.hj() + 2);
select t.entrar('prof'); select marcar_visita(t.id('aula'), t.id('vera'), true);
select t.entrar('recepcao');
select is(t.ver('Vera Visita') ->> 'falar_em', (t.hj() + 2)::text, 'repetir a resposta não apaga o retorno combinado');
select t.entrar('prof'); select marcar_visita(t.id('aula'), t.id('vera'), null);
select is(ver_chamada(t.id('aula')) #> '{visitas,0,veio}', 'null'::jsonb, 'dá para desfazer');
select t.entrar('mae');
select is(t.erro(format('select marcar_visita(%L, %L, true)', t.id('aula'), t.id('vera'))), 'Você não tem permissão para fazer isso.', 'família não responde');
select t.entrar('fora');
select is(t.erro(format('select marcar_visita(%L, %L, true)', t.id('aula'), t.id('vera'))), 'Você não tem permissão para fazer isso.', 'outra academia não responde');
select is(t.erro(format('select salvar_interessado(%L, null, %L)', t.id('B'), t.marcada('turma') || '{"telefone":"81999990000","origem":"google"}')), 'Esta aula não está na agenda. Escolha de novo.', 'nem marca em turma alheia');
select t.mudar(format($q$update public.aulas set situacao = 'cancelada', cancelada_por = 'pessoa' where id = %L$q$, t.id('aula')));
select t.entrar('recepcao');
select is((t.ver('Vera Visita') ->> 'mudou') || (t.ver('Vera Visita') ->> 'falar') || (t.ver('Vera Visita') ->> 'hoje'), 'truetruefalse', 'aula cancelada: é para avisar e remarcar');
select is(t.salvar('vera', t.marcada('turma') || '{"observacao": "x"}'), 'passou', 'e ainda dá para editar o resto');
select is(t.salvar('vera', '{"nome": "Vera Visita"}'), 'passou', 'tirar a aula resolve');
select is(t.ver('Vera Visita') ->> 'mudou', 'false', 'e o aviso some');
select apagar_interessado(t.id('vera'));

-- ------------------------------------------------------------ mensagens
select t.entrar('recepcao');
select is(t.erro(format('select salvar_mensagens_interessados(%L, %L)', t.id('A'), '{}')), 'Você não tem permissão para fazer isso.', 'recepção não muda o texto');
select t.entrar('dono');
select is(t.erro(format('select salvar_mensagens_interessados(%L, %L)', t.id('A'), '{"interessado": "curta"}')), 'Cada mensagem precisa ter de 10 a 600 letras.', 'texto curto não serve');
select salvar_mensagens_interessados(t.id('A'), '{"interessado": "Olá {nome}, vamos treinar?"}');
select is(ver_interessados(t.id('A')) -> 'mensagens' ->> 'interessado', 'Olá {nome}, vamos treinar?', 'a recepção usa o texto da academia');
select salvar_mensagens_interessados(t.id('A'), '{}');
select ok(ver_mensagens_interessados(t.id('A')) ->> 'interessado' like 'Oi, {nome}!%', 'vazio volta ao original');
select is((select count(*)::int from jsonb_object_keys(ver_mensagens_interessados(t.id('A')))), 4, 'são quatro mensagens');

-- ------------------------------------------------------------ formulário público
select t.sair();
create table t.cod (txt text);
create function t.anonimo(ip text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claims', '', true); perform set_config('request.headers', json_build_object('x-forwarded-for', ip || ', 10.0.0.1')::text, true); perform set_config('role', 'anon', true); end $$;
create function t.pedir(p jsonb) returns text language sql as $$ select t.erro(format('select pedir_experimental(%L, %L)', (select txt from t.cod), '{"nome":"Nina Nova","telefone":"(81) 97777-0000","origem":"instagram"}'::jsonb || p)) $$;
create function t.lista(n text) returns text language sql security definer as $$ select string_agg(telefone || '|' || coalesce(observacao, ''), ';') from public.interessados where academia_id = t.id('A') and nome = n $$;
create function t.avisos() returns text language sql security definer as $$ select coalesce(string_agg(x, ' ' order by x), '') from (select v.n || ':' || count(*) as x from public.avisos a join t.v on v.id = a.conta_id where a.tipo = 'interessado' group by v.n) y $$;
grant usage on schema t to anon; grant select on t.cod to anon; grant execute on all functions in schema t to anon, authenticated;
select t.entrar('recepcao');
select is(link_experimental(t.id('A')) ->> 'aberta', 'false', 'o formulário nasce fechado');
select t.sair(); insert into t.cod select codigo from links_experimental where academia_id = t.id('A');
select t.anonimo('1.1.1.1');
select is(ver_experimental((select txt from t.cod)), null, 'fechado: não mostra a academia');
select is(t.pedir('{}'), 'Este formulário não está recebendo pedidos agora. Fale com a academia.', 'nem recebe');
select t.entrar('prof');
select is(t.erro(format('select mudar_link_experimental(%L, true)', t.id('A'))), 'Você não tem permissão para fazer isso.', 'professor não abre');
select t.entrar('recepcao'); select mudar_link_experimental(t.id('A'), true);
select t.anonimo('1.1.1.1');
select is((select string_agg(k, ',' order by k) from jsonb_object_keys(ver_experimental((select txt from t.cod))) k), 'academia,cidade,cor,logo,turmas,unidades', 'aberto: só o que já é público');
select is(t.pedir('{"nome": " "}'), 'Informe o seu nome.', 'precisa de nome');
select is(t.pedir('{"nome": "Ganhe dinheiro www.x"}'), 'Escreva só o nome, sem números nem símbolos.', 'propaganda no nome não passa');
select is(t.pedir('{"telefone": "123"}'), 'Informe o WhatsApp com DDD.', 'precisa de telefone');
select is(t.pedir('{"origem": "xis"}'), 'Diga como conheceu a academia.', 'origem precisa existir');
select is(t.pedir('{"turma": "xis"}'), 'Esta turma não está mais aberta. Escolha de novo.', 'turma também');
select is(t.pedir(jsonb_build_object('turma', t.id('turma'), 'crianca', true, 'observacao', 'texto livre', 'experimental_em', '2027-01-01')), 'passou', 'recebe o pedido');
select is(t.lista('Nina Nova'), '81977770000|Pediu pelo formulário. A aula é para uma criança ou adolescente. Turma: turma.', 'guarda só os campos do formulário');
select is(t.avisos(), 'dono:1 recepcao:1', 'avisa quem cuida de interessados, e só: nem professor, nem aluno, nem outra academia');
select is(t.pedir('{"nome": "NINA nova"}'), 'passou', 'repetir dá a mesma resposta');
select is(t.lista('Nina Nova') || coalesce(t.lista('NINA nova'), ''), '81977770000|Pediu pelo formulário. A aula é para uma criança ou adolescente. Turma: turma.', 'sem duplicar nem mudar o cadastro');
select is(t.erro('select * from public.interessados'), 'permission denied for table interessados', 'sem login não lê a lista');
select is(t.erro('select * from public.envios_experimental'), 'permission denied for table envios_experimental', 'nem os envios');
select t.pedir(jsonb_build_object('nome', 'Pessoa ' || chr(64 + n))) from generate_series(1, 13) n;
select is(t.pedir('{"nome": "Pessoa Demais"}'), 'Recebemos muitos pedidos agora. Tente mais tarde ou fale com a academia.', 'o mesmo endereço para em 15 por hora');
select is(t.avisos(), 'dono:1 recepcao:1', 'muitos pedidos seguidos viram um aviso só');
select t.entrar('recepcao');
select is((select (x ->> 'titulo') || '|' || (x ->> 'destino') || '|' || ((x ->> 'texto') ~ 'Nina|9777')::text from jsonb_array_elements(ver_avisos(t.id('A')) -> 'avisos') x where x ->> 'tipo' = 'interessado'), 'Pedido de aula experimental|interessados|false', 'leva à lista, sem nome nem telefone');
select ok(ver_preferencias() -> 'grupos' @> '[{"grupo": "interessados", "email": true, "push": true}]', 'a recepção escolhe como receber');
select marcar_avisos(t.id('A'));
select t.entrar('prof'); select ok(not ver_preferencias() -> 'grupos' @> '[{"grupo": "interessados"}]', 'quem não cuida nem vê a escolha');
select t.anonimo('2.2.2.2');
select is(t.pedir('{"nome": "Outro Lugar"}'), 'passou', 'quem está em outro endereço continua');
select is(t.avisos(), 'dono:1 recepcao:2', 'quem já leu é avisado de novo');
select t.sair();
select is((select count(*)::int from envios_experimental where rastro like '%1.1.1.1%'), 0, 'o endereço de internet não fica guardado');
insert into envios_experimental (academia_id) select t.id('A') from generate_series(1, 60);
select t.anonimo('3.3.3.3');
select is(t.pedir('{"nome": "Ataque Espalhado"}'), 'Recebemos muitos pedidos agora. Tente mais tarde ou fale com a academia.', 'a academia também tem limite');
select t.sair(); update envios_experimental set em = now() - interval '25 hours';
select t.anonimo('3.3.3.3');
select is(t.pedir('{"nome": "No Dia Seguinte"}'), 'passou', 'que passa com o tempo');
select t.sair();
select is((select count(*)::int from envios_experimental), 1, 'e os envios antigos somem');
select t.entrar('recepcao'); select mudar_link_experimental(t.id('A'), true, true);
select t.anonimo('4.4.4.4');
select is(ver_experimental((select txt from t.cod)), null, 'trocar o link desliga o antigo');
select t.sair(); delete from interessados where nome not in ('Rui Lima', 'Irmã do Rui'); select t.entrar('dono');

-- ------------------------------------------------------------ limpeza
select apagar_interessado(t.id('irma'));
select ok(exists (select 1 from auditoria where academia_id = t.id('A') and tabela = 'interessados'), 'apagar fica no histórico, sem o nome');
select t.sair();
update alunos set removido_em = now() where id = t.id('p_ana');
select is((select count(*)::int from interessados where id = t.id('rui')), 0, 'excluir os dados do aluno apaga também o registro de interessado');
insert into interessados (academia_id, nome, telefone, origem, criado_em, falar_em, fim, motivo, encerrado_em) values
  (t.id('A'), 'Velho encerrado', '81999990000', 'google', now() - interval '200 days', null, 'desistiu', 'outro', now() - interval '181 days'),
  (t.id('A'), 'Recente encerrado', '81999990000', 'google', now() - interval '200 days', null, 'desistiu', 'outro', now() - interval '10 days'),
  (t.id('A'), 'Parado', '81999990000', 'google', now() - interval '400 days', null, null, null, null), (t.id('A'), 'Com retorno', '81999990000', 'google', now() - interval '400 days', t.hj(), null, null, null);
select privado.limpar_interessados();
select is((select string_agg(nome, ', ' order by nome) from interessados where academia_id = t.id('A')), 'Com retorno, Recente encerrado', 'o que é antigo some sozinho');
select * from finish();
