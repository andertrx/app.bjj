-- Fase 3.1: check-in, chamada e regras de presença.
-- Como no resto, o app não lê nem grava estas tabelas direto.

create type public.situacao_presenca as enum ('pendente', 'confirmada', 'recusada', 'cancelada');
create type public.origem_presenca as enum ('botao', 'qr', 'chamada');
-- Quem confirma o check-in: o professor, a leitura do QR, ou ninguém precisa confirmar.
create type public.confirmacao_presenca as enum ('professor', 'qr', 'sempre');

create table public.regras_presenca (
  academia_id uuid primary key references public.academias (id),
  abre_min smallint not null default 30 check (abre_min between 0 and 240),
  atraso_min smallint not null default 15 check (atraso_min between 0 and 120),
  atraso_bloqueia boolean not null default false,
  exige_qr boolean not null default false,
  confirmacao public.confirmacao_presenca not null default 'professor'
);
-- Assina o QR da aula. Só o servidor conhece.
create table public.chaves_checkin (
  academia_id uuid primary key references public.academias (id),
  chave bytea not null default extensions.gen_random_bytes(32)
);

create table public.presencas (
  id bigint generated always as identity primary key,
  academia_id uuid not null,
  aula_id uuid not null,
  aluno_id uuid not null,
  situacao public.situacao_presenca not null,
  origem public.origem_presenca not null,
  checkin_em timestamptz, -- nulo: incluído na chamada
  atrasado boolean not null default false,
  decidido_por uuid references public.contas (id) on delete set null,
  decidido_em timestamptz,
  check (situacao <> 'pendente' or checkin_em is not null),
  foreign key (academia_id, aula_id) references public.aulas (academia_id, id),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  unique (aula_id, aluno_id)
);
create index on public.presencas (academia_id, aluno_id);

alter table public.aulas add column chamada_encerrada_em timestamptz, add column chamada_encerrada_por uuid references public.contas (id) on delete set null;
-- Treinos por semana. Nulo = sem limite. Na fase dos planos, o plano preenche.
alter table public.alunos add column limite_semana smallint check (limite_semana between 1 and 14);

do $$
declare t text;
begin
  foreach t in array array['regras_presenca', 'chaves_checkin', 'presencas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.regras_presenca (academia_id) select id from public.academias;
insert into public.chaves_checkin (academia_id) select id from public.academias;
create or replace function privado.nova_academia() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.modalidades (academia_id, nome) values (new.id, 'Jiu-jitsu');
  insert into public.regras_presenca (academia_id) values (new.id);
  insert into public.chaves_checkin (academia_id) values (new.id);
  return null;
end $$;
create trigger auditar after update on public.regras_presenca for each row execute function privado.auditar();

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('presenca.chamada', 'Presença', 'Fazer chamada', 'Confirmar check-ins, no dia da aula. Professor: só nas aulas dele', 30),
  ('presenca.corrigir', 'Presença', 'Corrigir dias anteriores', 'Mudar a presença depois do dia da aula. Professor: só nas aulas dele', 31);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'presenca.chamada', 'sempre'), ('dono', 'presenca.corrigir', 'sempre'),
  ('gestor', 'presenca.chamada', 'ligada'), ('gestor', 'presenca.corrigir', 'ligada'),
  ('recepcao', 'presenca.chamada', 'ligada'), ('recepcao', 'presenca.corrigir', 'desligada'),
  ('professor', 'presenca.chamada', 'ligada'), ('professor', 'presenca.corrigir', 'desligada');

-- ---------------------------------------------------------------- horários e alcance

