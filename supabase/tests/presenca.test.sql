-- Check-in, QR, chamada, regras e consultas de presença. Roda numa transação e desfaz tudo.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

create schema t;
grant usage on schema t to authenticated, anon;
create table t.v (n text primary key, id uuid, txt text);
grant select, insert, update on t.v to authenticated;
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
-- Aula que começou (ou começa) tantos minutos a partir de agora.
create function t.aula(nome text, tu text, minutos int, duracao int default 60) returns void language plpgsql security definer as $$
declare i timestamp := date_trunc('minute', now() at time zone 'America/Sao_Paulo') + make_interval(mins => minutos); x uuid;
begin
  insert into public.aulas (academia_id, turma_id, data, hora, duracao) values (t.id('A'), t.id(tu), i::date, i::time, duracao) returning id into x;
  insert into t.v (n, id) values (nome, x);
end $$;
create function t.pres(au text, al text) returns text language sql security definer as $$ select situacao || ',' || origem || ',' || atrasado from public.presencas where aula_id = t.id(au) and aluno_id = t.id(al) $$;
create function t.marca(al text, s text, em timestamptz default now()) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('aluno', t.id(al), 'situacao', s, 'em', em)) $$;
create function t.regra(x jsonb) returns void language sql security definer as $$
  update public.regras_presenca r set abre_min = n.abre_min, atraso_min = n.atraso_min, atraso_bloqueia = n.atraso_bloqueia, exige_qr = n.exige_qr, confirmacao = n.confirmacao
  from jsonb_populate_record((select q from public.regras_presenca q where academia_id = t.id('A')), x) n where r.academia_id = t.id('A') $$;
create function t.apagar(au text) returns void language sql security definer as $$ delete from public.presencas where aula_id = t.id(au) $$;
create function t.passe(au text, atras int default 0) returns text language sql security definer as $$ select privado.passe(a, privado.janela(300) - atras) from public.aulas a where id = t.id(au) $$;
create function t.codigo(au text, atras int default 0) returns text language sql security definer as $$
  select a.id || '_' || n || '_' || privado.assinar(a.academia_id, 'qr:' || a.id || ':' || n) from public.aulas a, lateral (select privado.janela(30) - atras as n) j where a.id = t.id(au) $$;
grant execute on all functions in schema t to authenticated;

insert into t.v (n, id) select n, gen_random_uuid() from unnest(array['dono', 'recepcao', 'prof', 'outro', 'mae', 'estranho']) n;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente and te.tipo in ('uso', 'privacidade');
select t.entrar('dono');
insert into t.v (n, id) values ('A', criar_academia('Academia A', 'Recife', '#22b196', 'Centro'));
select t.sair();
select is((select count(*) from regras_presenca where academia_id = t.id('A')) + (select count(*) from chaves_checkin where academia_id = t.id('A')), 2::bigint, 'a academia nasce com regras e chave do QR');
with v as (insert into vinculos (academia_id, conta_id) select t.id('A'), id from t.v where n in ('recepcao', 'prof', 'outro') returning id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select t.id('A'), v.id, case when x.n = 'recepcao' then 'recepcao' else 'professor' end::papel from v join t.v x on x.id = v.conta_id;
-- Ana é a própria professora; Caio e Lia são filhos da mãe; Davi é adulto sem conta; Eva não é da turma.
with n as (insert into pessoas (academia_id, nome, nascimento) select t.id('A'), x, d::date from (values ('mae', '1985-01-01'), ('ana', '1990-01-01'), ('caio', '2016-01-01'), ('lia', '2018-01-01'), ('davi', '1992-01-01'), ('eva', '1993-01-01'), ('gil', '1994-01-01')) v(x, d) returning id, nome)
  insert into t.v (n, id) select 'p_' || nome, id from n;
insert into alunos (id, academia_id, unidade_id, matricula, inicio) select v.id, t.id('A'), (select id from unidades where academia_id = t.id('A')), row_number() over (order by n), '2026-01-01' from t.v v where n like 'p\_%' and n <> 'p_mae';
insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco) select t.id('A'), t.id(x), t.id('p_mae'), 'Mãe' from unnest(array['p_caio', 'p_lia']) x;
update pessoas set conta_id = t.id('mae') where id = t.id('p_mae');
update pessoas set conta_id = t.id('prof') where id = t.id('p_ana');
insert into turmas (id, academia_id, unidade_id, modalidade_id, nome, vagas, exige_reserva) select gen_random_uuid(), t.id('A'), (select id from unidades where academia_id = t.id('A')), (select id from modalidades where academia_id = t.id('A')), n, v, r from (values ('Kids', 20, false), ('Livre', 1, true)) x(n, v, r);
insert into t.v (n, id) select lower(nome), id from turmas where academia_id = t.id('A');
insert into turma_professores (academia_id, turma_id, vinculo_id) select t.id('A'), id, (select id from vinculos where conta_id = t.id('prof')) from turmas where academia_id = t.id('A');
insert into turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) select t.id('A'), t.id('kids'), t.id(x), 'inscrito', '2026-01-01' from unnest(array['p_ana', 'p_caio', 'p_lia', 'p_davi']) x;
insert into turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) select t.id('A'), t.id('livre'), t.id(x), 'inscrito', '2026-01-01' from unnest(array['p_caio', 'p_lia']) x;
select t.aula('agora', 'kids', -5); select t.aula('tarde', 'kids', -25); select t.aula('cedo', 'kids', 50); select t.aula('fim', 'kids', -90); select t.aula('livre1', 'livre', 10);

