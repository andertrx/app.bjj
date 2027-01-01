-- Fase 6.3: seminários, encontros e competições, com inscrição, pagamento, presença e resultado.
-- Competição é um tipo de evento: a inscrição e o pagamento são os mesmos, e ela ganha os resultados.

create type public.tipo_evento as enum ('seminario', 'competicao', 'encontro');
create type public.situacao_no_evento as enum ('inscrito', 'cancelado');
create type public.colocacao as enum ('ouro', 'prata', 'bronze', 'participou');

create table public.eventos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  tipo public.tipo_evento not null,
  titulo text not null check (char_length(btrim(titulo)) between 2 and 100),
  descricao text check (char_length(descricao) <= 2000),
  local text not null check (char_length(btrim(local)) between 2 and 160),
  link text check (link ~ '^https://[^\s"<>]+$' and char_length(link) <= 300), -- página do organizador
  comeca timestamptz not null,
  termina timestamptz check (termina > comeca),
  inscricoes_ate date, -- vazio: até começar
  vagas integer check (vagas between 1 and 5000), -- vazio: sem limite
  preco integer not null default 0 check (preco = 0 or preco between 100 and 1000000),
  idade_min integer check (idade_min between 1 and 99),
  idade_max integer check (idade_max between 1 and 99),
  publicado_em timestamptz, -- vazio: rascunho
  cancelado_em timestamptz,
  motivo text check (char_length(motivo) <= 300),
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  check (idade_max >= idade_min),
  unique (academia_id, id)
);
create index on public.eventos (academia_id, comeca);

create table public.evento_inscricoes (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  evento_id uuid not null,
  aluno_id uuid not null,
  situacao public.situacao_no_evento not null default 'inscrito',
  cobranca_id uuid unique,
  pelo_app boolean not null,
  presente boolean, -- vazio: ainda não marcado
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, evento_id) references public.eventos (academia_id, id),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  foreign key (academia_id, cobranca_id) references public.cobrancas (academia_id, id),
  unique (academia_id, id)
);
create unique index inscricao_no_evento on public.evento_inscricoes (evento_id, aluno_id) where situacao = 'inscrito';
create index on public.evento_inscricoes (academia_id, aluno_id);

-- A mesma pessoa pode lutar na categoria, no absoluto, com e sem kimono.
create table public.competicao_resultados (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  inscricao_id uuid not null,
  categoria text not null check (char_length(btrim(categoria)) between 2 and 80),
  colocacao public.colocacao not null,
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, inscricao_id) references public.evento_inscricoes (academia_id, id)
);
create unique index resultado_unico on public.competicao_resultados (inscricao_id, lower(categoria));

do $$
declare t text;
begin
  foreach t in array array['eventos', 'evento_inscricoes', 'competicao_resultados'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('eventos.publicar', 'Eventos', 'Cuidar de eventos', 'Criar eventos e competições, inscrever alunos, marcar presença e resultados', 76);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'eventos.publicar', 'sempre'), ('gestor', 'eventos.publicar', 'ligada'), ('recepcao', 'eventos.publicar', 'desligada'), ('professor', 'eventos.publicar', 'desligada');

-- ---------------------------------------------------------------- apoio

create function privado.evento_para(p_evento uuid) returns public.eventos
language plpgsql security definer set search_path = '' as $$
declare e public.eventos;
begin
  select * into e from public.eventos where id = p_evento for update;
  if e.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(e.academia_id, 'eventos.publicar');
  return e;
end $$;

create function privado.quando_evento(e public.eventos) returns text
language sql stable security definer set search_path = '' as $$
  select to_char(e.comeca at time zone fuso, 'DD/MM "às" HH24:MI') from public.academias where id = e.academia_id;
$$;
create function privado.inscritos(p_evento uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.evento_inscricoes where evento_id = p_evento and situacao = 'inscrito';
$$;
create function privado.na_idade(e public.eventos, p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select extract(year from age((e.comeca at time zone a.fuso)::date, p.nascimento))::int between coalesce(e.idade_min, 0) and coalesce(e.idade_max, 200)
    from public.pessoas p join public.academias a on a.id = p.academia_id where p.id = p_aluno and p.nascimento is not null), true);
$$;
create function privado.contas_do_evento(p_evento uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct c.conta_id), '{}') from privado.contas_de(array(select aluno_id from public.evento_inscricoes where evento_id = p_evento and situacao = 'inscrito')) c;
$$;
-- Por que esta pessoa não pode se inscrever agora. Vazio: pode. A equipe inscreve fora do prazo e da idade, mas nunca além das vagas.
create function privado.impedimento(e public.eventos, p_aluno uuid, p_equipe boolean) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when e.cancelado_em is not null then 'O evento foi cancelado.'
    when e.publicado_em is null then 'Publique o evento antes.'
    when e.comeca <= now() and not p_equipe then 'O evento já começou.'
    when not exists (select 1 from public.alunos where id = p_aluno and academia_id = e.academia_id and situacao <> 'inativo' and removido_em is null) then 'A matrícula está inativa.'
    when not p_equipe and not privado.na_idade(e, p_aluno) then 'Fora da idade deste evento.'
    when not p_equipe and e.inscricoes_ate < privado.hoje(e.academia_id) then 'O prazo de inscrição terminou.'
    when e.vagas <= privado.inscritos(e.id) then 'As vagas acabaram.' end;