create function privado.comeca(a public.aulas) returns timestamptz
language sql stable security definer set search_path = '' as $$ select privado.instante(a.academia_id, a.data, a.hora) $$;
create function privado.acaba(a public.aulas) returns timestamptz
language sql stable security definer set search_path = '' as $$ select privado.comeca(a) + make_interval(mins => a.duracao) $$;
create function privado.checkin_abre(a public.aulas) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select privado.comeca(a) - make_interval(mins => abre_min) from public.regras_presenca where academia_id = a.academia_id;
$$;
create function privado.chamada_abre(a public.aulas) returns timestamptz
language sql stable security definer set search_path = '' as $$ select least(privado.checkin_abre(a), privado.comeca(a) - interval '1 hour') $$;
-- O dia da aula, com folga para a que termina perto da meia-noite.
create function privado.chamada_no_prazo(a public.aulas, p_em timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_em >= privado.chamada_abre(a) and p_em < greatest(privado.instante(a.academia_id, a.data + 1, '00:00'), privado.acaba(a) + interval '3 hours');
$$;
create function privado.pode_na_aula(a public.aulas, p_permissao text) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.alcance_total(a.academia_id, p_permissao) or (privado.tem_permissao(a.academia_id, p_permissao) and privado.minha_aula(a.id));
$$;
create function privado.hora_local(p_academia uuid, p_em timestamptz) returns text
language sql stable security definer set search_path = '' as $$
  select to_char(p_em at time zone fuso, case when (p_em at time zone fuso)::date = (now() at time zone fuso)::date then 'HH24:MI' else 'DD/MM "às" HH24:MI' end) from public.academias where id = p_academia;
$$;

-- Como o aluno está ligado à aula: fixo, reserva, espera ou inscrito (falta reservar). Nulo: não é aula dele.
create function privado.lugar_na_aula(a public.aulas, p_aluno uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when i.ok and not t.exige_reserva then 'fixo' when r.situacao = 'confirmada' then 'reserva' when r.situacao = 'espera' then 'espera' when i.ok then 'inscrito' end
  from public.turmas t
  left join public.reservas r on r.aula_id = a.id and r.aluno_id = p_aluno
  cross join lateral (select exists (select 1 from public.turma_alunos ta where ta.turma_id = t.id and ta.aluno_id = p_aluno and ta.situacao = 'inscrito' and ta.desde <= a.data and (ta.ate is null or a.data < ta.ate)) as ok) i
  where t.id = a.turma_id;
$$;

-- Presença de hoje também liga o professor ao aluno que veio treinar.
create or replace function privado.meu_aluno(p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.turma_alunos ta where ta.aluno_id = p_aluno and ta.ate is null and privado.minha_turma(ta.turma_id))
    or exists (select 1 from public.reservas r join public.aulas a on a.id = r.aula_id
      where r.aluno_id = p_aluno and r.situacao <> 'cancelada' and a.data >= privado.hoje(a.academia_id) and privado.minha_aula(a.id))
    or exists (select 1 from public.presencas r join public.aulas a on a.id = r.aula_id
      where r.aluno_id = p_aluno and r.situacao <> 'cancelada' and a.data >= privado.hoje(a.academia_id) and privado.minha_aula(a.id));
$$;

-- Treinos da semana da aula (segunda a domingo), fora a própria aula.
create function privado.treinos_na_semana(p_aluno uuid, p_data date, p_fora uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.presencas p join public.aulas a on a.id = p.aula_id
  where p.aluno_id = p_aluno and p.situacao in ('pendente', 'confirmada') and a.id is distinct from p_fora
    and a.data >= date_trunc('week', p_data)::date and a.data < date_trunc('week', p_data)::date + 7;
$$;

-- ---------------------------------------------------------------- check-in

-- pode | qr (só falta apontar para o QR) | pendente | confirmada | bloqueado, com o motivo pronto para a tela.
create function privado.estado_checkin(a public.aulas, p_aluno uuid, p_qr boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  rg public.regras_presenca;
  p public.presencas;
  al public.alunos;
  lugar text := privado.lugar_na_aula(a, p_aluno);
  m text;
begin
  select * into rg from public.regras_presenca where academia_id = a.academia_id;
  select * into al from public.alunos where id = p_aluno;
  select * into p from public.presencas where aula_id = a.id and aluno_id = p_aluno;
  if p.situacao in ('pendente', 'confirmada') then return jsonb_build_object('estado', p.situacao, 'motivo', null, 'atrasado', p.atrasado, 'veio_do_aluno', p.checkin_em is not null); end if;
  m := case
    when a.situacao = 'cancelada' then 'Esta aula foi cancelada.'
    when p.situacao = 'recusada' then 'O professor não confirmou esta presença. Fale com ele.'
    when al.situacao <> 'ativo' then 'A matrícula não está ativa. Fale com a recepção.'
    when lugar is null then 'Esta aula não é de uma turma sua. Fale com a recepção.'
    when a.chamada_encerrada_em is not null then 'A chamada desta aula já foi encerrada.'
    when now() < privado.checkin_abre(a) then 'Abre às ' || privado.hora_local(a.academia_id, privado.checkin_abre(a)) || '.'
    when now() >= privado.acaba(a) then 'Esta aula já terminou.'
    when rg.atraso_bloqueia and now() > privado.comeca(a) + make_interval(mins => rg.atraso_min) then 'Passou do horário de check-in. Fale com o professor.'
    when lugar = 'espera' then 'Você está na espera desta aula.'
    when lugar = 'inscrito' and (privado.ocupacao(a.id) >= (select vagas from public.turmas where id = a.turma_id) or exists (select 1 from public.reservas where aula_id = a.id and situacao = 'espera')) then 'A aula está cheia.'
    when privado.treinos_na_semana(p_aluno, a.data, a.id) >= al.limite_semana then 'Limite de ' || al.limite_semana || case when al.limite_semana = 1 then ' treino' else ' treinos' end || ' por semana já usado.'
  end;
  if m is not null then return jsonb_build_object('estado', 'bloqueado', 'motivo', m); end if;
  if rg.exige_qr and not p_qr then return jsonb_build_object('estado', 'qr', 'motivo', 'Aponte para o QR da aula.'); end if;
  return jsonb_build_object('estado', 'pode', 'motivo', null);
end $$;

create function privado.assinar(p_academia uuid, p_texto text) returns text
language sql stable security definer set search_path = '' as $$
  select left(encode(extensions.hmac(convert_to(p_texto, 'UTF8'), chave, 'sha256'), 'hex'), 24) from public.chaves_checkin where academia_id = p_academia;
$$;
create function privado.janela(p_segundos integer) returns bigint
language sql stable set search_path = '' as $$ select floor(extract(epoch from now()) / p_segundos)::bigint $$;

-- Passe de poucos minutos para quem leu o QR. Vale só para esta conta e esta aula.
create function privado.passe(a public.aulas, p_janela bigint) returns text
language sql stable security definer set search_path = '' as $$ select privado.assinar(a.academia_id, 'passe:' || a.id || ':' || (select auth.uid()) || ':' || p_janela) $$;

-- Códigos dos próximos minutos, trocados a cada 30 segundos. Uma foto do QR deixa de valer em instantes.
create function public.codigos_checkin(p_aula uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.aulas := privado.aula_para(p_aula, 'presenca.chamada');
  j bigint := privado.janela(30);
begin
  return jsonb_build_object('agora', now(), 'abre', privado.hora_local(a.academia_id, privado.checkin_abre(a)),
    'situacao', case when a.situacao = 'cancelada' then 'cancelada' when a.chamada_encerrada_em is not null then 'encerrada' when now() < privado.checkin_abre(a) then 'cedo' when now() >= privado.acaba(a) then 'terminou' else 'aberto' end,
    'codigos', case when a.situacao = 'agendada' and a.chamada_encerrada_em is null and now() >= privado.checkin_abre(a) and now() < privado.acaba(a) then
      (select jsonb_agg(jsonb_build_object('de', to_timestamp(n * 30), 'codigo', a.id || '_' || n || '_' || privado.assinar(a.academia_id, 'qr:' || a.id || ':' || n)) order by n) from generate_series(j, j + 19) n) else '[]' end);
end $$;

create function public.abrir_checkin(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.aulas;
  n bigint;
begin
  perform privado.exigir_login();
  if p_codigo ~ '^[0-9a-f-]{36}_[0-9]{1,12}_[0-9a-f]{24}$' then
    n := split_part(p_codigo, '_', 2)::bigint;
    select * into a from public.aulas where id = split_part(p_codigo, '_', 1)::uuid;
  end if;
  if a.id is null or n not between privado.janela(30) - 3 and privado.janela(30) or privado.assinar(a.academia_id, 'qr:' || a.id || ':' || n) <> split_part(p_codigo, '_', 3) then
    raise exception 'Este código venceu. Aponte de novo para o QR da aula.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from privado.minhas_pessoas(a.academia_id)) then
    raise exception 'Sua conta não está ligada a um aluno desta academia. Fale com a recepção.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('academia', a.academia_id, 'aula', a.id, 'turma', (select nome from public.turmas where id = a.turma_id), 'hora', to_char(a.hora, 'HH24:MI'), 'passe', privado.passe(a, privado.janela(300)),
    'pessoas', (select jsonb_agg(jsonb_build_object('id', p.id, 'nome', coalesce(p.nome_social, p.nome)) || privado.estado_checkin(a, p.id, true) order by p.nome)
      from privado.minhas_pessoas(a.academia_id) m join public.pessoas p on p.id = m));
end $$;

create function public.fazer_checkin(p_aula uuid, p_aluno uuid, p_passe text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.aulas;
  rg public.regras_presenca;
  e jsonb;
  qr boolean := p_passe is not null;
  sozinho boolean;
begin
  select * into a from public.aulas where id = p_aula;
  if a.id is null or not privado.acompanha(p_aluno) or not exists (select 1 from public.alunos where id = p_aluno and academia_id = a.academia_id and removido_em is null) then perform privado.negar(); end if;
  if qr and p_passe not in (privado.passe(a, privado.janela(300)), privado.passe(a, privado.janela(300) - 1)) then
    raise exception 'Este código venceu. Aponte de novo para o QR da aula.' using errcode = 'P0001';
  end if;
  -- A turma guarda a vaga; o aluno, o limite da semana. Sempre nesta ordem.
  perform 1 from public.turmas where id = a.turma_id for no key update;
  perform 1 from public.alunos where id = p_aluno for no key update;
  select * into a from public.aulas where id = p_aula;
  select * into rg from public.regras_presenca where academia_id = a.academia_id;
  sozinho := rg.confirmacao = 'sempre' or (rg.confirmacao = 'qr' and qr);
  e := privado.estado_checkin(a, p_aluno, qr);
  if e ->> 'estado' = 'confirmada' or (e ->> 'estado' = 'pendente' and not sozinho) then return e; end if;
  if e ->> 'estado' not in ('pode', 'pendente') then raise exception '%', e ->> 'motivo' using errcode = 'P0001'; end if;
  if privado.lugar_na_aula(a, p_aluno) = 'inscrito' then
    insert into public.reservas (academia_id, aula_id, aluno_id, situacao) values (a.academia_id, a.id, p_aluno, 'confirmada')
    on conflict (aula_id, aluno_id) do update set situacao = 'confirmada', pedido_em = clock_timestamp();
  end if;
  insert into public.presencas (academia_id, aula_id, aluno_id, situacao, origem, checkin_em, atrasado, decidido_em)
  values (a.academia_id, a.id, p_aluno, case when sozinho then 'confirmada' else 'pendente' end::public.situacao_presenca, case when qr then 'qr' else 'botao' end::public.origem_presenca,
    now(), now() > privado.comeca(a) + make_interval(mins => rg.atraso_min), case when sozinho then now() end)
  on conflict (aula_id, aluno_id) do update set situacao = excluded.situacao, origem = excluded.origem, decidido_em = excluded.decidido_em, decidido_por = null,
    checkin_em = case when presencas.situacao = 'pendente' then presencas.checkin_em else excluded.checkin_em end,
    atrasado = case when presencas.situacao = 'pendente' then presencas.atrasado else excluded.atrasado end;
  return privado.estado_checkin(a, p_aluno, qr);
end $$;

-- Só enquanto ninguém respondeu.
create function public.cancelar_checkin(p_aula uuid, p_aluno uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.acompanha(p_aluno) then perform privado.negar(); end if;
  update public.presencas set situacao = 'cancelada' where aula_id = p_aula and aluno_id = p_aluno and situacao = 'pendente';
  if not found then raise exception 'O professor já respondeu este check-in.' using errcode = 'P0001'; end if;
end $$;

-- As aulas de hoje da família, prontas para o botão.
create function public.meus_checkins(p_academia uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('aula', a.id, 'turma', t.nome, 'hora', to_char(a.hora, 'HH24:MI'), 'aluno', p.id, 'nome', coalesce(p.nome_social, p.nome)) || privado.estado_checkin(a, p.id, false) order by a.data, a.hora, p.nome), '[]')
  from privado.minhas_pessoas(p_academia) m join public.pessoas p on p.id = m
  join public.aulas a on a.academia_id = p_academia and a.data between privado.hoje(p_academia) - 1 and privado.hoje(p_academia) and a.situacao = 'agendada'
  join public.turmas t on t.id = a.turma_id
  where (privado.acaba(a) > now() and privado.lugar_na_aula(a, m) in ('fixo', 'reserva', 'inscrito'))
    or ((a.data = privado.hoje(p_academia) or privado.acaba(a) > now()) and exists (select 1 from public.presencas x where x.aula_id = a.id and x.aluno_id = m and x.situacao in ('pendente', 'confirmada')));
$$;

-- ---------------------------------------------------------------- chamada

-- p_em: quando a marca foi feita no aparelho. Serve para a chamada que ficou sem internet e chegou depois.
create function privado.exigir_chamada(a public.aulas, p_em timestamptz) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  chama boolean := privado.pode_na_aula(a, 'presenca.chamada');
  corrige boolean := privado.pode_na_aula(a, 'presenca.corrigir');
begin
  if (chama or corrige) is not true then perform privado.negar(); end if;
  if a.situacao = 'cancelada' then raise exception 'Esta aula foi cancelada.' using errcode = 'P0001'; end if;
  if now() < privado.chamada_abre(a) then raise exception 'A chamada abre às %.', privado.hora_local(a.academia_id, privado.chamada_abre(a)) using errcode = 'P0001'; end if;
  if corrige or privado.chamada_no_prazo(a, now()) then return; end if;
  if privado.chamada_no_prazo(a, p_em) and p_em > now() - interval '3 days' then return; end if;
  raise exception 'Só quem pode corrigir presenças muda a chamada de outro dia.' using errcode = '42501';
end $$;

create function privado.registrar_chamada(a public.aulas, p jsonb) returns void
language sql security definer set search_path = '' as $$
  select privado.registrar(a.academia_id, 'chamadas', 'update', (select nome from public.turmas where id = a.turma_id), jsonb_build_object('data', a.data, 'hora', to_char(a.hora, 'HH24:MI')) || p);
$$;

-- Grava as marcas e, se pedido, encerra. Repetir o envio não muda nada.
-- Cada marca: aluno, situacao (confirmada, recusada ou limpar) e em. Entre dois aparelhos, vale a mais nova.
-- p_relogio é a hora do aparelho ao enviar: corrige relógio errado.
create function public.salvar_chamada(p_aula uuid, p_marcas jsonb, p_encerrar timestamptz default null, p_relogio timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.aulas;
  acerto interval := now() - coalesce(p_relogio, now());
  primeira timestamptz;
  x jsonb;
  al public.alunos;
  p public.presencas;
  quando timestamptz;
  alvo text;
  erro text;
  recusadas jsonb := '[]';
  mudou int := 0;
  n int;
begin
  select * into a from public.aulas where id = p_aula;
  if jsonb_typeof(p_marcas) is distinct from 'array' or jsonb_array_length(p_marcas) > 400 then raise exception 'Chamada inválida.' using errcode = 'P0001'; end if;
  select least(now(), coalesce(min((m ->> 'em')::timestamptz), p_encerrar, now()) + acerto) into primeira from jsonb_array_elements(p_marcas) m;
  perform privado.exigir_chamada(a, primeira);
  perform 1 from public.turmas where id = a.turma_id for no key update;
  select * into a from public.aulas where id = p_aula for no key update;
  if a.chamada_encerrada_em is not null then
    -- A resposta do primeiro envio se perdeu no caminho.
    if p_encerrar is not null and a.chamada_encerrada_por = auth.uid() then return jsonb_build_object('recusadas', recusadas); end if;
    raise exception 'A chamada já foi encerrada. Reabra para mudar.' using errcode = 'P0001';
  end if;
  for x in select m from jsonb_array_elements(p_marcas) m order by m ->> 'aluno' loop
    alvo := x ->> 'situacao';
    if alvo not in ('confirmada', 'recusada', 'limpar') or alvo is null then raise exception 'Chamada inválida.' using errcode = 'P0001'; end if;
    quando := least(now(), coalesce((x ->> 'em')::timestamptz + acerto, now()));
    select * into al from public.alunos where id = (x ->> 'aluno')::uuid and academia_id = a.academia_id and removido_em is null;
    select * into p from public.presencas where aula_id = a.id and aluno_id = al.id;
    erro := case
      when al.id is null then 'Aluno não encontrado.'
      when exists (select 1 from public.pessoas where id = al.id and conta_id = auth.uid()) then 'Ninguém responde a própria presença. Peça a outra pessoa da equipe.'
      when p.id is null and privado.lugar_na_aula(a, al.id) is null and not (privado.tem_permissao(a.academia_id, 'alunos.ver') or privado.meu_aluno(al.id)) then 'Este aluno não aparece para você.'
      when alvo = 'confirmada' and al.situacao <> 'ativo' and p.id is null then 'A matrícula não está ativa.' end;
    if erro is not null then
      recusadas := recusadas || jsonb_build_object('aluno', x ->> 'aluno', 'motivo', erro);
      continue;
    end if;
    if p.decidido_em > quando then continue; end if;
    if alvo = 'limpar' then
      if p.checkin_em is null then delete from public.presencas where id = p.id;
      else update public.presencas set situacao = 'pendente', decidido_por = null, decidido_em = null where id = p.id and situacao in ('confirmada', 'recusada'); end if;
    else
      insert into public.presencas (academia_id, aula_id, aluno_id, situacao, origem, decidido_por, decidido_em) values (a.academia_id, a.id, al.id, alvo::public.situacao_presenca, 'chamada', auth.uid(), quando)
      on conflict (aula_id, aluno_id) do update set situacao = excluded.situacao, decidido_por = excluded.decidido_por, decidido_em = excluded.decidido_em
        where presencas.situacao <> excluded.situacao;
    end if;
    get diagnostics n = row_count;
    mudou := mudou + n;
  end loop;
  if p_encerrar is not null then
    -- Quem não foi confirmado fica sem presença. O check-in de quem encerra espera outra pessoa.
    update public.presencas pr set situacao = 'recusada', decidido_por = auth.uid(), decidido_em = now()
      where pr.aula_id = a.id and pr.situacao = 'pendente' and not exists (select 1 from public.pessoas where id = pr.aluno_id and conta_id = auth.uid());
    update public.aulas set chamada_encerrada_em = least(now(), p_encerrar + acerto), chamada_encerrada_por = auth.uid() where id = a.id;
    perform privado.registrar_chamada(a, jsonb_build_object('encerrada', true, 'presentes', (select count(*) from public.presencas where aula_id = a.id and situacao = 'confirmada')));
  end if;
  if mudou > 0 and not privado.chamada_no_prazo(a, now()) then
    perform privado.registrar_chamada(a, jsonb_build_object('mudancas', mudou, 'depois', true));
  end if;
  return jsonb_build_object('recusadas', recusadas);
end $$;

create function public.reabrir_chamada(p_aula uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.aulas;
begin
  select * into a from public.aulas where id = p_aula;
  perform privado.exigir_chamada(a, now());
  update public.aulas set chamada_encerrada_em = null, chamada_encerrada_por = null where id = a.id and chamada_encerrada_em is not null;
  if found then perform privado.registrar_chamada(a, '{"encerrada": false}'); end if;
end $$;

create or replace function privado.resumo_aula(a public.aulas) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'turma_id', t.id, 'turma', t.nome, 'data', a.data, 'hora', to_char(a.hora, 'HH24:MI'), 'duracao', a.duracao,
    'unidade_id', t.unidade_id, 'unidade', u.nome, 'situacao', a.situacao, 'motivo', a.motivo, 'vagas', t.vagas, 'exige_reserva', t.exige_reserva,
    'ocupadas', privado.ocupacao(a.id), 'espera', (select count(*) from public.reservas r where r.aula_id = a.id and r.situacao = 'espera'),
    'substituta', a.substituto_id is not null,
    'professores', case when a.substituto_id is null then privado.nomes_professores(t.id)
      else (select jsonb_build_array(c.nome) from public.vinculos v join public.contas c on c.id = v.conta_id where v.id = a.substituto_id) end,
    'minha', privado.minha_aula(a.id),
    'presentes', (select count(*) from public.presencas p where p.aula_id = a.id and p.situacao = 'confirmada'),
    'pendentes', (select count(*) from public.presencas p where p.aula_id = a.id and p.situacao = 'pendente'),
    'chamada_encerrada', a.chamada_encerrada_em is not null,
    'pode_chamar', a.situacao = 'agendada' and ((privado.pode_na_aula(a, 'presenca.chamada') and privado.chamada_no_prazo(a, now()))
      or (privado.pode_na_aula(a, 'presenca.corrigir') and now() >= privado.chamada_abre(a))),
    'terminou', privado.instante(a.academia_id, a.data, a.hora) + make_interval(mins => a.duracao) < now())
  from public.turmas t join public.unidades u on u.id = t.unidade_id where t.id = a.turma_id;
$$;

create function public.ver_chamada(p_aula uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.aulas;
  hj date;
begin
  select * into a from public.aulas where id = p_aula;
  if (privado.pode_na_aula(a, 'presenca.chamada') or privado.pode_na_aula(a, 'presenca.corrigir')) is not true then perform privado.negar(); end if;
  hj := privado.hoje(a.academia_id);
  return privado.resumo_aula(a) || jsonb_build_object(
    'abre', privado.hora_local(a.academia_id, privado.chamada_abre(a)), 'abre_em', privado.chamada_abre(a),
    'encerrada_por', (select nome from public.contas where id = a.chamada_encerrada_por),
    'idade_min', (select idade_min from public.turmas where id = a.turma_id), 'idade_max', (select idade_max from public.turmas where id = a.turma_id),
    'alunos', (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', coalesce(p.nome_social, p.nome), 'foto', p.foto, 'nascimento', p.nascimento, 'eu', p.conta_id is not distinct from auth.uid(),
        'lugar', privado.lugar_na_aula(a, p.id), 'situacao', pr.situacao, 'origem', pr.origem, 'atrasado', coalesce(pr.atrasado, false), 'checkin', pr.checkin_em,
        'treinos30', (select count(*) from public.presencas q join public.aulas b on b.id = q.aula_id where q.aluno_id = p.id and q.situacao = 'confirmada' and b.data between hj - 29 and hj),
        'ultimo', (select max(b.data) from public.presencas q join public.aulas b on b.id = q.aula_id where q.aluno_id = p.id and q.situacao = 'confirmada' and b.id <> a.id and b.data <= hj),
        'alerta', case when privado.tem_permissao(a.academia_id, 'saude.alerta') or privado.minha_aula(a.id) then (select alerta from public.aluno_saude where aluno_id = p.id) end
      ) order by lower(extensions.unaccent(coalesce(p.nome_social, p.nome))), p.id), '[]')
      from (
        select ta.aluno_id from public.turma_alunos ta join public.turmas t on t.id = ta.turma_id and not t.exige_reserva
          where ta.turma_id = a.turma_id and ta.situacao = 'inscrito' and ta.desde <= a.data and (ta.ate is null or a.data < ta.ate)
        union select r.aluno_id from public.reservas r where r.aula_id = a.id and r.situacao <> 'cancelada'
        union select q.aluno_id from public.presencas q where q.aula_id = a.id and q.situacao <> 'cancelada'
      ) x join public.pessoas p on p.id = x.aluno_id left join public.presencas pr on pr.aula_id = a.id and pr.aluno_id = p.id and pr.situacao <> 'cancelada'));
end $$;

-- ---------------------------------------------------------------- aula cancelada

create or replace function privado.ajustar_aulas(p_academia uuid, p_turma uuid, p_ate date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  hj date := privado.hoje(p_academia);
  agora timestamp := (select now() at time zone fuso from public.academias where id = p_academia);
  fim date := least(greatest(hj + 28, coalesce(p_ate, hj)), hj + 70);
  fora uuid[];
begin
  -- 1. O que saiu da grade: some se ninguém reservou; senão fica cancelada, para a pessoa saber.
  fora := array(
    select a.id from public.aulas a join public.turmas t on t.id = a.turma_id
    where a.academia_id = p_academia and (p_turma is null or a.turma_id = p_turma) and a.data + a.hora > agora
      and (not t.ativa or not exists (select 1 from public.turma_horarios h where h.turma_id = a.turma_id and h.dia = extract(dow from a.data) and h.hora = a.hora)));
  delete from public.reservas r where r.aula_id = any (fora) and r.situacao = 'cancelada'
    and not exists (select 1 from public.reservas o where o.aula_id = r.aula_id and o.situacao <> 'cancelada');
  delete from public.aulas a where a.id = any (fora) and not exists (select 1 from public.reservas r where r.aula_id = a.id)
    and not exists (select 1 from public.presencas p where p.aula_id = a.id);
  update public.aulas a set situacao = 'cancelada', cancelada_por = 'grade', motivo = 'A grade mudou' where a.id = any (fora) and a.situacao = 'agendada';
  -- 2. O que voltou para a grade.
  update public.aulas a set situacao = 'agendada', cancelada_por = null, motivo = null
    where a.academia_id = p_academia and (p_turma is null or a.turma_id = p_turma) and a.data + a.hora > agora
      and a.cancelada_por = 'grade' and a.id <> all (fora);
  -- 3. Duração nova e aulas que faltam.
  insert into public.aulas (academia_id, turma_id, data, hora, duracao)
    select h.academia_id, h.turma_id, d::date, h.hora, h.duracao
    from public.turma_horarios h join public.turmas t on t.id = h.turma_id and t.ativa
    cross join generate_series(hj, fim, interval '1 day') d
    where h.academia_id = p_academia and (p_turma is null or h.turma_id = p_turma)
      and extract(dow from d) = h.dia and d::date + h.hora > agora
  on conflict (turma_id, data, hora) do update set duracao = excluded.duracao where aulas.duracao <> excluded.duracao;
  -- 4. Feriados. Não mexe no que uma pessoa cancelou.
  update public.aulas a set situacao = 'agendada', cancelada_por = null, motivo = null
    from public.turmas t where t.id = a.turma_id and a.academia_id = p_academia and (p_turma is null or a.turma_id = p_turma)
      and a.data + a.hora > agora and a.cancelada_por = 'feriado'
      and not exists (select 1 from public.feriados f where f.academia_id = p_academia and f.data = a.data and (f.unidade_id is null or f.unidade_id = t.unidade_id));
  update public.aulas a set situacao = 'cancelada', cancelada_por = 'feriado', motivo = f.nome
    from public.turmas t, public.feriados f where t.id = a.turma_id and a.academia_id = p_academia and (p_turma is null or a.turma_id = p_turma)
      and a.data + a.hora > agora and a.situacao = 'agendada'
      and f.academia_id = p_academia and f.data = a.data and (f.unidade_id is null or f.unidade_id = t.unidade_id);
end $$;

create function privado.cancelou_aula() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.presencas where aula_id = new.id and situacao = 'confirmada') then
    raise exception 'A aula de % às % já tem presença confirmada e não pode ser cancelada.', to_char(new.data, 'DD/MM'), to_char(new.hora, 'HH24:MI') using errcode = 'P0001';
  end if;
  update public.presencas set situacao = 'cancelada' where aula_id = new.id and situacao = 'pendente';
  return new;
end $$;
create trigger cancelou_aula before update of situacao on public.aulas
  for each row when (old.situacao = 'agendada' and new.situacao = 'cancelada') execute function privado.cancelou_aula();

-- ---------------------------------------------------------------- consultas

-- Calendário do mês, total e sequência. Para a família e para a equipe.
create function public.ver_presencas(p_aluno uuid, p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.alunos;
  hj date;
  ini date := date_trunc('month', p_mes)::date;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null or not privado.acompanha(a.id) then a := privado.aluno_para(p_aluno, 'alunos.ver'); end if;
  hj := privado.hoje(a.academia_id);
  return jsonb_build_object(
    'treinos', (select coalesce(jsonb_agg(jsonb_build_object('aula', b.id, 'data', b.data, 'hora', to_char(b.hora, 'HH24:MI'), 'turma', t.nome, 'situacao', p.situacao, 'atrasado', p.atrasado) order by b.data, b.hora), '[]')
      from public.presencas p join public.aulas b on b.id = p.aula_id join public.turmas t on t.id = b.turma_id
      where p.aluno_id = a.id and p.situacao in ('pendente', 'confirmada') and b.data >= ini and b.data < ini + interval '1 month'),
    'total', (select count(*) from public.presencas where aluno_id = a.id and situacao = 'confirmada'),
    'semana', privado.treinos_na_semana(a.id, hj), 'limite', a.limite_semana,
    -- Semanas seguidas com treino. A semana atual só conta depois do primeiro.
    'sequencia', (select count(*) from (
      select s, row_number() over (order by s desc) as n, max(s) over () as ultima from (select distinct date_trunc('week', b.data)::date as s from public.presencas p join public.aulas b on b.id = p.aula_id where p.aluno_id = a.id and p.situacao = 'confirmada' and b.data <= hj) w
    ) z where z.ultima >= date_trunc('week', hj)::date - 7 and z.s = z.ultima - 7 * (z.n - 1)::int));
end $$;

-- Lista por trás do número do painel. Professor: só as aulas dele.
create function public.presencas_do_dia(p_academia uuid, p_data date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'presenca.chamada');
  return (select coalesce(jsonb_agg(jsonb_build_object('aula', a.id, 'turma', t.nome, 'hora', to_char(a.hora, 'HH24:MI'), 'encerrada', a.chamada_encerrada_em is not null,
      'alunos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', coalesce(p.nome_social, p.nome), 'situacao', pr.situacao, 'atrasado', pr.atrasado) order by p.nome), '[]')
        from public.presencas pr join public.pessoas p on p.id = pr.aluno_id where pr.aula_id = a.id and pr.situacao in ('pendente', 'confirmada'))) order by a.hora, t.nome), '[]')
    from public.aulas a join public.turmas t on t.id = a.turma_id where a.academia_id = p_academia and a.data = p_data and a.situacao = 'agendada' and privado.pode_na_aula(a, 'presenca.chamada'));
end $$;

create function public.ver_regras_presenca(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'academia.editar');
  return (select to_jsonb(r) - 'academia_id' from public.regras_presenca r where academia_id = p_academia);
end $$;

create function public.salvar_regras_presenca(p_academia uuid, p_regras jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'academia.editar');
  update public.regras_presenca set abre_min = (p_regras ->> 'abre_min')::smallint, atraso_min = (p_regras ->> 'atraso_min')::smallint, atraso_bloqueia = (p_regras ->> 'atraso_bloqueia')::boolean,
    exige_qr = (p_regras ->> 'exige_qr')::boolean, confirmacao = (p_regras ->> 'confirmacao')::public.confirmacao_presenca where academia_id = p_academia;
end $$;

create function public.definir_limite(p_aluno uuid, p_limite integer) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'alunos.editar');
begin
  if p_limite not between 1 and 14 then raise exception 'Informe de 1 a 14 treinos por semana.' using errcode = 'P0001'; end if;
  update public.alunos set limite_semana = p_limite where id = a.id and limite_semana is distinct from p_limite;
end $$;

alter function public.exportar_meus_dados() set schema privado;
alter function privado.exportar_meus_dados() rename to exportar_com_fichas;
create function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_fichas() || jsonb_build_object('presencas', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'aluno', p.nome, 'turma', t.nome, 'data', a.data, 'hora', a.hora, 'situacao', pr.situacao, 'checkin_em', pr.checkin_em) order by a.data, a.hora), '[]')
    from public.presencas pr join public.pessoas p on p.id = pr.aluno_id join public.aulas a on a.id = pr.aula_id join public.turmas t on t.id = a.turma_id join public.academias ac on ac.id = pr.academia_id
    where p.conta_id = (select auth.uid()) or ((p.conta_id is null or privado.menor(p.id)) and exists (select 1 from public.responsabilidades r join public.pessoas rp on rp.id = r.responsavel_id where r.aluno_id = p.id and rp.conta_id = (select auth.uid())))));
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text) to anon;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.eh_membro(uuid), privado.tem_permissao(uuid, text), privado.academia_do_arquivo(text),
  privado.envia_arquivo(text), privado.le_arquivo(text, text), privado.apaga_arquivo(text, text) to authenticated;
