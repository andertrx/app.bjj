-- Fase 2.2: turmas, grade, aulas, inscrições, reservas e feriados.
-- Como nos alunos, o app não lê estas tabelas direto.

create type public.situacao_inscricao as enum ('inscrito', 'espera');
create type public.situacao_aula as enum ('agendada', 'cancelada');
create type public.situacao_reserva as enum ('confirmada', 'espera', 'cancelada');

create table public.modalidades (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  nome text not null check (char_length(btrim(nome)) between 2 and 40),
  unique (academia_id, id),
  unique (academia_id, nome)
);
insert into public.modalidades (academia_id, nome) select id, 'Jiu-jitsu' from public.academias;

create table public.turmas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  unidade_id uuid not null,
  modalidade_id uuid not null,
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  vagas smallint not null check (vagas between 1 and 300),
  idade_min smallint check (idade_min between 0 and 120),
  idade_max smallint check (idade_max between 0 and 120),
  -- Não: inscritos têm lugar garantido em toda aula. Sim: cada aula é reservada uma a uma.
  exige_reserva boolean not null default false,
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  check (idade_min <= idade_max),
  foreign key (academia_id, unidade_id) references public.unidades (academia_id, id),
  foreign key (academia_id, modalidade_id) references public.modalidades (academia_id, id),
  unique (academia_id, id)
);
create unique index turma_nome_unico on public.turmas (academia_id, unidade_id, lower(btrim(nome))) where ativa;

create table public.turma_professores (
  academia_id uuid not null,
  turma_id uuid not null,
  vinculo_id uuid not null,
  primary key (turma_id, vinculo_id),
  foreign key (academia_id, turma_id) references public.turmas (academia_id, id),
  foreign key (academia_id, vinculo_id) references public.vinculos (academia_id, id) on delete cascade
);
create index on public.turma_professores (academia_id, vinculo_id);

create table public.turma_horarios (
  academia_id uuid not null,
  turma_id uuid not null,
  dia smallint not null check (dia between 0 and 6), -- 0 = domingo
  hora time not null,
  duracao smallint not null check (duracao between 15 and 300),
  primary key (turma_id, dia, hora),
  foreign key (academia_id, turma_id) references public.turmas (academia_id, id)
);
create index on public.turma_horarios (academia_id);

create table public.turma_alunos (
  id bigint generated always as identity primary key,
  academia_id uuid not null,
  turma_id uuid not null,
  aluno_id uuid not null,
  situacao public.situacao_inscricao not null,
  desde date not null,
  ate date, -- primeiro dia em que já não participa
  foreign key (academia_id, turma_id) references public.turmas (academia_id, id),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id)
);
create unique index inscricao_unica on public.turma_alunos (turma_id, aluno_id) where ate is null;
create index on public.turma_alunos (academia_id, aluno_id);

create table public.feriados (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  unidade_id uuid, -- nulo = todas
  data date not null,
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  foreign key (academia_id, unidade_id) references public.unidades (academia_id, id),
  unique nulls not distinct (academia_id, data, unidade_id)
);

-- Cada aula guarda a própria data, hora e duração: mudar a grade não altera o passado.
create table public.aulas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  turma_id uuid not null,
  data date not null,
  hora time not null,
  duracao smallint not null,
  substituto_id uuid,
  situacao public.situacao_aula not null default 'agendada',
  motivo text check (char_length(motivo) <= 200),
  cancelada_por text check (cancelada_por in ('pessoa', 'feriado', 'grade')),
  check ((situacao = 'cancelada') = (cancelada_por is not null)),
  foreign key (academia_id, turma_id) references public.turmas (academia_id, id),
  foreign key (academia_id, substituto_id) references public.vinculos (academia_id, id) on delete set null (substituto_id),
  unique (academia_id, id),
  unique (turma_id, data, hora)
);
create index on public.aulas (academia_id, data);

create table public.reservas (
  id bigint generated always as identity primary key,
  academia_id uuid not null,
  aula_id uuid not null,
  aluno_id uuid not null,
  situacao public.situacao_reserva not null,
  pedido_em timestamptz not null default clock_timestamp(),
  foreign key (academia_id, aula_id) references public.aulas (academia_id, id),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  unique (aula_id, aluno_id)
);
create index on public.reservas (academia_id, aluno_id);

do $$
declare t text;
begin
  foreach t in array array['modalidades', 'turmas', 'turma_professores', 'turma_horarios', 'turma_alunos', 'feriados', 'aulas', 'reservas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create function privado.nova_academia() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.modalidades (academia_id, nome) values (new.id, 'Jiu-jitsu');
  return null;
end $$;
create trigger nova_academia after insert on public.academias for each row execute function privado.nova_academia();

-- ---------------------------------------------------------------- permissões

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('turmas.gerenciar', 'Turmas', 'Gerenciar turmas e grade', 'Criar turmas, mudar horários, professores e feriados', 20),
  ('aulas.gerenciar', 'Turmas', 'Cancelar aula e trocar professor', 'Professor: só nas aulas dele', 21),
  ('reservas.gerenciar', 'Turmas', 'Inscrever e reservar', 'Colocar e retirar alunos. Professor: só nas turmas dele', 22);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'turmas.gerenciar', 'sempre'), ('dono', 'aulas.gerenciar', 'sempre'), ('dono', 'reservas.gerenciar', 'sempre'),
  ('gestor', 'turmas.gerenciar', 'ligada'), ('gestor', 'aulas.gerenciar', 'ligada'), ('gestor', 'reservas.gerenciar', 'ligada'),
  ('recepcao', 'turmas.gerenciar', 'desligada'), ('recepcao', 'aulas.gerenciar', 'desligada'), ('recepcao', 'reservas.gerenciar', 'ligada'),
  ('professor', 'aulas.gerenciar', 'desligada'), ('professor', 'reservas.gerenciar', 'ligada');

