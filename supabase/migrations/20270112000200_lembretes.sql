-- Fase 5.3: lembretes automáticos e envio dos avisos por e-mail e por notificação no celular.
-- Tudo nasce como aviso dentro do app. Cada aviso vira no máximo um e-mail e uma notificação por aparelho.

create type public.canal_envio as enum ('email', 'push');
create type public.grupo_aviso as enum ('comunicados', 'aulas', 'graduacao', 'pagamentos');
create type public.situacao_mensagem as enum ('fila', 'enviando', 'enviada', 'falhou', 'descartada');

create table public.regras_lembrete (
  academia_id uuid not null references public.academias (id),
  tipo text not null check (tipo in ('vence', 'venceu', 'atrasada', 'aula')),
  ligado boolean not null default false, -- nada sai sem a academia decidir
  quando smallint not null, -- dias; na aula, horas
  texto text check (char_length(btrim(texto)) between 10 and 300), -- nulo: texto padrão
  primary key (academia_id, tipo),
  check (case tipo when 'vence' then quando between 1 and 10 when 'venceu' then quando between 1 and 10 when 'atrasada' then quando between 3 and 60 else quando between 1 and 12 end)
);
create table public.horarios_envio (
  academia_id uuid primary key references public.academias (id),
  das smallint not null default 8 check (das between 6 and 12),
  ate smallint not null default 20 check (ate between 13 and 22)
);
-- Sem linha, vale o padrão de privado.quer.
create table public.preferencias_contato (
  conta_id uuid not null references public.contas (id) on delete cascade,
  grupo public.grupo_aviso not null,
  canal public.canal_envio not null,
  ligado boolean not null,
  primary key (conta_id, grupo, canal)
);
create table public.aparelhos_push (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references public.contas (id) on delete cascade,
  codigo text not null unique check (codigo ~ '^Expo(nent)?PushToken\[[^\]]{5,200}\]$'),
  plataforma text not null check (plataforma in ('ios', 'android')),
  nome text not null check (char_length(nome) between 1 and 60),
  visto_em timestamptz not null default now()
);
create index on public.aparelhos_push (conta_id);

-- Sem título, texto nem endereço: isso fica no aviso e na conta, e some com eles.
create table public.mensagens (
  id bigint generated always as identity primary key,
  academia_id uuid not null references public.academias (id),
  conta_id uuid not null references public.contas (id) on delete cascade,
  aviso_id bigint references public.avisos (id) on delete set null,
  aparelho_id uuid references public.aparelhos_push (id) on delete set null,
  canal public.canal_envio not null,
  situacao public.situacao_mensagem not null default 'fila',
  tentativas smallint not null default 0,
  proxima_em timestamptz not null default now(),
  externo text,
  erro text check (char_length(erro) <= 200),
  enviada_em timestamptz,
  conferida_em timestamptz,
  criado_em timestamptz not null default now()
);
create unique index um_email_por_aviso on public.mensagens (aviso_id) where canal = 'email';
create unique index um_push_por_aparelho on public.mensagens (aviso_id, aparelho_id) where canal = 'push';
create index on public.mensagens (proxima_em) where situacao in ('fila', 'enviando');
create index on public.mensagens (academia_id, criado_em);
create index on public.mensagens (conta_id);
create index on public.mensagens (aparelho_id);
create index on public.mensagens (enviada_em) where canal = 'push' and situacao = 'enviada' and conferida_em is null;

-- A função de envio diz o que está configurado. Sem canal ligado, nada entra na fila.
create table public.canais_envio (canal public.canal_envio primary key, visto_em timestamptz not null);