$$;

create function privado.inscrever(e public.eventos, p_aluno uuid, p_pagador uuid, p_preco integer, p_app boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare ja uuid; cob uuid; nova uuid; impede text; hj date := privado.hoje(e.academia_id);
begin
  select id into ja from public.evento_inscricoes where evento_id = e.id and aluno_id = p_aluno and situacao = 'inscrito';
  if ja is not null then return ja; end if;
  impede := privado.impedimento(e, p_aluno, not p_app);
  if impede is not null then raise exception '%', impede using errcode = 'P0001'; end if;
  if e.preco is distinct from p_preco then raise exception 'O preço mudou. Confira o novo valor.' using errcode = 'P0001'; end if;
  if e.preco > 0 then
    cob := privado.nova_cobranca(e.academia_id, p_pagador, least(hj + 3, greatest(hj, (select (e.comeca at time zone fuso)::date from public.academias where id = e.academia_id))), e.preco, false);
    insert into public.cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) values (e.academia_id, cob, p_aluno, 'Evento: ' || e.titulo, e.preco);
  end if;
  insert into public.evento_inscricoes (academia_id, evento_id, aluno_id, cobranca_id, pelo_app, por) values (e.academia_id, e.id, p_aluno, cob, p_app, auth.uid()) returning id into nova;
  perform privado.registrar(e.academia_id, 'evento_inscricoes', 'insert', p_aluno::text, jsonb_build_object('evento', e.titulo, 'valor', e.preco, 'app', p_app));
  return nova;
end $$;

-- ---------------------------------------------------------------- eventos