-- A permissão vale para a academia toda, ou só para as turmas da própria pessoa?
-- Vale para tudo quando vem de uma função que não seja a de professor.
create function privado.alcance_total(p_academia uuid, p_permissao text) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.tem_permissao(p_academia, p_permissao) and exists (
    select 1 from public.vinculos v
    join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel <> 'professor'
    join public.permissoes_padrao pd on pd.papel = vp.papel and pd.permissao = p_permissao
    left join public.papel_permissoes pp on pp.academia_id = v.academia_id and pp.papel = vp.papel and pp.permissao = p_permissao
    left join public.vinculo_permissoes ex on ex.vinculo_id = v.id and ex.permissao = p_permissao
    where v.academia_id = p_academia and v.conta_id = (select auth.uid())
      and (pd.modo = 'sempre' or coalesce(ex.permitido, pp.permitido, pd.modo = 'ligada'))
  );
$$;

create function privado.minha_turma(p_turma uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.turma_professores tp
    join public.vinculos v on v.id = tp.vinculo_id and v.conta_id = (select auth.uid())
    join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel = 'professor'
    where tp.turma_id = p_turma and privado.eh_membro(tp.academia_id)
  );
$$;

-- Com substituto, a aula é dele e também do titular.
create function privado.minha_aula(p_aula uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.aulas a where a.id = p_aula and (privado.minha_turma(a.turma_id) or exists (
      select 1 from public.vinculos v join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel = 'professor'
      where v.id = a.substituto_id and v.conta_id = (select auth.uid()) and privado.eh_membro(a.academia_id)))
  );
$$;

create function privado.meu_aluno(p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.turma_alunos ta where ta.aluno_id = p_aluno and ta.ate is null and privado.minha_turma(ta.turma_id))
    or exists (select 1 from public.reservas r join public.aulas a on a.id = r.aula_id
      where r.aluno_id = p_aluno and r.situacao <> 'cancelada' and a.data >= privado.hoje(a.academia_id) and privado.minha_aula(a.id));
$$;

create function privado.negar() returns void language plpgsql stable set search_path = '' as $$
begin
  raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501';
end $$;

create function privado.turma_para(p_turma uuid, p_permissao text) returns public.turmas
language plpgsql stable security definer set search_path = '' as $$
declare t public.turmas;
begin
  select * into t from public.turmas where id = p_turma;
  if not (privado.alcance_total(t.academia_id, p_permissao)
    or (privado.tem_permissao(t.academia_id, p_permissao) and privado.minha_turma(t.id))) is true then perform privado.negar(); end if;
  return t;
end $$;

create function privado.aula_para(p_aula uuid, p_permissao text) returns public.aulas
language plpgsql stable security definer set search_path = '' as $$
declare a public.aulas;
begin
  select * into a from public.aulas where id = p_aula;
  if not (privado.alcance_total(a.academia_id, p_permissao)
    or (privado.tem_permissao(a.academia_id, p_permissao) and privado.minha_aula(a.id))) is true then perform privado.negar(); end if;
  return a;
end $$;

-- ---------------------------------------------------------------- professor vê os alunos das turmas dele

create or replace function privado.aluno_para(p_aluno uuid, p_permissao text) returns public.alunos
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno;
  if p_permissao = 'alunos.ver' and privado.meu_aluno(a.id) then return a; end if;
  perform privado.exigir_permissao(a.academia_id, p_permissao);
  return a;
end $$;

