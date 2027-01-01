-- Fase 5.1: comunicados da academia e avisos dentro do app.
-- O aviso é por conta: quem acompanha dois alunos recebe o mesmo comunicado uma vez só.

create type public.publico_comunicado as enum ('todos', 'unidades', 'turmas', 'equipe');
create type public.tipo_aviso as enum ('comunicado', 'aula', 'vaga', 'graduacao', 'pagamento');

create table public.comunicados (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  titulo text not null check (char_length(btrim(titulo)) between 3 and 80),
  texto text not null check (char_length(btrim(texto)) between 3 and 2000),
  publico public.publico_comunicado not null,
  publicar_em timestamptz, -- nulo: saiu na hora
  publicado_em timestamptz,
  retirado_em timestamptz,
  -- Retrato do público na hora de publicar.
  alunos integer not null default 0,
  sem_acesso uuid[] not null default '{}',
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  check (publicar_em is not null or publicado_em is not null),
  check (retirado_em is null or publicado_em is not null),
  unique (academia_id, id)
);
create index on public.comunicados (academia_id, criado_em desc);
create index on public.comunicados (publicar_em) where publicado_em is null;

create table public.comunicado_publicos (
  id bigint generated always as identity primary key,
  academia_id uuid not null,
  comunicado_id uuid not null,
  turma_id uuid,
  unidade_id uuid,
  check (num_nonnulls(turma_id, unidade_id) = 1),
  foreign key (academia_id, comunicado_id) references public.comunicados (academia_id, id) on delete cascade,
  foreign key (academia_id, turma_id) references public.turmas (academia_id, id),
  foreign key (academia_id, unidade_id) references public.unidades (academia_id, id),
  unique nulls not distinct (comunicado_id, turma_id, unidade_id)
);
create index on public.comunicado_publicos (academia_id);

create table public.avisos (
  id bigint generated always as identity primary key,
  academia_id uuid not null references public.academias (id),
  conta_id uuid not null references public.contas (id) on delete cascade,
  tipo public.tipo_aviso not null,
  chave text not null, -- o mesmo fato nunca avisa duas vezes
  titulo text not null,
  texto text not null,
  destino text, -- caminho dentro da academia
  comunicado_id uuid,
  aluno_id uuid,
  lido_em timestamptz,
  criado_em timestamptz not null default now(),
  check ((tipo = 'comunicado') = (comunicado_id is not null)),
  foreign key (academia_id, comunicado_id) references public.comunicados (academia_id, id) on delete cascade,
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  unique (academia_id, conta_id, chave)
);
create index on public.avisos (comunicado_id) where comunicado_id is not null;
create index on public.avisos (academia_id, chave);
create index on public.avisos (aluno_id) where aluno_id is not null;

