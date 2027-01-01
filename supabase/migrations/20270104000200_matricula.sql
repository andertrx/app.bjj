-- Fase 2.3: matrícula online, consentimento, saúde, documentos, foto, importação e acesso de alunos e responsáveis.
-- Como antes: nenhuma tabela é lida direto pelo app.

-- ---------------------------------------------------------------- termos e questionário

-- Os termos da matrícula não travam a entrada no sistema: são aceitos no próprio pedido.
create or replace function privado.termos_em_dia(p_conta uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.termos t where t.vigente and t.tipo in ('uso', 'privacidade')
      and not exists (select 1 from public.consentimentos c where c.termo_id = t.id and c.conta_id = p_conta)
  );
$$;

-- RASCUNHO. Precisa de revisão de um advogado antes do lançamento.
insert into public.termos (tipo, versao, titulo, texto) values
('matricula', 'rascunho-1', 'Uso dos dados na matrícula', 'Versão de rascunho, em revisão.

A academia vai guardar os dados informados neste pedido: nome, nascimento, contato, documentos e, no caso de menor de idade, os dados do responsável.

Para que servem: fazer a matrícula, organizar as aulas, falar com você e agir em uma emergência.

Quem vê: a equipe da academia, conforme a função de cada pessoa. O professor vê os alunos das turmas dele, sem CPF nem endereço. Os dados não são vendidos.

Se o pedido for recusado, os dados enviados são apagados.

No caso de menor de 18 anos, você declara ser o responsável legal e autoriza o uso dos dados no interesse dele.

Você pode corrigir os dados, baixar uma cópia e pedir a exclusão quando quiser, dentro do sistema.'),
('saude', 'rascunho-1', 'Autorização para dados de saúde', 'Versão de rascunho, em revisão.

As respostas do questionário de saúde são dados sensíveis e só são guardadas com a sua autorização.

Para que servem: a academia saber se há algum cuidado necessário durante o treino.

Quem vê: só as pessoas que o dono da academia autorizar. Cada leitura fica registrada, e você pode conferir quem viu.

A frase de aviso ao professor, se você escrever uma, aparece para os professores das turmas do aluno.

Responder é opcional. Você pode apagar as respostas quando quiser, dentro do sistema.

O questionário não substitui uma consulta médica.');

create table public.questionarios_saude (
  id uuid primary key default gen_random_uuid(),
  versao text not null unique,
  perguntas text[] not null check (cardinality(perguntas) between 1 and 30),
  vigente boolean not null default true
);
create unique index questionario_vigente_unico on public.questionarios_saude (vigente) where vigente;
-- RASCUNHO. Mesmos temas do PAR-Q, com redação própria. Revisar com um profissional de saúde.
insert into public.questionarios_saude (versao, perguntas) values ('rascunho-1', array[
  'Algum médico já disse que você tem um problema de coração, ou que só deve se exercitar com orientação médica?',
  'Você sente dor no peito quando faz esforço físico?',
  'No último mês, sentiu dor no peito mesmo parado?',
  'Você perde o equilíbrio por tontura, ou já desmaiou?',
  'Tem algum problema nos ossos ou nas articulações que o exercício pode piorar?',
  'Toma remédio receitado para pressão ou para o coração?',
  'Sabe de algum outro motivo para não fazer exercício físico?'
]);

-- ---------------------------------------------------------------- tabelas

create type public.situacao_pedido as enum ('pendente', 'recusado');
create type public.tipo_documento as enum ('identidade', 'atestado', 'autorizacao', 'outro');

alter table public.pessoas add column foto text check (char_length(foto) <= 200);
alter table public.alunos add column exclusao_pedida_em timestamptz, add column removido_em timestamptz;

create table public.links_matricula (
  academia_id uuid primary key references public.academias (id),
  codigo text not null unique,
  aberta boolean not null default true
);

-- Quarentena. Aprovado: vira aluno e a linha some. Recusado: fica só o nome e o motivo, até a pessoa ler.
create table public.pedidos_matricula (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  conta_id uuid not null references public.contas (id) on delete cascade,
  unidade_id uuid not null,
  turma_id uuid,
  proprio boolean not null,
  aluno jsonb not null,
  responsavel jsonb,
  saude jsonb,
  termo_matricula uuid not null references public.termos (id),
  termo_saude uuid references public.termos (id),
  situacao public.situacao_pedido not null default 'pendente',
  motivo text check (char_length(motivo) <= 300),
  criado_em timestamptz not null default now(),
  foreign key (academia_id, unidade_id) references public.unidades (academia_id, id),
  foreign key (academia_id, turma_id) references public.turmas (academia_id, id),
  check (saude is null or termo_saude is not null),
  check (situacao = 'pendente' or (responsavel is null and saude is null))
);
create index on public.pedidos_matricula (academia_id, situacao, criado_em);
create index on public.pedidos_matricula (conta_id);

create table public.convites_pessoa (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  pessoa_id uuid not null,
  email text not null check (email ~ '^\S+@\S+\.\S+$' and char_length(email) <= 254),
  codigo_hash bytea not null unique,
  expira_em timestamptz not null default now() + interval '7 days',
  criado_em timestamptz not null default now(),
  foreign key (academia_id, pessoa_id) references public.pessoas (academia_id, id) on delete cascade,
  unique (pessoa_id)
);
create index on public.convites_pessoa (academia_id);

create table public.aluno_consentimentos (
  id bigint generated always as identity primary key,
  academia_id uuid not null,
  aluno_id uuid not null,
  termo_id uuid not null references public.termos (id),
  conta_id uuid references public.contas (id) on delete set null,
  por text not null, -- nome de quem aceitou, como prova
  aceito_em timestamptz not null default now(),
  revogado_em timestamptz,
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id)
);
create index on public.aluno_consentimentos (academia_id, aluno_id);

create table public.aluno_saude (
  aluno_id uuid primary key,
  academia_id uuid not null,
  questionario_id uuid not null references public.questionarios_saude (id),
  respostas boolean[] not null,
  observacao text check (char_length(observacao) <= 500),
  alerta text check (char_length(alerta) <= 120),
  respondido_em timestamptz not null default now(),
  valido_ate date not null,
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id)
);
create index on public.aluno_saude (academia_id);

-- Sem chave para a conta de propósito, como na auditoria.
create table public.saude_acessos (
  id bigint generated always as identity primary key,
  academia_id uuid not null,
  aluno_id uuid not null,
  conta_id uuid not null,
  o_que text not null check (o_que in ('questionario', 'atestado', 'exclusao')),
  criado_em timestamptz not null default now(),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id)
);
create index on public.saude_acessos (academia_id, aluno_id, id desc);
create trigger imutavel before update or delete on public.saude_acessos for each row execute function privado.imutavel();
create trigger imutavel_truncate before truncate on public.saude_acessos for each statement execute function privado.imutavel();

create table public.aluno_documentos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  aluno_id uuid not null,
  tipo public.tipo_documento not null,
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  arquivo text not null unique check (char_length(arquivo) <= 200),
  validade date,
  enviado_por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id)
);
create index on public.aluno_documentos (academia_id, aluno_id);

do $$
declare t text;
begin
  foreach t in array array['questionarios_saude', 'links_matricula', 'pedidos_matricula', 'convites_pessoa', 'aluno_consentimentos', 'aluno_saude', 'saude_acessos', 'aluno_documentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
-- As perguntas são públicas; as respostas, não.
grant select on public.questionarios_saude to authenticated;
create policy ler on public.questionarios_saude for select to authenticated using (true);

-- Quem cuida da equipe vê as contas da equipe, não as de alunos e responsáveis.
drop policy ler on public.contas;
create policy ler on public.contas for select to authenticated using (
  id = (select auth.uid())
  or exists (select 1 from public.vinculos v join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel not in ('aluno', 'responsavel')
    where v.conta_id = contas.id and privado.tem_permissao(v.academia_id, 'equipe.gerenciar'))
);

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('saude.alerta', 'Saúde', 'Ver o aviso de saúde', 'Frase curta que a família autorizou. O professor já vê a dos alunos dele', 14),
  ('saude.ver', 'Saúde', 'Ver questionário e atestados', 'Cada leitura fica registrada. Professor: só os alunos dele', 15);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'saude.alerta', 'sempre'), ('dono', 'saude.ver', 'sempre'),
  ('gestor', 'saude.alerta', 'ligada'), ('gestor', 'saude.ver', 'desligada'),
  ('recepcao', 'saude.alerta', 'desligada'),
  ('professor', 'saude.ver', 'desligada');

-- ---------------------------------------------------------------- quem é da família

-- Decide por esta pessoa: ela mesma, se adulta; o responsável, se for menor ou se não tiver conta própria.
create function privado.cuida(p_pessoa uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pessoas p where p.id = p_pessoa and privado.eh_membro(p.academia_id) and (
    (p.conta_id = (select auth.uid()) and not privado.menor(p.id))
    or ((privado.menor(p.id) or p.conta_id is null) and exists (
      select 1 from public.responsabilidades r join public.pessoas rp on rp.id = r.responsavel_id
      where r.aluno_id = p.id and rp.conta_id = (select auth.uid())))));
