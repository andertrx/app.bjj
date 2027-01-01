-- Fase 1.2: contas, academias, papéis, permissões, convites, termos e auditoria.
-- Regra geral: nada é acessível até ser liberado aqui, de forma explícita.

create schema privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;
alter default privileges in schema privado revoke execute on functions from public;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

create type public.papel as enum ('dono', 'gestor', 'recepcao', 'professor', 'aluno', 'responsavel');
create type public.situacao_academia as enum ('ativa', 'suspensa', 'encerrada');
create type public.situacao_convite as enum ('pendente', 'aceito', 'cancelado');
create type public.tipo_termo as enum ('uso', 'privacidade');

-- ---------------------------------------------------------------- tabelas

create table public.contas (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 120),
  email text not null,
  criado_em timestamptz not null default now()
);

create table public.administradores_plataforma (
  conta_id uuid primary key references public.contas (id) on delete cascade,
  criado_em timestamptz not null default now()
);

create table public.academias (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 80),
  cidade text not null check (char_length(btrim(cidade)) between 2 and 80),
  cnpj text check (cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$'),
  cor text not null default '#22b196' check (cor ~ '^#[0-9a-f]{6}$'),
  logo text check (char_length(logo) <= 200),
  fuso text not null default 'America/Sao_Paulo',
  situacao public.situacao_academia not null default 'ativa',
  demonstracao boolean not null default false,
  criado_em timestamptz not null default now(),
  check (logo is null or logo like id::text || '/%')
);

create table public.unidades (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  nome text not null check (char_length(btrim(nome)) between 2 and 80),
  endereco text check (char_length(endereco) <= 200),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (academia_id, id)
);
create unique index unidades_nome_unico on public.unidades (academia_id, lower(btrim(nome)));

create table public.vinculos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  conta_id uuid not null references public.contas (id) on delete cascade,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (academia_id, conta_id),
  unique (academia_id, id)
);
create index on public.vinculos (conta_id);

create table public.vinculo_papeis (
  academia_id uuid not null,
  vinculo_id uuid not null,
  papel public.papel not null,
  primary key (vinculo_id, papel),
  foreign key (academia_id, vinculo_id) references public.vinculos (academia_id, id) on delete cascade
);
create index on public.vinculo_papeis (academia_id, papel);

create table public.permissoes (
  codigo text primary key,
  area text not null,
  titulo text not null,
  descricao text not null,
  ordem smallint not null
);

-- O que cada papel PODE ter. Combinação ausente = nunca.
create type public.modo_permissao as enum ('sempre', 'ligada', 'desligada');
create table public.permissoes_padrao (
  papel public.papel not null,
  permissao text not null references public.permissoes (codigo),
  modo public.modo_permissao not null,
  primary key (papel, permissao)
);

create table public.papel_permissoes (
  academia_id uuid not null references public.academias (id),
  papel public.papel not null,
  permissao text not null,
  permitido boolean not null,
  primary key (academia_id, papel, permissao),
  foreign key (papel, permissao) references public.permissoes_padrao (papel, permissao)
);

create table public.vinculo_permissoes (
  academia_id uuid not null,
  vinculo_id uuid not null,
  permissao text not null references public.permissoes (codigo),
  permitido boolean not null,
  primary key (vinculo_id, permissao),
  foreign key (academia_id, vinculo_id) references public.vinculos (academia_id, id) on delete cascade
);
create index on public.vinculo_permissoes (academia_id);

create table public.convites (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  email text not null check (email = lower(btrim(email)) and email ~ '^\S+@\S+\.\S+$' and char_length(email) <= 254),
  papeis public.papel[] not null check (cardinality(papeis) between 1 and 4),
  codigo_hash bytea not null unique,
  situacao public.situacao_convite not null default 'pendente',
  expira_em timestamptz not null default now() + interval '7 days',
  criado_por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now()
);
create unique index convite_pendente_unico on public.convites (academia_id, email) where situacao = 'pendente';

create table public.termos (
  id uuid primary key default gen_random_uuid(),
  tipo public.tipo_termo not null,
  versao text not null,
  titulo text not null,
  texto text not null,
  vigente boolean not null default true,
  publicado_em timestamptz not null default now(),
  unique (tipo, versao)
);
create unique index termo_vigente_unico on public.termos (tipo) where vigente;

create table public.consentimentos (
  conta_id uuid not null references public.contas (id) on delete cascade,
  termo_id uuid not null references public.termos (id),
  aceito_em timestamptz not null default now(),
  primary key (conta_id, termo_id)
);

-- conta_id sem chave estrangeira de propósito: o registro é imutável e sobrevive à
-- exclusão da conta, quando passa a aparecer como "Conta excluída".
create table public.auditoria (
  id bigint generated always as identity primary key,
  academia_id uuid not null references public.academias (id),
  conta_id uuid,
  tabela text not null,
  acao text not null,
  alvo text,
  antes jsonb,
  depois jsonb,
  criado_em timestamptz not null default now()
);
create index on public.auditoria (academia_id, id desc);