-- ------------------------------------------------------------ check-in pelo botão
select t.entrar('mae');
select is(fazer_checkin(t.id('agora'), t.id('p_caio')) ->> 'estado', 'pendente', 'o check-in espera o professor');
select is(t.pres('agora', 'p_caio'), 'pendente,botao,false', 'dentro da tolerância não é atraso');
select is(fazer_checkin(t.id('agora'), t.id('p_caio')) ->> 'estado', 'pendente', 'repetir devolve o mesmo, sem erro');
select is((select count(*) from jsonb_array_elements(meus_checkins(t.id('A'))) x where x ->> 'aula' = t.id('agora')::text), 2::bigint, 'o botão lista os dois filhos');
select is((select x ->> 'motivo' ~ '^Abre às ' from jsonb_array_elements(meus_checkins(t.id('A'))) x where x ->> 'aula' = t.id('cedo')::text limit 1), true, 'antes da hora, diz quando abre');
select throws_matching($$ select fazer_checkin(t.id('cedo'), t.id('p_caio')) $$, 'Abre às', 'antes da hora não aceita');
select throws_ok($$ select fazer_checkin(t.id('fim'), t.id('p_caio')) $$, 'P0001', 'Esta aula já terminou.', 'depois do fim não aceita');
select is(fazer_checkin(t.id('tarde'), t.id('p_lia')) ->> 'atrasado', 'true', 'depois da tolerância marca atraso');
select throws_ok($$ select fazer_checkin(t.id('agora'), t.id('p_davi')) $$, '42501', null, 'não faz check-in de quem não acompanha');
select throws_ok($$ select salvar_chamada(t.id('agora'), t.marca('p_caio', 'confirmada')) $$, '42501', null, 'a família não confirma presença');
select throws_ok($$ select ver_chamada(t.id('agora')) $$, '42501', null, 'a família não vê a chamada');
select throws_ok($$ select codigos_checkin(t.id('agora')) $$, '42501', null, 'a família não gera o QR');
select lives_ok($$ select cancelar_checkin(t.id('agora'), t.id('p_caio')) $$, 'desiste enquanto está pendente');
select is(fazer_checkin(t.id('agora'), t.id('p_caio')) ->> 'estado', 'pendente', 'e pode voltar atrás');
select t.entrar('estranho');
select throws_ok($$ select fazer_checkin(t.id('agora'), t.id('p_caio')) $$, '42501', null, 'estranho não faz check-in');
select is(meus_checkins(t.id('A')), '[]', 'estranho não vê nada');
select throws_ok($$ select ver_presencas(t.id('p_caio'), current_date) $$, '42501', null, 'estranho não vê o calendário');