$$;
-- Vê e reserva: quem cuida, e o próprio adolescente.
create function privado.acompanha(p_pessoa uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.cuida(p_pessoa) or exists (select 1 from public.pessoas p where p.id = p_pessoa and p.conta_id = (select auth.uid()) and privado.eh_membro(p.academia_id));
$$;

create function privado.exigir_cuida(p_aluno uuid) returns public.alunos
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null or not privado.cuida(a.id) then perform privado.negar(); end if;
  return a;
end $$;

-- Mantém as funções de aluno e responsável iguais ao cadastro.
create function privado.sincronizar_acesso(p_academia uuid, p_conta uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  pe uuid;
  v public.vinculos;
  devidos public.papel[];
begin
  if p_conta is null then return; end if;
  select id into pe from public.pessoas where academia_id = p_academia and conta_id = p_conta;
  devidos := array_remove(array[
    case when exists (select 1 from public.alunos where id = pe and removido_em is null) then 'aluno' end,
    case when exists (select 1 from public.responsabilidades where responsavel_id = pe) then 'responsavel' end]::public.papel[], null);
  select * into v from public.vinculos where academia_id = p_academia and conta_id = p_conta for update;
  if cardinality(devidos) > 0 then
    if v.id is null then
      insert into public.vinculos (academia_id, conta_id) values (p_academia, p_conta) returning * into v;
    elsif not v.ativo then
      -- Quem saiu da equipe volta só como aluno ou responsável.
      delete from public.vinculo_permissoes where vinculo_id = v.id;
      delete from public.vinculo_papeis where vinculo_id = v.id;
      update public.vinculos set ativo = true where id = v.id;
    end if;
    insert into public.vinculo_papeis (academia_id, vinculo_id, papel) select p_academia, v.id, unnest(devidos) on conflict do nothing;
  end if;
  if v.id is null then return; end if;
  delete from public.vinculo_papeis where vinculo_id = v.id and papel in ('aluno', 'responsavel') and papel <> all (devidos);
  delete from public.vinculos where id = v.id and not exists (select 1 from public.vinculo_papeis where vinculo_id = v.id);
end $$;

create function privado.ao_mudar_familia() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'pessoas' then
    perform privado.sincronizar_acesso(new.academia_id, old.conta_id);
    perform privado.sincronizar_acesso(new.academia_id, new.conta_id);
  elsif tg_table_name = 'alunos' then
    perform privado.sincronizar_acesso(new.academia_id, (select conta_id from public.pessoas where id = new.id));
  elsif tg_op = 'DELETE' then
    perform privado.sincronizar_acesso(old.academia_id, (select conta_id from public.pessoas where id = old.responsavel_id));
  else
    perform privado.sincronizar_acesso(new.academia_id, (select conta_id from public.pessoas where id = new.responsavel_id));
  end if;
  return null;
end $$;
create trigger acesso after update of conta_id on public.pessoas for each row when (old.conta_id is distinct from new.conta_id) execute function privado.ao_mudar_familia();
create trigger acesso after insert on public.alunos for each row execute function privado.ao_mudar_familia();
create trigger acesso after insert or delete on public.responsabilidades for each row execute function privado.ao_mudar_familia();

-- ---------------------------------------------------------------- ajustes no que já existia

create or replace function privado.aluno_para(p_aluno uuid, p_permissao text) returns public.alunos
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if p_permissao = 'alunos.ver' and privado.meu_aluno(a.id) then return a; end if;
  perform privado.exigir_permissao(a.academia_id, p_permissao);
  return a;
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
      where a.academia_id = p_academia and a.removido_em is null and (p_unidade is null or a.unidade_id = p_unidade)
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

create or replace function public.remover_responsavel(p_aluno uuid, p_responsavel uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'alunos.editar');
begin
  perform 1 from public.academias where id = a.academia_id for update;
  delete from public.responsabilidades where aluno_id = a.id and responsavel_id = p_responsavel;
  if not found then return; end if;
  perform privado.exigir_responsavel(a.id);
  -- Dado pessoal que não serve mais a ninguém não fica guardado.
  delete from public.pessoas p where p.id = p_responsavel
    and not exists (select 1 from public.alunos where id = p.id)
    and not exists (select 1 from public.responsabilidades where responsavel_id = p.id);
end $$;

create or replace function public.criar_convite(p_academia uuid, p_email text, p_papeis public.papel[]) returns text
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := privado.exigir_login();
  papeis_ok public.papel[];
  mail text := lower(btrim(p_email));
  codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform privado.exigir_permissao(p_academia, 'equipe.gerenciar');
  papeis_ok := privado.conferir_papeis(p_papeis);
  perform privado.exigir_alcada(p_academia, papeis_ok);
  if mail is null or mail !~ '^\S+@\S+\.\S+$' then
    raise exception 'Informe um e-mail válido.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.vinculos v join public.contas c on c.id = v.conta_id
             where v.academia_id = p_academia and v.ativo and c.email = mail
               and exists (select 1 from public.vinculo_papeis vp where vp.vinculo_id = v.id and vp.papel not in ('aluno', 'responsavel'))) then
    raise exception 'Essa pessoa já faz parte da equipe.' using errcode = 'P0001';
  end if;
  -- Trava a academia: dois convites iguais ao mesmo tempo não colidem.
  perform 1 from public.academias where id = p_academia for update;
  if (select count(*) from public.convites where academia_id = p_academia and criado_em > now() - interval '1 day') >= 100 then
    raise exception 'Limite de convites de hoje atingido. Tente amanhã.' using errcode = 'P0001';
  end if;
  update public.convites set situacao = 'cancelado' where academia_id = p_academia and email = mail and situacao = 'pendente';
  insert into public.convites (academia_id, email, papeis, codigo_hash, criado_por)
  values (p_academia, mail, papeis_ok, sha256(codigo::bytea), u);
  return codigo;
end $$;

create or replace function public.definir_acesso(p_vinculo uuid, p_ativo boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.vinculos := privado.vinculo_para_gerir(p_vinculo);
begin
  if v.conta_id = auth.uid() then
    raise exception 'Você não pode retirar o próprio acesso.' using errcode = 'P0001';
  end if;
  -- Quem também é aluno ou responsável perde só as funções da equipe.
  if not p_ativo and exists (select 1 from public.vinculo_papeis where vinculo_id = v.id and papel in ('aluno', 'responsavel')) then
    delete from public.vinculo_permissoes where vinculo_id = v.id;
    delete from public.vinculo_papeis where vinculo_id = v.id and papel not in ('aluno', 'responsavel');
  else
    update public.vinculos set ativo = p_ativo where id = v.id;
  end if;
  if not p_ativo then
    update public.convites set situacao = 'cancelado'
    where academia_id = v.academia_id and criado_por = v.conta_id and situacao = 'pendente';
  end if;
end $$;

create or replace function privado.conferir_aluno_turma(p_turma public.turmas, p_aluno uuid, p_fora_da_idade boolean) returns void
language plpgsql stable security definer set search_path = '' as $$
declare anos int;
begin
  if not exists (select 1 from public.alunos where id = p_aluno and academia_id = p_turma.academia_id)
    or not (privado.tem_permissao(p_turma.academia_id, 'alunos.ver') or privado.meu_aluno(p_aluno) or privado.acompanha(p_aluno)) then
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

create or replace function public.central_academias()
returns table (id uuid, nome text, cidade text, situacao public.situacao_academia, demonstracao boolean, criado_em timestamptz, unidades bigint, equipe bigint, alunos bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_admin() then raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501'; end if;
  return query select a.id, a.nome, a.cidade, a.situacao, a.demonstracao, a.criado_em,
    (select count(*) from public.unidades u where u.academia_id = a.id and u.ativa),
    (select count(*) from public.vinculos v where v.academia_id = a.id and v.ativo
      and exists (select 1 from public.vinculo_papeis vp where vp.vinculo_id = v.id and vp.papel not in ('aluno', 'responsavel'))),
    (select count(*) from public.alunos al where al.academia_id = a.id and al.situacao = 'ativo')
  from public.academias a order by a.criado_em desc;
end $$;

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
      when a.tabela in ('pessoas', 'pessoa_privado', 'alunos', 'responsabilidades', 'turma_alunos', 'matriculas', 'aluno_saude', 'aluno_documentos', 'acessos_pessoa', 'exclusoes')
        then case when ve_alunos then coalesce((select coalesce(p.nome_social, p.nome) from public.pessoas p where p.id::text = a.alvo and p.academia_id = p_academia), 'pessoa removida') else 'uma pessoa' end
      else a.alvo end,
    a.antes, a.depois, a.criado_em
  from public.auditoria a left join public.contas c on c.id = a.conta_id
  where a.academia_id = p_academia and (p_antes_de is null or a.id < p_antes_de)
  order by a.id desc limit 50;
end $$;

-- A equipe com permissão passa na frente; senão, só a família do aluno. Devolve se é a família.
create function privado.reserva_de_familia(p_aula uuid, p_aluno uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare a public.aulas;
begin
  select * into a from public.aulas where id = p_aula;
  if privado.alcance_total(a.academia_id, 'reservas.gerenciar') or (privado.tem_permissao(a.academia_id, 'reservas.gerenciar') and privado.minha_aula(a.id)) then return false; end if;
  if a.id is null or not privado.acompanha(p_aluno) or not exists (select 1 from public.alunos where id = p_aluno and academia_id = a.academia_id) then perform privado.negar(); end if;
  return true;
end $$;

create or replace function public.reservar_aula(p_aula uuid, p_aluno uuid, p_fora_da_idade boolean default false) returns public.situacao_reserva
language plpgsql security definer set search_path = '' as $$
declare
  familia boolean := privado.reserva_de_familia(p_aula, p_aluno);
  a public.aulas;
  t public.turmas;
  s public.situacao_reserva;
begin
  select * into a from public.aulas where id = p_aula;
  select * into t from public.turmas where id = a.turma_id for no key update;
  select * into a from public.aulas where id = p_aula;
  if a.id is null or a.situacao = 'cancelada' then raise exception 'Esta aula foi cancelada.' using errcode = 'P0001'; end if;
  if privado.instante(a.academia_id, a.data, a.hora) + make_interval(mins => a.duracao) < now() then
    raise exception 'Esta aula já terminou.' using errcode = 'P0001';
  end if;
  if familia then
    if privado.instante(a.academia_id, a.data, a.hora) <= now() then raise exception 'Esta aula já começou.' using errcode = 'P0001'; end if;
    if not t.exige_reserva or not exists (select 1 from public.turma_alunos where turma_id = t.id and aluno_id = p_aluno and situacao = 'inscrito' and ate is null) then
      raise exception 'Fale com a academia para entrar nesta turma.' using errcode = 'P0001';
    end if;
  end if;
  perform privado.conferir_aluno_turma(t, p_aluno, p_fora_da_idade or familia);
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

create or replace function public.cancelar_reserva(p_aula uuid, p_aluno uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  familia boolean := privado.reserva_de_familia(p_aula, p_aluno);
  a public.aulas;
  chamados text[];
begin
  select * into a from public.aulas where id = p_aula;
  if familia and privado.instante(a.academia_id, a.data, a.hora) <= now() then raise exception 'Esta aula já começou.' using errcode = 'P0001'; end if;
  perform 1 from public.turmas where id = a.turma_id for no key update;
  update public.reservas set situacao = 'cancelada' where aula_id = a.id and aluno_id = p_aluno and situacao <> 'cancelada';
  if not found then return '{}'; end if;
  chamados := privado.chamar_espera_aula(a.id);
  -- A família não fica sabendo o nome de quem estava na fila.
  return case when familia then '{}' else chamados end;
end $$;

-- ---------------------------------------------------------------- convite de acesso para aluno e responsável

create function public.convidar_pessoa(p_pessoa uuid, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  p public.pessoas;
  mail text := lower(btrim(p_email));
  codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select * into p from public.pessoas where id = p_pessoa;
  if privado.menor(p.id) then
    -- Adolescente só entra com a autorização de quem responde por ele.
    if privado.cuida(p.id) is not true then
      if privado.tem_permissao(p.academia_id, 'alunos.editar') then
        raise exception 'Para menores de 18 anos, quem libera o acesso é o responsável, na conta dele.' using errcode = 'P0001';
      end if;
      perform privado.negar();
    end if;
    if p.nascimento + interval '13 years' > privado.hoje(p.academia_id) then
      raise exception 'Antes dos 13 anos, o acesso é só pela conta do responsável.' using errcode = 'P0001';
    end if;
  else
    perform privado.exigir_permissao(p.academia_id, 'alunos.editar');
    perform privado.exigir_permissao(p.academia_id, 'alunos.contato');
  end if;
  if mail is null or mail !~ '^\S+@\S+\.\S+$' then raise exception 'Informe um e-mail válido.' using errcode = 'P0001'; end if;
  if p.conta_id is not null then raise exception 'Esta pessoa já tem acesso.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.alunos where id = p.id and removido_em is null) and not exists (select 1 from public.responsabilidades where responsavel_id = p.id) then
    raise exception 'Esta pessoa não é aluna nem responsável.' using errcode = 'P0001';
  end if;
  insert into public.convites_pessoa (academia_id, pessoa_id, email, codigo_hash) values (p.academia_id, p.id, mail, sha256(codigo::bytea))
  on conflict (pessoa_id) do update set email = excluded.email, codigo_hash = excluded.codigo_hash, expira_em = excluded.expira_em, criado_em = now();
  perform privado.registrar(p.academia_id, 'acessos_pessoa', 'insert', p.id::text, null);
  return codigo;
end $$;

create function public.retirar_acesso_pessoa(p_pessoa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.pessoas;
begin
  select * into p from public.pessoas where id = p_pessoa;
  if not (privado.menor(p.id) and privado.cuida(p.id)) is true then
    perform privado.exigir_permissao(p.academia_id, 'alunos.editar');
    perform privado.exigir_permissao(p.academia_id, 'alunos.contato');
  end if;
  delete from public.convites_pessoa where pessoa_id = p.id;
  update public.pessoas set conta_id = null where id = p.id and conta_id is not null;
  perform privado.registrar(p.academia_id, 'acessos_pessoa', 'delete', p.id::text, null);
end $$;

create or replace function public.ver_convite(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('academia', a.nome, 'cidade', a.cidade, 'cor', a.cor, 'logo', a.logo,
    'papeis', c.papeis, 'email', privado.ocultar_email(c.email), 'para', null)
  from public.convites c join public.academias a on a.id = c.academia_id
  where c.codigo_hash = sha256(p_codigo::bytea) and c.situacao = 'pendente' and c.expira_em > now() and a.situacao = 'ativa'
  union all
  select jsonb_build_object('academia', a.nome, 'cidade', a.cidade, 'cor', a.cor, 'logo', a.logo,
    'papeis', to_jsonb(array_remove(array[case when exists (select 1 from public.alunos where id = p.id) then 'aluno' end,
      case when exists (select 1 from public.responsabilidades where responsavel_id = p.id) then 'responsavel' end], null)),
    'email', privado.ocultar_email(c.email), 'para', split_part(coalesce(p.nome_social, p.nome), ' ', 1))
  from public.convites_pessoa c join public.pessoas p on p.id = c.pessoa_id and p.conta_id is null join public.academias a on a.id = c.academia_id
  where c.codigo_hash = sha256(p_codigo::bytea) and c.expira_em > now() and a.situacao = 'ativa';
$$;

create function privado.aceitar_acesso(p_conta uuid, p_codigo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c public.convites_pessoa;
begin
  select co.* into c from public.convites_pessoa co join public.academias a on a.id = co.academia_id and a.situacao = 'ativa'
  join public.pessoas p on p.id = co.pessoa_id and p.conta_id is null
  where co.codigo_hash = sha256(p_codigo::bytea) and co.expira_em > now() for update of co;
  if not found then raise exception 'Este convite não vale mais. Peça um novo à academia.' using errcode = 'P0001'; end if;
  if not exists (select 1 from auth.users where id = p_conta and lower(email) = c.email and email_confirmed_at is not null) then
    raise exception 'Este convite foi enviado para outro e-mail. Entre com a conta de %.', privado.ocultar_email(c.email) using errcode = 'P0001';
  end if;
  if exists (select 1 from public.pessoas where academia_id = c.academia_id and conta_id = p_conta) then
    raise exception 'Sua conta já está ligada a outro cadastro nesta academia. Fale com a recepção.' using errcode = 'P0001';
  end if;
  update public.pessoas set conta_id = p_conta where id = c.pessoa_id;
  delete from public.convites_pessoa where id = c.id;
  return c.academia_id;
end $$;

create or replace function public.aceitar_convite(p_codigo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := privado.exigir_login();
  c public.convites;
  vi uuid;
begin
  perform privado.exigir_termos(u);
  if exists (select 1 from public.convites_pessoa where codigo_hash = sha256(p_codigo::bytea)) then return privado.aceitar_acesso(u, p_codigo); end if;
  select co.* into c from public.convites co join public.academias a on a.id = co.academia_id
  where co.codigo_hash = sha256(p_codigo::bytea) and co.situacao = 'pendente' and co.expira_em > now() and a.situacao = 'ativa'
  for update of co;
  if not found then
    raise exception 'Este convite não vale mais. Peça um novo à academia.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users where id = u and lower(email) = c.email and email_confirmed_at is not null) then
    raise exception 'Este convite foi enviado para outro e-mail. Entre com a conta de %.', privado.ocultar_email(c.email) using errcode = 'P0001';
  end if;
  insert into public.vinculos (academia_id, conta_id) values (c.academia_id, u)
  on conflict (academia_id, conta_id) do update set ativo = true returning id into vi;
  -- Quem volta entra só com as funções do convite novo.
  delete from public.vinculo_permissoes where vinculo_id = vi;
  delete from public.vinculo_papeis where vinculo_id = vi and papel <> all (c.papeis) and papel not in ('aluno', 'responsavel');
  insert into public.vinculo_papeis (academia_id, vinculo_id, papel) select c.academia_id, vi, unnest(c.papeis) on conflict do nothing;
  update public.convites set situacao = 'aceito' where id = c.id;
  return c.academia_id;
end $$;

-- ---------------------------------------------------------------- link de matrícula

create function public.link_matricula(p_academia uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'alunos.editar');
  insert into public.links_matricula (academia_id, codigo) values (p_academia, left(replace(gen_random_uuid()::text, '-', ''), 12)) on conflict do nothing;
  return (select jsonb_build_object('codigo', codigo, 'aberta', aberta) from public.links_matricula where academia_id = p_academia);
end $$;

-- p_trocar: gera outro endereço e o antigo para de funcionar.
create function public.mudar_link_matricula(p_academia uuid, p_aberta boolean, p_trocar boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.link_matricula(p_academia);
  update public.links_matricula set aberta = p_aberta, codigo = case when p_trocar then left(replace(gen_random_uuid()::text, '-', ''), 12) else codigo end where academia_id = p_academia;
  perform privado.registrar(p_academia, 'links_matricula', 'update', null, jsonb_build_object('aberta', p_aberta, 'trocou', p_trocar));
end $$;

-- Para a família matricular mais alguém. Nulo com as matrículas fechadas.
create function public.link_aberto(p_academia uuid) returns text
language sql stable security definer set search_path = '' as $$
  select codigo from public.links_matricula where academia_id = p_academia and aberta and privado.eh_membro(p_academia);
$$;

-- Aberto sem login: só o que a academia já divulga.
create function public.ver_matricula(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('academia_id', a.id, 'academia', a.nome, 'cidade', a.cidade, 'cor', a.cor, 'logo', a.logo,
    'unidades', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'endereco', endereco) order by nome), '[]') from public.unidades where academia_id = a.id and ativa),
    'turmas', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'unidade_id', t.unidade_id, 'idade_min', t.idade_min, 'idade_max', t.idade_max,
        'horarios', (select coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'hora', to_char(hora, 'HH24:MI'), 'duracao', duracao) order by dia, hora), '[]') from public.turma_horarios where turma_id = t.id)) order by t.nome), '[]')
      from public.turmas t where t.academia_id = a.id and t.ativa),
    -- Quem já está cadastrado como adulto não preenche os próprios dados de novo.
    'ja_sou', (select coalesce(nome_social, nome) from public.pessoas where academia_id = a.id and conta_id = (select auth.uid()) and not privado.menor(id)),
    'ja_aluno', exists (select 1 from public.pessoas p join public.alunos al on al.id = p.id where p.academia_id = a.id and p.conta_id = (select auth.uid())))
  from public.links_matricula l join public.academias a on a.id = l.academia_id
  where l.codigo = p_codigo and l.aberta and a.situacao = 'ativa';
$$;

-- Fica só com os campos conhecidos, no formato certo.
create function privado.limpar_contato(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare r jsonb := jsonb_strip_nulls(jsonb_build_object('nome', privado.texto(p, 'nome'), 'cpf', privado.numeros(p, 'cpf'), 'telefone', privado.numeros(p, 'telefone'),
  'email', lower(privado.texto(p, 'email')), 'endereco', privado.texto(p, 'endereco'), 'emergencia_nome', privado.texto(p, 'emergencia_nome'), 'emergencia_telefone', privado.numeros(p, 'emergencia_telefone')));
begin
  if char_length(r ->> 'nome') not between 2 and 120 or char_length(r ->> 'endereco') > 200 or char_length(r ->> 'emergencia_nome') > 120 then
    raise exception 'Confira os dados: algum campo está curto ou longo demais.' using errcode = 'P0001';
  end if;
  if r ? 'cpf' and not privado.cpf_valido(r ->> 'cpf') then raise exception 'CPF inválido. Confira os números.' using errcode = 'P0001'; end if;
  if (r ->> 'telefone') !~ '^[0-9]{10,13}$' or (r ->> 'emergencia_telefone') !~ '^[0-9]{10,13}$' then raise exception 'Informe o telefone com DDD.' using errcode = 'P0001'; end if;
  if (r ->> 'email') !~ '^\S+@\S+\.\S+$' or char_length(r ->> 'email') > 254 then raise exception 'E-mail inválido.' using errcode = 'P0001'; end if;
  return r;
end $$;

-- {respostas: [true, false...], observacao, alerta}. Nulo quando a pessoa deixou para depois.
create function privado.limpar_saude(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare q public.questionarios_saude;
begin
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;
  select * into q from public.questionarios_saude where vigente;
  if jsonb_typeof(p -> 'respostas') is distinct from 'array' or jsonb_array_length(p -> 'respostas') <> cardinality(q.perguntas)
    or exists (select 1 from jsonb_array_elements(p -> 'respostas') x where jsonb_typeof(x) <> 'boolean') then
    raise exception 'Responda todas as perguntas de saúde.' using errcode = 'P0001';
  end if;
  if char_length(privado.texto(p, 'observacao')) > 500 or char_length(privado.texto(p, 'alerta')) > 120 then raise exception 'O texto de saúde está longo demais.' using errcode = 'P0001'; end if;
  return jsonb_build_object('questionario_id', q.id, 'respostas', p -> 'respostas', 'observacao', privado.texto(p, 'observacao'), 'alerta', privado.texto(p, 'alerta'));
end $$;

create function privado.termo_aceito(p_termo uuid, p_tipo text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.termos where id = p_termo and tipo::text = p_tipo and vigente) then
    raise exception 'Leia e aceite a autorização para continuar.' using errcode = 'P0001';
  end if;
  return p_termo;
end $$;

create function public.enviar_matricula(p_codigo text, p_dados jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := privado.exigir_login();
  ac uuid;
  al jsonb;
  re jsonb;
  sa jsonb;
  nasc date;
  eh_proprio boolean := coalesce((p_dados ->> 'proprio')::boolean, false);
  uni uuid := privado.texto(p_dados, 'unidade_id')::uuid;
  tur uuid := privado.texto(p_dados, 'turma_id')::uuid;
  cadastrado uuid;
  r uuid;
begin
  perform privado.exigir_termos(u);
  select l.academia_id into ac from public.links_matricula l join public.academias a on a.id = l.academia_id where l.codigo = p_codigo and l.aberta and a.situacao = 'ativa';
  if ac is null then raise exception 'As matrículas por este link estão fechadas. Fale com a academia.' using errcode = 'P0001'; end if;
  perform 1 from public.contas where id = u for update;
  if (select count(*) from public.pedidos_matricula where conta_id = u and situacao = 'pendente') >= 10 then
    raise exception 'Você já tem 10 pedidos em análise. Espere a resposta da academia.' using errcode = 'P0001';
  end if;
  select id into cadastrado from public.pessoas where academia_id = ac and conta_id = u;
  if privado.menor(cadastrado) then raise exception 'A matrícula precisa ser feita por um adulto.' using errcode = 'P0001'; end if;

  al := privado.limpar_contato(p_dados -> 'aluno');
  nasc := privado.texto(p_dados -> 'aluno', 'nascimento')::date;
  if not al ? 'nome' or nasc is null then raise exception 'Preencha nome e nascimento.' using errcode = 'P0001'; end if;
  if nasc > privado.hoje(ac) or nasc <= '1900-01-01' then raise exception 'Confira a data de nascimento.' using errcode = 'P0001'; end if;
  if eh_proprio and nasc + interval '18 years' > privado.hoje(ac) then
    raise exception 'Para menores de 18 anos, quem faz a matrícula é o responsável.' using errcode = 'P0001';
  end if;
  al := al || jsonb_strip_nulls(jsonb_build_object('nascimento', nasc, 'nome_social', left(privado.texto(p_dados -> 'aluno', 'nome_social'), 120)));
  if eh_proprio then
    if exists (select 1 from public.alunos where id = cadastrado) then raise exception 'Você já é aluno desta academia.' using errcode = 'P0001'; end if;
    if not al ? 'telefone' then raise exception 'Informe seu telefone com DDD.' using errcode = 'P0001'; end if;
    al := al || jsonb_build_object('email', (select email from public.contas where id = u));
  else
    re := privado.limpar_contato(p_dados -> 'responsavel') || jsonb_build_object('parentesco', left(privado.texto(p_dados -> 'responsavel', 'parentesco'), 40), 'email', (select email from public.contas where id = u));
    if char_length(re ->> 'parentesco') >= 2 is not true then raise exception 'Informe o parentesco.' using errcode = 'P0001'; end if;
    if cadastrado is null and not (re ? 'nome' and re ? 'telefone') then raise exception 'Preencha seu nome e telefone.' using errcode = 'P0001'; end if;
    if re ->> 'cpf' = al ->> 'cpf' then raise exception 'O CPF do aluno é igual ao do responsável.' using errcode = 'P0001'; end if;
  end if;
  if not exists (select 1 from public.unidades where id = uni and academia_id = ac and ativa) then raise exception 'Escolha uma unidade.' using errcode = 'P0001'; end if;
  if tur is not null and not exists (select 1 from public.turmas where id = tur and academia_id = ac and unidade_id = uni and ativa) then raise exception 'Esta turma não está mais disponível.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.pedidos_matricula where conta_id = u and academia_id = ac and situacao = 'pendente' and ((eh_proprio and proprio) or (aluno ->> 'nascimento' = al ->> 'nascimento'
      and lower(extensions.unaccent(aluno ->> 'nome')) = lower(extensions.unaccent(al ->> 'nome'))))) then
    raise exception 'Este pedido já foi enviado e está em análise.' using errcode = 'P0001';
  end if;
  sa := privado.limpar_saude(p_dados -> 'saude');
  insert into public.pedidos_matricula (academia_id, conta_id, unidade_id, turma_id, proprio, aluno, responsavel, saude, termo_matricula, termo_saude)
  values (ac, u, uni, tur, eh_proprio, al, re, sa, privado.termo_aceito(privado.texto(p_dados, 'termo_matricula')::uuid, 'matricula'),
    case when sa is not null then privado.termo_aceito(privado.texto(p_dados, 'termo_saude')::uuid, 'saude') end) returning id into r;
  return r;
end $$;

-- Quem enviou desiste, ou tira da lista um pedido recusado.
create function public.retirar_pedido(p_pedido uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.pedidos_matricula where id = p_pedido and conta_id = (select auth.uid());
$$;

alter function public.meu_acesso() set schema privado;
alter function privado.meu_acesso() rename to meu_acesso_base;
create function public.meu_acesso() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.meu_acesso_base() || jsonb_build_object('pedidos', coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'academia', a.nome, 'nome', p.aluno ->> 'nome', 'situacao', p.situacao, 'motivo', p.motivo, 'criado_em', p.criado_em) order by p.criado_em)
    from public.pedidos_matricula p join public.academias a on a.id = p.academia_id where p.conta_id = (select auth.uid())), '[]'));
