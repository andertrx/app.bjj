-- Aula experimental na chamada: a recepção escolhe a aula, e quem dá a aula vê o nome e diz se a pessoa veio.
-- O professor vê só o nome. Telefone, origem e observação continuam com quem cuida dos interessados.

-- Turma, dia e hora, e não a aula: ela pode ser apagada e refeita quando a grade muda.
alter table public.interessados add column turma_id uuid, add constraint interessados_turma foreign key (academia_id, turma_id) references public.turmas (academia_id, id),
  add constraint interessados_aula check (turma_id is null or (experimental_em is not null and experimental_hora is not null));
create index on public.interessados (turma_id, experimental_em) where turma_id is not null;

create or replace function public.ver_interessados(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare hj date := privado.hoje(p_academia);
begin
  perform privado.exigir_permissao(p_academia, 'interessados.gerenciar');
  return jsonb_build_object(
    'demonstracao', (select demonstracao from public.academias where id = p_academia),
    'mensagens', privado.mensagens_interessados(p_academia),
    'abertos', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nome', i.nome, 'telefone', i.telefone, 'origem', i.origem, 'observacao', i.observacao, 'experimental_em', i.experimental_em,
        'experimental_hora', to_char(i.experimental_hora, 'HH24:MI'), 'veio', i.veio, 'falar_em', i.falar_em, 'contatado_em', i.contatado_em, 'criado_em', i.criado_em, 'hoje', x.hoje, 'falar', x.falar,
        'turma_id', i.turma_id, 'turma', (select t.nome from public.turmas t where t.id = i.turma_id), 'mudou', m.mudou)
        order by x.hoje desc, x.falar desc, case when x.hoje then i.experimental_hora end, case when x.falar then i.criado_em end, coalesce(least(i.falar_em, case when i.veio is null then i.experimental_em end), hj), i.nome), '[]')
      from public.interessados i
      -- A aula escolhida foi cancelada ou saiu da grade: alguém precisa avisar e remarcar.
      cross join lateral (select i.turma_id is not null and i.veio is null and not exists (select 1 from public.aulas a where a.turma_id = i.turma_id and a.data = i.experimental_em and a.hora = i.experimental_hora and a.situacao = 'agendada') as mudou) m
      cross join lateral (select i.experimental_em is not distinct from hj and i.veio is null and not m.mudou as hoje,
        -- Com aula marcada, espera o dia dela. Sem aula e sem data, é para falar já: ninguém fica esquecido.
        m.mudou or case when i.experimental_em is not null and i.veio is null then i.experimental_em <= hj or coalesce(i.falar_em <= hj, false) else coalesce(i.falar_em <= hj, true) end as falar) x
      where i.academia_id = p_academia and i.fim is null),
    'encerrados', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'fim', e.fim, 'motivo', e.motivo, 'aluno', e.aluno_id, 'em', e.encerrado_em) order by e.encerrado_em desc), '[]')
      from (select * from public.interessados where academia_id = p_academia and encerrado_em > now() - interval '90 days' order by encerrado_em desc limit 200) e),
    -- De onde vem quem procurou a academia nos últimos 90 dias, e até onde foi.
    'origens', (select coalesce(jsonb_agg(jsonb_build_object('origem', o.origem, 'total', o.total, 'vieram', o.vieram, 'alunos', o.alunos) order by o.total desc, o.origem), '[]')
      from (select origem, count(*) as total, count(*) filter (where veio) as vieram, count(*) filter (where fim = 'aluno') as alunos from public.interessados where academia_id = p_academia and criado_em > now() - interval '90 days' group by origem) o));
end $$;