-- ---------------------------------------------------------------- permissões

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('academia.editar', 'Academia', 'Editar a academia', 'Nome, cidade, CNPJ, logo e cor', 1),
  ('unidades.gerenciar', 'Academia', 'Gerenciar unidades', 'Criar, editar e desativar unidades', 2),
  ('equipe.gerenciar', 'Equipe', 'Gerenciar equipe', 'Convidar pessoas, mudar funções e retirar acesso', 3),
  ('permissoes.gerenciar', 'Equipe', 'Alterar permissões', 'Definir o que cada função pode fazer', 4),
  ('auditoria.ver', 'Segurança', 'Ver histórico de alterações', 'Quem mudou o quê, e quando', 5);

insert into public.permissoes_padrao (papel, permissao, modo)
  select 'dono', codigo, 'sempre' from public.permissoes;
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('gestor', 'academia.editar', 'ligada'),
  ('gestor', 'unidades.gerenciar', 'ligada'),
  ('gestor', 'equipe.gerenciar', 'ligada'),
  ('gestor', 'permissoes.gerenciar', 'desligada'),
  ('gestor', 'auditoria.ver', 'ligada');

create function privado.eh_membro(p_academia uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.vinculos v
    join public.academias a on a.id = v.academia_id
    where v.academia_id = p_academia and v.conta_id = (select auth.uid())
      and v.ativo and a.situacao = 'ativa'
  );
$$;

create function privado.tem_papel(p_academia uuid, p_papel public.papel) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.eh_membro(p_academia) and exists (
    select 1 from public.vinculos v
    join public.vinculo_papeis vp on vp.vinculo_id = v.id
    where v.academia_id = p_academia and v.conta_id = (select auth.uid()) and vp.papel = p_papel
  );
$$;

-- Ordem: permissão fixa do dono; exceção que retira; exceção que concede; ajuste do papel; padrão.
create function privado.vinculo_pode(p_vinculo uuid, p_permissao text) returns boolean
language sql stable security definer set search_path = '' as $$
  with cabiveis as (
    select vp.academia_id, vp.papel, pd.modo
    from public.vinculo_papeis vp
    join public.permissoes_padrao pd on pd.papel = vp.papel and pd.permissao = p_permissao
    where vp.vinculo_id = p_vinculo
  ), excecao as (
    select permitido from public.vinculo_permissoes
    where vinculo_id = p_vinculo and permissao = p_permissao
  )
  select case
    when not exists (select 1 from cabiveis) then false
    when exists (select 1 from cabiveis where modo = 'sempre') then true
    when exists (select 1 from excecao) then (select permitido from excecao)
    else exists (
      select 1 from cabiveis c
      left join public.papel_permissoes pp
        on pp.academia_id = c.academia_id and pp.papel = c.papel and pp.permissao = p_permissao
      where coalesce(pp.permitido, c.modo = 'ligada')
    )
  end;
$$;

create function privado.tem_permissao(p_academia uuid, p_permissao text) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.eh_membro(p_academia) and coalesce((
    select privado.vinculo_pode(v.id, p_permissao) from public.vinculos v
    where v.academia_id = p_academia and v.conta_id = (select auth.uid())
  ), false);
$$;

create function privado.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.administradores_plataforma where conta_id = (select auth.uid()));
$$;

-- ---------------------------------------------------------------- proteção por linha

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

grant select on public.contas, public.academias, public.unidades, public.vinculos, public.vinculo_papeis,
  public.permissoes, public.permissoes_padrao, public.papel_permissoes, public.vinculo_permissoes,
  public.consentimentos, public.auditoria to authenticated;
grant select (id, academia_id, email, papeis, situacao, expira_em, criado_por, criado_em) on public.convites to authenticated;
grant select on public.termos to anon, authenticated;
grant update (nome) on public.contas to authenticated;
grant update (nome, cidade, cnpj, cor, logo) on public.academias to authenticated;
grant insert (academia_id, nome, endereco), update (nome, endereco, ativa) on public.unidades to authenticated;

create policy ler on public.contas for select to authenticated using (
  id = (select auth.uid())
  or exists (select 1 from public.vinculos v where v.conta_id = contas.id and privado.tem_permissao(v.academia_id, 'equipe.gerenciar'))
);
create policy editar on public.contas for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy ler on public.academias for select to authenticated using (privado.eh_membro(id));
create policy editar on public.academias for update to authenticated
  using (privado.tem_permissao(id, 'academia.editar')) with check (privado.tem_permissao(id, 'academia.editar'));

create policy ler on public.unidades for select to authenticated using (privado.eh_membro(academia_id));
create policy criar on public.unidades for insert to authenticated with check (privado.tem_permissao(academia_id, 'unidades.gerenciar'));
create policy editar on public.unidades for update to authenticated
  using (privado.tem_permissao(academia_id, 'unidades.gerenciar')) with check (privado.tem_permissao(academia_id, 'unidades.gerenciar'));