$$;

-- ---------------------------------------------------------------- análise dos pedidos

create function privado.pedido_para(p_pedido uuid) returns public.pedidos_matricula
language plpgsql stable security definer set search_path = '' as $$
declare p public.pedidos_matricula;
begin
  select * into p from public.pedidos_matricula where id = p_pedido and situacao = 'pendente';
  perform privado.exigir_permissao(p.academia_id, 'alunos.editar');
  perform privado.exigir_permissao(p.academia_id, 'alunos.contato');
  return p;
end $$;

create function public.listar_pedidos(p_academia uuid) returns table (id uuid, nome text, nascimento date, proprio boolean, enviado_por text, unidade text, turma text, criado_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'alunos.editar');
  return query select p.id, p.aluno ->> 'nome', (p.aluno ->> 'nascimento')::date, p.proprio, c.nome, u.nome, t.nome, p.criado_em
  from public.pedidos_matricula p join public.contas c on c.id = p.conta_id join public.unidades u on u.id = p.unidade_id left join public.turmas t on t.id = p.turma_id
  where p.academia_id = p_academia and p.situacao = 'pendente' order by p.criado_em;
end $$;

-- O responsável que o pedido vai usar, se já houver cadastro: a mesma conta ou o mesmo CPF.
create function privado.responsavel_do_pedido(p public.pedidos_matricula) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((select id from public.pessoas where academia_id = p.academia_id and conta_id = p.conta_id),
    (select x.pessoa_id from public.pessoa_privado x join public.pessoas pe on pe.id = x.pessoa_id and pe.conta_id is null
      where x.academia_id = p.academia_id and x.cpf = p.responsavel ->> 'cpf'));
