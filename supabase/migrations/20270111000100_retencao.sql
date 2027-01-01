-- Fase 5.2: alunos em risco de sair, mensagens prontas e registro dos contatos.
-- O risco nasce e se encerra sozinho, pelas presenças. Quem decide o que fazer é a pessoa.

create type public.motivo_risco as enum ('sem_treino', 'queda');
create type public.fim_risco as enum ('voltou', 'trancou', 'saiu');
create type public.canal_contato as enum ('whatsapp', 'ligacao', 'pessoalmente', 'email');
create type public.resultado_contato as enum ('sem_resposta', 'vai_voltar', 'volta_depois', 'vai_sair', 'outro');

create table public.regras_retencao (
  academia_id uuid primary key references public.academias (id),
  dias_sem_treino smallint not null default 10 check (dias_sem_treino between 5 and 60),
  avisa_queda boolean not null default true
);
-- Só o texto que a academia mudou. Sem linha, vale o texto padrão.
create table public.modelos_mensagem (
  academia_id uuid not null references public.academias (id),
  codigo text not null check (codigo in ('sem_treino_aluno', 'sem_treino_responsavel', 'queda_aluno', 'queda_responsavel')),
  texto text not null check (char_length(btrim(texto)) between 10 and 600),
  primary key (academia_id, codigo)
);
create table public.riscos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  aluno_id uuid not null,
  motivo public.motivo_risco not null,
  inicio date not null,
  fim public.fim_risco,
  encerrado_em timestamptz,
  check ((fim is null) = (encerrado_em is null)),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  unique (academia_id, id)
);
create unique index um_risco_aberto on public.riscos (aluno_id) where fim is null;
create index on public.riscos (academia_id, encerrado_em);

create table public.contatos_retencao (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  aluno_id uuid not null,
  risco_id uuid,
  canal public.canal_contato not null,
  resultado public.resultado_contato not null,
  observacao text check (char_length(observacao) <= 300),
  retorno_em date,
  por uuid references public.contas (id) on delete set null,
  em timestamptz not null default clock_timestamp(),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  foreign key (academia_id, risco_id) references public.riscos (academia_id, id)
);
create index on public.contatos_retencao (academia_id, aluno_id, em desc);

do $$
declare t text;
begin
  foreach t in array array['regras_retencao', 'modelos_mensagem', 'riscos', 'contatos_retencao'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.regras_retencao (academia_id) select id from public.academias;
create function privado.nova_academia_retencao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.regras_retencao (academia_id) values (new.id);
  return null;
end $$;
create trigger criar_regras_retencao after insert on public.academias for each row execute function privado.nova_academia_retencao();

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values ('retencao.ver', 'Relacionamento', 'Ver alunos em risco e contatos', 'Quem parou de treinar e o que foi conversado. Professor: só os alunos dele', 61);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'retencao.ver', 'sempre'), ('gestor', 'retencao.ver', 'ligada'), ('recepcao', 'retencao.ver', 'ligada'), ('professor', 'retencao.ver', 'desligada');

-- ---------------------------------------------------------------- a regra

-- A contagem começa no mais recente entre: último treino, matrícula, cadastro ou reativação, e a primeira chamada da academia.
-- "abertos" são os dias em que a academia teve treino desde então: recesso e academia que não usa a chamada não geram risco.
create function privado.frequencia(p_academia uuid, p_aluno uuid default null)
returns table (aluno_id uuid, ultimo date, desde date, dias integer, abertos integer, recentes integer, antes integer)
language sql stable security definer set search_path = '' as $$
  with h as (select privado.hoje(p_academia) as hj),
  treinos as (select p.aluno_id, a.data from public.presencas p join public.aulas a on a.id = p.aula_id, h where p.academia_id = p_academia and p.situacao = 'confirmada' and a.data <= h.hj),
  da_casa as (select distinct data from treinos),
  base as (
    select al.id, max(t.data) as ultimo,
      greatest(max(t.data), al.inicio, (al.criado_em at time zone ac.fuso)::date, (select min(data) from da_casa),
        (select max(s.criado_em at time zone ac.fuso)::date from public.aluno_situacoes s where s.aluno_id = al.id and s.situacao = 'ativo')) as desde,
      count(t.data) filter (where t.data > h.hj - 28) as recentes, count(t.data) filter (where t.data <= h.hj - 28 and t.data > h.hj - 56) as antes
    from public.alunos al join public.academias ac on ac.id = al.academia_id cross join h left join treinos t on t.aluno_id = al.id
    where al.academia_id = p_academia and al.situacao = 'ativo' and al.removido_em is null and (p_aluno is null or al.id = p_aluno) group by al.id, ac.fuso, h.hj)
  select b.id, b.ultimo, b.desde, h.hj - b.desde, (select count(*) from da_casa d where d.data > b.desde)::int, b.recentes::int, b.antes::int from base b, h;