do $$
declare t text;
begin
  foreach t in array array['comunicados', 'comunicado_publicos', 'avisos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values ('comunicados.enviar', 'Relacionamento', 'Enviar comunicados', 'Avisos dentro do app. Professor: só para as turmas dele', 60);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'comunicados.enviar', 'sempre'), ('gestor', 'comunicados.enviar', 'ligada'), ('recepcao', 'comunicados.enviar', 'desligada'), ('professor', 'comunicados.enviar', 'desligada');

-- ---------------------------------------------------------------- quem recebe

-- Mesma regra de quem acompanha o aluno no app: a própria conta e, se for menor ou não tiver conta, a dos responsáveis.
create function privado.contas_de(p_alunos uuid[]) returns table (aluno_id uuid, conta_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct x.aluno, x.conta from (
    select p.id as aluno, p.conta_id as conta, p.academia_id from public.pessoas p where p.id = any (p_alunos)
    union all
    select p.id, rp.conta_id, p.academia_id from public.pessoas p
      join public.responsabilidades r on r.aluno_id = p.id join public.pessoas rp on rp.id = r.responsavel_id
      where p.id = any (p_alunos) and (p.conta_id is null or privado.menor(p.id))
  ) x join public.vinculos v on v.academia_id = x.academia_id and v.conta_id = x.conta and v.ativo;
$$;

create function privado.avisar(p_academia uuid, p_contas uuid[], p_tipo public.tipo_aviso, p_chave text, p_titulo text, p_texto text, p_destino text default null, p_aluno uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.avisos (academia_id, conta_id, tipo, chave, titulo, texto, destino, aluno_id)
  select p_academia, c, p_tipo, p_chave, p_titulo, p_texto, p_destino, p_aluno from (select distinct unnest(p_contas) as c) x where c is not null
  on conflict (academia_id, conta_id, chave) do nothing;
$$;

-- ---------------------------------------------------------------- comunicados

create function privado.alunos_do_publico(p_academia uuid, p_publico public.publico_comunicado, p_alvos uuid[]) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(a.id), '{}') from public.alunos a
  where a.academia_id = p_academia and a.removido_em is null and a.situacao = 'ativo' and case p_publico
    when 'todos' then true
    when 'unidades' then a.unidade_id = any (p_alvos)
    when 'turmas' then exists (select 1 from public.turma_alunos ta where ta.aluno_id = a.id and ta.turma_id = any (p_alvos) and ta.ate is null and ta.situacao = 'inscrito')
    else false end;
$$;
create function privado.contas_da_equipe(p_academia uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct v.conta_id), '{}') from public.vinculos v join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel not in ('aluno', 'responsavel')
  where v.academia_id = p_academia and v.ativo;
$$;
create function privado.alvos_de(p_comunicado uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(coalesce(turma_id, unidade_id)), '{}') from public.comunicado_publicos where comunicado_id = p_comunicado;
$$;

-- Quem escreve só como professor fala com as turmas dele, e com mais ninguém.
create function privado.exigir_publico(p_academia uuid, p_publico public.publico_comunicado, p_alvos uuid[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'comunicados.enviar');
  if p_publico in ('turmas', 'unidades') and coalesce(cardinality(p_alvos), 0) = 0 then raise exception 'Escolha quem vai receber.' using errcode = 'P0001'; end if;
  if p_publico = 'turmas' and exists (select 1 from unnest(p_alvos) x where not exists (select 1 from public.turmas t where t.id = x and t.academia_id = p_academia and t.ativa))
    or p_publico = 'unidades' and exists (select 1 from unnest(p_alvos) x where not exists (select 1 from public.unidades u where u.id = x and u.academia_id = p_academia and u.ativa)) then
    raise exception 'Uma das opções escolhidas não existe mais. Atualize a tela.' using errcode = 'P0001';
  end if;
  if not privado.alcance_total(p_academia, 'comunicados.enviar') and (p_publico <> 'turmas' or exists (select 1 from unnest(p_alvos) x where not privado.minha_turma(x))) then
    perform privado.negar();
  end if;
end $$;

create function privado.comunicado_para(p_comunicado uuid) returns public.comunicados
language plpgsql security definer set search_path = '' as $$
declare c public.comunicados;
begin
  select * into c from public.comunicados where id = p_comunicado for update;
  if c.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(c.academia_id, 'comunicados.enviar');
  if not privado.alcance_total(c.academia_id, 'comunicados.enviar') and c.por is distinct from auth.uid() then perform privado.negar(); end if;
  return c;
end $$;

-- A linha fica travada e já publicada sai fora: dois agendadores ao mesmo tempo não enviam duas vezes.
create function privado.publicar(p_comunicado uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.comunicados; al uuid[]; contas uuid[];
begin
  select * into c from public.comunicados where id = p_comunicado for update;
  if c.id is null or c.publicado_em is not null then return; end if;
  if c.publico = 'equipe' then
    al := '{}';
    contas := privado.contas_da_equipe(c.academia_id);
  else
    al := privado.alunos_do_publico(c.academia_id, c.publico, privado.alvos_de(c.id));
    contas := array(select distinct conta_id from privado.contas_de(al));
  end if;
  update public.comunicados set publicado_em = now(), alunos = cardinality(al),
    sem_acesso = array(select x from unnest(al) x where not exists (select 1 from privado.contas_de(al) k where k.aluno_id = x)) where id = c.id;
  insert into public.avisos (academia_id, conta_id, tipo, chave, titulo, texto, comunicado_id)
    select c.academia_id, x, 'comunicado', 'comunicado:' || c.id, c.titulo, c.texto, c.id from unnest(contas) x
    on conflict (academia_id, conta_id, chave) do nothing;
end $$;

create function privado.publicar_agendados() returns void
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  for x in select c.id from public.comunicados c join public.academias a on a.id = c.academia_id and a.situacao = 'ativa'
    where c.publicado_em is null and c.publicar_em <= now() order by c.publicar_em for update of c skip locked loop
    begin
      perform privado.publicar(x);
    exception when others then raise warning 'comunicado % não saiu: %', x, sqlerrm;
    end;
  end loop;
end $$;
select cron.schedule('comunicados', '*/5 * * * *', 'select privado.publicar_agendados()');

create function public.fala_com_todos(p_academia uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'comunicados.enviar');
  return privado.alcance_total(p_academia, 'comunicados.enviar');
end $$;
create function public.prever_comunicado(p_academia uuid, p_publico public.publico_comunicado, p_alvos uuid[] default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare al uuid[];
begin
  perform privado.exigir_publico(p_academia, p_publico, p_alvos);
  if p_publico = 'equipe' then return jsonb_build_object('alunos', 0, 'contas', cardinality(privado.contas_da_equipe(p_academia)), 'sem_acesso', 0); end if;
  al := privado.alunos_do_publico(p_academia, p_publico, p_alvos);
  return (select jsonb_build_object('alunos', cardinality(al), 'contas', count(distinct conta_id), 'sem_acesso', cardinality(al) - count(distinct aluno_id)) from privado.contas_de(al));
end $$;

-- p: titulo, texto, publico, alvos, e data e hora quando for para depois.
create function public.salvar_comunicado(p_academia uuid, p_comunicado uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.comunicados;
  pub public.publico_comunicado := (p ->> 'publico')::public.publico_comunicado;
  alvos uuid[] := array(select distinct value::uuid from jsonb_array_elements_text(coalesce(p -> 'alvos', '[]')));
  tit text := btrim(coalesce(p ->> 'titulo', ''));
  txt text := btrim(coalesce(p ->> 'texto', ''));
  quando timestamptz;
begin
  if p_comunicado is not null then
    c := privado.comunicado_para(p_comunicado);
    if c.academia_id <> p_academia then perform privado.negar(); end if;
    if c.publicado_em is not null then raise exception 'Este comunicado já saiu e não muda mais. Retire e escreva outro.' using errcode = 'P0001'; end if;
  end if;
  if pub is null then raise exception 'Escolha quem vai receber.' using errcode = 'P0001'; end if;
  if pub in ('todos', 'equipe') then alvos := '{}'; end if;
  perform privado.exigir_publico(p_academia, pub, alvos);
  if char_length(tit) not between 3 and 80 then raise exception 'Dê um título de 3 a 80 letras.' using errcode = 'P0001'; end if;
  if char_length(txt) not between 3 and 2000 then raise exception 'Escreva o comunicado, com até 2.000 letras.' using errcode = 'P0001'; end if;
  if p ->> 'data' is not null then
    quando := privado.instante(p_academia, (p ->> 'data')::date, (p ->> 'hora')::time);
    if quando is null or quando <= now() then raise exception 'Escolha um horário que ainda não passou.' using errcode = 'P0001'; end if;
    if quando > now() + interval '1 year' then raise exception 'Agende para até um ano.' using errcode = 'P0001'; end if;
  end if;
  -- Toque repetido ou internet que caiu no meio não manda o mesmo texto duas vezes.
  perform 1 from public.academias where id = p_academia for no key update;
  if exists (select 1 from public.comunicados x where x.academia_id = p_academia and x.id is distinct from c.id and x.por = auth.uid() and x.titulo = tit and x.texto = txt
    and x.retirado_em is null and x.criado_em > now() - interval '10 minutes') then
    raise exception 'Você acabou de enviar este mesmo comunicado. Ele já está na lista.' using errcode = 'P0001';
  end if;
  if c.id is null then
    insert into public.comunicados (academia_id, titulo, texto, publico, publicar_em, por) values (p_academia, tit, txt, pub, coalesce(quando, now()), auth.uid()) returning * into c;
  else
    update public.comunicados set titulo = tit, texto = txt, publico = pub, publicar_em = coalesce(quando, now()) where id = c.id;
    delete from public.comunicado_publicos where comunicado_id = c.id;
  end if;
  insert into public.comunicado_publicos (academia_id, comunicado_id, turma_id, unidade_id)
    select p_academia, c.id, case when pub = 'turmas' then x end, case when pub = 'unidades' then x end from unnest(alvos) x;
  if quando is null then perform privado.publicar(c.id); end if;
  perform privado.registrar(p_academia, 'comunicados', case when quando is null then 'insert' else 'update' end, tit, jsonb_build_object('publico', pub, 'quando', quando));
  return c.id;
end $$;

-- Agendado: some. Publicado: sai da lista de quem recebeu, e fica guardado para a academia.
create function public.retirar_comunicado(p_comunicado uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.comunicados := privado.comunicado_para(p_comunicado);
begin
  if c.retirado_em is not null then return; end if;
  if c.publicado_em is null then delete from public.comunicados where id = c.id;
  else update public.comunicados set retirado_em = now() where id = c.id; end if;
  perform privado.registrar(c.academia_id, 'comunicados', 'delete', c.titulo, jsonb_build_object('agendado', c.publicado_em is null));
end $$;

create function privado.resumo_comunicado(c public.comunicados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'titulo', c.titulo, 'texto', c.texto, 'publico', c.publico, 'publicar_em', c.publicar_em, 'publicado_em', c.publicado_em, 'retirado_em', c.retirado_em,
    'por', coalesce((select nome from public.contas where id = c.por), 'Conta excluída'),
    'alvos', (select coalesce(jsonb_agg(jsonb_build_object('id', coalesce(cp.turma_id, cp.unidade_id), 'nome', coalesce(t.nome, u.nome)) order by coalesce(t.nome, u.nome)), '[]')
      from public.comunicado_publicos cp left join public.turmas t on t.id = cp.turma_id left join public.unidades u on u.id = cp.unidade_id where cp.comunicado_id = c.id),
    'contas', (select count(*) from public.avisos where comunicado_id = c.id), 'lidos', (select count(*) from public.avisos where comunicado_id = c.id and lido_em is not null));
$$;

create function public.listar_comunicados(p_academia uuid, p_pular integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare todos boolean := privado.alcance_total(p_academia, 'comunicados.enviar');
begin
  perform privado.exigir_permissao(p_academia, 'comunicados.enviar');
  return (select coalesce(jsonb_agg(privado.resumo_comunicado(x) order by (x.publicado_em is null) desc, case when x.publicado_em is null then x.publicar_em end, x.publicado_em desc), '[]') from (
    select c.* from public.comunicados c where c.academia_id = p_academia and (todos or c.por = auth.uid())
    order by (c.publicado_em is null) desc, case when c.publicado_em is null then c.publicar_em end, c.publicado_em desc limit 30 offset greatest(p_pular, 0)) x);
end $$;

create function public.ver_comunicado(p_comunicado uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.comunicados := privado.comunicado_para(p_comunicado);
begin
  return privado.resumo_comunicado(c) || jsonb_build_object('alunos', c.alunos,
    'quem', (select coalesce(jsonb_agg(jsonb_build_object('nome', k.nome, 'lido_em', a.lido_em) order by a.lido_em is not null, k.nome), '[]') from public.avisos a join public.contas k on k.id = a.conta_id where a.comunicado_id = c.id),
    'sem_acesso', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', coalesce(p.nome_social, p.nome)) order by coalesce(p.nome_social, p.nome)), '[]')
      from public.pessoas p join public.alunos al on al.id = p.id and al.removido_em is null where p.id = any (c.sem_acesso)));
end $$;

-- ---------------------------------------------------------------- caixa de avisos

create function public.ver_avisos(p_academia uuid, p_antes_de bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_membro(p_academia) then perform privado.negar(); end if;
  return jsonb_build_object(
    'nao_lidos', (select count(*) from public.avisos a left join public.comunicados c on c.id = a.comunicado_id
      where a.academia_id = p_academia and a.conta_id = (select auth.uid()) and a.lido_em is null and c.retirado_em is null),
    'avisos', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') from (
      select a.id, a.tipo, a.titulo, a.texto, a.destino, a.lido_em, a.criado_em, k.nome as por from public.avisos a
      left join public.comunicados c on c.id = a.comunicado_id left join public.contas k on k.id = c.por
      where a.academia_id = p_academia and a.conta_id = (select auth.uid()) and c.retirado_em is null and (p_antes_de is null or a.id < p_antes_de)
      order by a.id desc limit 30) x));
end $$;

-- Sem lista, marca todos.
create function public.marcar_avisos(p_academia uuid, p_avisos bigint[] default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.eh_membro(p_academia) then perform privado.negar(); end if;
  update public.avisos set lido_em = now() where academia_id = p_academia and conta_id = auth.uid() and lido_em is null and (p_avisos is null or id = any (p_avisos));
end $$;

-- ---------------------------------------------------------------- avisos que saem sozinhos

create function privado.avisar_aula() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.turmas; contas uuid[]; quando text; ch text := 'aula:' || new.id || ':'; antes uuid[];
begin
  if new.data < privado.hoje(new.academia_id) or (new.situacao = 'cancelada' and new.cancelada_por = 'grade') then return null; end if;
  select * into t from public.turmas where id = new.turma_id;
  quando := to_char(new.data, 'DD/MM') || ' às ' || to_char(new.hora, 'HH24:MI');
  if new.situacao = 'cancelada' then
    contas := array(select distinct conta_id from privado.contas_de(array(
      select ta.aluno_id from public.turma_alunos ta where ta.turma_id = t.id and ta.ate is null and ta.situacao = 'inscrito' and not t.exige_reserva
      union select r.aluno_id from public.reservas r where r.aula_id = new.id and r.situacao <> 'cancelada')));
    perform privado.avisar(new.academia_id, contas, 'aula', ch || clock_timestamp(), 'Aula cancelada', t.nome || ', ' || quando || '.' || coalesce(' ' || rtrim(new.motivo, '. ') || '.', ''), 'agenda');
  else
    -- Quem ainda não tinha visto o cancelamento não precisa saber de nada.
    antes := array(select distinct conta_id from public.avisos where academia_id = new.academia_id and chave like ch || '%' and titulo = 'Aula cancelada' and lido_em is not null);
    delete from public.avisos where academia_id = new.academia_id and chave like ch || '%' and lido_em is null;
    perform privado.avisar(new.academia_id, antes, 'aula', ch || clock_timestamp(), 'A aula vai acontecer', t.nome || ', ' || quando || '. O cancelamento foi desfeito.', 'agenda');
  end if;
  return null;
end $$;
create trigger avisar after update of situacao on public.aulas for each row when (old.situacao is distinct from new.situacao) execute function privado.avisar_aula();

create function privado.avisar_vaga() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nome text := privado.nome_de(new.aluno_id); contas uuid[] := array(select conta_id from privado.contas_de(array[new.aluno_id])); onde text;
begin
  if tg_table_name = 'reservas' then
    select t.nome || ', ' || to_char(a.data, 'DD/MM') || ' às ' || to_char(a.hora, 'HH24:MI') into onde from public.aulas a join public.turmas t on t.id = a.turma_id where a.id = new.aula_id;
  else
    select t.nome || '. Agora com lugar na turma' into onde from public.turmas t where t.id = new.turma_id;
  end if;
  perform privado.avisar(new.academia_id, contas, 'vaga', tg_table_name || ':' || new.id || ':' || clock_timestamp(), 'Saiu vaga para ' || split_part(nome, ' ', 1), onde || '.', 'agenda', new.aluno_id);
  return null;
end $$;
create trigger avisar after update of situacao on public.reservas for each row when (old.situacao = 'espera' and new.situacao = 'confirmada') execute function privado.avisar_vaga();
create trigger avisar after update of situacao on public.turma_alunos for each row when (old.situacao = 'espera' and new.situacao = 'inscrito' and new.ate is null) execute function privado.avisar_vaga();

create function privado.avisar_graduacao() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n public.niveis; nome text := split_part(privado.nome_de(new.aluno_id), ' ', 1);
begin
  if tg_op = 'UPDATE' then
    delete from public.avisos where academia_id = new.academia_id and chave = 'graduacao:' || new.id;
    return null;
  end if;
  -- Lançar o passado não é novidade para ninguém.
  if new.data < privado.hoje(new.academia_id) - 30 then return null; end if;
  select * into n from public.niveis where id = new.nivel_id;
  perform privado.avisar(new.academia_id, array(select conta_id from privado.contas_de(array[new.aluno_id])), 'graduacao', 'graduacao:' || new.id, 'Graduação de ' || nome,
    'Faixa ' || lower(n.nome) || case new.grau when 0 then '' when 1 then ', 1 grau' else ', ' || new.grau || ' graus' end || '. Parabéns!', 'familia/' || new.aluno_id, new.aluno_id);
  return null;
end $$;
create trigger avisar after insert on public.graduacoes for each row when (new.tipo = 'promocao') execute function privado.avisar_graduacao();
create trigger desavisar after update of anulada_em on public.graduacoes for each row when (old.anulada_em is null and new.anulada_em is not null) execute function privado.avisar_graduacao();

create function privado.em_reais(p_valor integer) returns text
language sql immutable set search_path = '' as $$ select 'R$ ' || translate(to_char(p_valor / 100.0, 'FM999,999,990.00'), ',.', '.,') $$;

create function privado.avisar_pagamento() returns trigger
language plpgsql security definer set search_path = '' as $$
declare conta uuid; ac uuid := new.academia_id;
begin
  select v.conta_id into conta from public.cobrancas c join public.pessoas p on p.id = c.pagador_id join public.vinculos v on v.academia_id = ac and v.conta_id = p.conta_id and v.ativo where c.id = new.cobranca_id;
  if tg_table_name = 'pagamentos' then
    perform privado.avisar(ac, array[conta], 'pagamento', 'pagamento:' || new.id, 'Pagamento confirmado', 'Recebemos ' || privado.em_reais(new.valor) || '. O recibo está em Pagamentos.', 'pagamentos/' || new.cobranca_id);
  else
    perform privado.avisar(ac, array[conta], 'pagamento', 'comprovante:' || new.id, 'Comprovante recusado', coalesce(rtrim(new.motivo, '. ') || '. ', '') || 'Veja o que fazer em Pagamentos.', 'pagamentos/' || new.cobranca_id);
  end if;
  return null;
end $$;
create trigger avisar after insert on public.pagamentos for each row execute function privado.avisar_pagamento();
-- Comprovante trocado por outro envio não tem avaliador e não gera aviso.
create trigger avisar after update of situacao on public.comprovantes for each row when (new.situacao = 'recusado' and old.situacao = 'enviado' and new.avaliado_por is not null) execute function privado.avisar_pagamento();

-- Excluir os dados do aluno leva junto os avisos que falam dele.
create function privado.esquecer_avisos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.avisos where aluno_id = new.id;
  update public.comunicados set sem_acesso = array_remove(sem_acesso, new.id) where academia_id = new.academia_id and new.id = any (sem_acesso);
  return null;
end $$;
create trigger esquecer_avisos after update of removido_em on public.alunos for each row when (old.removido_em is null and new.removido_em is not null) execute function privado.esquecer_avisos();

-- ---------------------------------------------------------------- início da família

create function public.treinos_da_familia(p_academia uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.m, 'nome', privado.nome_de(x.m), 'mes', x.mes, 'ultimo', x.ultimo) order by x.eu desc, privado.nome_de(x.m)), '[]') from (
    select a.id as m, p.conta_id is not distinct from (select auth.uid()) as eu,
      count(b.id) filter (where b.data >= date_trunc('month', privado.hoje(p_academia))) as mes, max(b.data) as ultimo
    from privado.minhas_pessoas(p_academia) q join public.alunos a on a.id = q and a.situacao = 'ativo' join public.pessoas p on p.id = a.id
    left join public.presencas pr on pr.aluno_id = a.id and pr.situacao = 'confirmada' left join public.aulas b on b.id = pr.aula_id
    group by a.id, p.conta_id) x;
$$;

create or replace function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_graduacoes() || jsonb_build_object('cobrancas', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'numero', c.numero, 'vencimento', c.vencimento, 'valor_centavos', c.valor, 'situacao', c.situacao, 'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('em', g.em, 'valor_centavos', g.valor, 'forma', g.forma)), '[]') from public.pagamentos g where g.cobranca_id = c.id)) order by c.vencimento), '[]')
    from public.cobrancas c join public.pessoas p on p.id = c.pagador_id join public.academias ac on ac.id = c.academia_id where p.conta_id = (select auth.uid())),
    'cartoes_autorizados', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'bandeira', r.bandeira, 'final', r.final, 'autorizado_em', r.autorizado_em, 'removido_em', r.removido_em) order by r.autorizado_em), '[]')
    from public.cartoes_salvos r join public.pessoas p on p.id = r.pessoa_id join public.academias ac on ac.id = r.academia_id where p.conta_id = (select auth.uid())),
    'avisos_recebidos', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'titulo', a.titulo, 'texto', a.texto, 'em', a.criado_em, 'lido_em', a.lido_em) order by a.id), '[]')
    from public.avisos a join public.academias ac on ac.id = a.academia_id where a.conta_id = (select auth.uid())));
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text), public.ver_certificado(text) to anon;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.eh_membro(uuid), privado.tem_permissao(uuid, text), privado.academia_do_arquivo(text),
  privado.envia_arquivo(text), privado.le_arquivo(text, text), privado.apaga_arquivo(text, text),
  privado.envia_comprovante(text), privado.le_comprovante(text, text), privado.apaga_comprovante(text, text),
  privado.usa_arquivo_despesa(text), privado.apaga_arquivo_despesa(text) to authenticated;
-- Além da conferência dentro de cada uma, as funções de servidor nem ficam ao alcance do app.
do $$
declare f record;
begin
  for f in select oid::regprocedure as n from pg_proc where pronamespace = 'public'::regnamespace and proname like 'servidor\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.n);
    execute format('grant execute on function %s to service_role', f.n);
  end loop;
end $$;