create function public.salvar_evento(p_academia uuid, p_evento uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.eventos; n public.eventos; publicar boolean := coalesce((p ->> 'publicado')::boolean, false); cheio integer := 0; fuso_ text;
begin
  perform privado.exigir_permissao(p_academia, 'eventos.publicar');
  if p_evento is not null then
    a := privado.evento_para(p_evento);
    if a.academia_id <> p_academia then perform privado.negar(); end if;
    if a.cancelado_em is not null then raise exception 'Este evento foi cancelado.' using errcode = 'P0001'; end if;
    cheio := privado.inscritos(a.id);
  end if;
  select fuso into fuso_ from public.academias where id = p_academia;
  n.tipo := p ->> 'tipo'; n.titulo := privado.texto(p, 'titulo'); n.descricao := privado.texto(p, 'descricao'); n.local := privado.texto(p, 'local'); n.link := privado.texto(p, 'link');
  n.comeca := (p ->> 'comeca')::timestamp at time zone fuso_; n.termina := (p ->> 'termina')::timestamp at time zone fuso_; n.inscricoes_ate := p ->> 'inscricoes_ate';
  n.vagas := p ->> 'vagas'; n.preco := coalesce((p ->> 'preco')::int, 0); n.idade_min := p ->> 'idade_min'; n.idade_max := p ->> 'idade_max';
  if char_length(coalesce(n.titulo, '')) not between 2 and 100 then raise exception 'Dê um nome ao evento, com até 100 letras.' using errcode = 'P0001'; end if;
  if char_length(coalesce(n.local, '')) not between 2 and 160 then raise exception 'Informe o local.' using errcode = 'P0001'; end if;
  if n.tipo is null or n.comeca is null then raise exception 'Informe o tipo, o dia e a hora.' using errcode = 'P0001'; end if;
  if n.termina <= n.comeca then raise exception 'O fim precisa ser depois do começo.' using errcode = 'P0001'; end if;
  if publicar and n.comeca <= now() and (a.id is null or a.publicado_em is null or a.comeca <> n.comeca) then raise exception 'Escolha um dia e uma hora que ainda não passaram.' using errcode = 'P0001'; end if;
  if n.inscricoes_ate > (n.comeca at time zone fuso_)::date then raise exception 'O prazo de inscrição vai até o dia do evento.' using errcode = 'P0001'; end if;
  if n.idade_max < n.idade_min then raise exception 'Confira as idades.' using errcode = 'P0001'; end if;
  if n.vagas < cheio then raise exception '%', 'Já há ' || cheio || ' inscritos. As vagas não podem ser menos que isso.' using errcode = 'P0001'; end if;
  if not publicar and a.publicado_em is not null and exists (select 1 from public.evento_inscricoes where evento_id = a.id) then raise exception 'Já houve inscrições. Em vez de esconder, cancele o evento.' using errcode = 'P0001'; end if;
  if n.tipo <> 'competicao' and exists (select 1 from public.competicao_resultados r join public.evento_inscricoes i on i.id = r.inscricao_id where i.evento_id = a.id) then raise exception 'Esta competição já tem resultados.' using errcode = 'P0001'; end if;
  if a.id is null then
    insert into public.eventos (academia_id, tipo, titulo, descricao, local, link, comeca, termina, inscricoes_ate, vagas, preco, idade_min, idade_max, publicado_em, por)
    values (p_academia, n.tipo, n.titulo, n.descricao, n.local, n.link, n.comeca, n.termina, n.inscricoes_ate, n.vagas, n.preco, n.idade_min, n.idade_max, case when publicar then now() end, auth.uid()) returning * into n;
  else
    update public.eventos set tipo = n.tipo, titulo = n.titulo, descricao = n.descricao, local = n.local, link = n.link, comeca = n.comeca, termina = n.termina, inscricoes_ate = n.inscricoes_ate, vagas = n.vagas, preco = n.preco,
      idade_min = n.idade_min, idade_max = n.idade_max, publicado_em = case when publicar then coalesce(publicado_em, now()) end where id = a.id returning * into n;
  end if;
  if publicar and coalesce((p ->> 'avisar')::boolean, false) and a.publicado_em is null then
    perform privado.avisar(p_academia, array(select c.conta_id from privado.contas_de(array(select x.id from public.alunos x where x.academia_id = p_academia and x.situacao = 'ativo' and x.removido_em is null and privado.na_idade(n, x.id))) c),
      'evento', 'evento:' || n.id, n.titulo, 'Dia ' || privado.quando_evento(n) || ', em ' || n.local || '. Veja os detalhes e inscreva-se.', 'eventos/' || n.id);
  end if;
  -- Quem já se inscreveu precisa saber que mudou de dia ou de lugar.
  if a.publicado_em is not null and n.comeca > now() and (a.comeca <> n.comeca or a.local <> n.local) then
    perform privado.avisar(p_academia, privado.contas_do_evento(n.id), 'evento', 'mudou:' || n.id || ':' || extract(epoch from clock_timestamp()), 'Mudança: ' || n.titulo, 'Agora é dia ' || privado.quando_evento(n) || ', em ' || n.local || '.', 'eventos/' || n.id);
  end if;
  perform privado.registrar(p_academia, 'eventos', case when a.id is null then 'insert' else 'update' end, n.titulo, jsonb_build_object('publicado', n.publicado_em is not null, 'quando', privado.quando_evento(n), 'valor', n.preco));
  return n.id;
end $$;

create function public.apagar_evento(p_evento uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.eventos := privado.evento_para(p_evento);
begin
  if exists (select 1 from public.evento_inscricoes where evento_id = e.id) then raise exception 'Já houve inscrições. Em vez de apagar, cancele o evento.' using errcode = 'P0001'; end if;
  delete from public.eventos where id = e.id;
  delete from public.avisos where academia_id = e.academia_id and chave = 'evento:' || e.id;
  perform privado.registrar(e.academia_id, 'eventos', 'delete', e.titulo, '{}');
end $$;

-- Cobrança em aberto cai junto. O que já foi pago fica na lista até a academia devolver: dinheiro nunca volta sozinho.
create function public.cancelar_evento(p_evento uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.eventos := privado.evento_para(p_evento); contas uuid[];
begin
  if e.cancelado_em is not null then return; end if;
  if e.publicado_em is null then raise exception 'Este evento é só um rascunho. Você pode apagar.' using errcode = 'P0001'; end if;
  if e.comeca <= now() then raise exception 'O evento já começou.' using errcode = 'P0001'; end if;
  if char_length(coalesce(btrim(p_motivo), '')) not between 5 and 300 then raise exception 'Escreva o motivo. Quem se inscreveu vai ler.' using errcode = 'P0001'; end if;
  contas := privado.contas_do_evento(e.id);
  update public.eventos set cancelado_em = now(), motivo = btrim(p_motivo) where id = e.id;
  perform privado.avisar(e.academia_id, contas, 'evento', 'cancelou:' || e.id, 'Cancelado: ' || e.titulo, btrim(p_motivo) || case when e.preco > 0 then ' Se você já pagou, a academia combina a devolução.' else '' end, 'eventos/' || e.id);
  perform privado.cuidar_eventos(e.id);
  perform privado.registrar(e.academia_id, 'eventos', 'update', e.titulo, jsonb_build_object('cancelado', true, 'motivo', btrim(p_motivo)));
end $$;

-- ---------------------------------------------------------------- inscrições

create function public.inscrever_no_evento(p_evento uuid, p_aluno uuid, p_preco integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.exigir_cuida(p_aluno); e public.eventos; pag uuid;
begin
  -- A trava do evento faz uma inscrição de cada vez: a última vaga sai para uma pessoa só.
  select * into e from public.eventos where id = p_evento and academia_id = a.academia_id and publicado_em is not null for update;
  if e.id is null then perform privado.negar(); end if;
  select id into pag from public.pessoas where academia_id = a.academia_id and conta_id = auth.uid();
  return privado.inscrever(e, a.id, pag, p_preco, true);
end $$;

create function public.inscrever_pela_equipe(p_evento uuid, p_aluno uuid, p_pagador uuid, p_preco integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.eventos := privado.evento_para(p_evento);
begin
  if not exists (select 1 from public.alunos where id = p_aluno and academia_id = e.academia_id and removido_em is null) then perform privado.negar(); end if;
  if e.preco > 0 and (p_pagador is null or not ((p_pagador = p_aluno and not privado.menor(p_aluno)) or exists (select 1 from public.responsabilidades where aluno_id = p_aluno and responsavel_id = p_pagador))) then
    raise exception 'Quem paga precisa ser o próprio aluno adulto ou um responsável dele.' using errcode = 'P0001';
  end if;
  return privado.inscrever(e, p_aluno, p_pagador, p_preco, false);
end $$;

create function public.cancelar_inscricao(p_inscricao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.evento_inscricoes; e public.eventos; c public.cobrancas; equipe boolean;
begin
  select * into i from public.evento_inscricoes where id = p_inscricao;
  if i.id is null then perform privado.negar(); end if;
  equipe := coalesce(privado.tem_permissao(i.academia_id, 'eventos.publicar'), false);
  if not equipe and not coalesce(privado.cuida(i.aluno_id), false) then perform privado.negar(); end if;
  -- Trava a cobrança antes da inscrição, na mesma ordem de quem cancela ou devolve o pagamento.
  if i.cobranca_id is not null then select * into c from public.cobrancas where id = i.cobranca_id for update; end if;
  select * into i from public.evento_inscricoes where id = p_inscricao for update;
  if i.situacao = 'cancelado' then return; end if;
  select * into e from public.eventos where id = i.evento_id;
  if not equipe and e.comeca <= now() then raise exception 'O evento já começou. Fale com a academia.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.competicao_resultados where inscricao_id = i.id) then raise exception 'Esta inscrição já tem resultado. Apague o resultado antes.' using errcode = 'P0001'; end if;
  if c.id is not null then
    if c.situacao <> 'aberta' then raise exception 'Esta inscrição já foi paga. Devolva o pagamento, e a inscrição sai junto.' using errcode = 'P0001'; end if;
    if exists (select 1 from public.comprovantes where cobranca_id = c.id and situacao = 'enviado') then raise exception 'Há um comprovante em análise. Espere a resposta antes de cancelar.' using errcode = 'P0001'; end if;
    update public.cobrancas set situacao = 'cancelada', motivo = 'Inscrição cancelada.' where id = c.id;
  else
    update public.evento_inscricoes set situacao = 'cancelado' where id = i.id;
  end if;
  perform privado.registrar(i.academia_id, 'evento_inscricoes', 'delete', i.aluno_id::text, jsonb_build_object('evento', e.titulo));
end $$;

-- Cobrança cancelada ou devolvida por inteiro, por qualquer caminho: a vaga volta. Depois do evento, a devolução não apaga a participação.
create function privado.inscricao_sem_pagamento() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i public.evento_inscricoes; e public.eventos;
begin
  select * into i from public.evento_inscricoes where cobranca_id = new.id and situacao = 'inscrito' for update;
  if i.id is null then return null; end if;
  select * into e from public.eventos where id = i.evento_id;
  if exists (select 1 from public.competicao_resultados where inscricao_id = i.id) or (new.situacao = 'estornada' and e.comeca <= now() and e.cancelado_em is null) then return null; end if;
  update public.evento_inscricoes set situacao = 'cancelado' where id = i.id;
  if new.situacao = 'estornada' or e.cancelado_em is null then
    perform privado.avisar(i.academia_id, array(select c.conta_id from privado.contas_de(array[i.aluno_id]) c where c.conta_id is distinct from auth.uid()), 'evento', 'saiu:' || i.id, 'Inscrição cancelada',
      privado.nome_de(i.aluno_id) || ' não está mais em ' || e.titulo || '. ' || case when new.situacao = 'estornada' then 'O pagamento foi devolvido.' else coalesce(new.motivo, '') end, 'eventos/' || e.id);
  end if;
  return null;
end $$;
create trigger inscricao_sem_pagamento after update of situacao on public.cobrancas for each row when (new.situacao in ('cancelada', 'estornada') and old.situacao <> new.situacao) execute function privado.inscricao_sem_pagamento();

-- Solta a vaga de quem não pagou (três dias de folga, como na loja), encerra cobrança de evento cancelado e lembra quem vai na véspera.
create function privado.cuidar_eventos(p_evento uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.eventos;
begin
  update public.cobrancas c set situacao = 'cancelada', motivo = case when v.cancelado_em is not null then 'O evento foi cancelado.' else 'O prazo para pagar a inscrição terminou.' end
    from public.evento_inscricoes i join public.eventos v on v.id = i.evento_id
    where i.cobranca_id = c.id and i.situacao = 'inscrito' and c.situacao = 'aberta' and (p_evento is null or v.id = p_evento)
      and (v.cancelado_em is not null or (i.pelo_app and v.comeca > now() and c.vencimento + 3 < privado.hoje(c.academia_id)))
      and not exists (select 1 from public.comprovantes x where x.cobranca_id = c.id and x.situacao = 'enviado');
  if p_evento is not null then return; end if;
  for e in select * from public.eventos where publicado_em is not null and cancelado_em is null and comeca > now() and comeca <= now() + interval '24 hours' loop
    perform privado.avisar(e.academia_id, privado.contas_do_evento(e.id), 'evento', 'vespera:' || e.id, 'Está chegando: ' || e.titulo, 'Dia ' || privado.quando_evento(e) || ', em ' || e.local || '.', 'eventos/' || e.id);
  end loop;
end $$;
select cron.schedule('eventos', '41 * * * *', 'select privado.cuidar_eventos()');

-- ---------------------------------------------------------------- no dia e depois

create function privado.inscricao_para(p_inscricao uuid) returns public.evento_inscricoes
language plpgsql security definer set search_path = '' as $$
declare i public.evento_inscricoes; e public.eventos;
begin
  select * into i from public.evento_inscricoes where id = p_inscricao for update;
  if i.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(i.academia_id, 'eventos.publicar');
  select * into e from public.eventos where id = i.evento_id;
  if i.situacao <> 'inscrito' or e.cancelado_em is not null then raise exception 'Esta inscrição foi cancelada.' using errcode = 'P0001'; end if;
  if (e.comeca at time zone (select fuso from public.academias where id = e.academia_id))::date > privado.hoje(e.academia_id) then raise exception 'Dá para marcar a partir do dia do evento.' using errcode = 'P0001'; end if;
  return i;
end $$;
create function public.marcar_no_evento(p_inscricao uuid, p_presente boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.evento_inscricoes := privado.inscricao_para(p_inscricao);
begin
  if p_presente is distinct from true and exists (select 1 from public.competicao_resultados where inscricao_id = i.id) then raise exception 'Quem tem resultado esteve presente. Apague o resultado antes.' using errcode = 'P0001'; end if;
  update public.evento_inscricoes set presente = p_presente where id = i.id;
end $$;
create function public.salvar_resultado(p_inscricao uuid, p_resultado uuid, p_categoria text, p_colocacao public.colocacao) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.evento_inscricoes := privado.inscricao_para(p_inscricao); e public.eventos; cat text := regexp_replace(btrim(coalesce(p_categoria, '')), '\s+', ' ', 'g');
begin
  select * into e from public.eventos where id = i.evento_id;
  if e.tipo <> 'competicao' then raise exception 'Só competição tem resultado.' using errcode = 'P0001'; end if;
  if char_length(cat) not between 2 and 80 then raise exception 'Informe a categoria, com até 80 letras.' using errcode = 'P0001'; end if;
  if p_colocacao is null then raise exception 'Informe a colocação.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.competicao_resultados where inscricao_id = i.id and lower(categoria) = lower(cat) and id is distinct from p_resultado) then raise exception 'Esta categoria já tem resultado para essa pessoa.' using errcode = 'P0001'; end if;
  if p_resultado is null then
    insert into public.competicao_resultados (academia_id, inscricao_id, categoria, colocacao, por) values (i.academia_id, i.id, cat, p_colocacao, auth.uid());
  else
    update public.competicao_resultados set categoria = cat, colocacao = p_colocacao where id = p_resultado and inscricao_id = i.id;
    if not found then perform privado.negar(); end if;
  end if;
  update public.evento_inscricoes set presente = true where id = i.id;
  perform privado.registrar(i.academia_id, 'competicao_resultados', case when p_resultado is null then 'insert' else 'update' end, i.aluno_id::text, jsonb_build_object('evento', e.titulo, 'categoria', cat, 'colocacao', p_colocacao));
end $$;
create function public.apagar_resultado(p_resultado uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.competicao_resultados; i public.evento_inscricoes;
begin
  select * into r from public.competicao_resultados where id = p_resultado;
  i := privado.inscricao_para(r.inscricao_id);
  delete from public.competicao_resultados where id = r.id;
  perform privado.registrar(i.academia_id, 'competicao_resultados', 'delete', i.aluno_id::text, jsonb_build_object('evento', (select titulo from public.eventos where id = i.evento_id), 'categoria', r.categoria));
end $$;

-- ---------------------------------------------------------------- telas

create function privado.resultados_de(p_inscricao uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'categoria', r.categoria, 'colocacao', r.colocacao) order by r.colocacao, r.categoria), '[]') from public.competicao_resultados r where r.inscricao_id = p_inscricao;
$$;
create function privado.resumo_evento(e public.eventos, p_pessoas uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'tipo', e.tipo, 'titulo', e.titulo, 'descricao', e.descricao, 'local', e.local, 'link', e.link,
    'comeca', to_char(e.comeca at time zone a.fuso, 'YYYY-MM-DD HH24:MI'), 'termina', to_char(e.termina at time zone a.fuso, 'YYYY-MM-DD HH24:MI'), 'comecou', e.comeca <= now(), 'acabou', coalesce(e.termina, e.comeca + interval '12 hours') <= now(),
    'inscricoes_ate', e.inscricoes_ate, 'vagas', e.vagas, 'inscritos', privado.inscritos(e.id), 'preco', e.preco, 'idade_min', e.idade_min, 'idade_max', e.idade_max,
    'publicado', e.publicado_em is not null, 'cancelado', e.cancelado_em is not null, 'motivo', e.motivo,
    'minhas', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'aluno_id', i.aluno_id, 'nome', privado.nome_de(i.aluno_id), 'presente', i.presente, 'resultados', privado.resultados_de(i.id),
        'cobranca', case when privado.paga(c.pagador_id) then c.id end, 'pagamento', c.situacao, 'vencimento', c.vencimento) order by privado.nome_de(i.aluno_id)), '[]')
      from public.evento_inscricoes i left join public.cobrancas c on c.id = i.cobranca_id where i.evento_id = e.id and i.situacao = 'inscrito' and i.aluno_id = any (p_pessoas)))
  from public.academias a where a.id = e.academia_id;
$$;
-- A família vê o que serve para a idade de alguém de casa, e sempre o que teve inscrição sua.
create function privado.ve_evento(e public.eventos, p_pessoas uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.tem_permissao(e.academia_id, 'eventos.publicar') or (e.publicado_em is not null and (privado.da_equipe(e.academia_id)
    or exists (select 1 from public.evento_inscricoes where evento_id = e.id and aluno_id = any (p_pessoas))
    or (e.cancelado_em is null and exists (select 1 from public.alunos a where a.id = any (p_pessoas) and a.academia_id = e.academia_id and a.situacao <> 'inativo' and privado.na_idade(e, a.id)))));
$$;

create function public.ver_eventos(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pessoas uuid[];
begin
  if not coalesce(privado.eh_membro(p_academia), false) then perform privado.negar(); end if;
  pessoas := array(select privado.minhas_pessoas(p_academia));
  return (select coalesce(jsonb_agg(privado.resumo_evento(x, pessoas) order by x.comeca), '[]') from (select e.* from public.eventos e where e.academia_id = p_academia and privado.ve_evento(e, pessoas) order by e.comeca desc limit 200) x);
end $$;

create function public.ver_evento(p_evento uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare e public.eventos; pessoas uuid[]; cuida boolean;
begin
  select * into e from public.eventos where id = p_evento;
  if e.id is null or not coalesce(privado.eh_membro(e.academia_id), false) then perform privado.negar(); end if;
  pessoas := array(select privado.minhas_pessoas(e.academia_id));
  if not coalesce(privado.ve_evento(e, pessoas), false) then perform privado.negar(); end if;
  cuida := privado.tem_permissao(e.academia_id, 'eventos.publicar');
  return privado.resumo_evento(e, pessoas) || jsonb_build_object(
    -- Quem é menor e tem conta própria acompanha, mas quem inscreve é o responsável.
    'pessoas', (select coalesce(jsonb_agg(jsonb_build_object('id', p, 'nome', privado.nome_de(p), 'impede', privado.impedimento(e, p, false)) order by privado.nome_de(p)), '[]') from unnest(pessoas) p
      where privado.cuida(p) and not exists (select 1 from public.evento_inscricoes where evento_id = e.id and aluno_id = p and situacao = 'inscrito')),
    'lista', case when cuida then (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'aluno_id', i.aluno_id, 'nome', privado.nome_de(i.aluno_id), 'cobranca', i.cobranca_id, 'pagamento', c.situacao, 'vencimento', c.vencimento,
        'comprovante', exists (select 1 from public.comprovantes x where x.cobranca_id = c.id and x.situacao = 'enviado'), 'presente', i.presente, 'resultados', privado.resultados_de(i.id)) order by privado.nome_de(i.aluno_id)), '[]')
      from public.evento_inscricoes i left join public.cobrancas c on c.id = i.cobranca_id where i.evento_id = e.id and i.situacao = 'inscrito') end);
end $$;

-- Para inscrever pelo balcão: quem ainda não está, e quem pode pagar por essa pessoa.
create function public.buscar_para_evento(p_evento uuid, p_busca text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare e public.eventos; b text := lower(extensions.unaccent(btrim(coalesce(p_busca, ''))));
begin
  select * into e from public.eventos where id = p_evento;
  if e.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(e.academia_id, 'eventos.publicar');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'matricula', x.matricula, 'na_idade', privado.na_idade(e, x.id),
      'pagadores', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nome', privado.nome_de(g.id)) order by g.f desc, privado.nome_de(g.id)), '[]') from (select x.id, true as f where not privado.menor(x.id) union all select r.responsavel_id, r.financeiro from public.responsabilidades r where r.aluno_id = x.id) g)) order by x.nome), '[]')
    from (select a.id, coalesce(p.nome_social, p.nome) as nome, a.matricula from public.alunos a join public.pessoas p on p.id = a.id
      where a.academia_id = e.academia_id and a.removido_em is null and a.situacao <> 'inativo' and not exists (select 1 from public.evento_inscricoes i where i.evento_id = e.id and i.aluno_id = a.id and i.situacao = 'inscrito')
        and (b = '' or a.matricula::text = b or position(b in lower(extensions.unaccent(coalesce(p.nome_social, '') || ' ' || p.nome))) > 0) order by 2 limit 8) x);
end $$;

create function public.ver_competicoes(p_aluno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null or not privado.acompanha(a.id) then a := privado.aluno_para(p_aluno, 'alunos.ver'); end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'titulo', e.titulo, 'data', (e.comeca at time zone ac.fuso)::date, 'resultados', privado.resultados_de(i.id)) order by e.comeca desc), '[]')
    from public.evento_inscricoes i join public.eventos e on e.id = i.evento_id join public.academias ac on ac.id = e.academia_id
    where i.aluno_id = a.id and exists (select 1 from public.competicao_resultados r where r.inscricao_id = i.id));