$$;

-- As respostas de saúde não aparecem aqui: só se foram respondidas. Nulo: o pedido já foi respondido.
create function public.ver_pedido(p_pedido uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.pedidos_matricula;
  r uuid;
begin
  if not exists (select 1 from public.pedidos_matricula where id = p_pedido and situacao = 'pendente') then return null; end if;
  p := privado.pedido_para(p_pedido);
  if not p.proprio then r := privado.responsavel_do_pedido(p); end if;
  return jsonb_build_object('id', p.id, 'proprio', p.proprio, 'aluno', p.aluno, 'responsavel', p.responsavel, 'criado_em', p.criado_em,
    'conta', (select jsonb_build_object('nome', nome, 'email', email) from public.contas where id = p.conta_id),
    'unidade_id', p.unidade_id, 'unidade', (select nome from public.unidades where id = p.unidade_id),
    'turma_id', p.turma_id, 'turma', (select privado.resumo_turma(t) from public.turmas t where t.id = p.turma_id and t.ativa),
    'respondeu_saude', p.saude is not null,
    'responsavel_existente', (select jsonb_build_object('nome', pe.nome, 'dependentes', (select coalesce(jsonb_agg(coalesce(d.nome_social, d.nome) order by d.nome), '[]')
        from public.responsabilidades x join public.pessoas d on d.id = x.aluno_id where x.responsavel_id = pe.id)) from public.pessoas pe where pe.id = r),
    'parecidos', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', coalesce(pe.nome_social, pe.nome), 'nascimento', pe.nascimento, 'matricula', a.matricula) order by a.matricula), '[]')
      from public.alunos a join public.pessoas pe on pe.id = a.id left join public.pessoa_privado x on x.pessoa_id = a.id
      where a.academia_id = p.academia_id and a.removido_em is null and (x.cpf = p.aluno ->> 'cpf' or (pe.nascimento = (p.aluno ->> 'nascimento')::date
        and lower(extensions.unaccent(split_part(pe.nome, ' ', 1))) = lower(extensions.unaccent(split_part(p.aluno ->> 'nome', ' ', 1)))))));