-- Regras
select t.regra('{"atraso_bloqueia": true}');
select t.sair(); select t.apagar('tarde'); select t.entrar('mae');
select throws_ok($$ select fazer_checkin(t.id('tarde'), t.id('p_lia')) $$, 'P0001', 'Passou do horário de check-in. Fale com o professor.', 'atraso pode bloquear');
select t.regra('{"atraso_bloqueia": false}');
select t.sair(); update alunos set limite_semana = 1 where id = t.id('p_caio'); select t.entrar('mae');
select throws_ok($$ select fazer_checkin(t.id('tarde'), t.id('p_caio')) $$, 'P0001', 'Limite de 1 treino por semana já usado.', 'pendente já conta para o limite');
select is(fazer_checkin(t.id('agora'), t.id('p_caio')) ->> 'estado', 'pendente', 'a mesma aula não conta duas vezes');
select t.sair(); update alunos set limite_semana = null where id = t.id('p_caio'); update alunos set situacao = 'trancado' where id = t.id('p_lia'); select t.entrar('mae');
select throws_ok($$ select fazer_checkin(t.id('tarde'), t.id('p_lia')) $$, 'P0001', 'A matrícula não está ativa. Fale com a recepção.', 'trancado não faz check-in');
select t.sair(); update alunos set situacao = 'ativo' where id = t.id('p_lia'); select t.entrar('mae');

-- Turma com reserva: o check-in pega a vaga, e só se houver.
select is(fazer_checkin(t.id('livre1'), t.id('p_caio')) ->> 'estado', 'pendente', 'sem reserva, o check-in ocupa a vaga livre');
select t.sair();
select is((select situacao::text from reservas where aula_id = t.id('livre1') and aluno_id = t.id('p_caio')), 'confirmada', 'a vaga fica registrada');
select t.entrar('mae');
select throws_ok($$ select fazer_checkin(t.id('livre1'), t.id('p_lia')) $$, 'P0001', 'A aula está cheia.', 'aula cheia não passa da lotação');