end $$;

-- ---------------------------------------------------------------- o que já existia e agora conhece os eventos

-- Dívida da loja ou de evento não impede ninguém de treinar.
create or replace function privado.bloqueado(p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cobranca_itens i join public.cobrancas c on c.id = i.cobranca_id and c.situacao = 'aberta' join public.regras_cobranca r on r.academia_id = c.academia_id
    where i.aluno_id = p_aluno and r.bloqueia and c.vencimento + r.bloqueio_dias < privado.hoje(c.academia_id) and not exists (select 1 from public.pedidos d where d.cobranca_id = c.id)
      and not exists (select 1 from public.evento_inscricoes e where e.cobranca_id = c.id));
$$;
create or replace function privado.grupo_de(p_tipo public.tipo_aviso) returns public.grupo_aviso
language sql immutable set search_path = '' as $$
  select (case p_tipo::text when 'comunicado' then 'comunicados' when 'evento' then 'comunicados' when 'graduacao' then 'graduacao' when 'pagamento' then 'pagamentos' when 'vencimento' then 'pagamentos' when 'pedido' then 'pagamentos' else 'aulas' end)::public.grupo_aviso;
$$;

create or replace function public.ver_cobranca(p_cobranca uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.cobrancas; equipe boolean; r public.regras_cobranca;
begin
  select * into c from public.cobrancas where id = p_cobranca;
  equipe := coalesce(privado.tem_permissao(c.academia_id, 'cobrancas.ver'), false);
  if not equipe and not coalesce(privado.paga(c.pagador_id), false) then perform privado.negar(); end if;
  select * into r from public.regras_cobranca where academia_id = c.academia_id;
  return privado.resumo_cobranca(c) || jsonb_build_object('minha', coalesce(privado.paga(c.pagador_id), false), 'equipe', equipe, 'motivo', c.motivo,
    'carencia_ate', case when r.multa_pct + r.juros_mes_pct > 0 then c.vencimento + r.carencia_dias end,
    'pix', case when c.situacao = 'aberta' and r.pix_chave is not null then jsonb_build_object('chave', r.pix_chave, 'nome', r.pix_nome) end,
    'online', privado.online_de(c),
    'pedido', (select jsonb_build_object('id', d.id, 'numero', d.numero) from public.pedidos d where d.cobranca_id = c.id),
    'evento', (select jsonb_build_object('id', e.id, 'titulo', e.titulo) from public.evento_inscricoes i join public.eventos e on e.id = i.evento_id where i.cobranca_id = c.id),
    'itens', (select jsonb_agg(jsonb_build_object('aluno', privado.nome_de(i.aluno_id), 'aluno_id', i.aluno_id, 'descricao', i.descricao, 'referencia', i.referencia, 'valor', i.valor, 'desconto', i.desconto) order by privado.nome_de(i.aluno_id)) from public.cobranca_itens i where i.cobranca_id = c.id),
    'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'valor', p.valor, 'multa', p.multa, 'juros', p.juros, 'dispensado', p.dispensado, 'forma', p.forma, 'em', p.em, 'asaas', p.provedor_id is not null, 'estorna_online', equipe and privado.estorna_online(p), 'tarifa', case when equipe then p.tarifa end, 'observacao', case when equipe then p.observacao end, 'por', case when equipe then (select nome from public.contas where id = p.por) end,
        'estornos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', e.tipo, 'valor', e.valor, 'em', e.em, 'motivo', case when equipe then e.motivo end) order by e.criado_em), '[]') from public.estornos e where e.pagamento_id = p.id)) order by p.criado_em desc), '[]')
      from public.pagamentos p where p.cobranca_id = c.id and (equipe or not exists (select 1 from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano'))),
    'comprovantes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'arquivo', x.arquivo, 'situacao', x.situacao, 'motivo', x.motivo, 'em', x.criado_em) order by x.criado_em desc), '[]') from public.comprovantes x where x.cobranca_id = c.id));
end $$;

create or replace function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_graduacoes() || jsonb_build_object('cobrancas', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'numero', c.numero, 'vencimento', c.vencimento, 'valor_centavos', c.valor, 'situacao', c.situacao, 'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('em', g.em, 'valor_centavos', g.valor, 'forma', g.forma)), '[]') from public.pagamentos g where g.cobranca_id = c.id)) order by c.vencimento), '[]')
    from public.cobrancas c join public.pessoas p on p.id = c.pagador_id join public.academias ac on ac.id = c.academia_id where p.conta_id = (select auth.uid())),
    'cartoes_autorizados', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'bandeira', r.bandeira, 'final', r.final, 'autorizado_em', r.autorizado_em, 'removido_em', r.removido_em) order by r.autorizado_em), '[]')
    from public.cartoes_salvos r join public.pessoas p on p.id = r.pessoa_id join public.academias ac on ac.id = r.academia_id where p.conta_id = (select auth.uid())),
    'avisos_recebidos', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'titulo', a.titulo, 'texto', a.texto, 'em', a.criado_em, 'lido_em', a.lido_em) order by a.id), '[]')
    from public.avisos a join public.academias ac on ac.id = a.academia_id where a.conta_id = (select auth.uid())),
    -- De cada um e das crianças de quem cuida: a conversa foi com o responsável.
    'contatos_da_academia', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'aluno', privado.nome_de(p.id), 'em', k.em, 'canal', k.canal, 'resultado', k.resultado, 'observacao', k.observacao) order by k.em), '[]')
    from public.contatos_retencao k join public.pessoas p on p.id = k.aluno_id join public.academias ac on ac.id = k.academia_id where (p.conta_id = (select auth.uid()) and not privado.menor(p.id)) or privado.cuida(p.id)),
    'escolhas_de_aviso', (select coalesce(jsonb_agg(jsonb_build_object('assunto', grupo, 'canal', canal, 'ligado', ligado)), '[]') from public.preferencias_contato where conta_id = (select auth.uid())),
    'celulares_com_notificacao', (select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'sistema', plataforma, 'visto_em', visto_em)), '[]') from public.aparelhos_push where conta_id = (select auth.uid())),
    'mensagens_enviadas', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'canal', m.canal, 'em', m.enviada_em) order by m.id), '[]') from public.mensagens m join public.academias ac on ac.id = m.academia_id where m.conta_id = (select auth.uid()) and m.situacao = 'enviada'),
    'pedidos_da_loja', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'numero', d.numero, 'para', privado.nome_de(d.aluno_id), 'em', d.criado_em, 'situacao', d.situacao, 'itens', (select jsonb_agg(jsonb_build_object('produto', i.nome, 'tamanho', i.tamanho, 'cor', i.cor, 'quantidade', i.quantidade, 'preco_centavos', i.preco)) from public.pedido_itens i where i.pedido_id = d.id)) order by d.criado_em), '[]')
    from public.pedidos d join public.pessoas p on p.id = d.pagador_id join public.academias ac on ac.id = d.academia_id where p.conta_id = (select auth.uid())),
    'eventos', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'aluno', privado.nome_de(p.id), 'evento', e.titulo, 'em', e.comeca, 'situacao', i.situacao, 'presente', i.presente, 'resultados', (select coalesce(jsonb_agg(jsonb_build_object('categoria', r.categoria, 'colocacao', r.colocacao)), '[]') from public.competicao_resultados r where r.inscricao_id = i.id)) order by e.comeca), '[]')
    from public.evento_inscricoes i join public.eventos e on e.id = i.evento_id join public.pessoas p on p.id = i.aluno_id join public.academias ac on ac.id = i.academia_id where (p.conta_id = (select auth.uid()) and not privado.menor(p.id)) or privado.cuida(p.id)));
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
      when a.tabela in ('pessoas', 'pessoa_privado', 'alunos', 'responsabilidades', 'turma_alunos', 'matriculas', 'aluno_saude', 'aluno_documentos', 'acessos_pessoa', 'exclusoes', 'graduacoes', 'contratos', 'cobrancas', 'pagamentos', 'estornos', 'comprovantes', 'cartoes_salvos', 'evento_inscricoes', 'competicao_resultados')
        then case when ve_alunos then coalesce((select coalesce(p.nome_social, p.nome) from public.pessoas p where p.id::text = a.alvo and p.academia_id = p_academia), 'pessoa removida') else 'uma pessoa' end
      else a.alvo end,
    a.antes, a.depois, a.criado_em
  from public.auditoria a left join public.contas c on c.id = a.conta_id
  where a.academia_id = p_academia and (p_antes_de is null or a.id < p_antes_de)
  order by a.id desc limit 50;
end $$;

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