$$;

create function privado.avaliar_riscos(p_academia uuid, p_aluno uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare rg public.regras_retencao; hj date := privado.hoje(p_academia); casa_r int; casa_a int;
begin
  -- Duas avaliações ao mesmo tempo: a segunda espera e não encontra nada novo.
  select * into rg from public.regras_retencao where academia_id = p_academia for update;
  -- A casa também treinou menos? Então a queda não é do aluno.
  select count(distinct a.data) filter (where a.data > hj - 28), count(distinct a.data) filter (where a.data <= hj - 28) into casa_r, casa_a
    from public.presencas p join public.aulas a on a.id = p.aula_id where p.academia_id = p_academia and p.situacao = 'confirmada' and a.data > hj - 56 and a.data <= hj;

  with x as (
    select f.aluno_id, case
      when f.dias >= rg.dias_sem_treino and f.abertos >= 3 then 'sem_treino'::public.motivo_risco
      when rg.avisa_queda and f.antes >= 6 and f.recentes * 2 <= f.antes and casa_r * 2 > casa_a then 'queda' end as motivo
    from privado.frequencia(p_academia, p_aluno) f),
  voltou as (update public.riscos r set fim = 'voltou', encerrado_em = now() from x
    where r.aluno_id = x.aluno_id and r.fim is null and (x.motivo is null or (r.motivo = 'sem_treino' and x.motivo = 'queda'))),
  mudou as (update public.riscos r set motivo = x.motivo from x where r.aluno_id = x.aluno_id and r.fim is null and r.motivo = 'queda' and x.motivo = 'sem_treino')
  insert into public.riscos (academia_id, aluno_id, motivo, inicio) select p_academia, x.aluno_id, x.motivo, hj from x
    -- Quem acabou de voltar ainda tem poucas aulas no mês: isso não é uma queda nova.
    where x.motivo is not null and not exists (select 1 from public.riscos r where r.aluno_id = x.aluno_id and (r.fim is null or (x.motivo = 'queda' and r.encerrado_em > now() - interval '28 days')))
    on conflict do nothing;
end $$;

create function privado.avaliar_todas() returns void
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  for x in select id from public.academias where situacao = 'ativa' loop
    begin
      perform privado.avaliar_riscos(x);
    exception when others then raise warning 'retenção da academia %: %', x, sqlerrm;
    end;
  end loop;
end $$;
select cron.schedule('retencao', '23 * * * *', 'select privado.avaliar_todas()');

create function privado.treinou() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.riscos where aluno_id = new.aluno_id and fim is null) then perform privado.avaliar_riscos(new.academia_id, new.aluno_id); end if;
  return null;
end $$;
create trigger sair_do_risco_novo after insert on public.presencas for each row when (new.situacao = 'confirmada') execute function privado.treinou();
create trigger sair_do_risco after update of situacao on public.presencas for each row when (new.situacao = 'confirmada' and old.situacao <> 'confirmada') execute function privado.treinou();

create function privado.encerrar_risco() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.removido_em is not null and old.removido_em is null then
    delete from public.contatos_retencao where aluno_id = new.id;
  end if;
  if new.situacao <> 'ativo' then
    update public.riscos set fim = (case new.situacao when 'trancado' then 'trancou' else 'saiu' end)::public.fim_risco, encerrado_em = now() where aluno_id = new.id and fim is null;
  end if;
  return null;
end $$;
create trigger encerrar_risco after update of situacao, removido_em on public.alunos for each row execute function privado.encerrar_risco();

-- ---------------------------------------------------------------- ver e registrar

create function privado.exigir_retencao(p_aluno uuid) returns public.alunos
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(a.academia_id, 'retencao.ver');
  if not privado.alcance_total(a.academia_id, 'retencao.ver') and not privado.meu_aluno(a.id) then perform privado.negar(); end if;
  return a;
end $$;

create function privado.resumo_contato(c public.contatos_retencao) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'canal', c.canal, 'resultado', c.resultado, 'observacao', c.observacao, 'retorno_em', c.retorno_em, 'em', c.em,
    'por', coalesce((select nome from public.contas where id = c.por), 'Conta excluída'), 'meu', c.por is not distinct from (select auth.uid()));