create or replace function public.apagar_anotacao(p_anotacao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.aluno_observacoes;
begin
  select * into o from public.aluno_observacoes where id = p_anotacao;
  perform privado.aluno_para(o.aluno_id, 'alunos.ver');
  if o.autor is distinct from auth.uid() and not privado.tem_papel(o.academia_id, 'dono') then
    raise exception 'Só quem escreveu ou o dono pode apagar.' using errcode = '42501';
  end if;
  delete from public.aluno_observacoes where id = o.id;
end $$;

create or replace function public.listar_alunos(p_academia uuid, p_busca text default '', p_situacao public.situacao_aluno default null, p_unidade uuid default null, p_pular integer default 0)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  b text := lower(extensions.unaccent(btrim(coalesce(p_busca, ''))));
  todos boolean := privado.tem_permissao(p_academia, 'alunos.ver');
begin
  if not todos and not privado.tem_papel(p_academia, 'professor') then perform privado.negar(); end if;
  return (
    with achados as (
      select a.id, a.matricula, a.situacao, coalesce(p.nome_social, p.nome) as nome, p.nascimento, u.nome as unidade
      from public.alunos a join public.pessoas p on p.id = a.id join public.unidades u on u.id = a.unidade_id
      where a.academia_id = p_academia and (p_unidade is null or a.unidade_id = p_unidade)
        and (todos or privado.meu_aluno(a.id))
        and (b = '' or a.matricula::text = b
          or position(b in lower(extensions.unaccent(p.nome || ' ' || coalesce(p.nome_social, '')))) > 0
          or exists (select 1 from public.responsabilidades r join public.pessoas rp on rp.id = r.responsavel_id
                     where r.aluno_id = a.id and position(b in lower(extensions.unaccent(rp.nome))) > 0))
    ), pagina as (
      select * from achados where p_situacao is null or situacao = p_situacao
      order by lower(extensions.unaccent(nome)), id limit 50 offset greatest(p_pular, 0)
    )
    select jsonb_build_object(
      'contagem', (select jsonb_build_object('ativo', count(*) filter (where situacao = 'ativo'),
        'trancado', count(*) filter (where situacao = 'trancado'), 'inativo', count(*) filter (where situacao = 'inativo')) from achados),
      'alunos', coalesce((select jsonb_agg(to_jsonb(pagina) order by lower(extensions.unaccent(nome)), id) from pagina), '[]')
    )
  );
end $$;

-- ---------------------------------------------------------------- histórico

create trigger auditar after insert or update or delete on public.turmas for each row execute function privado.auditar();
create trigger auditar after insert or update or delete on public.feriados for each row execute function privado.auditar();

-- Para ações que mexem em várias linhas: um registro por ação, não um por linha.
create function privado.registrar(p_academia uuid, p_tabela text, p_acao text, p_alvo text, p_depois jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.auditoria (academia_id, conta_id, tabela, acao, alvo, depois) values (p_academia, auth.uid(), p_tabela, p_acao, p_alvo, p_depois);
$$;

create or replace function public.ver_auditoria(p_academia uuid, p_antes_de bigint default null)
returns table (id bigint, quem text, tabela text, acao text, alvo text, antes jsonb, depois jsonb, criado_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare ve_alunos boolean := privado.tem_permissao(p_academia, 'alunos.ver');
begin
  perform privado.exigir_permissao(p_academia, 'auditoria.ver');
  return query
  select a.id,
    case when a.conta_id is null then 'Sistema'
      when a.tabela = 'academias' and a.depois ? 'situacao' and exists (select 1 from public.administradores_plataforma ap where ap.conta_id = a.conta_id)
        and not exists (select 1 from public.vinculos v where v.conta_id = a.conta_id and v.academia_id = a.academia_id) then 'Administração da plataforma'
      else coalesce(c.nome, 'Conta excluída') end,
    a.tabela, a.acao,
    case
      when a.tabela in ('vinculos', 'vinculo_papeis', 'vinculo_permissoes')
        then coalesce((select x.nome from public.contas x where x.id::text = a.alvo), 'Conta excluída')
      when a.tabela in ('pessoas', 'pessoa_privado', 'alunos', 'responsabilidades', 'turma_alunos')
        then case when ve_alunos then coalesce((select coalesce(p.nome_social, p.nome) from public.pessoas p where p.id::text = a.alvo and p.academia_id = p_academia), 'pessoa removida') else 'uma pessoa' end
      else a.alvo end,
    a.antes, a.depois, a.criado_em
  from public.auditoria a left join public.contas c on c.id = a.conta_id
  where a.academia_id = p_academia and (p_antes_de is null or a.id < p_antes_de)
  order by a.id desc limit 50;
end $$;

-- ---------------------------------------------------------------- regras internas

create function privado.instante(p_academia uuid, p_data date, p_hora time) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (p_data + p_hora) at time zone fuso from public.academias where id = p_academia;
$$;

-- Quem ocupa lugar na aula.
create function privado.ocupacao(p_aula uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.reservas r where r.aula_id = a.id and r.situacao = 'confirmada'
      and (t.exige_reserva or not exists (select 1 from public.turma_alunos ta where ta.turma_id = t.id and ta.aluno_id = r.aluno_id
        and ta.situacao = 'inscrito' and ta.desde <= a.data and (ta.ate is null or a.data < ta.ate))))::int
    + case when t.exige_reserva then 0 else (select count(*) from public.turma_alunos ta where ta.turma_id = t.id
        and ta.situacao = 'inscrito' and ta.desde <= a.data and (ta.ate is null or a.data < ta.ate))::int end
  from public.aulas a join public.turmas t on t.id = a.turma_id where a.id = p_aula;
$$;

-- Deixa as aulas futuras iguais à grade. Pode rodar quantas vezes for preciso.
-- p_turma nulo = academia toda. Quem chama já travou a academia.
create function privado.ajustar_aulas(p_academia uuid, p_turma uuid, p_ate date default null) returns void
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
  delete from public.aulas a where a.id = any (fora) and not exists (select 1 from public.reservas r where r.aula_id = a.id);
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

-- Chama quem está na espera, por ordem de pedido, enquanto houver lugar. Devolve os nomes.
create function privado.chamar_espera_aula(p_aula uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v int := (select t.vagas from public.aulas a join public.turmas t on t.id = a.turma_id where a.id = p_aula);
  r record;
  nomes text[] := '{}';
begin
  for r in select x.id, coalesce(p.nome_social, p.nome) as nome from public.reservas x join public.pessoas p on p.id = x.aluno_id
    where x.aula_id = p_aula and x.situacao = 'espera' order by x.pedido_em, x.id loop
    exit when privado.ocupacao(p_aula) >= v;
    update public.reservas set situacao = 'confirmada' where id = r.id;
    nomes := nomes || r.nome;
  end loop;
  return nomes;
end $$;

create function privado.aulas_futuras(p_turma uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.id from public.aulas a where a.turma_id = p_turma and privado.instante(a.academia_id, a.data, a.hora) > now() order by a.data, a.hora;
$$;

-- Cabe mais um inscrito fixo? Conta a turma e cada aula futura, que pode ter reservas avulsas.
create function privado.cabe_inscrito(p_turma uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select t.exige_reserva or (
    (select count(*) from public.turma_alunos where turma_id = t.id and situacao = 'inscrito' and ate is null) < t.vagas
    and not exists (select 1 from privado.aulas_futuras(t.id) f where privado.ocupacao(f) >= t.vagas))
  from public.turmas t where t.id = p_turma;
$$;

create function privado.efetivar_inscricao(p_turma uuid, p_aluno uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.turma_alunos set situacao = 'inscrito' where turma_id = p_turma and aluno_id = p_aluno and ate is null;
  -- Quem passa a ter lugar fixo não precisa mais da reserva avulsa.
  if not (select exige_reserva from public.turmas where id = p_turma) then
    update public.reservas set situacao = 'cancelada' where aluno_id = p_aluno and situacao <> 'cancelada'
      and aula_id in (select privado.aulas_futuras(p_turma));
  end if;
end $$;

-- Depois que abre lugar: primeiro a espera da turma, depois a de cada aula.
create function privado.chamar_espera_turma(p_turma uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  f uuid;
  nomes text[] := '{}';
begin
  for r in select ta.aluno_id, coalesce(p.nome_social, p.nome) as nome from public.turma_alunos ta join public.pessoas p on p.id = ta.aluno_id
    where ta.turma_id = p_turma and ta.situacao = 'espera' and ta.ate is null order by ta.id loop
    exit when not privado.cabe_inscrito(p_turma);
    perform privado.efetivar_inscricao(p_turma, r.aluno_id);
    nomes := nomes || r.nome;
  end loop;
  for f in select privado.aulas_futuras(p_turma) loop
    nomes := nomes || privado.chamar_espera_aula(f);
  end loop;
  return array(select distinct unnest(nomes));
end $$;

create function privado.conferir_aluno_turma(p_turma public.turmas, p_aluno uuid, p_fora_da_idade boolean) returns void
language plpgsql stable security definer set search_path = '' as $$
declare anos int;
begin
  if not exists (select 1 from public.alunos where id = p_aluno and academia_id = p_turma.academia_id)
    or not (privado.tem_permissao(p_turma.academia_id, 'alunos.ver') or privado.meu_aluno(p_aluno)) then
    raise exception 'Aluno não encontrado.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.alunos where id = p_aluno and situacao = 'ativo') then
    raise exception 'A matrícula deste aluno não está ativa.' using errcode = 'P0001';
  end if;
  if not p_turma.ativa then raise exception 'Esta turma está desativada.' using errcode = 'P0001'; end if;
  select extract(year from age(privado.hoje(p_turma.academia_id), nascimento)) into anos from public.pessoas where id = p_aluno;
  if not p_fora_da_idade and (anos < p_turma.idade_min or anos > p_turma.idade_max) then
    raise exception 'O aluno está fora da faixa de idade da turma.' using errcode = 'P0001';
  end if;
end $$;

-- ---------------------------------------------------------------- ações: turmas

create function public.salvar_turma(p_academia uuid, p_turma uuid, p_dados jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  tu uuid := p_turma;
  uni uuid := privado.texto(p_dados, 'unidade_id')::uuid;
  n_vagas int := privado.texto(p_dados, 'vagas')::int;
  res boolean := coalesce((p_dados ->> 'exige_reserva')::boolean, false);
  antes text;
  f uuid;
begin
  perform privado.exigir_permissao(p_academia, 'turmas.gerenciar');
  perform 1 from public.academias where id = p_academia for no key update;
  if not exists (select 1 from public.unidades where id = uni and academia_id = p_academia
      and (ativa or exists (select 1 from public.turmas where id = p_turma and unidade_id = uni))) then
    raise exception 'Escolha uma unidade ativa.' using errcode = 'P0001';
  end if;
  if coalesce(jsonb_array_length(p_dados -> 'horarios'), 0) = 0 then raise exception 'Informe ao menos um horário.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_dados -> 'horarios') > 50 then raise exception 'Horários demais para uma turma.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.turmas where academia_id = p_academia and unidade_id = uni and ativa and id is distinct from p_turma
      and lower(btrim(nome)) = lower(privado.texto(p_dados, 'nome'))) then
    raise exception 'Já existe uma turma com este nome nesta unidade.' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements_text(coalesce(p_dados -> 'professores', '[]')) x
      where not exists (select 1 from public.vinculos v join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel = 'professor'
        where v.id = x::uuid and v.academia_id = p_academia and v.ativo)) then
    raise exception 'Escolha professores ativos da equipe.' using errcode = 'P0001';
  end if;

  if tu is null then
    insert into public.turmas (academia_id, unidade_id, modalidade_id, nome, vagas, idade_min, idade_max, exige_reserva)
    values (p_academia, uni, (select id from public.modalidades where academia_id = p_academia order by nome limit 1), privado.texto(p_dados, 'nome'), n_vagas,
      privado.texto(p_dados, 'idade_min')::int, privado.texto(p_dados, 'idade_max')::int, res) returning id into tu;
  else
    update public.turmas set unidade_id = uni, nome = privado.texto(p_dados, 'nome'), vagas = n_vagas,
      idade_min = privado.texto(p_dados, 'idade_min')::int, idade_max = privado.texto(p_dados, 'idade_max')::int, exige_reserva = res
    where id = tu and academia_id = p_academia;
    if not found then raise exception 'Turma não encontrada.' using errcode = 'P0001'; end if;
    select (select string_agg(h::text, '') from (select dia, hora, duracao from public.turma_horarios where turma_id = tu order by 1, 2) h)
      || coalesce((select string_agg(vinculo_id::text, '' order by vinculo_id) from public.turma_professores where turma_id = tu), '') into antes;
  end if;

  delete from public.turma_professores where turma_id = tu;
  insert into public.turma_professores (academia_id, turma_id, vinculo_id)
    select distinct p_academia, tu, x::uuid from jsonb_array_elements_text(coalesce(p_dados -> 'professores', '[]')) x;
  delete from public.turma_horarios where turma_id = tu;
  insert into public.turma_horarios (academia_id, turma_id, dia, hora, duracao)
    select distinct on (1, 2, 3, 4) p_academia, tu, (x ->> 'dia')::int, (x ->> 'hora')::time, (x ->> 'duracao')::int from jsonb_array_elements(p_dados -> 'horarios') x;

  perform privado.ajustar_aulas(p_academia, tu);
  -- Mudou o modo: com reserva não há limite de inscritos; sem reserva, o inscrito não reserva.
  if p_turma is not null then
    for f in select aluno_id from public.turma_alunos where turma_id = tu and ate is null and (res or situacao = 'inscrito') order by id loop
      perform privado.efetivar_inscricao(tu, f);
    end loop;
    if not res and (select count(*) from public.turma_alunos where turma_id = tu and ate is null and situacao = 'inscrito') > n_vagas then
      raise exception 'A turma tem mais inscritos do que essas vagas.' using errcode = 'P0001';
    end if;
    if exists (select 1 from privado.aulas_futuras(tu) x where privado.ocupacao(x) > n_vagas) then
      raise exception 'Há aulas marcadas com mais alunos do que essas vagas.' using errcode = 'P0001';
    end if;
    perform privado.chamar_espera_turma(tu);
    if antes is distinct from (select (select string_agg(h::text, '') from (select dia, hora, duracao from public.turma_horarios where turma_id = tu order by 1, 2) h)
        || coalesce((select string_agg(vinculo_id::text, '' order by vinculo_id) from public.turma_professores where turma_id = tu), '')) then
      perform privado.registrar(p_academia, 'turma_grade', 'update', privado.texto(p_dados, 'nome'), null);
    end if;
  end if;
  return tu;
end $$;

create function public.ativar_turma(p_turma uuid, p_ativa boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.turmas := privado.turma_para(p_turma, 'turmas.gerenciar');
begin
  perform 1 from public.academias where id = t.academia_id for no key update;
  if p_ativa and exists (select 1 from public.turmas where academia_id = t.academia_id and unidade_id = t.unidade_id and ativa and id <> t.id and lower(btrim(nome)) = lower(btrim(t.nome))) then
    raise exception 'Já existe uma turma ativa com este nome nesta unidade.' using errcode = 'P0001';
  end if;
  update public.turmas set ativa = p_ativa where id = t.id;
  perform privado.ajustar_aulas(t.academia_id, t.id);
end $$;

create function public.inscrever_aluno(p_turma uuid, p_aluno uuid, p_fora_da_idade boolean default false) returns public.situacao_inscricao
language plpgsql security definer set search_path = '' as $$
declare
  t public.turmas := privado.turma_para(p_turma, 'reservas.gerenciar');
  s public.situacao_inscricao;
begin
  perform 1 from public.turmas where id = t.id for no key update;
  select * into t from public.turmas where id = p_turma;
  perform privado.conferir_aluno_turma(t, p_aluno, p_fora_da_idade);
  if exists (select 1 from public.turma_alunos where turma_id = t.id and aluno_id = p_aluno and ate is null) then
    raise exception 'O aluno já está nesta turma.' using errcode = 'P0001';
  end if;
  -- Quem já está na espera passa na frente.
  s := case when privado.cabe_inscrito(t.id)
    and not exists (select 1 from public.turma_alunos where turma_id = t.id and situacao = 'espera' and ate is null) then 'inscrito' else 'espera' end;
  insert into public.turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) values (t.academia_id, t.id, p_aluno, s, privado.hoje(t.academia_id));
  if s = 'inscrito' then perform privado.efetivar_inscricao(t.id, p_aluno); end if;
  perform privado.registrar(t.academia_id, 'turma_alunos', 'insert', p_aluno::text, jsonb_build_object('turma', t.nome, 'situacao', s));
  return s;
end $$;

create function privado.sair_da_turma(p_turma uuid, p_aluno uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare t public.turmas;
begin
  select * into t from public.turmas where id = p_turma for no key update;
  update public.turma_alunos set ate = privado.hoje(t.academia_id) where turma_id = t.id and aluno_id = p_aluno and ate is null;
  if not found then return '{}'; end if;
  if t.exige_reserva then
    update public.reservas set situacao = 'cancelada' where aluno_id = p_aluno and situacao <> 'cancelada' and aula_id in (select privado.aulas_futuras(t.id));
  end if;
  perform privado.registrar(t.academia_id, 'turma_alunos', 'delete', p_aluno::text, jsonb_build_object('turma', t.nome));
  return privado.chamar_espera_turma(t.id);
end $$;

-- Devolve quem saiu da espera e ganhou a vaga.
create function public.retirar_da_turma(p_turma uuid, p_aluno uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.turma_para(p_turma, 'reservas.gerenciar');
  return privado.sair_da_turma(p_turma, p_aluno);
end $$;

-- ---------------------------------------------------------------- ações: aulas
-- Inscrição e reserva travam a mesma linha (a turma). É isso que impede duas pessoas na última vaga.

create function public.reservar_aula(p_aula uuid, p_aluno uuid, p_fora_da_idade boolean default false) returns public.situacao_reserva
language plpgsql security definer set search_path = '' as $$
declare
  a public.aulas := privado.aula_para(p_aula, 'reservas.gerenciar');
  t public.turmas;
  s public.situacao_reserva;
begin
  select * into t from public.turmas where id = a.turma_id for no key update;
  select * into a from public.aulas where id = p_aula;
  if a.id is null or a.situacao = 'cancelada' then raise exception 'Esta aula foi cancelada.' using errcode = 'P0001'; end if;
  if privado.instante(a.academia_id, a.data, a.hora) + make_interval(mins => a.duracao) < now() then
    raise exception 'Esta aula já terminou.' using errcode = 'P0001';
  end if;
  perform privado.conferir_aluno_turma(t, p_aluno, p_fora_da_idade);
  if not t.exige_reserva and exists (select 1 from public.turma_alunos where turma_id = t.id and aluno_id = p_aluno and situacao = 'inscrito' and desde <= a.data and (ate is null or a.data < ate)) then
    raise exception 'O aluno já tem lugar fixo nesta turma.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.reservas where aula_id = a.id and aluno_id = p_aluno and situacao <> 'cancelada') then
    raise exception 'O aluno já está nesta aula.' using errcode = 'P0001';
  end if;
  s := case when privado.ocupacao(a.id) < t.vagas and not exists (select 1 from public.reservas where aula_id = a.id and situacao = 'espera') then 'confirmada' else 'espera' end;
  insert into public.reservas (academia_id, aula_id, aluno_id, situacao) values (a.academia_id, a.id, p_aluno, s)
  on conflict (aula_id, aluno_id) do update set situacao = excluded.situacao, pedido_em = clock_timestamp();
  return s;
end $$;

create function public.cancelar_reserva(p_aula uuid, p_aluno uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare a public.aulas := privado.aula_para(p_aula, 'reservas.gerenciar');
begin
  perform 1 from public.turmas where id = a.turma_id for no key update;
  update public.reservas set situacao = 'cancelada' where aula_id = a.id and aluno_id = p_aluno and situacao <> 'cancelada';
  if not found then return '{}'; end if;
  return privado.chamar_espera_aula(a.id);
end $$;

create function public.mudar_aula(p_aula uuid, p_cancelar boolean, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.aulas := privado.aula_para(p_aula, 'aulas.gerenciar');
begin
  if privado.instante(a.academia_id, a.data, a.hora) + make_interval(mins => a.duracao) < now() then
    raise exception 'Esta aula já terminou.' using errcode = 'P0001';
  end if;
  if p_cancelar then
    update public.aulas set situacao = 'cancelada', cancelada_por = 'pessoa', motivo = nullif(btrim(p_motivo), '') where id = a.id and situacao = 'agendada';
  else
    if a.cancelada_por = 'grade' then raise exception 'Este horário saiu da grade. Mude a turma para recuperar.' using errcode = 'P0001'; end if;
    if a.cancelada_por = 'feriado' then raise exception 'É feriado nesta data. Retire o feriado para reabrir.' using errcode = 'P0001'; end if;
    update public.aulas set situacao = 'agendada', cancelada_por = null, motivo = null where id = a.id and situacao = 'cancelada';
  end if;
  if found then
    perform privado.registrar(a.academia_id, 'aulas', 'update', (select nome from public.turmas where id = a.turma_id),
      jsonb_build_object('data', a.data, 'hora', to_char(a.hora, 'HH24:MI'), 'cancelada', p_cancelar));
  end if;
end $$;

-- Nulo devolve a aula aos professores da turma.
create function public.trocar_professor(p_aula uuid, p_vinculo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.aulas := privado.aula_para(p_aula, 'aulas.gerenciar');
begin
  if p_vinculo is not null and not exists (select 1 from public.vinculos v join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel = 'professor'
      where v.id = p_vinculo and v.academia_id = a.academia_id and v.ativo) then
    raise exception 'Escolha um professor ativo da equipe.' using errcode = 'P0001';
  end if;
  update public.aulas set substituto_id = p_vinculo where id = a.id and substituto_id is distinct from p_vinculo;
  if found then
    perform privado.registrar(a.academia_id, 'aulas', 'update', (select nome from public.turmas where id = a.turma_id),
      jsonb_build_object('data', a.data, 'hora', to_char(a.hora, 'HH24:MI'), 'professor', true));
  end if;
end $$;

-- ---------------------------------------------------------------- ações: feriados

create function public.salvar_feriado(p_academia uuid, p_data date, p_nome text, p_unidade uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'turmas.gerenciar');
  perform 1 from public.academias where id = p_academia for no key update;
  if p_data < privado.hoje(p_academia) then raise exception 'Escolha uma data a partir de hoje.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.feriados where academia_id = p_academia and data = p_data and (unidade_id is null or unidade_id is not distinct from p_unidade)) then
    raise exception 'Esta data já está marcada.' using errcode = 'P0001';
  end if;
  insert into public.feriados (academia_id, unidade_id, data, nome) values (p_academia, p_unidade, p_data, btrim(p_nome));
  perform privado.ajustar_aulas(p_academia, null);
end $$;

create function public.remover_feriado(p_feriado uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.feriados;
begin
  select * into f from public.feriados where id = p_feriado;
  perform privado.exigir_permissao(f.academia_id, 'turmas.gerenciar');
  perform 1 from public.academias where id = f.academia_id for no key update;
  delete from public.feriados where id = f.id;
  perform privado.ajustar_aulas(f.academia_id, null);
end $$;

create function public.ver_feriados(p_academia uuid) returns table (id uuid, data date, nome text, unidade text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'turmas.gerenciar');
  return query select f.id, f.data, f.nome, u.nome from public.feriados f left join public.unidades u on u.id = f.unidade_id
  where f.academia_id = p_academia and f.data >= privado.hoje(p_academia) order by f.data, u.nome;
end $$;

-- ---------------------------------------------------------------- efeitos de outras mudanças

create function privado.unidade_em_uso() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.turmas where unidade_id = new.id and ativa) then
    raise exception 'Esta unidade tem turmas ativas. Desative ou mude as turmas antes.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger unidade_em_uso before update of ativa on public.unidades
  for each row when (old.ativa and not new.ativa) execute function privado.unidade_em_uso();

-- Trancar ou inativar libera os lugares do aluno.
create or replace function public.mudar_situacao_aluno(p_aluno uuid, p_situacao public.situacao_aluno, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.alunos := privado.aluno_para(p_aluno, 'alunos.situacao');
  x record;
begin
  -- Turmas envolvidas, sempre na mesma ordem, para duas ações não esperarem uma pela outra.
  perform 1 from public.turmas where id in (select turma_id from public.turma_alunos where aluno_id = a.id and ate is null
    union select au.turma_id from public.reservas r join public.aulas au on au.id = r.aula_id where r.aluno_id = a.id and r.situacao <> 'cancelada') order by id for no key update;
  update public.alunos set situacao = p_situacao where id = a.id and situacao <> p_situacao;
  if not found then return; end if;
  insert into public.aluno_situacoes (academia_id, aluno_id, situacao, motivo, por)
  values (a.academia_id, a.id, p_situacao, nullif(btrim(p_motivo), ''), auth.uid());
  if p_situacao <> 'ativo' then
    for x in select turma_id from public.turma_alunos where aluno_id = a.id and ate is null order by turma_id loop
      perform privado.sair_da_turma(x.turma_id, a.id);
    end loop;
    for x in select r.id, r.aula_id from public.reservas r join public.aulas au on au.id = r.aula_id
      where r.aluno_id = a.id and r.situacao <> 'cancelada' and privado.instante(au.academia_id, au.data, au.hora) > now() loop
      update public.reservas set situacao = 'cancelada' where id = x.id;
      perform privado.chamar_espera_aula(x.aula_id);
    end loop;
  end if;
end $$;

-- Quem deixa de ser professor sai das turmas e das substituições futuras.
create function privado.deixou_de_ser_professor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.turma_professores where vinculo_id = old.vinculo_id;
  update public.aulas set substituto_id = null where academia_id = old.academia_id and substituto_id = old.vinculo_id and data >= privado.hoje(old.academia_id);
  return null;
end $$;
create trigger deixou_de_ser_professor after delete on public.vinculo_papeis
  for each row when (old.papel = 'professor') execute function privado.deixou_de_ser_professor();

-- ---------------------------------------------------------------- leituras

create function privado.nomes_professores(p_turma uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(c.nome order by c.nome), '[]') from public.turma_professores tp
  join public.vinculos v on v.id = tp.vinculo_id and v.ativo join public.contas c on c.id = v.conta_id where tp.turma_id = p_turma;
$$;

create function public.listar_professores(p_academia uuid) returns table (id uuid, nome text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.tem_permissao(p_academia, 'turmas.gerenciar') and not privado.tem_permissao(p_academia, 'aulas.gerenciar') then perform privado.negar(); end if;
  return query select v.id, c.nome from public.vinculos v join public.contas c on c.id = v.conta_id
  join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel = 'professor'
  where v.academia_id = p_academia and v.ativo order by c.nome;
end $$;

create function privado.resumo_turma(t public.turmas) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'nome', t.nome, 'unidade_id', t.unidade_id, 'unidade', (select nome from public.unidades where id = t.unidade_id),
    'vagas', t.vagas, 'idade_min', t.idade_min, 'idade_max', t.idade_max, 'exige_reserva', t.exige_reserva, 'ativa', t.ativa, 'minha', privado.minha_turma(t.id),
    'inscritos', (select count(*) from public.turma_alunos where turma_id = t.id and ate is null and situacao = 'inscrito'),
    'espera', (select count(*) from public.turma_alunos where turma_id = t.id and ate is null and situacao = 'espera'),
    'professores', privado.nomes_professores(t.id),
    'horarios', (select coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'hora', to_char(hora, 'HH24:MI'), 'duracao', duracao) order by dia, hora), '[]') from public.turma_horarios where turma_id = t.id));
$$;

create function public.listar_turmas(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_membro(p_academia) then perform privado.negar(); end if;
  return (select coalesce(jsonb_agg(privado.resumo_turma(t) order by t.ativa desc, t.nome), '[]') from public.turmas t where t.academia_id = p_academia);
end $$;

-- Nomes de alunos só para quem vê alunos ou dá aula nesta turma.
create function public.ver_turma(p_turma uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.turmas;
begin
  select * into t from public.turmas where id = p_turma;
  if not privado.eh_membro(t.academia_id) then perform privado.negar(); end if;
  return privado.resumo_turma(t) || jsonb_build_object(
    'professores_id', (select coalesce(jsonb_agg(tp.vinculo_id), '[]') from public.turma_professores tp join public.vinculos v on v.id = tp.vinculo_id and v.ativo where tp.turma_id = t.id),
    'pode_inscrever', privado.alcance_total(t.academia_id, 'reservas.gerenciar') or (privado.tem_permissao(t.academia_id, 'reservas.gerenciar') and privado.minha_turma(t.id)),
    'alunos', case when privado.tem_permissao(t.academia_id, 'alunos.ver') or privado.minha_turma(t.id) then
      (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', coalesce(p.nome_social, p.nome), 'nascimento', p.nascimento, 'situacao', ta.situacao, 'desde', ta.desde)
          order by ta.situacao, case when ta.situacao = 'espera' then ta.id end, coalesce(p.nome_social, p.nome)), '[]')
        from public.turma_alunos ta join public.pessoas p on p.id = ta.aluno_id where ta.turma_id = t.id and ta.ate is null) end);
end $$;

create function privado.resumo_aula(a public.aulas) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'turma_id', t.id, 'turma', t.nome, 'data', a.data, 'hora', to_char(a.hora, 'HH24:MI'), 'duracao', a.duracao,
    'unidade_id', t.unidade_id, 'unidade', u.nome, 'situacao', a.situacao, 'motivo', a.motivo, 'vagas', t.vagas, 'exige_reserva', t.exige_reserva,
    'ocupadas', privado.ocupacao(a.id), 'espera', (select count(*) from public.reservas r where r.aula_id = a.id and r.situacao = 'espera'),
    'substituta', a.substituto_id is not null,
    'professores', case when a.substituto_id is null then privado.nomes_professores(t.id)
      else (select jsonb_build_array(c.nome) from public.vinculos v join public.contas c on c.id = v.conta_id where v.id = a.substituto_id) end,
    'minha', privado.minha_aula(a.id),
    'terminou', privado.instante(a.academia_id, a.data, a.hora) + make_interval(mins => a.duracao) < now())
  from public.turmas t join public.unidades u on u.id = t.unidade_id where t.id = a.turma_id;
$$;

-- Abrir a agenda também cria as aulas que faltam, até 10 semanas à frente.
create function public.ver_agenda(p_academia uuid, p_de date, p_dias integer default 7) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare fim date := p_de + least(greatest(p_dias, 1), 14) - 1;
begin
  if not privado.eh_membro(p_academia) then perform privado.negar(); end if;
  if exists (select 1 from public.turma_horarios h join public.turmas t on t.id = h.turma_id and t.ativa
      cross join generate_series(privado.hoje(p_academia), least(greatest(privado.hoje(p_academia) + 21, fim), privado.hoje(p_academia) + 70), interval '1 day') d
      where h.academia_id = p_academia and extract(dow from d) = h.dia and privado.instante(p_academia, d::date, h.hora) > now()
        and not exists (select 1 from public.aulas a where a.turma_id = h.turma_id and a.data = d::date and a.hora = h.hora)) then
    perform 1 from public.academias where id = p_academia for no key update;
    perform privado.ajustar_aulas(p_academia, null, fim);
  end if;
  return jsonb_build_object('hoje', privado.hoje(p_academia), 'aulas',
    (select coalesce(jsonb_agg(privado.resumo_aula(a) order by a.data, a.hora, a.id), '[]') from public.aulas a where a.academia_id = p_academia and a.data between p_de and fim));
end $$;

create function public.ver_aula(p_aula uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.aulas;
begin
  select * into a from public.aulas where id = p_aula;
  if not privado.eh_membro(a.academia_id) then perform privado.negar(); end if;
  return privado.resumo_aula(a) || jsonb_build_object(
    'idade_min', (select idade_min from public.turmas where id = a.turma_id), 'idade_max', (select idade_max from public.turmas where id = a.turma_id),
    'cancelada_por', a.cancelada_por, 'substituto_id', a.substituto_id,
    'pode_reservar', privado.alcance_total(a.academia_id, 'reservas.gerenciar') or (privado.tem_permissao(a.academia_id, 'reservas.gerenciar') and privado.minha_aula(a.id)),
    'pode_mudar', privado.alcance_total(a.academia_id, 'aulas.gerenciar') or (privado.tem_permissao(a.academia_id, 'aulas.gerenciar') and privado.minha_aula(a.id)),
    'alunos', case when privado.tem_permissao(a.academia_id, 'alunos.ver') or privado.minha_aula(a.id) then (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.aluno_id, 'nome', coalesce(p.nome_social, p.nome), 'nascimento', p.nascimento, 'tipo', x.tipo) order by x.ordem, x.fila, coalesce(p.nome_social, p.nome)), '[]')
      from (
        select ta.aluno_id, 'fixo' as tipo, 1 as ordem, null::timestamptz as fila from public.turma_alunos ta join public.turmas t on t.id = ta.turma_id and not t.exige_reserva
          where ta.turma_id = a.turma_id and ta.situacao = 'inscrito' and ta.desde <= a.data and (ta.ate is null or a.data < ta.ate)
        union all
        select r.aluno_id, case r.situacao when 'espera' then 'espera' else 'reserva' end, case r.situacao when 'espera' then 2 else 1 end, case r.situacao when 'espera' then r.pedido_em end
          from public.reservas r join public.turmas t on t.id = a.turma_id where r.aula_id = a.id and r.situacao <> 'cancelada'
            and (t.exige_reserva or not exists (select 1 from public.turma_alunos ta where ta.turma_id = t.id and ta.aluno_id = r.aluno_id and ta.situacao = 'inscrito' and ta.desde <= a.data and (ta.ate is null or a.data < ta.ate)))
      ) x join public.pessoas p on p.id = x.aluno_id) end);
end $$;

-- Turmas na ficha do aluno.
create function public.turmas_do_aluno(p_aluno uuid) returns table (id uuid, nome text, unidade text, situacao public.situacao_inscricao, desde date, horarios jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.aluno_para(p_aluno, 'alunos.ver');
  return query select t.id, t.nome, u.nome, ta.situacao, ta.desde, privado.resumo_turma(t) -> 'horarios'
  from public.turma_alunos ta join public.turmas t on t.id = ta.turma_id join public.unidades u on u.id = t.unidade_id
  where ta.aluno_id = p_aluno and ta.ate is null order by t.nome;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text) to anon;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.eh_membro(uuid), privado.tem_permissao(uuid, text), privado.academia_do_arquivo(text) to authenticated;