do $$
declare t text;
begin
  foreach t in array array['regras_lembrete', 'horarios_envio', 'preferencias_contato', 'aparelhos_push', 'mensagens', 'canais_envio'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create function privado.criar_lembretes(p_academia uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.regras_lembrete (academia_id, tipo, quando) values (p_academia, 'vence', 3), (p_academia, 'venceu', 1), (p_academia, 'atrasada', 7), (p_academia, 'aula', 3);
  insert into public.horarios_envio (academia_id) values (p_academia);
$$;
select privado.criar_lembretes(id) from public.academias;
create function privado.nova_academia_lembretes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.criar_lembretes(new.id);
  return null;
end $$;
create trigger criar_lembretes after insert on public.academias for each row execute function privado.nova_academia_lembretes();

-- ---------------------------------------------------------------- quem quer receber o quê

create function privado.grupo_de(p_tipo public.tipo_aviso) returns public.grupo_aviso
language sql immutable set search_path = '' as $$
  select (case p_tipo::text when 'comunicado' then 'comunicados' when 'graduacao' then 'graduacao' when 'pagamento' then 'pagamentos' when 'vencimento' then 'pagamentos' else 'aulas' end)::public.grupo_aviso;
$$;
create function privado.quer(p_conta uuid, p_grupo public.grupo_aviso, p_canal public.canal_envio) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select ligado from public.preferencias_contato where conta_id = p_conta and grupo = p_grupo and canal = p_canal), p_canal = 'push' or p_grupo in ('comunicados', 'pagamentos'));
$$;
create function privado.canal_ligado(p_canal public.canal_envio) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.canais_envio where canal = p_canal and visto_em > now() - interval '3 hours') $$;
create function privado.no_horario(p_academia uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select extract(hour from now() at time zone a.fuso) >= h.das and extract(hour from now() at time zone a.fuso) < h.ate from public.academias a join public.horarios_envio h on h.academia_id = a.id where a.id = p_academia;
$$;

create function privado.enfileirar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g public.grupo_aviso := privado.grupo_de(new.tipo);
begin
  if exists (select 1 from public.academias where id = new.academia_id and demonstracao) then return null; end if;
  if privado.canal_ligado('email') and privado.quer(new.conta_id, g, 'email') and exists (select 1 from auth.users where id = new.conta_id and email is not null and email_confirmed_at is not null) then
    insert into public.mensagens (academia_id, conta_id, aviso_id, canal) values (new.academia_id, new.conta_id, new.id, 'email') on conflict do nothing;
  end if;
  if privado.canal_ligado('push') and privado.quer(new.conta_id, g, 'push') then
    insert into public.mensagens (academia_id, conta_id, aviso_id, aparelho_id, canal) select new.academia_id, new.conta_id, new.id, id, 'push' from public.aparelhos_push where conta_id = new.conta_id on conflict do nothing;
  end if;
  return null;
end $$;
create trigger enfileirar after insert on public.avisos for each row execute function privado.enfileirar();

-- ---------------------------------------------------------------- lembretes

create function privado.texto_lembrete(p_tipo text) returns text
language sql immutable set search_path = '' as $$
  select case p_tipo
    when 'vence' then 'Olá, {nome}! A cobrança de {valor} vence em {vencimento}.'
    when 'venceu' then 'Olá, {nome}! A cobrança de {valor} venceu em {vencimento}. Se já pagou, pode desconsiderar.'
    when 'atrasada' then 'Olá, {nome}! A cobrança de {valor}, de {vencimento}, continua em aberto. Se precisar, fale com a gente.'
    when 'aula' then '{nome} tem aula de {turma} {quando}. Se não puder ir, libere a vaga.' end;
$$;

-- A hora de lembrar. Se cair fora do horário permitido, vai para a última hora permitida antes dela.
create function privado.hora_do_lembrete(p_aula timestamptz, p_fuso text, p_horas integer, p_das integer, p_ate integer) returns timestamptz
language sql immutable set search_path = '' as $$
  select (case when extract(hour from l) < p_das then l::date - 1 + make_time(p_ate - 1, 0, 0) when extract(hour from l) >= p_ate then l::date + make_time(p_ate - 1, 0, 0) else l end) at time zone p_fuso
  from (select (p_aula - make_interval(hours => p_horas)) at time zone p_fuso as l) x;
$$;

create function privado.lembrar(p_academia uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare hj date := privado.hoje(p_academia); r public.regras_lembrete; h public.horarios_envio; fz text; x record; modelo text;
begin
  select fuso into fz from public.academias where id = p_academia;
  select * into h from public.horarios_envio where academia_id = p_academia;
  for r in select * from public.regras_lembrete where academia_id = p_academia and ligado loop
    modelo := coalesce(r.texto, privado.texto_lembrete(r.tipo));
    if r.tipo = 'aula' then
      for x in select rs.id, rs.aluno_id, a.data, a.hora, t.nome as turma from public.reservas rs join public.aulas a on a.id = rs.aula_id and a.situacao <> 'cancelada' join public.turmas t on t.id = a.turma_id
          cross join lateral (select (a.data + a.hora) at time zone fz as ini) i cross join lateral (select privado.hora_do_lembrete(i.ini, fz, r.quando, h.das, h.ate) as em) l
        where rs.academia_id = p_academia and rs.situacao = 'confirmada' and a.data between hj and hj + 2 and l.em <= now() and i.ini > now()
          and rs.pedido_em < l.em loop -- quem acabou de reservar já sabe
        perform privado.avisar(p_academia, array(select conta_id from privado.contas_de(array[x.aluno_id])), 'lembrete_aula', 'lembrete:' || x.id, 'Lembrete de aula',
          replace(replace(replace(modelo, '{nome}', split_part(privado.nome_de(x.aluno_id), ' ', 1)), '{turma}', x.turma), '{quando}', case when x.data = hj then 'hoje' when x.data = hj + 1 then 'amanhã' else 'em ' || to_char(x.data, 'DD/MM') end || ' às ' || to_char(x.hora, 'HH24:MI')),
          'agenda', x.aluno_id);
      end loop;
    else
      -- Três dias de folga cobrem uma parada do sistema, sem despejar dívida antiga em quem acabou de ligar o lembrete.
      for x in select c.id, c.valor, c.vencimento, p.conta_id, p.id as pessoa from public.cobrancas c join public.pessoas p on p.id = c.pagador_id join public.vinculos v on v.academia_id = p_academia and v.conta_id = p.conta_id and v.ativo
        where c.academia_id = p_academia and c.situacao = 'aberta' and c.criado_em < now() - interval '12 hours'
          and case when r.tipo = 'vence' then c.vencimento between hj and hj + r.quando else c.vencimento between hj - r.quando - 3 and hj - r.quando end
          and not exists (select 1 from public.comprovantes z where z.cobranca_id = c.id and z.situacao = 'enviado')
          and not (r.tipo = 'vence' and c.automatica and exists (select 1 from public.cartoes_salvos k where k.pessoa_id = c.pagador_id and k.codigo is not null and k.removido_em is null)) loop
        perform privado.avisar(p_academia, array[x.conta_id], 'vencimento', r.tipo || ':' || x.id || ':' || x.vencimento, case r.tipo when 'vence' then 'Cobrança perto de vencer' when 'venceu' then 'Cobrança vencida' else 'Cobrança em aberto' end,
          replace(replace(replace(modelo, '{nome}', split_part(privado.nome_de(x.pessoa), ' ', 1)), '{valor}', privado.em_reais(x.valor)), '{vencimento}', to_char(x.vencimento, 'DD/MM')), 'pagamentos/' || x.id);
      end loop;
    end if;
  end loop;
end $$;

create function privado.lembrar_todas() returns void
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  for x in select id from public.academias where situacao = 'ativa' and privado.no_horario(id) loop
    begin
      perform privado.lembrar(x);
    exception when others then raise warning 'lembretes da academia %: %', x, sqlerrm;
    end;
  end loop;
  delete from public.mensagens where criado_em < now() - interval '90 days';
end $$;
select cron.schedule('lembretes', '*/10 * * * *', 'select privado.lembrar_todas()');

-- Pagou, cancelou ou desistiu: o lembrete que ninguém leu perde o sentido, e o que está na fila não sai.
create function privado.desfazer_lembrete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'cobrancas' then
    delete from public.avisos where academia_id = new.academia_id and lido_em is null and chave = any (array(select x || ':' || new.id || ':' || old.vencimento from unnest(array['vence', 'venceu', 'atrasada']) x));
  elsif tg_table_name = 'reservas' then
    delete from public.avisos where academia_id = new.academia_id and lido_em is null and chave = 'lembrete:' || new.id;
  else
    delete from public.avisos where academia_id = new.academia_id and lido_em is null and chave in (select 'lembrete:' || id from public.reservas where aula_id = new.id);
  end if;
  return null;
end $$;
create trigger desfazer_lembrete after update of situacao, vencimento on public.cobrancas for each row when (old.situacao = 'aberta' and (new.situacao <> 'aberta' or new.vencimento <> old.vencimento)) execute function privado.desfazer_lembrete();
create trigger desfazer_lembrete after update of situacao on public.reservas for each row when (old.situacao = 'confirmada' and new.situacao <> 'confirmada') execute function privado.desfazer_lembrete();
create trigger desfazer_lembrete after update of situacao on public.aulas for each row when (new.situacao = 'cancelada' and old.situacao <> 'cancelada') execute function privado.desfazer_lembrete();

-- ---------------------------------------------------------------- fila

-- Aula cancelada sai na hora, porque a pessoa pode estar a caminho. O resto espera o horário permitido.
create function privado.prontas(p_canais public.canal_envio[]) returns setof bigint
language sql stable security definer set search_path = '' as $$
  select m.id from public.mensagens m join public.avisos a on a.id = m.aviso_id join public.academias ac on ac.id = m.academia_id and ac.situacao = 'ativa'
  where m.situacao in ('fila', 'enviando') and m.proxima_em <= now() and m.canal = any (p_canais) and (a.tipo = 'aula' or privado.no_horario(ac.id));
$$;

-- Entrega um lote e já marca como "enviando": duas chamadas ao mesmo tempo nunca pegam a mesma mensagem.
create function public.servidor_mensagens(p_canais public.canal_envio[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform privado.so_servidor();
  delete from public.canais_envio where canal <> all (p_canais);
  insert into public.canais_envio (canal, visto_em) select distinct c, now() from unnest(p_canais) c on conflict (canal) do update set visto_em = now();

  -- A notificação não tem como ser repetida com segurança: sem resposta, não tentamos de novo. O e-mail leva um código que o provedor reconhece.
  update public.mensagens set situacao = 'falhou', erro = 'O envio não foi confirmado' where situacao = 'enviando' and proxima_em <= now() and (canal = 'push' or tentativas >= 4);
  update public.mensagens m set situacao = 'descartada', erro = x.porque from (
    select q.id, case
        when a.id is null or c.retirado_em is not null then 'O aviso foi desfeito'
        when a.lido_em is not null then 'Já tinha lido no app'
        when q.canal = 'push' and q.aparelho_id is null then 'O aparelho foi removido'
        when not exists (select 1 from public.vinculos v where v.academia_id = q.academia_id and v.conta_id = q.conta_id and v.ativo) then 'Não faz mais parte da academia'
        when not privado.quer(q.conta_id, privado.grupo_de(a.tipo), q.canal) then 'A pessoa desligou este tipo de aviso'
        when q.criado_em < now() - case a.tipo when 'lembrete_aula' then interval '1 hour' when 'aula' then interval '12 hours' else interval '2 days' end then 'Passou da hora' end as porque
      from public.mensagens q left join public.avisos a on a.id = q.aviso_id left join public.comunicados c on c.id = a.comunicado_id where q.situacao = 'fila') x
    where x.id = m.id and x.porque is not null and m.situacao = 'fila';

  with lote as (select id from public.mensagens where situacao in ('fila', 'enviando') and proxima_em <= now() and id in (select privado.prontas(p_canais)) order by id limit 50 for update skip locked),
  peguei as (update public.mensagens m set situacao = 'enviando', tentativas = tentativas + 1, proxima_em = now() + interval '10 minutes' from lote where m.id = lote.id returning m.*)
  select jsonb_agg(jsonb_build_object('id', m.id, 'canal', m.canal, 'para', case m.canal when 'email' then u.email else d.codigo end, 'academia', ac.nome, 'cor', ac.cor, 'caminho', '/a/' || ac.id || '/' || coalesce(a.destino, 'avisos'), 'titulo', a.titulo,
      -- A notificação aparece com a tela bloqueada: dinheiro não vai nela.
      'texto', case when m.canal = 'push' and privado.grupo_de(a.tipo) = 'pagamentos' then 'Toque para ver os detalhes.' else a.texto end) order by m.id) into r
    from peguei m join public.avisos a on a.id = m.aviso_id join public.academias ac on ac.id = m.academia_id join auth.users u on u.id = m.conta_id left join public.aparelhos_push d on d.id = m.aparelho_id;
  return coalesce(r, '[]');
end $$;

-- p: lista com id, ok, externo, erro, definitivo, esperar (o provedor pediu calma) e sumiu (o aparelho não existe mais).
create function public.servidor_resultados(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  update public.mensagens m set
      situacao = (case when x.ok then 'enviada' when x.definitivo or x.sumiu or (m.tentativas >= 4 and not coalesce(x.esperar, false)) then 'falhou' else 'fila' end)::public.situacao_mensagem,
      enviada_em = case when x.ok then now() end, externo = x.externo, erro = case when not x.ok then left(x.erro, 200) end,
      tentativas = case when x.esperar then m.tentativas - 1 else m.tentativas end,
      proxima_em = now() + case when x.esperar or m.tentativas <= 1 then interval '5 minutes' when m.tentativas = 2 then interval '30 minutes' else interval '2 hours' end
    from jsonb_to_recordset(p) as x(id bigint, ok boolean, externo text, erro text, definitivo boolean, esperar boolean, sumiu boolean) where m.id = x.id and m.situacao = 'enviando';
  delete from public.aparelhos_push d using jsonb_to_recordset(p) as x(id bigint, sumiu boolean), public.mensagens m where x.sumiu and m.id = x.id and d.id = m.aparelho_id;
end $$;

-- O serviço de notificações só conta depois se o aparelho recebeu.
create function public.servidor_recibos() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  return (select coalesce(jsonb_agg(externo), '[]') from (select externo from public.mensagens where canal = 'push' and situacao = 'enviada' and conferida_em is null and externo is not null and enviada_em between now() - interval '23 hours' and now() - interval '15 minutes' order by enviada_em limit 300) x);
end $$;
create function public.servidor_conferidas(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  update public.mensagens m set conferida_em = now(), situacao = (case when x.ok then 'enviada' else 'falhou' end)::public.situacao_mensagem, erro = case when not x.ok then left(x.erro, 200) end
    from jsonb_to_recordset(p) as x(externo text, ok boolean, erro text) where m.externo = x.externo and m.canal = 'push' and m.situacao = 'enviada';
  delete from public.aparelhos_push d using jsonb_to_recordset(p) as x(externo text, sumiu boolean), public.mensagens m where x.sumiu and m.externo = x.externo and m.canal = 'push' and d.id = m.aparelho_id;
end $$;

-- De minuto em minuto, mas só acorda a função quando há o que fazer. De hora em hora, confere quais canais estão ligados.
create function privado.chamar_mensagens() returns void
language plpgsql security definer set search_path = '' as $$
declare u text := (select decrypted_secret from vault.decrypted_secrets where name = 'funcoes_url'); m int := extract(minute from now());
begin
  if u is null then return; end if;
  if m = 0 or exists (select 1 from privado.prontas('{email,push}'))
    or (m % 15 = 0 and exists (select 1 from public.mensagens where canal = 'push' and situacao = 'enviada' and conferida_em is null and enviada_em between now() - interval '23 hours' and now() - interval '15 minutes')) then
    perform net.http_post(url := u || '/mensagens', body := '{}'::jsonb, headers := jsonb_build_object('content-type', 'application/json', 'x-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'agendado_segredo')), timeout_milliseconds := 55000);
  end if;
end $$;
select cron.schedule('mensagens', '* * * * *', 'select privado.chamar_mensagens()');

-- ---------------------------------------------------------------- a pessoa escolhe

create function public.ver_preferencias() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare eu uuid := auth.uid();
begin
  if eu is null then perform privado.negar(); end if;
  return jsonb_build_object('email', privado.canal_ligado('email'), 'push', privado.canal_ligado('push'), 'endereco', (select email from public.contas where id = eu),
    'grupos', (select jsonb_agg(jsonb_build_object('grupo', g, 'email', privado.quer(eu, g, 'email'), 'push', privado.quer(eu, g, 'push')) order by g) from unnest(enum_range(null::public.grupo_aviso)) g),
    'aparelhos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'plataforma', plataforma, 'visto_em', visto_em) order by visto_em desc), '[]') from public.aparelhos_push where conta_id = eu));
end $$;
create function public.salvar_preferencia(p_grupo public.grupo_aviso, p_canal public.canal_envio, p_ligado boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_ligado is null then perform privado.negar(); end if;
  insert into public.preferencias_contato (conta_id, grupo, canal, ligado) values (auth.uid(), p_grupo, p_canal, p_ligado) on conflict (conta_id, grupo, canal) do update set ligado = excluded.ligado;
end $$;
-- O mesmo celular com outra conta passa a ser dela: a anterior para de receber ali.
create function public.registrar_aparelho(p_codigo text, p_plataforma text, p_nome text) returns void
language plpgsql security definer set search_path = '' as $$
declare eu uuid := auth.uid();
begin
  if eu is null then perform privado.negar(); end if;
  delete from public.aparelhos_push where codigo = p_codigo and conta_id <> eu;
  insert into public.aparelhos_push (conta_id, codigo, plataforma, nome) values (eu, p_codigo, p_plataforma, coalesce(nullif(left(btrim(p_nome), 60), ''), 'Celular'))
    on conflict (codigo) do update set visto_em = now(), nome = excluded.nome;
  delete from public.aparelhos_push where id in (select id from public.aparelhos_push where conta_id = eu order by visto_em desc offset 10);
end $$;
create function public.esquecer_aparelho(p_codigo text default null, p_id uuid default null) returns void
language sql security definer set search_path = '' as $$ delete from public.aparelhos_push where conta_id = (select auth.uid()) and (codigo = p_codigo or id = p_id) $$;

-- Ao trocar a senha: quem perdeu o acesso também para de receber.
create function public.manter_so_este_aparelho(p_codigo text default null) returns void
language sql security definer set search_path = '' as $$ delete from public.aparelhos_push where conta_id = (select auth.uid()) and codigo is distinct from p_codigo $$;

-- ---------------------------------------------------------------- a academia ajusta

create function public.ver_lembretes(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'academia.editar');
  return jsonb_build_object('email', privado.canal_ligado('email'), 'push', privado.canal_ligado('push'), 'demonstracao', (select demonstracao from public.academias where id = p_academia),
    'regras', (select jsonb_object_agg(tipo, jsonb_build_object('ligado', ligado, 'quando', quando, 'texto', coalesce(texto, privado.texto_lembrete(tipo)))) from public.regras_lembrete where academia_id = p_academia),
    'das', (select das from public.horarios_envio where academia_id = p_academia), 'ate', (select ate from public.horarios_envio where academia_id = p_academia),
    'envios', (select jsonb_build_object('email', count(*) filter (where canal = 'email' and situacao = 'enviada'), 'push', count(*) filter (where canal = 'push' and situacao = 'enviada'), 'fila', count(*) filter (where situacao in ('fila', 'enviando')), 'falhas', count(*) filter (where situacao = 'falhou'))
      from public.mensagens where academia_id = p_academia and criado_em > now() - interval '30 days'),
    'falhas', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') from (select m.id, k.nome, m.canal, m.erro, m.criado_em as em from public.mensagens m join public.contas k on k.id = m.conta_id where m.academia_id = p_academia and m.situacao = 'falhou' and m.criado_em > now() - interval '30 days' order by m.id desc limit 10) x));
end $$;

-- Texto vazio volta ao padrão.
create function public.salvar_lembretes(p_academia uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; q int; tx text; lig boolean; d int := (p ->> 'das')::int; a int := (p ->> 'ate')::int; mudou boolean;
begin
  perform privado.exigir_permissao(p_academia, 'academia.editar');
  if d is null or a is null or d not between 6 and 12 or a not between 13 and 22 then raise exception 'O horário começa entre 6h e 12h e termina entre 13h e 22h.' using errcode = 'P0001'; end if;
  update public.horarios_envio set das = d, ate = a where academia_id = p_academia and (das, ate) is distinct from (d::smallint, a::smallint);
  mudou := found;
  for r in select * from public.regras_lembrete where academia_id = p_academia for update loop
    q := (p -> 'regras' -> r.tipo ->> 'quando')::int; lig := (p -> 'regras' -> r.tipo ->> 'ligado')::boolean; tx := btrim(coalesce(p -> 'regras' -> r.tipo ->> 'texto', ''));
    if q is null or lig is null or q < (case r.tipo when 'atrasada' then 3 else 1 end) or q > (case r.tipo when 'atrasada' then 60 when 'aula' then 12 else 10 end) then raise exception 'Confira quando cada lembrete sai.' using errcode = 'P0001'; end if;
    if tx in ('', privado.texto_lembrete(r.tipo)) then tx := null; elsif char_length(tx) not between 10 and 300 then raise exception 'Cada texto precisa ter de 10 a 300 letras.' using errcode = 'P0001'; end if;
    update public.regras_lembrete set quando = q, ligado = lig, texto = tx where academia_id = p_academia and tipo = r.tipo and (quando, ligado, texto) is distinct from (q::smallint, lig, tx);
    mudou := mudou or found;
  end loop;
  if mudou then perform privado.registrar(p_academia, 'regras_lembrete', 'update', null, jsonb_build_object('ligados', (select coalesce(jsonb_agg(tipo order by tipo), '[]') from public.regras_lembrete where academia_id = p_academia and ligado), 'das', d, 'ate', a)); end if;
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
    'mensagens_enviadas', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'canal', m.canal, 'em', m.enviada_em) order by m.id), '[]') from public.mensagens m join public.academias ac on ac.id = m.academia_id where m.conta_id = (select auth.uid()) and m.situacao = 'enviada'));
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