-- ------------------------------------------------------------ QR
select t.regra('{"exige_qr": true}');
select is((select x ->> 'estado' from jsonb_array_elements(meus_checkins(t.id('A'))) x where x ->> 'aula' = t.id('agora')::text and x ->> 'aluno' = t.id('p_lia')::text), 'qr', 'o botão pede o QR');
select throws_ok($$ select fazer_checkin(t.id('agora'), t.id('p_lia')) $$, 'P0001', 'Aponte para o QR da aula.', 'só o botão não basta');
select throws_ok($$ select abrir_checkin(t.codigo('agora', 4)) $$, 'P0001', null, 'código de dois minutos atrás não vale');
select throws_ok($$ select abrir_checkin(t.codigo('agora', -1)) $$, 'P0001', null, 'código do futuro não vale');
select throws_ok($$ select abrir_checkin(left(t.codigo('agora'), -1) || 'x') $$, 'P0001', null, 'assinatura errada não vale');
select throws_ok($$ select abrir_checkin(replace(t.codigo('agora'), t.id('agora')::text, t.id('tarde')::text)) $$, 'P0001', null, 'código de uma aula não serve em outra');
select is(jsonb_array_length(abrir_checkin(t.codigo('agora')) -> 'pessoas'), 2, 'o QR mostra os dois filhos');
select is(fazer_checkin(t.id('agora'), t.id('p_lia'), abrir_checkin(t.codigo('agora')) ->> 'passe') ->> 'estado', 'pendente', 'com o QR, faz o check-in');
select is(t.pres('agora', 'p_lia'), 'pendente,qr,false', 'a origem fica registrada');
select throws_ok($$ select fazer_checkin(t.id('tarde'), t.id('p_lia'), t.passe('agora')) $$, 'P0001', null, 'o passe de uma aula não serve em outra');
select throws_ok($$ select fazer_checkin(t.id('agora'), t.id('p_lia'), t.passe('agora', 2)) $$, 'P0001', null, 'passe velho não vale');
insert into t.v (n, txt) values ('passe_mae', t.passe('agora'));
select t.entrar('estranho');
select throws_matching($$ select abrir_checkin(t.codigo('agora')) $$, 'não está ligada', 'quem não é aluno não entra pelo QR');
select t.entrar('prof');
select throws_ok($$ select fazer_checkin(t.id('agora'), t.id('p_ana'), t.txt('passe_mae')) $$, 'P0001', null, 'o passe é de uma conta só');
select is(jsonb_array_length(codigos_checkin(t.id('agora')) -> 'codigos'), 20, 'professor recebe códigos para 10 minutos');
select is(codigos_checkin(t.id('cedo')) ->> 'situacao', 'cedo', 'antes da hora não gera código');
select t.entrar('outro');
select throws_ok($$ select codigos_checkin(t.id('agora')) $$, '42501', null, 'professor de outra turma não gera o QR');
select t.regra('{"exige_qr": false, "confirmacao": "qr"}');
select t.entrar('mae');
select is(fazer_checkin(t.id('agora'), t.id('p_lia'), t.passe('agora')) ->> 'estado', 'confirmada', 'com confirmação pelo QR, entra confirmado');
select is(fazer_checkin(t.id('tarde'), t.id('p_lia')) ->> 'estado', 'pendente', 'e o botão continua esperando o professor');
select t.regra('{"confirmacao": "sempre"}');
select is(fazer_checkin(t.id('tarde'), t.id('p_lia')) ->> 'estado', 'confirmada', 'confirmação automática confirma');
select t.regra('{"confirmacao": "professor"}');