create policy ler on public.vinculos for select to authenticated using (
  (conta_id = (select auth.uid()) and privado.eh_membro(academia_id)) or privado.tem_permissao(academia_id, 'equipe.gerenciar'));
create policy ler on public.vinculo_papeis for select to authenticated using (
  exists (select 1 from public.vinculos v where v.id = vinculo_id));
create policy ler on public.vinculo_permissoes for select to authenticated using (
  exists (select 1 from public.vinculos v where v.id = vinculo_id));
create policy ler on public.papel_permissoes for select to authenticated using (privado.eh_membro(academia_id));
create policy ler on public.permissoes for select to authenticated using (true);
create policy ler on public.permissoes_padrao for select to authenticated using (true);
create policy ler on public.convites for select to authenticated using (privado.tem_permissao(academia_id, 'equipe.gerenciar'));
create policy ler on public.termos for select to anon, authenticated using (true);
create policy ler on public.consentimentos for select to authenticated using (conta_id = (select auth.uid()));
create policy ler on public.auditoria for select to authenticated using (privado.tem_permissao(academia_id, 'auditoria.ver'));
-- administradores_plataforma: sem política, ninguém lê pelo app.

-- ---------------------------------------------------------------- gatilhos

create function privado.nova_conta() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.contas (id, nome, email) values (
    new.id,
    coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'nome'), 120), ''), split_part(new.email, '@', 1)),
    lower(new.email)
  );
  return new;
end $$;
create trigger nova_conta after insert on auth.users for each row execute function privado.nova_conta();

create function privado.email_mudou() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.contas set email = lower(new.email) where id = new.id;
  return new;
end $$;
create trigger email_mudou after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function privado.email_mudou();

create function privado.ocultar_email(p_email text) returns text
language sql immutable set search_path = '' as $$
  select left(p_email, 1) || '***@' || split_part(p_email, '@', 2);
$$;

create function privado.auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  d jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  base jsonb := coalesce(d, a);
  ac uuid := case when tg_table_name = 'academias' then (base ->> 'id')::uuid else (base ->> 'academia_id')::uuid end;
  nome_alvo text;
begin
  if tg_op = 'UPDATE' and a = d then return null; end if;
  nome_alvo := case tg_table_name
    when 'convites' then privado.ocultar_email(base ->> 'email')
    when 'vinculos' then base ->> 'conta_id'
    when 'vinculo_papeis' then (select conta_id::text from public.vinculos where id = (base ->> 'vinculo_id')::uuid)
    when 'vinculo_permissoes' then (select conta_id::text from public.vinculos where id = (base ->> 'vinculo_id')::uuid)
    when 'papel_permissoes' then base ->> 'papel'
    else base ->> 'nome' end;
  a := a - array['codigo_hash', 'email', 'criado_em'];
  d := d - array['codigo_hash', 'email', 'criado_em'];
  if tg_op = 'UPDATE' then
    -- Guarda só o que mudou, mais a identificação do que foi alterado.
    select jsonb_object_agg(key, value) into a from jsonb_each(a) where d -> key is distinct from value or key in ('permissao', 'papel');
    select jsonb_object_agg(key, value) into d from jsonb_each(d) where to_jsonb(old) -> key is distinct from value or key in ('permissao', 'papel');
  end if;
  insert into public.auditoria (academia_id, conta_id, tabela, acao, alvo, antes, depois)
  values (ac, auth.uid(), tg_table_name, lower(tg_op), nome_alvo, a, d);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['academias', 'unidades', 'vinculos', 'vinculo_papeis', 'papel_permissoes', 'vinculo_permissoes', 'convites'] loop
    execute format('create trigger auditar after insert or update or delete on public.%I for each row execute function privado.auditar()', t);
  end loop;
end $$;

create function privado.imutavel() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'O histórico não pode ser alterado.' using errcode = '42501';
end $$;
create trigger imutavel before update or delete on public.auditoria for each row execute function privado.imutavel();
create trigger imutavel_truncate before truncate on public.auditoria for each statement execute function privado.imutavel();

-- Uma academia ativa nunca fica sem dono. Confere no fim da transação.
create function privado.exigir_dono() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ac uuid := old.academia_id;
begin
  -- A trava impede que dois donos saiam ao mesmo tempo.
  perform 1 from public.academias where id = ac and situacao <> 'encerrada' for update;
  if found and not exists (
    select 1 from public.vinculo_papeis vp join public.vinculos v on v.id = vp.vinculo_id
    where vp.academia_id = ac and vp.papel = 'dono' and v.ativo
  ) then
    raise exception 'A academia precisa ter ao menos um dono.' using errcode = 'P0001';
  end if;
  return null;
end $$;
create constraint trigger exigir_dono after update or delete on public.vinculos
  deferrable initially deferred for each row execute function privado.exigir_dono();
create constraint trigger exigir_dono after update or delete on public.vinculo_papeis
  deferrable initially deferred for each row execute function privado.exigir_dono();