$$;

create function public.ver_retencao(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare todos boolean := privado.alcance_total(p_academia, 'retencao.ver'); hj date := privado.hoje(p_academia);
begin
  perform privado.exigir_permissao(p_academia, 'retencao.ver');
  return jsonb_build_object(
    'dias_sem_treino', (select dias_sem_treino from public.regras_retencao where academia_id = p_academia),
    'usa_presenca', exists (select 1 from public.presencas where academia_id = p_academia and situacao = 'confirmada'),
    'abertos', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'aluno', r.aluno_id, 'nome', privado.nome_de(r.aluno_id), 'foto', p.foto, 'motivo', r.motivo, 'inicio', r.inicio, 'ultimo', f.ultimo, 'dias', f.dias,
        'recentes', f.recentes, 'antes', f.antes, 'contato', case when c.id is not null then privado.resumo_contato(c) end, 'falar', c.id is null or c.retorno_em <= hj is true)
        order by f.dias, privado.nome_de(r.aluno_id)), '[]')
      from public.riscos r join public.pessoas p on p.id = r.aluno_id join privado.frequencia(p_academia) f on f.aluno_id = r.aluno_id
      left join lateral (select * from public.contatos_retencao k where k.risco_id = r.id order by k.em desc limit 1) c on true
      where r.academia_id = p_academia and r.fim is null and (todos or privado.meu_aluno(r.aluno_id))),
    'encerrados', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'aluno', r.aluno_id, 'nome', privado.nome_de(r.aluno_id), 'foto', p.foto, 'fim', r.fim, 'em', r.encerrado_em, 'contatos', (select count(*) from public.contatos_retencao k where k.risco_id = r.id))
        order by r.encerrado_em desc), '[]')
      from public.riscos r join public.pessoas p on p.id = r.aluno_id join public.alunos a on a.id = r.aluno_id and a.removido_em is null
      where r.academia_id = p_academia and r.encerrado_em > now() - interval '30 days' and (todos or privado.meu_aluno(r.aluno_id))));
end $$;

create function privado.modelo(p_academia uuid, p_codigo text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select texto from public.modelos_mensagem where academia_id = p_academia and codigo = p_codigo), case p_codigo
    when 'sem_treino_aluno' then 'Oi, {nome}! Aqui é da {academia}. Sentimos sua falta no tatame. Está tudo bem? Se precisar ajustar horário ou turma, me conta que a gente ajuda.'
    when 'sem_treino_responsavel' then 'Oi, {nome}! Aqui é da {academia}. Sentimos falta de {aluno} nos treinos. Está tudo bem? Se precisar ajustar horário ou turma, me conta que a gente ajuda.'
    when 'queda_aluno' then 'Oi, {nome}! Aqui é da {academia}. Vi que você tem treinado menos neste mês. Posso ajudar com outro horário ou turma?'
    when 'queda_responsavel' then 'Oi, {nome}! Aqui é da {academia}. Vi que {aluno} tem treinado menos neste mês. Posso ajudar com outro horário ou turma?' end);
$$;

-- Com quem falar: o aluno adulto, ou os responsáveis da criança. Telefone só para quem pode ver contato.
create function public.ver_contatos(p_aluno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos; ve boolean; menor boolean; r public.riscos;
begin
  -- Professor que abre a ficha de um aluno de outro: sem contatos, e sem erro na tela.
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if privado.tem_permissao(a.academia_id, 'retencao.ver') and not privado.alcance_total(a.academia_id, 'retencao.ver') and not privado.meu_aluno(a.id) then return null; end if;
  a := privado.exigir_retencao(p_aluno);
  ve := privado.tem_permissao(a.academia_id, 'alunos.contato');
  menor := privado.menor(a.id);
  select * into r from public.riscos where aluno_id = a.id and fim is null;
  return jsonb_build_object('nome', privado.nome_de(a.id), 'demonstracao', (select demonstracao from public.academias where id = a.academia_id), 've_telefone', ve,
    'risco', case when r.id is not null then jsonb_build_object('motivo', r.motivo, 'inicio', r.inicio) end,
    'pessoas', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', privado.nome_de(p.id), 'parentesco', x.parentesco, 'telefone', case when ve then pp.telefone end,
        'mensagem', privado.modelo(a.academia_id, coalesce(r.motivo, 'sem_treino') || case when x.parentesco is null then '_aluno' else '_responsavel' end)) order by x.parentesco nulls first, p.nome), '[]')
      from (select a.id as id, null::text as parentesco where not menor union all select responsavel_id, parentesco from public.responsabilidades where aluno_id = a.id and (menor or not exists (select 1 from public.pessoa_privado where pessoa_id = a.id and telefone is not null))) x
      join public.pessoas p on p.id = x.id left join public.pessoa_privado pp on pp.pessoa_id = p.id),
    'contatos', (select coalesce(jsonb_agg(privado.resumo_contato(c) order by c.em desc), '[]') from public.contatos_retencao c where c.aluno_id = a.id));