create or replace function public.salvar_interessado(p_academia uuid, p_interessado uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.interessados; hj date := privado.hoje(p_academia); novo uuid;
  nom text := privado.texto(p, 'nome'); tel text := regexp_replace(coalesce(p ->> 'telefone', ''), '[^0-9]', '', 'g'); ori public.origem_interessado := (p ->> 'origem')::public.origem_interessado;
  dia date := privado.texto(p, 'experimental_em')::date; hr time := privado.texto(p, 'experimental_hora')::time; obs text := privado.texto(p, 'observacao'); tur uuid := privado.texto(p, 'turma')::uuid;
begin
  perform privado.exigir_permissao(p_academia, 'interessados.gerenciar');
  if p_interessado is not null then
    i := privado.exigir_interessado(p_interessado);
    if i.academia_id <> p_academia then perform privado.negar(); end if;
  end if;
  if nom is null or char_length(nom) not between 2 and 120 then raise exception 'Informe o nome.' using errcode = 'P0001'; end if;
  if tel !~ '^[0-9]{10,11}$' then raise exception 'Informe o WhatsApp com DDD.' using errcode = 'P0001'; end if;
  if ori is null then raise exception 'Diga de onde a pessoa veio.' using errcode = 'P0001'; end if;
  if char_length(obs) > 300 then raise exception 'Escreva até 300 letras.' using errcode = 'P0001'; end if;
  if dia is null and hr is not null then raise exception 'Informe o dia da aula experimental.' using errcode = 'P0001'; end if;
  if dia is distinct from i.experimental_em and dia not between hj - 30 and hj + 90 then raise exception 'A aula experimental precisa ser nos próximos três meses.' using errcode = 'P0001'; end if;
  if tur is not null and (tur, dia, hr) is distinct from (i.turma_id, i.experimental_em, i.experimental_hora)
    and not exists (select 1 from public.aulas a where a.academia_id = p_academia and a.turma_id = tur and a.data = dia and a.hora = hr and a.situacao = 'agendada') then
    raise exception 'Esta aula não está na agenda. Escolha de novo.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.interessados x where x.academia_id = p_academia and x.fim is null and x.id is distinct from i.id and x.telefone = tel and lower(x.nome) = lower(nom)) then
    raise exception 'Esta pessoa já está na lista.' using errcode = 'P0001';
  end if;
  if i.id is null then
    insert into public.interessados (academia_id, nome, telefone, origem, observacao, experimental_em, experimental_hora, turma_id, por)
      values (p_academia, nom, tel, ori, obs, dia, hr, tur, auth.uid()) returning id into novo;
    return novo;
  end if;
  -- Aula em outro dia é outra aula: a resposta e o retorno antigos deixam de valer.
  update public.interessados set nome = nom, telefone = tel, origem = ori, observacao = obs, experimental_em = dia, experimental_hora = hr, turma_id = tur,
    veio = case when dia is not distinct from i.experimental_em then veio end, falar_em = case when dia is not distinct from i.experimental_em then falar_em end where id = i.id;
  return i.id;
end $$;

create or replace function public.ver_chamada(p_aula uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r || jsonb_build_object('alunos', (select coalesce(jsonb_agg(x || jsonb_build_object('faixa', privado.faixa_de((x ->> 'id')::uuid)) order by o), '[]') from jsonb_array_elements(r -> 'alunos') with ordinality v(x, o)),
    'visitas', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nome', i.nome, 'veio', i.veio) order by i.nome, i.id), '[]')
      from public.aulas a join public.interessados i on i.turma_id = a.turma_id and i.experimental_em = a.data and i.experimental_hora = a.hora where a.id = p_aula and i.fim is null))
  from privado.ver_chamada(p_aula) r;
$$;

-- Nulo desfaz. Mesma permissão e mesmo prazo da chamada.
create function public.marcar_visita(p_aula uuid, p_interessado uuid, p_veio boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.aulas;
begin
  select * into a from public.aulas where id = p_aula;
  perform privado.exigir_chamada(a, now());
  if not exists (select 1 from public.interessados i where i.id = p_interessado and i.turma_id = a.turma_id and i.experimental_em = a.data and i.experimental_hora = a.hora) then perform privado.negar(); end if;
  -- Repetir a mesma resposta não apaga o retorno que a recepção já combinou.
  update public.interessados set veio = p_veio, falar_em = null where id = p_interessado and fim is null and veio is distinct from p_veio;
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
