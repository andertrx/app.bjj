-- Fase 2.1: alunos e responsáveis.
-- O app não lê estas tabelas direto: cada função confere a permissão e devolve só o que a pessoa pode ver.

create extension if not exists unaccent with schema extensions;

create type public.situacao_aluno as enum ('ativo', 'trancado', 'inativo');

create table public.pessoas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  conta_id uuid references public.contas (id) on delete set null,
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  nome_social text check (char_length(nome_social) between 2 and 120),
  nascimento date check (nascimento > '1900-01-01'),
  criado_em timestamptz not null default now(),
  unique (academia_id, id)
);
create unique index pessoa_conta_unica on public.pessoas (academia_id, conta_id) where conta_id is not null;
create index on public.pessoas (conta_id) where conta_id is not null;

create table public.pessoa_privado (
  pessoa_id uuid primary key,
  academia_id uuid not null,
  cpf text check (cpf ~ '^[0-9]{11}$'),
  telefone text check (telefone ~ '^[0-9]{10,13}$'),
  email text check (email = lower(email) and email ~ '^\S+@\S+\.\S+$' and char_length(email) <= 254),
  endereco text check (char_length(endereco) <= 200),
  emergencia_nome text check (char_length(emergencia_nome) <= 120),
  emergencia_telefone text check (emergencia_telefone ~ '^[0-9]{10,13}$'),
  foreign key (academia_id, pessoa_id) references public.pessoas (academia_id, id) on delete cascade,
  unique (academia_id, cpf)
);

-- O aluno usa o mesmo identificador da pessoa.
create table public.alunos (
  id uuid primary key,
  academia_id uuid not null,
  unidade_id uuid not null,
  matricula integer not null,
  situacao public.situacao_aluno not null default 'ativo',
  inicio date not null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, id) references public.pessoas (academia_id, id),
  foreign key (academia_id, unidade_id) references public.unidades (academia_id, id),
  unique (academia_id, id),
  unique (academia_id, matricula)
);
create index on public.alunos (academia_id, situacao);
create index on public.alunos (academia_id, unidade_id);

create table public.aluno_situacoes (
  id bigint generated always as identity primary key,
  academia_id uuid not null,
  aluno_id uuid not null,
  situacao public.situacao_aluno not null,
  motivo text check (char_length(motivo) <= 300),
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id)
);
create index on public.aluno_situacoes (academia_id, aluno_id, id desc);

create table public.responsabilidades (
  academia_id uuid not null,
  aluno_id uuid not null,
  responsavel_id uuid not null,
  parentesco text not null check (char_length(btrim(parentesco)) between 2 and 40),
  financeiro boolean not null default false,
  criado_em timestamptz not null default now(),
  primary key (aluno_id, responsavel_id),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  foreign key (academia_id, responsavel_id) references public.pessoas (academia_id, id),
  check (aluno_id <> responsavel_id)
);
create index on public.responsabilidades (academia_id, responsavel_id);

create table public.aluno_observacoes (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  aluno_id uuid not null,
  texto text not null check (char_length(btrim(texto)) between 1 and 1000),
  autor uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id)
);
create index on public.aluno_observacoes (academia_id, aluno_id, criado_em desc);