end $$;

create function public.registrar_contato(p_aluno uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.exigir_retencao(p_aluno); hj date := privado.hoje(a.academia_id); retorno date := (p ->> 'retorno_em')::date; r uuid; novo uuid;
begin
  if p ->> 'canal' is null or p ->> 'resultado' is null then raise exception 'Diga como foi o contato e o resultado.' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p ->> 'observacao', ''))) > 300 then raise exception 'Escreva até 300 letras.' using errcode = 'P0001'; end if;
  if retorno <= hj or retorno > hj + 180 then raise exception 'O retorno precisa ser de amanhã até seis meses.' using errcode = 'P0001'; end if;
  select id into r from public.riscos where aluno_id = a.id and fim is null for update;
  insert into public.contatos_retencao (academia_id, aluno_id, risco_id, canal, resultado, observacao, retorno_em, por)
    values (a.academia_id, a.id, r, (p ->> 'canal')::public.canal_contato, (p ->> 'resultado')::public.resultado_contato, nullif(btrim(p ->> 'observacao'), ''), case when r is not null then retorno end, auth.uid()) returning id into novo;
  return novo;
end $$;

-- Só quem registrou apaga, para corrigir um engano.
create function public.apagar_contato(p_contato uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.contatos_retencao;
begin
  select * into c from public.contatos_retencao where id = p_contato;
  if c.id is null then perform privado.negar(); end if;
  perform privado.exigir_retencao(c.aluno_id);
  if c.por is distinct from auth.uid() then raise exception 'Só quem registrou pode apagar.' using errcode = 'P0001'; end if;
  delete from public.contatos_retencao where id = c.id;
end $$;

create function public.ver_ajustes_retencao(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'academia.editar');
  return (select jsonb_build_object('dias_sem_treino', dias_sem_treino, 'avisa_queda', avisa_queda, 'modelos', (select jsonb_object_agg(c, privado.modelo(p_academia, c)) from unnest(array['sem_treino_aluno', 'sem_treino_responsavel', 'queda_aluno', 'queda_responsavel']) c))
    from public.regras_retencao where academia_id = p_academia);
end $$;

-- Texto vazio volta ao padrão.
create function public.salvar_ajustes_retencao(p_academia uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; dias int := (p ->> 'dias_sem_treino')::int; mudou boolean := false; n int;
begin
  perform privado.exigir_permissao(p_academia, 'academia.editar');
  if dias is null or dias not between 5 and 60 then raise exception 'Escolha de 5 a 60 dias.' using errcode = 'P0001'; end if;
  update public.regras_retencao set dias_sem_treino = dias, avisa_queda = (p ->> 'avisa_queda')::boolean where academia_id = p_academia and (dias_sem_treino, avisa_queda) is distinct from (dias::smallint, (p ->> 'avisa_queda')::boolean);
  mudou := found;
  for m in select key, btrim(value) as texto from jsonb_each_text(coalesce(p -> 'modelos', '{}')) loop
    if m.texto = '' then
      delete from public.modelos_mensagem where academia_id = p_academia and codigo = m.key;
      get diagnostics n = row_count;
      mudou := mudou or n > 0;
    elsif m.texto <> privado.modelo(p_academia, m.key) then
      if char_length(m.texto) not between 10 and 600 then raise exception 'Cada mensagem precisa ter de 10 a 600 letras.' using errcode = 'P0001'; end if;
      insert into public.modelos_mensagem (academia_id, codigo, texto) values (p_academia, m.key, m.texto) on conflict (academia_id, codigo) do update set texto = excluded.texto;
      mudou := true;
    end if;
  end loop;
  if not mudou then return; end if;
  perform privado.registrar(p_academia, 'regras_retencao', 'update', null, jsonb_build_object('dias', dias));
  perform privado.avaliar_riscos(p_academia);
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
    from public.contatos_retencao k join public.pessoas p on p.id = k.aluno_id join public.academias ac on ac.id = k.academia_id where (p.conta_id = (select auth.uid()) and not privado.menor(p.id)) or privado.cuida(p.id)));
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