-- ------------------------------------------------------------ chamada
select t.entrar('outro');
select throws_ok($$ select salvar_chamada(t.id('agora'), t.marca('p_caio', 'confirmada')) $$, '42501', null, 'professor de outra turma não faz a chamada');
select t.entrar('prof');
select is(jsonb_array_length(ver_chamada(t.id('agora')) -> 'alunos'), 4, 'a chamada traz a turma toda');
select is(fazer_checkin(t.id('agora'), t.id('p_ana')) ->> 'estado', 'pendente', 'professora que treina faz o próprio check-in');
select is(salvar_chamada(t.id('agora'), t.marca('p_ana', 'confirmada')) #>> '{recusadas,0,motivo}', 'Ninguém responde a própria presença. Peça a outra pessoa da equipe.', 'mas não confirma a própria presença');
select is(salvar_chamada(t.id('agora'), t.marca('p_caio', 'confirmada') || t.marca('p_davi', 'confirmada')) -> 'recusadas', '[]', 'confirma em lote e inclui quem esqueceu');
select is(t.pres('agora', 'p_caio') || ' ' || t.pres('agora', 'p_davi'), 'confirmada,botao,false confirmada,chamada,false', 'guarda a origem de cada um');
select is(salvar_chamada(t.id('agora'), t.marca('p_eva', 'confirmada')) #>> '{recusadas,0,motivo}', 'Este aluno não aparece para você.', 'professor não inclui aluno que não vê');
select is(salvar_chamada(t.id('agora'), t.marca('p_caio', 'recusada', now() - interval '1 hour')) -> 'recusadas', '[]', 'marca antiga chega sem erro');
select is(t.pres('agora', 'p_caio'), 'confirmada,botao,false', 'mas não passa por cima da mais nova');
select salvar_chamada(t.id('agora'), t.marca('p_caio', 'recusada', now() + interval '1 minute'), null, now() + interval '1 minute');
select is(t.pres('agora', 'p_caio'), 'recusada,botao,false', 'relógio adiantado do aparelho é corrigido');
select salvar_chamada(t.id('agora'), t.marca('p_caio', 'limpar') || t.marca('p_davi', 'limpar'));
select is(t.pres('agora', 'p_caio'), 'pendente,botao,false', 'desfazer devolve o check-in para pendente');
select is(t.pres('agora', 'p_davi'), null, 'e tira quem foi incluído na mão');
select throws_ok($$ select salvar_chamada(t.id('agora'), '{}') $$, 'P0001', null, 'recusa chamada malformada');
select t.entrar('recepcao');
select is(salvar_chamada(t.id('agora'), t.marca('p_eva', 'confirmada')) -> 'recusadas', '[]', 'recepção inclui aluno de outra turma');
select is(salvar_chamada(t.id('agora'), t.marca('p_caio', 'confirmada')) -> 'recusadas', '[]', 'recepção confirma');
select throws_ok($$ select mudar_aula(t.id('agora'), true) $$, '42501', null, 'recepção não cancela aula');
select t.entrar('dono');
select throws_matching($$ select mudar_aula(t.id('agora'), true) $$, 'já tem presença confirmada', 'aula com presença não é cancelada');
select lives_ok($$ select mudar_aula(t.id('livre1'), true) $$, 'aula só com pendentes pode ser cancelada');
select is(t.pres('livre1', 'p_caio'), 'cancelada,botao,false', 'e os check-ins dela caem');

select t.entrar('prof');
select lives_ok($$ select salvar_chamada(t.id('agora'), t.marca('p_davi', 'confirmada'), now()) $$, 'encerra');
select lives_ok($$ select salvar_chamada(t.id('agora'), t.marca('p_davi', 'confirmada'), now()) $$, 'reenviar o encerramento não dá erro');
select is(t.pres('agora', 'p_ana'), 'pendente,botao,false', 'o check-in de quem encerra espera outra pessoa');
select throws_ok($$ select salvar_chamada(t.id('agora'), t.marca('p_davi', 'limpar')) $$, 'P0001', 'A chamada já foi encerrada. Reabra para mudar.', 'encerrada não muda');
select t.sair(); delete from presencas where aula_id = t.id('agora') and aluno_id = t.id('p_lia'); select t.entrar('mae');
select throws_ok($$ select fazer_checkin(t.id('agora'), t.id('p_lia')) $$, 'P0001', 'A chamada desta aula já foi encerrada.', 'depois de encerrar não há check-in');
select t.entrar('recepcao');
select lives_ok($$ select reabrir_chamada(t.id('agora')) $$, 'no mesmo dia, reabre');
select is(salvar_chamada(t.id('agora'), t.marca('p_ana', 'confirmada'), now()) -> 'recusadas', '[]', 'outra pessoa confirma a professora');
select t.sair();
select is((select count(*) from auditoria where academia_id = t.id('A') and tabela = 'chamadas'), 3::bigint, 'encerrar e reabrir ficam no histórico');

-- Recusado não insiste.
select t.entrar('prof');
select salvar_chamada(t.id('tarde'), t.marca('p_caio', 'recusada'));
select t.entrar('mae');
select throws_ok($$ select fazer_checkin(t.id('tarde'), t.id('p_caio')) $$, 'P0001', 'O professor não confirmou esta presença. Fale com ele.', 'recusado não tenta de novo');

-- ------------------------------------------------------------ outro dia
select t.sair();
insert into aulas (academia_id, turma_id, data, hora, duracao) select t.id('A'), t.id('kids'), privado.hoje(t.id('A')) - d, '10:00', 60 from unnest(array[2, 9, 16, 30]) d;
insert into t.v (n, id) select 'ha' || (privado.hoje(t.id('A')) - data), id from aulas where turma_id = t.id('kids') and data < privado.hoje(t.id('A')) - 1;
create function t.dia(au text) returns timestamptz language sql security definer as $$ select privado.comeca(a) from public.aulas a where id = t.id(au) $$;
grant execute on all functions in schema t to authenticated;
select t.entrar('prof');
select throws_ok($$ select salvar_chamada(t.id('ha2'), t.marca('p_davi', 'confirmada')) $$, '42501', 'Só quem pode corrigir presenças muda a chamada de outro dia.', 'professor não corrige outro dia');
select lives_ok($$ select salvar_chamada(t.id('ha2'), t.marca('p_davi', 'confirmada', t.dia('ha2'))) $$, 'mas a chamada feita no dia, sem internet, é aceita');
select throws_ok($$ select salvar_chamada(t.id('ha9'), t.marca('p_davi', 'confirmada', t.dia('ha9'))) $$, '42501', null, 'até três dias');
select throws_ok($$ select reabrir_chamada(t.id('ha9')) $$, '42501', null, 'professor não reabre outro dia');
select t.entrar('dono');
select lives_ok($$ select salvar_chamada(t.id('ha9'), t.marca('p_davi', 'confirmada')) $$, 'quem pode corrigir muda outro dia');
select lives_ok($$ select salvar_chamada(t.id('ha16'), t.marca('p_davi', 'confirmada')) $$, 'e mais antigo');
select lives_ok($$ select salvar_chamada(t.id('ha30'), t.marca('p_davi', 'confirmada')) $$, 'e outro mês');
select is((select count(*) from ver_auditoria(t.id('A')) where tabela = 'chamadas' and depois ? 'depois'), 4::bigint, 'chamada fora do dia fica marcada no histórico');

-- ------------------------------------------------------------ consultas
select is(ver_presencas(t.id('p_davi'), current_date) ->> 'total', '5', 'total só com confirmadas');
select is((ver_presencas(t.id('p_davi'), current_date) ->> 'sequencia')::int >= 3, true, 'semanas seguidas de treino');
select t.entrar('prof');
select is(ver_presencas(t.id('p_davi'), current_date) ->> 'limite', null, 'professor vê o calendário do aluno dele');
select throws_ok($$ select definir_limite(t.id('p_davi'), 3) $$, '42501', null, 'professor não muda o limite');
select throws_ok($$ select salvar_regras_presenca(t.id('A'), '{}') $$, '42501', null, 'professor não muda as regras');
select is(jsonb_array_length(presencas_do_dia(t.id('A'), (now() at time zone 'America/Sao_Paulo')::date)) > 0, true, 'professor vê as presenças das aulas dele');
select t.entrar('outro');
select is(presencas_do_dia(t.id('A'), (now() at time zone 'America/Sao_Paulo')::date), '[]', 'e não as das outras');
select throws_ok($$ select ver_presencas(t.id('p_davi'), current_date) $$, '42501', null, 'nem o calendário de quem não é aluno dele');
select t.entrar('mae');
select is(ver_presencas(t.id('p_caio'), current_date) ->> 'total', '1', 'a mãe vê o calendário do filho');
select throws_ok($$ select ver_presencas(t.id('p_davi'), current_date) $$, '42501', null, 'e não o dos outros');
select is((select count(*) from jsonb_array_elements(exportar_meus_dados() -> 'presencas')) > 0, true, 'a exportação inclui as presenças');
select throws_ok($$ select * from presencas $$, '42501', null, 'ninguém lê a tabela direto');
select throws_ok($$ select * from chaves_checkin $$, '42501', null, 'nem a chave do QR');
select t.entrar('recepcao');
select lives_ok($$ select definir_limite(t.id('p_davi'), 3) $$, 'recepção define o limite');
select throws_ok($$ select definir_limite(t.id('p_davi'), 20) $$, 'P0001', null, 'limite fora da faixa');
select t.entrar('dono');
select lives_ok($$ select salvar_regras_presenca(t.id('A'), '{"abre_min": 45, "atraso_min": 10, "atraso_bloqueia": true, "exige_qr": true, "confirmacao": "qr"}') $$, 'dono muda as regras');
select is(ver_regras_presenca(t.id('A')) ->> 'abre_min', '45', 'e elas ficam');
-- Mudar a grade com check-in aberto não quebra.

select * from finish();
rollback;