do $$
declare t text;
begin
  foreach t in array array['pessoas', 'pessoa_privado', 'alunos', 'aluno_situacoes', 'responsabilidades', 'aluno_observacoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- permissões

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('alunos.ver', 'Alunos', 'Ver todos os alunos', 'Nome, idade, unidade, situação, responsáveis e observações', 10),
  ('alunos.contato', 'Alunos', 'Ver contato e documentos', 'Telefone, e-mail, CPF, endereço e contato de emergência', 11),
  ('alunos.editar', 'Alunos', 'Cadastrar e editar alunos', 'Dados do aluno e dos responsáveis', 12),
  ('alunos.situacao', 'Alunos', 'Trancar e inativar alunos', 'Mudar a situação da matrícula', 13);
insert into public.permissoes_padrao (papel, permissao, modo)
  select 'dono', codigo, 'sempre' from public.permissoes where codigo like 'alunos.%';
insert into public.permissoes_padrao (papel, permissao, modo)
  select 'gestor', codigo, 'ligada' from public.permissoes where codigo like 'alunos.%';
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('recepcao', 'alunos.ver', 'ligada'),
  ('recepcao', 'alunos.contato', 'ligada'),
  ('recepcao', 'alunos.editar', 'ligada'),
  ('recepcao', 'alunos.situacao', 'desligada'),
  ('professor', 'alunos.ver', 'desligada'),
  ('professor', 'alunos.contato', 'desligada'),
  ('professor', 'alunos.editar', 'desligada');

-- ---------------------------------------------------------------- auditoria sem dados pessoais
-- O histórico é imutável. Por isso guarda quais campos mudaram, nunca o CPF ou o telefone.

create function privado.auditar_pessoa() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  d jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  base jsonb := coalesce(d, a);
  resumo jsonb;
begin
  if tg_op = 'UPDATE' then
    if a - 'conta_id' = d - 'conta_id' then return null; end if;
    resumo := jsonb_build_object('campos', (select jsonb_agg(key order by key) from jsonb_each(d) where a -> key is distinct from value));
    if tg_table_name = 'alunos' and a -> 'situacao' is distinct from d -> 'situacao' then
      resumo := resumo || jsonb_build_object('situacao', d -> 'situacao');
    end if;
  end if;
  insert into public.auditoria (academia_id, conta_id, tabela, acao, alvo, depois)
  values ((base ->> 'academia_id')::uuid, auth.uid(), tg_table_name, lower(tg_op),
    coalesce(base ->> 'aluno_id', base ->> 'pessoa_id', base ->> 'id'), resumo);
  return null;
end $$;
create trigger auditar after update on public.pessoas for each row execute function privado.auditar_pessoa();
create trigger auditar after update on public.pessoa_privado for each row execute function privado.auditar_pessoa();
create trigger auditar after insert or update or delete on public.alunos for each row execute function privado.auditar_pessoa();
create trigger auditar after insert or update or delete on public.responsabilidades for each row execute function privado.auditar_pessoa();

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
      when a.tabela in ('pessoas', 'pessoa_privado', 'alunos', 'responsabilidades')
        then case when ve_alunos then coalesce((select coalesce(p.nome_social, p.nome) from public.pessoas p where p.id::text = a.alvo and p.academia_id = p_academia), 'pessoa removida') else 'uma pessoa' end
      else a.alvo end,
    a.antes, a.depois, a.criado_em
  from public.auditoria a left join public.contas c on c.id = a.conta_id
  where a.academia_id = p_academia and (p_antes_de is null or a.id < p_antes_de)
  order by a.id desc limit 50;
end $$;

-- ---------------------------------------------------------------- apoio

create function privado.texto(p jsonb, p_campo text) returns text
language sql immutable set search_path = '' as $$ select nullif(btrim(p ->> p_campo), '') $$;

create function privado.numeros(p jsonb, p_campo text) returns text
language sql immutable set search_path = '' as $$ select nullif(regexp_replace(p ->> p_campo, '\D', '', 'g'), '') $$;

create function privado.cpf_valido(p_cpf text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare s int;
begin
  if p_cpf !~ '^[0-9]{11}$' or p_cpf ~ '^(.)\1{10}$' then return false; end if;
  for n in 9..10 loop
    select sum(substr(p_cpf, i, 1)::int * (n + 2 - i)) into s from generate_series(1, n) i;
    if (s * 10 % 11) % 10 <> substr(p_cpf, n + 1, 1)::int then return false; end if;
  end loop;
  return true;
end $$;

create function privado.hoje(p_academia uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone fuso)::date from public.academias where id = p_academia;
$$;

create function privado.menor(p_pessoa uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(nascimento + interval '18 years' > privado.hoje(academia_id), false) from public.pessoas where id = p_pessoa;
$$;

create function privado.exigir_responsavel(p_aluno uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if privado.menor(p_aluno) and not exists (select 1 from public.responsabilidades where aluno_id = p_aluno) then
    raise exception 'Aluno menor de 18 anos precisa de um responsável.' using errcode = 'P0001';
  end if;
end $$;

-- Devolve o aluno só a quem tem a permissão na academia dele. Aluno inexistente dá a mesma resposta.
create function privado.aluno_para(p_aluno uuid, p_permissao text) returns public.alunos
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno;
  perform privado.exigir_permissao(a.academia_id, p_permissao);
  return a;
end $$;

-- Exige a academia travada por quem chama, para dois cadastros não repetirem o CPF.
create function privado.gravar_privado(p_academia uuid, p_pessoa uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare c text := privado.numeros(p, 'cpf');
begin
  if c is not null then
    if not privado.cpf_valido(c) then raise exception 'CPF inválido. Confira os números.' using errcode = 'P0001'; end if;
    if exists (select 1 from public.pessoa_privado where academia_id = p_academia and cpf = c and pessoa_id <> p_pessoa) then
      raise exception 'Este CPF já está cadastrado nesta academia.' using errcode = 'P0001';
    end if;
  end if;
  insert into public.pessoa_privado as x (pessoa_id, academia_id, cpf, telefone, email, endereco, emergencia_nome, emergencia_telefone)
  values (p_pessoa, p_academia, c, privado.numeros(p, 'telefone'), lower(privado.texto(p, 'email')), privado.texto(p, 'endereco'),
    privado.texto(p, 'emergencia_nome'), privado.numeros(p, 'emergencia_telefone'))
  on conflict (pessoa_id) do update set
    -- Campo ausente no envio fica como estava. Campo vazio apaga.
    cpf = case when p ? 'cpf' then excluded.cpf else x.cpf end,
    telefone = case when p ? 'telefone' then excluded.telefone else x.telefone end,
    email = case when p ? 'email' then excluded.email else x.email end,
    endereco = case when p ? 'endereco' then excluded.endereco else x.endereco end,
    emergencia_nome = case when p ? 'emergencia_nome' then excluded.emergencia_nome else x.emergencia_nome end,
    emergencia_telefone = case when p ? 'emergencia_telefone' then excluded.emergencia_telefone else x.emergencia_telefone end;
end $$;

-- p_dados com nome: cria ou corrige a pessoa. Sem nome: só liga alguém já cadastrado.
create function privado.ligar_responsavel(p_academia uuid, p_aluno uuid, p_responsavel uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r uuid := p_responsavel;
begin
  if r is null then
    insert into public.pessoas (academia_id, nome) values (p_academia, privado.texto(p, 'nome')) returning id into r;
    perform privado.gravar_privado(p_academia, r, p);
  else
    perform 1 from public.pessoas where id = r and academia_id = p_academia;
    if not found then raise exception 'Responsável não encontrado.' using errcode = 'P0001'; end if;
    if privado.menor(r) then raise exception 'O responsável precisa ser maior de idade.' using errcode = 'P0001'; end if;
    if p ? 'nome' then
      update public.pessoas set nome = privado.texto(p, 'nome') where id = r;
      if privado.tem_permissao(p_academia, 'alunos.contato') then perform privado.gravar_privado(p_academia, r, p); end if;
    end if;
  end if;
  if r = p_aluno then raise exception 'O aluno não pode ser responsável por ele mesmo.' using errcode = 'P0001'; end if;
  insert into public.responsabilidades (academia_id, aluno_id, responsavel_id, parentesco, financeiro)
  values (p_academia, p_aluno, r, privado.texto(p, 'parentesco'), coalesce((p ->> 'financeiro')::boolean, false))
  on conflict (aluno_id, responsavel_id) do update set parentesco = excluded.parentesco, financeiro = excluded.financeiro;
  return r;
end $$;

-- ---------------------------------------------------------------- ações

-- p_responsavel: {"id": ...} para alguém já cadastrado, ou os dados de uma pessoa nova. Só no cadastro.
create function public.salvar_aluno(p_academia uuid, p_aluno uuid, p_dados jsonb, p_responsavel jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  al uuid := p_aluno;
  nasc date := privado.texto(p_dados, 'nascimento')::date;
  ini date := privado.texto(p_dados, 'inicio')::date;
  uni uuid := privado.texto(p_dados, 'unidade_id')::uuid;
  nom text := privado.texto(p_dados, 'nome');
  hoje date := privado.hoje(p_academia);
begin
  perform privado.exigir_permissao(p_academia, 'alunos.editar');
  perform 1 from public.academias where id = p_academia for update;
  if nom is null or nasc is null or ini is null then raise exception 'Preencha nome, nascimento e início.' using errcode = 'P0001'; end if;
  if nasc > hoje then raise exception 'A data de nascimento está no futuro.' using errcode = 'P0001'; end if;
  if ini > hoje + 366 or ini < nasc then raise exception 'Confira a data de início.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.unidades u where u.id = uni and u.academia_id = p_academia
      and (u.ativa or exists (select 1 from public.alunos where id = p_aluno and unidade_id = u.id))) then
    raise exception 'Escolha uma unidade ativa.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.alunos a join public.pessoas p on p.id = a.id
      where a.academia_id = p_academia and a.id is distinct from p_aluno and p.nascimento = nasc
        and lower(extensions.unaccent(p.nome)) = lower(extensions.unaccent(nom))) then
    raise exception 'Já existe um aluno com este nome e data de nascimento.' using errcode = 'P0001';
  end if;

  if al is null then
    insert into public.pessoas (academia_id, nome, nome_social, nascimento)
    values (p_academia, nom, privado.texto(p_dados, 'nome_social'), nasc) returning id into al;
    insert into public.alunos (id, academia_id, unidade_id, matricula, inicio)
    values (al, p_academia, uni, (select coalesce(max(matricula), 0) + 1 from public.alunos where academia_id = p_academia), ini);
    insert into public.aluno_situacoes (academia_id, aluno_id, situacao, por) values (p_academia, al, 'ativo', auth.uid());
    perform privado.gravar_privado(p_academia, al, p_dados);
    if p_responsavel is not null then
      perform privado.ligar_responsavel(p_academia, al, privado.texto(p_responsavel, 'id')::uuid, p_responsavel);
    end if;
  else
    update public.alunos set unidade_id = uni, inicio = ini where id = al and academia_id = p_academia;
    if not found then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
    update public.pessoas set nome = nom, nome_social = privado.texto(p_dados, 'nome_social'), nascimento = nasc where id = al;
    -- Quem não vê o contato também não o altera.
    if privado.tem_permissao(p_academia, 'alunos.contato') then perform privado.gravar_privado(p_academia, al, p_dados); end if;
  end if;
  perform privado.exigir_responsavel(al);
  return al;
end $$;

create function public.salvar_responsavel(p_aluno uuid, p_responsavel uuid, p_dados jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'alunos.editar');
begin
  perform 1 from public.academias where id = a.academia_id for update;
  return privado.ligar_responsavel(a.academia_id, a.id, p_responsavel, p_dados);
end $$;

create function public.remover_responsavel(p_aluno uuid, p_responsavel uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'alunos.editar');
begin
  perform 1 from public.academias where id = a.academia_id for update;
  delete from public.responsabilidades where aluno_id = a.id and responsavel_id = p_responsavel;
  if not found then return; end if;
  perform privado.exigir_responsavel(a.id);
  -- Dado pessoal que não serve mais a ninguém não fica guardado.
  delete from public.pessoas p where p.id = p_responsavel and p.conta_id is null
    and not exists (select 1 from public.alunos where id = p.id)
    and not exists (select 1 from public.responsabilidades where responsavel_id = p.id);
end $$;

create function public.mudar_situacao_aluno(p_aluno uuid, p_situacao public.situacao_aluno, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'alunos.situacao');
begin
  update public.alunos set situacao = p_situacao where id = a.id and situacao <> p_situacao;
  if found then
    insert into public.aluno_situacoes (academia_id, aluno_id, situacao, motivo, por)
    values (a.academia_id, a.id, p_situacao, nullif(btrim(p_motivo), ''), auth.uid());
  end if;
end $$;

create function public.anotar_aluno(p_aluno uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'alunos.ver');
begin
  insert into public.aluno_observacoes (academia_id, aluno_id, texto, autor) values (a.academia_id, a.id, btrim(p_texto), auth.uid());
end $$;

create function public.apagar_anotacao(p_anotacao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.aluno_observacoes;
begin
  select * into o from public.aluno_observacoes where id = p_anotacao;
  perform privado.exigir_permissao(o.academia_id, 'alunos.ver');
  if o.autor is distinct from auth.uid() and not privado.tem_papel(o.academia_id, 'dono') then
    raise exception 'Só quem escreveu ou o dono pode apagar.' using errcode = '42501';
  end if;
  delete from public.aluno_observacoes where id = o.id;
end $$;

-- ---------------------------------------------------------------- leituras

create function public.listar_alunos(p_academia uuid, p_busca text default '', p_situacao public.situacao_aluno default null, p_unidade uuid default null, p_pular integer default 0)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b text := lower(extensions.unaccent(btrim(coalesce(p_busca, ''))));
begin
  perform privado.exigir_permissao(p_academia, 'alunos.ver');
  return (
    with achados as (
      select a.id, a.matricula, a.situacao, coalesce(p.nome_social, p.nome) as nome, p.nascimento, u.nome as unidade
      from public.alunos a join public.pessoas p on p.id = a.id join public.unidades u on u.id = a.unidade_id
      where a.academia_id = p_academia and (p_unidade is null or a.unidade_id = p_unidade)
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

create function public.ver_aluno(p_aluno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.alunos := privado.aluno_para(p_aluno, 'alunos.ver');
  contato boolean := privado.tem_permissao(a.academia_id, 'alunos.contato');
begin
  return (
    select jsonb_build_object(
      'id', a.id, 'matricula', a.matricula, 'situacao', a.situacao, 'inicio', a.inicio,
      'unidade_id', a.unidade_id, 'unidade', (select nome from public.unidades where id = a.unidade_id),
      'nome', p.nome, 'nome_social', p.nome_social, 'nascimento', p.nascimento, 'menor', privado.menor(a.id),
      'privado', case when contato then (select to_jsonb(x) - array['pessoa_id', 'academia_id'] from public.pessoa_privado x where x.pessoa_id = a.id) end,
      'responsaveis', coalesce((select jsonb_agg(jsonb_build_object('id', rp.id, 'nome', rp.nome, 'parentesco', r.parentesco, 'financeiro', r.financeiro,
          'privado', case when contato then (select to_jsonb(x) - array['pessoa_id', 'academia_id'] from public.pessoa_privado x where x.pessoa_id = rp.id) end)
          order by r.financeiro desc, rp.nome)
        from public.responsabilidades r join public.pessoas rp on rp.id = r.responsavel_id where r.aluno_id = a.id), '[]'),
      'dependentes', coalesce((select jsonb_agg(jsonb_build_object('id', dp.id, 'nome', coalesce(dp.nome_social, dp.nome)) order by dp.nome)
        from public.responsabilidades r join public.pessoas dp on dp.id = r.aluno_id where r.responsavel_id = a.id), '[]'),
      'situacoes', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'situacao', s.situacao, 'motivo', s.motivo, 'criado_em', s.criado_em,
          'por', coalesce(c.nome, 'Conta excluída')) order by s.id desc)
        from public.aluno_situacoes s left join public.contas c on c.id = s.por where s.aluno_id = a.id), '[]'),
      'observacoes', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'texto', o.texto, 'criado_em', o.criado_em,
          'autor', coalesce(c.nome, 'Conta excluída'), 'pode_apagar', o.autor is not distinct from auth.uid() or privado.tem_papel(a.academia_id, 'dono')) order by o.criado_em desc)
        from public.aluno_observacoes o left join public.contas c on c.id = o.autor where o.aluno_id = a.id), '[]')
    ) from public.pessoas p where p.id = a.id
  );
end $$;

-- Para irmãos: encontra um adulto já cadastrado, mostrando de quem ele cuida.
create function public.buscar_responsaveis(p_academia uuid, p_busca text) returns table (id uuid, nome text, detalhe text)
language plpgsql stable security definer set search_path = '' as $$
declare b text := lower(extensions.unaccent(btrim(coalesce(p_busca, ''))));
begin
  perform privado.exigir_permissao(p_academia, 'alunos.editar');
  perform privado.exigir_permissao(p_academia, 'alunos.ver');
  if char_length(b) < 2 then return; end if;
  return query
  select p.id, p.nome, coalesce(
    (select 'Responsável por ' || string_agg(coalesce(d.nome_social, d.nome), ', ' order by d.nome)
     from public.responsabilidades r join public.pessoas d on d.id = r.aluno_id where r.responsavel_id = p.id), 'Aluno')
  from public.pessoas p
  where p.academia_id = p_academia and not privado.menor(p.id) and position(b in lower(extensions.unaccent(p.nome))) > 0
  order by p.nome, p.id limit 8;
end $$;

-- A central passa a mostrar quantos alunos cada academia tem. Só o número.
drop function public.central_academias();
create function public.central_academias()
returns table (id uuid, nome text, cidade text, situacao public.situacao_academia, demonstracao boolean, criado_em timestamptz, unidades bigint, equipe bigint, alunos bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_admin() then raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501'; end if;
  return query select a.id, a.nome, a.cidade, a.situacao, a.demonstracao, a.criado_em,
    (select count(*) from public.unidades u where u.academia_id = a.id and u.ativa),
    (select count(*) from public.vinculos v where v.academia_id = a.id and v.ativo),
    (select count(*) from public.alunos al where al.academia_id = a.id and al.situacao = 'ativo')
  from public.academias a order by a.criado_em desc;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text) to anon;