end $$;

create function privado.guardar_saude(p_academia uuid, p_aluno uuid, s jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.aluno_saude (aluno_id, academia_id, questionario_id, respostas, observacao, alerta, valido_ate)
  values (p_aluno, p_academia, (s ->> 'questionario_id')::uuid, array(select x::text::boolean from jsonb_array_elements(s -> 'respostas') with ordinality y(x, n) order by n),
    s ->> 'observacao', s ->> 'alerta', privado.hoje(p_academia) + 365)
  on conflict (aluno_id) do update set questionario_id = excluded.questionario_id, respostas = excluded.respostas, observacao = excluded.observacao,
    alerta = excluded.alerta, respondido_em = now(), valido_ate = excluded.valido_ate;
$$;

-- p_aluno: usa um cadastro que já existe em vez de criar outro.
create function public.aprovar_pedido(p_pedido uuid, p_inicio date, p_turma uuid default null, p_aluno uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.pedidos_matricula := privado.pedido_para(p_pedido);
  eu uuid;
  r uuid;
  a uuid := p_aluno;
  inscricao public.situacao_inscricao;
begin
  perform 1 from public.academias where id = p.academia_id for no key update;
  select * into p from public.pedidos_matricula where id = p_pedido and situacao = 'pendente' for update;
  if not found then raise exception 'Este pedido já foi respondido.' using errcode = 'P0001'; end if;
  if a is not null and not exists (select 1 from public.alunos where id = a and academia_id = p.academia_id and removido_em is null) then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  select id into eu from public.pessoas where academia_id = p.academia_id and conta_id = p.conta_id;

  if p.proprio then
    if a is not null then
      if privado.menor(a) then raise exception 'Este cadastro é de um menor de idade.' using errcode = 'P0001'; end if;
      if eu is distinct from a and (eu is not null or exists (select 1 from public.pessoas where id = a and conta_id is not null)) then
        raise exception 'Este cadastro já está ligado a outra conta.' using errcode = 'P0001';
      end if;
    elsif eu is null then
      a := public.salvar_aluno(p.academia_id, null, p.aluno || jsonb_build_object('unidade_id', p.unidade_id, 'inicio', p_inicio));
    else
      -- Já é responsável por alguém: o mesmo cadastro passa a ser também de aluno.
      a := eu;
      if exists (select 1 from public.alunos where id = a) then raise exception 'Esta pessoa já é aluna.' using errcode = 'P0001'; end if;
      update public.pessoas set nome = p.aluno ->> 'nome', nome_social = p.aluno ->> 'nome_social', nascimento = (p.aluno ->> 'nascimento')::date where id = a;
      insert into public.alunos (id, academia_id, unidade_id, matricula, inicio)
      values (a, p.academia_id, p.unidade_id, (select coalesce(max(matricula), 0) + 1 from public.alunos where academia_id = p.academia_id), p_inicio);
      insert into public.aluno_situacoes (academia_id, aluno_id, situacao, por) values (p.academia_id, a, 'ativo', auth.uid());
      perform privado.gravar_privado(p.academia_id, a, p.aluno);
    end if;
    update public.pessoas set conta_id = p.conta_id where id = a and conta_id is null;
  else
    r := privado.responsavel_do_pedido(p);
    if a is null then
      a := public.salvar_aluno(p.academia_id, null, p.aluno || jsonb_build_object('unidade_id', p.unidade_id, 'inicio', p_inicio),
        case when r is null then p.responsavel else jsonb_build_object('id', r, 'parentesco', p.responsavel ->> 'parentesco') end || '{"financeiro":true}');
      r := coalesce(r, (select responsavel_id from public.responsabilidades where aluno_id = a));
    else
      -- No cadastro existente, a pessoa pode já estar lá, só sem CPF.
      r := coalesce(r, (select x.responsavel_id from public.responsabilidades x join public.pessoas pe on pe.id = x.responsavel_id and pe.conta_id is null
        where x.aluno_id = a and lower(extensions.unaccent(pe.nome)) = lower(extensions.unaccent(p.responsavel ->> 'nome'))));
      if r is null or not exists (select 1 from public.responsabilidades where aluno_id = a and responsavel_id = r) then
        r := privado.ligar_responsavel(p.academia_id, a, r, case when r is null then p.responsavel else jsonb_build_object('parentesco', p.responsavel ->> 'parentesco') end
          || jsonb_build_object('financeiro', not exists (select 1 from public.responsabilidades where aluno_id = a and financeiro)));
      end if;
    end if;
    update public.pessoas set conta_id = p.conta_id where id = r and conta_id is null;
  end if;

  insert into public.aluno_consentimentos (academia_id, aluno_id, termo_id, conta_id, por, aceito_em)
    select p.academia_id, a, t, p.conta_id, c.nome, p.criado_em from public.contas c, unnest(array_remove(array[p.termo_matricula, p.termo_saude], null)) t where c.id = p.conta_id;
  if p.saude is not null then perform privado.guardar_saude(p.academia_id, a, p.saude); end if;
  delete from public.pedidos_matricula where id = p.id;
  perform privado.registrar(p.academia_id, 'matriculas', 'insert', a::text, null);
  if p_turma is not null then inscricao := public.inscrever_aluno(p_turma, a, true); end if;
  return jsonb_build_object('aluno', a, 'inscricao', inscricao);
end $$;

-- Recusou: os dados enviados são apagados na hora. Ficam o nome e o motivo, para a pessoa ler.
create function public.recusar_pedido(p_pedido uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.pedidos_matricula := privado.pedido_para(p_pedido);
begin
  update public.pedidos_matricula set situacao = 'recusado', motivo = nullif(btrim(p_motivo), ''), aluno = jsonb_build_object('nome', p.aluno ->> 'nome'), responsavel = null, saude = null, termo_saude = null
  where id = p.id and situacao = 'pendente';
  if not found then raise exception 'Este pedido já foi respondido.' using errcode = 'P0001'; end if;
  perform privado.registrar(p.academia_id, 'matriculas', 'delete', null, null);
end $$;

-- ---------------------------------------------------------------- saúde

-- Equipe com permissão: todos os alunos, ou só os dele quando a permissão vem da função de professor.
create function privado.ve_saude(p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.alunos a where a.id = p_aluno and a.removido_em is null and (privado.alcance_total(a.academia_id, 'saude.ver')
    or (privado.tem_permissao(a.academia_id, 'saude.ver') and privado.meu_aluno(a.id))));
$$;

create function privado.situacao_saude(p_aluno uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when valido_ate < privado.hoje(academia_id) then 'vencida' else 'respondida' end from public.aluno_saude where aluno_id = p_aluno), 'pendente');
$$;

create function public.ver_saude(p_aluno uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.alunos;
  familia boolean := privado.acompanha(p_aluno);
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null or not (familia or privado.ve_saude(a.id)) then perform privado.negar(); end if;
  if not familia and exists (select 1 from public.aluno_saude where aluno_id = a.id) then
    insert into public.saude_acessos (academia_id, aluno_id, conta_id, o_que) values (a.academia_id, a.id, auth.uid(), 'questionario');
  end if;
  return jsonb_build_object('situacao', privado.situacao_saude(a.id),
    'ficha', (select jsonb_build_object('perguntas', q.perguntas, 'respostas', s.respostas, 'observacao', s.observacao, 'alerta', s.alerta, 'respondido_em', s.respondido_em, 'valido_ate', s.valido_ate)
      from public.aluno_saude s join public.questionarios_saude q on q.id = s.questionario_id where s.aluno_id = a.id),
    'acessos', case when familia or privado.tem_papel(a.academia_id, 'dono') then (select coalesce(jsonb_agg(x order by x.id desc), '[]') from (
      select sa.id, sa.o_que, sa.criado_em, coalesce(c.nome, 'Conta excluída') as quem from public.saude_acessos sa left join public.contas c on c.id = sa.conta_id where sa.aluno_id = a.id order by sa.id desc limit 30) x) end);
end $$;

create function public.responder_saude(p_aluno uuid, p_saude jsonb, p_termo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.alunos := privado.exigir_cuida(p_aluno);
  s jsonb := privado.limpar_saude(p_saude);
begin
  if s is null then raise exception 'Responda todas as perguntas de saúde.' using errcode = 'P0001'; end if;
  perform privado.termo_aceito(p_termo, 'saude');
  perform privado.guardar_saude(a.academia_id, a.id, s);
  insert into public.aluno_consentimentos (academia_id, aluno_id, termo_id, conta_id, por) select a.academia_id, a.id, p_termo, id, nome from public.contas where id = auth.uid();
  perform privado.registrar(a.academia_id, 'aluno_saude', 'update', a.id::text, null);
end $$;

create function public.apagar_saude(p_aluno uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.exigir_cuida(p_aluno);
begin
  delete from public.aluno_saude where aluno_id = a.id;
  update public.aluno_consentimentos c set revogado_em = now() from public.termos t where t.id = c.termo_id and t.tipo = 'saude' and c.aluno_id = a.id and c.revogado_em is null;
  perform privado.registrar(a.academia_id, 'aluno_saude', 'delete', a.id::text, null);
end $$;

-- ---------------------------------------------------------------- foto e documentos
-- Arquivos em <academia>/<aluno>/<nome>. O banco decide quem envia, lê e apaga cada um.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('alunos', 'alunos', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

create function privado.aluno_do_arquivo(p_nome text) returns uuid
language sql stable security definer set search_path = '' as $$
  select a.id from public.alunos a where p_nome ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-z-]{8,60}\.(png|jpg|webp|pdf)$'
    and a.academia_id::text = split_part(p_nome, '/', 1) and a.id::text = split_part(p_nome, '/', 2) and a.removido_em is null;
$$;
create function privado.edita_ficha(p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.cuida(p_aluno) or exists (select 1 from public.alunos a where a.id = p_aluno and privado.tem_permissao(a.academia_id, 'alunos.editar') and privado.tem_permissao(a.academia_id, 'alunos.contato'));
$$;
create function privado.envia_arquivo(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(privado.edita_ficha(privado.aluno_do_arquivo(p_nome)), false) $$;

-- A equipe só abre atestado depois de passar por abrir_documento, que registra a leitura.
create function privado.leu_agora(p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.saude_acessos where aluno_id = p_aluno and conta_id = (select auth.uid()) and o_que in ('atestado', 'exclusao') and criado_em > now() - interval '5 minutes');
$$;
create function privado.excluindo(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.alunos a where a.id = privado.aluno_do_arquivo(p_nome) and a.situacao = 'inativo' and privado.tem_papel(a.academia_id, 'dono')
    and exists (select 1 from public.saude_acessos where aluno_id = a.id and conta_id = (select auth.uid()) and o_que = 'exclusao' and criado_em > now() - interval '5 minutes'));
$$;
create function privado.le_arquivo(p_nome text, p_dono text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.aluno_documentos where arquivo = p_nome) then
      (select privado.acompanha(d.aluno_id) or case when d.tipo = 'atestado' then privado.ve_saude(d.aluno_id) and privado.leu_agora(d.aluno_id)
        else privado.tem_permissao(d.academia_id, 'alunos.contato') end from public.aluno_documentos d where d.arquivo = p_nome)
    when split_part(p_nome, '/', 3) like 'foto-%' then
      (select privado.acompanha(a.id) or privado.tem_permissao(a.academia_id, 'alunos.ver') or privado.meu_aluno(a.id) from public.alunos a where a.id = privado.aluno_do_arquivo(p_nome))
    -- Envio que não chegou a ser registrado: quem enviou, ou o dono durante uma exclusão.
    else p_dono = (select auth.uid())::text or privado.excluindo(p_nome) end;
$$;
create function privado.apaga_documento(d public.aluno_documentos) returns boolean
language sql stable security definer set search_path = '' as $$
  select (privado.cuida(d.aluno_id) and d.enviado_por = (select auth.uid()))
    or (privado.tem_permissao(d.academia_id, 'alunos.editar') and privado.tem_permissao(d.academia_id, 'alunos.contato') and (d.tipo <> 'atestado' or privado.ve_saude(d.aluno_id)));
$$;
create function privado.apaga_arquivo(p_nome text, p_dono text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.aluno_documentos where arquivo = p_nome) then (select privado.apaga_documento(d) from public.aluno_documentos d where d.arquivo = p_nome)
    when split_part(p_nome, '/', 3) like 'foto-%' then privado.envia_arquivo(p_nome)
    else p_dono = (select auth.uid())::text or privado.excluindo(p_nome) end;
$$;
create policy "aluno: enviar" on storage.objects for insert to authenticated with check (bucket_id = 'alunos' and privado.envia_arquivo(name));
create policy "aluno: ver" on storage.objects for select to authenticated using (bucket_id = 'alunos' and privado.le_arquivo(name, owner_id));
create policy "aluno: apagar" on storage.objects for delete to authenticated using (bucket_id = 'alunos' and privado.apaga_arquivo(name, owner_id));

create function privado.arquivo_existe(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from storage.objects where bucket_id = 'alunos' and name = p_nome) $$;

-- Devolve a foto anterior, para o app apagar o arquivo.
create function public.gravar_foto(p_aluno uuid, p_arquivo text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  a public.alunos;
  antiga text;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null or not privado.edita_ficha(a.id) then perform privado.negar(); end if;
  if p_arquivo is not null and (privado.aluno_do_arquivo(p_arquivo) is distinct from a.id or split_part(p_arquivo, '/', 3) not like 'foto-%' or not privado.arquivo_existe(p_arquivo)) then
    raise exception 'A foto não chegou inteira. Envie de novo.' using errcode = 'P0001';
  end if;
  select foto into antiga from public.pessoas where id = a.id for update;
  update public.pessoas set foto = p_arquivo where id = a.id;
  return antiga;
end $$;

create function public.registrar_documento(p_aluno uuid, p_arquivo text, p_tipo public.tipo_documento, p_nome text, p_validade date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null or not privado.edita_ficha(a.id) then perform privado.negar(); end if;
  if privado.aluno_do_arquivo(p_arquivo) is distinct from a.id or split_part(p_arquivo, '/', 3) like 'foto-%'
    or not exists (select 1 from storage.objects where bucket_id = 'alunos' and name = p_arquivo and owner_id = auth.uid()::text) then
    raise exception 'O arquivo não chegou inteiro. Envie de novo.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.aluno_documentos where aluno_id = a.id) >= 30 then raise exception 'Limite de 30 documentos por aluno.' using errcode = 'P0001'; end if;
  insert into public.aluno_documentos (academia_id, aluno_id, tipo, nome, arquivo, validade, enviado_por) values (a.academia_id, a.id, p_tipo, left(btrim(p_nome), 120), p_arquivo, p_validade, auth.uid());
  perform privado.registrar(a.academia_id, 'aluno_documentos', 'insert', a.id::text, jsonb_build_object('tipo', p_tipo));
end $$;

-- Devolve o caminho do arquivo e registra a leitura de atestado feita pela equipe.
create function public.abrir_documento(p_documento uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare d public.aluno_documentos;
begin
  select * into d from public.aluno_documentos where id = p_documento;
  if privado.acompanha(d.aluno_id) then return d.arquivo; end if;
  if d.id is null or not (case when d.tipo = 'atestado' then privado.ve_saude(d.aluno_id) else privado.tem_permissao(d.academia_id, 'alunos.contato') end) then perform privado.negar(); end if;
  if d.tipo = 'atestado' then insert into public.saude_acessos (academia_id, aluno_id, conta_id, o_que) values (d.academia_id, d.aluno_id, auth.uid(), 'atestado'); end if;
  return d.arquivo;
end $$;

-- Em dois passos: enquanto o arquivo existir, devolve o caminho para o app apagar; depois, apaga o registro.
create function public.apagar_documento(p_documento uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare d public.aluno_documentos;
begin
  select * into d from public.aluno_documentos where id = p_documento;
  if d.id is null or not privado.apaga_documento(d) then perform privado.negar(); end if;
  if privado.arquivo_existe(d.arquivo) then
    if d.tipo = 'atestado' and not privado.acompanha(d.aluno_id) then insert into public.saude_acessos (academia_id, aluno_id, conta_id, o_que) values (d.academia_id, d.aluno_id, auth.uid(), 'exclusao'); end if;
    return d.arquivo;
  end if;
  delete from public.aluno_documentos where id = d.id;
  perform privado.registrar(d.academia_id, 'aluno_documentos', 'delete', d.aluno_id::text, jsonb_build_object('tipo', d.tipo));
  return null;
end $$;

create function privado.documentos_de(p_aluno uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'tipo', d.tipo, 'nome', d.nome, 'validade', d.validade, 'criado_em', d.criado_em, 'pode_apagar', privado.apaga_documento(d),
    'pode_abrir', privado.acompanha(d.aluno_id) or case when d.tipo = 'atestado' then privado.ve_saude(d.aluno_id) else privado.tem_permissao(d.academia_id, 'alunos.contato') end) order by d.criado_em desc), '[]')
  from public.aluno_documentos d where d.aluno_id = p_aluno;
$$;
create function privado.consentimentos_de(p_aluno uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'titulo', t.titulo, 'tipo', t.tipo, 'versao', t.versao, 'por', c.por, 'aceito_em', c.aceito_em, 'revogado_em', c.revogado_em) order by c.id desc), '[]')
  from public.aluno_consentimentos c join public.termos t on t.id = c.termo_id where c.aluno_id = p_aluno;
$$;

-- ---------------------------------------------------------------- fichas e aulas com o que é novo

alter function public.ver_aluno(uuid) set schema privado;
alter function privado.ver_aluno(uuid) rename to ver_aluno_base;
create function public.ver_aluno(p_aluno uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select b || (select jsonb_build_object('foto', p.foto,
    'alerta', case when privado.tem_permissao(a.academia_id, 'saude.alerta') or privado.ve_saude(a.id) or privado.meu_aluno(a.id) then (select alerta from public.aluno_saude where aluno_id = a.id) end,
    'saude', privado.situacao_saude(a.id), 've_saude', privado.ve_saude(a.id),
    'documentos', case when privado.tem_permissao(a.academia_id, 'alunos.contato') or privado.ve_saude(a.id) then privado.documentos_de(a.id) end,
    'consentimentos', privado.consentimentos_de(a.id),
    'acessos', (select jsonb_object_agg(pe.id, case when pe.conta_id is not null then 'ativo' when exists (select 1 from public.convites_pessoa where pessoa_id = pe.id and expira_em > now()) then 'convidado' else 'sem' end)
      from public.pessoas pe where pe.id = a.id or pe.id in (select responsavel_id from public.responsabilidades where aluno_id = a.id)),
    'exclusao_pedida_em', a.exclusao_pedida_em)
    from public.alunos a join public.pessoas p on p.id = a.id where a.id = p_aluno)
  from privado.ver_aluno_base(p_aluno) b;
$$;

-- Situação de um aluno em uma aula. Nulo: não é aula dele.
create function privado.estado_na_aula(p_aula uuid, p_aluno uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when i.aluno_id is not null and not t.exige_reserva then 'fixo'
    when r.situacao = 'confirmada' then 'reserva'
    when r.situacao = 'espera' then 'espera'
    when i.aluno_id is not null and i.ate is null and al.situacao = 'ativo' and a.situacao = 'agendada' and privado.instante(a.academia_id, a.data, a.hora) > now() then 'reservar' end
  from public.aulas a join public.turmas t on t.id = a.turma_id join public.alunos al on al.id = p_aluno
  left join public.reservas r on r.aula_id = a.id and r.aluno_id = al.id
  left join lateral (select ta.aluno_id, ta.ate from public.turma_alunos ta where ta.turma_id = t.id and ta.aluno_id = al.id and ta.situacao = 'inscrito' and ta.desde <= a.data and (ta.ate is null or a.data < ta.ate) limit 1) i on true
  where a.id = p_aula;
$$;

create function privado.minhas_pessoas(p_academia uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.id from public.alunos a where a.academia_id = p_academia and a.removido_em is null and a.id in (
    select p.id from public.pessoas p where p.conta_id = (select auth.uid())
    union select r.aluno_id from public.responsabilidades r join public.pessoas rp on rp.id = r.responsavel_id and rp.conta_id = (select auth.uid()))
    and privado.acompanha(a.id);
$$;

-- As aulas da família na agenda.
create function public.minhas_aulas(p_academia uuid, p_de date, p_dias integer default 7) returns table (aula_id uuid, aluno_id uuid, nome text, estado text)
language sql stable security definer set search_path = '' as $$
  select * from (
    select a.id, m, coalesce(p.nome_social, p.nome), privado.estado_na_aula(a.id, m) as estado
    from privado.minhas_pessoas(p_academia) m join public.pessoas p on p.id = m
    join public.aulas a on a.academia_id = p_academia and a.data between p_de and p_de + least(greatest(p_dias, 1), 14) - 1
      and (exists (select 1 from public.turma_alunos ta where ta.turma_id = a.turma_id and ta.aluno_id = m) or exists (select 1 from public.reservas r where r.aula_id = a.id and r.aluno_id = m))
  ) x where x.estado is not null order by 3;
$$;

alter function public.ver_aula(uuid) set schema privado;
alter function privado.ver_aula(uuid) rename to ver_aula_base;
create function public.ver_aula(p_aula uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select b || (select jsonb_build_object(
    'familia', (select coalesce(jsonb_agg(jsonb_build_object('id', m, 'nome', coalesce(p.nome_social, p.nome), 'estado', privado.estado_na_aula(a.id, m)) order by p.nome), '[]')
      from privado.minhas_pessoas(a.academia_id) m join public.pessoas p on p.id = m where privado.estado_na_aula(a.id, m) is not null),
    'alertas', case when privado.tem_permissao(a.academia_id, 'saude.alerta') or privado.minha_aula(a.id) then
      (select coalesce(jsonb_object_agg(s.aluno_id, s.alerta), '{}') from public.aluno_saude s where s.academia_id = a.academia_id and s.alerta is not null
        and s.aluno_id::text in (select x ->> 'id' from jsonb_array_elements(case when jsonb_typeof(b -> 'alunos') = 'array' then b -> 'alunos' else '[]' end) x)) else '{}' end)
    from public.aulas a where a.id = p_aula)
  from privado.ver_aula_base(p_aula) b;
$$;

-- ---------------------------------------------------------------- área da família

create function public.minha_familia(p_academia uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', coalesce(p.nome_social, p.nome), 'eu', p.conta_id is not distinct from (select auth.uid()), 'nascimento', p.nascimento,
    'matricula', a.matricula, 'situacao', a.situacao, 'foto', p.foto, 'cuida', privado.cuida(p.id), 'saude', privado.situacao_saude(a.id)) order by p.conta_id is distinct from (select auth.uid()), p.nascimento), '[]')
  from privado.minhas_pessoas(p_academia) m join public.pessoas p on p.id = m join public.alunos a on a.id = m;
$$;

-- Sem observações internas: são só da equipe.
create function public.ver_minha_ficha(p_aluno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null or not privado.acompanha(a.id) then perform privado.negar(); end if;
  return (select jsonb_build_object('id', a.id, 'nome', p.nome, 'nome_social', p.nome_social, 'nascimento', p.nascimento, 'menor', privado.menor(a.id), 'eu', p.conta_id is not distinct from auth.uid(),
    'matricula', a.matricula, 'situacao', a.situacao, 'inicio', a.inicio, 'unidade', (select nome from public.unidades where id = a.unidade_id), 'foto', p.foto, 'cuida', privado.cuida(a.id),
    'privado', (select to_jsonb(x) - array['pessoa_id', 'academia_id'] from public.pessoa_privado x where x.pessoa_id = a.id),
    'responsaveis', (select coalesce(jsonb_agg(jsonb_build_object('nome', rp.nome, 'parentesco', r.parentesco, 'financeiro', r.financeiro) order by rp.nome), '[]') from public.responsabilidades r join public.pessoas rp on rp.id = r.responsavel_id where r.aluno_id = a.id),
    'turmas', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'situacao', ta.situacao, 'exige_reserva', t.exige_reserva, 'horarios', privado.resumo_turma(t) -> 'horarios') order by t.nome), '[]')
      from public.turma_alunos ta join public.turmas t on t.id = ta.turma_id where ta.aluno_id = a.id and ta.ate is null),
    'saude', privado.situacao_saude(a.id), 'documentos', privado.documentos_de(a.id), 'consentimentos', privado.consentimentos_de(a.id),
    'acesso', case when p.conta_id is not null then 'ativo' when exists (select 1 from public.convites_pessoa where pessoa_id = p.id and expira_em > now()) then 'convidado' else 'sem' end,
    'pode_ter_acesso', privado.menor(a.id) and p.nascimento + interval '13 years' <= privado.hoje(a.academia_id),
    'exclusao_pedida_em', a.exclusao_pedida_em) from public.pessoas p where p.id = a.id);
end $$;

-- A família corrige o contato. Nome, nascimento e CPF são com a academia.
create function public.atualizar_contato(p_aluno uuid, p_dados jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.exigir_cuida(p_aluno);
begin
  perform privado.limpar_contato(p_dados);
  perform 1 from public.academias where id = a.academia_id for no key update;
  perform privado.gravar_privado(a.academia_id, a.id, (select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(p_dados) where key in ('telefone', 'email', 'endereco', 'emergencia_nome', 'emergencia_telefone')));
end $$;

create function public.pedir_exclusao(p_aluno uuid, p_pedir boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.exigir_cuida(p_aluno);
begin
  update public.alunos set exclusao_pedida_em = case when p_pedir then now() end where id = a.id and (exclusao_pedida_em is null) = p_pedir;
end $$;

-- ---------------------------------------------------------------- pendências e exclusão definitiva

create function public.pendencias(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_membro(p_academia) then perform privado.negar(); end if;
  return jsonb_build_object(
    'matriculas', case when privado.tem_permissao(p_academia, 'alunos.editar') then (select count(*) from public.pedidos_matricula where academia_id = p_academia and situacao = 'pendente') else 0 end,
    'exclusoes', case when privado.tem_papel(p_academia, 'dono') then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', coalesce(p.nome_social, p.nome), 'pedido_em', a.exclusao_pedida_em) order by a.exclusao_pedida_em), '[]')
      from public.alunos a join public.pessoas p on p.id = a.id where a.academia_id = p_academia and a.exclusao_pedida_em is not null and a.removido_em is null) else '[]' end);
end $$;

-- Apaga os dados pessoais e mantém só o registro anônimo, para os totais da academia não mudarem.
-- Enquanto houver arquivos, devolve os caminhos para o app apagar; chamada de novo, conclui.
create function public.excluir_dados_aluno(p_aluno uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  a public.alunos;
  arquivos text[];
  resp uuid[];
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if not privado.tem_papel(a.academia_id, 'dono') is true then perform privado.negar(); end if;
  perform 1 from public.academias where id = a.academia_id for no key update;
  if a.situacao <> 'inativo' then raise exception 'Inative o aluno antes de excluir os dados.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.responsabilidades where responsavel_id = a.id) then raise exception 'Esta pessoa é responsável por outro aluno. Retire essa ligação antes.' using errcode = 'P0001'; end if;
  arquivos := array(select name from storage.objects where bucket_id = 'alunos' and name like a.academia_id || '/' || a.id || '/%');
  if cardinality(arquivos) > 0 then
    insert into public.saude_acessos (academia_id, aluno_id, conta_id, o_que) values (a.academia_id, a.id, auth.uid(), 'exclusao');
    return arquivos;
  end if;
  delete from public.aluno_saude where aluno_id = a.id;
  delete from public.aluno_documentos where aluno_id = a.id;
  delete from public.aluno_observacoes where aluno_id = a.id;
  delete from public.aluno_consentimentos where aluno_id = a.id;
  delete from public.convites_pessoa where pessoa_id = a.id;
  delete from public.pessoa_privado where pessoa_id = a.id;
  update public.aluno_situacoes set motivo = null where aluno_id = a.id;
  with x as (delete from public.responsabilidades where aluno_id = a.id returning responsavel_id) select array_agg(responsavel_id) into resp from x;
  delete from public.pessoas p where p.id = any (resp) and not exists (select 1 from public.alunos where id = p.id) and not exists (select 1 from public.responsabilidades where responsavel_id = p.id);
  update public.alunos set removido_em = now(), exclusao_pedida_em = null where id = a.id;
  update public.pessoas set nome = 'Aluno removido', nome_social = null, nascimento = null, foto = null, conta_id = null where id = a.id;
  perform privado.registrar(a.academia_id, 'exclusoes', 'delete', null, null);
  return '{}';
end $$;

-- ---------------------------------------------------------------- importação

-- Com p_gravar falso, faz tudo e desfaz: a prévia mostra exatamente o que a gravação faria.
create function public.importar_alunos(p_academia uuid, p_linhas jsonb, p_gravar boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l jsonb;
  n int := 0;
  erros jsonb := '[]';
  uni uuid;
  r uuid;
  resp jsonb;
  ativas int;
begin
  perform privado.exigir_permissao(p_academia, 'alunos.editar');
  perform 1 from public.academias where id = p_academia for no key update;
  if jsonb_typeof(p_linhas) is distinct from 'array' or jsonb_array_length(p_linhas) = 0 then raise exception 'A planilha está vazia.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_linhas) > 500 then raise exception 'Importe até 500 alunos por vez.' using errcode = 'P0001'; end if;
  select count(*) into ativas from public.unidades where academia_id = p_academia and ativa;
  begin
    for l in select value from jsonb_array_elements(p_linhas) loop
      n := n + 1;
      begin
        uni := null; r := null; resp := null;
        if privado.texto(l, 'unidade') is null then
          if ativas > 1 then raise exception 'Informe a unidade.' using errcode = 'P0001'; end if;
          select id into uni from public.unidades where academia_id = p_academia and ativa;
        else
          select id into uni from public.unidades where academia_id = p_academia and ativa and lower(extensions.unaccent(nome)) = lower(extensions.unaccent(privado.texto(l, 'unidade')));
          if uni is null then raise exception 'Unidade "%" não encontrada.', left(privado.texto(l, 'unidade'), 40) using errcode = 'P0001'; end if;
        end if;
        perform privado.limpar_contato(l);
        if privado.texto(l, 'responsavel_nome') is not null then
          resp := privado.limpar_contato(jsonb_build_object('nome', l -> 'responsavel_nome', 'telefone', l -> 'responsavel_telefone', 'cpf', l -> 'responsavel_cpf', 'email', l -> 'responsavel_email'))
            || jsonb_build_object('parentesco', coalesce(privado.texto(l, 'parentesco'), 'Responsável'), 'financeiro', true);
          -- Irmãos: mesmo CPF, ou mesmo nome com o mesmo telefone.
          select pe.id into r from public.pessoas pe join public.pessoa_privado x on x.pessoa_id = pe.id
          where pe.academia_id = p_academia and (x.cpf = resp ->> 'cpf' or (x.telefone = resp ->> 'telefone' and lower(extensions.unaccent(pe.nome)) = lower(extensions.unaccent(resp ->> 'nome'))))
          order by x.cpf = resp ->> 'cpf' desc nulls last limit 1;
          if r is not null then resp := jsonb_build_object('id', r, 'parentesco', resp -> 'parentesco', 'financeiro', true); end if;
        end if;
        perform public.salvar_aluno(p_academia, null, l || jsonb_build_object('unidade_id', uni, 'inicio', coalesce(privado.texto(l, 'inicio'), privado.hoje(p_academia)::text)), resp);
      exception
        when sqlstate 'P0001' then erros := erros || jsonb_build_object('linha', n, 'mensagem', sqlerrm);
        when datetime_field_overflow or invalid_datetime_format then erros := erros || jsonb_build_object('linha', n, 'mensagem', 'Data inválida.');
        when check_violation then erros := erros || jsonb_build_object('linha', n, 'mensagem', 'Algum campo está fora do formato.');
      end;
    end loop;
    if not p_gravar or jsonb_array_length(erros) > 0 then raise exception using errcode = 'BJ001'; end if;
  exception when sqlstate 'BJ001' then null;
  end;
  return jsonb_build_object('total', n, 'erros', erros, 'gravado', p_gravar and jsonb_array_length(erros) = 0);
end $$;

-- ---------------------------------------------------------------- meus dados

alter function public.exportar_meus_dados() set schema privado;
alter function privado.exportar_meus_dados() rename to exportar_base;
create function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_base() || jsonb_build_object(
    'pedidos_de_matricula', (select coalesce(jsonb_agg(to_jsonb(p) - array['academia_id', 'conta_id']), '[]') from public.pedidos_matricula p where p.conta_id = (select auth.uid())),
    'fichas', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'nome', p.nome, 'nome_social', p.nome_social, 'nascimento', p.nascimento,
        'contato', (select to_jsonb(x) - array['pessoa_id', 'academia_id'] from public.pessoa_privado x where x.pessoa_id = p.id),
        'matricula', (select jsonb_build_object('numero', a.matricula, 'situacao', a.situacao, 'inicio', a.inicio) from public.alunos a where a.id = p.id),
        'turmas', (select jsonb_agg(jsonb_build_object('turma', t.nome, 'desde', ta.desde, 'ate', ta.ate)) from public.turma_alunos ta join public.turmas t on t.id = ta.turma_id where ta.aluno_id = p.id),
        'reservas', (select jsonb_agg(jsonb_build_object('data', au.data, 'hora', au.hora, 'situacao', re.situacao)) from public.reservas re join public.aulas au on au.id = re.aula_id where re.aluno_id = p.id),
        'saude', (select to_jsonb(s) - array['aluno_id', 'academia_id', 'questionario_id'] || jsonb_build_object('perguntas', q.perguntas) from public.aluno_saude s join public.questionarios_saude q on q.id = s.questionario_id where s.aluno_id = p.id),
        'documentos', (select jsonb_agg(jsonb_build_object('tipo', d.tipo, 'nome', d.nome, 'enviado_em', d.criado_em)) from public.aluno_documentos d where d.aluno_id = p.id),
        'consentimentos', privado.consentimentos_de(p.id))), '[]')
      from public.pessoas p join public.academias ac on ac.id = p.academia_id
      where p.conta_id = (select auth.uid()) or ((p.conta_id is null or privado.menor(p.id)) and exists (select 1 from public.responsabilidades r join public.pessoas rp on rp.id = r.responsavel_id where r.aluno_id = p.id and rp.conta_id = (select auth.uid())))));
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text) to anon;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.eh_membro(uuid), privado.tem_permissao(uuid, text), privado.academia_do_arquivo(text),
  privado.envia_arquivo(text), privado.le_arquivo(text, text), privado.apaga_arquivo(text, text) to authenticated;
