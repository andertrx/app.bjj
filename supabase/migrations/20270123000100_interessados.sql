-- Interessados e aula experimental: quem procurou a academia, quando falar de novo e quem virou aluno.
-- Guarda o mínimo de quem ainda não é aluno, e apaga sozinho depois.

create type public.origem_interessado as enum ('indicacao', 'instagram', 'google', 'passou', 'evento', 'outro');
create type public.fim_interessado as enum ('aluno', 'desistiu');
create type public.motivo_desistencia as enum ('preco', 'horario', 'distancia', 'outra_academia', 'sem_resposta', 'outro');

create table public.interessados (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  telefone text check (telefone ~ '^[0-9]{10,11}$'), -- some quando vira aluno: passa a valer o da ficha
  origem public.origem_interessado not null,
  observacao text check (char_length(observacao) <= 300),
  experimental_em date,
  experimental_hora time,
  veio boolean, -- nulo: a aula ainda não aconteceu, ou ninguém disse
  falar_em date, -- nulo: falar já, ou só no dia da experimental
  contatado_em timestamptz,
  fim public.fim_interessado,
  motivo public.motivo_desistencia,
  aluno_id uuid,
  encerrado_em timestamptz,
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  check (experimental_em is not null or (experimental_hora is null and veio is null)),
  check ((fim is null) = (encerrado_em is null)),
  check ((motivo is not null) = (fim is not distinct from 'desistiu')),
  check (aluno_id is null or fim = 'aluno'),
  check (telefone is not null or fim is not distinct from 'aluno'),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id)
);
create index on public.interessados (academia_id, encerrado_em);
create index on public.interessados (aluno_id) where aluno_id is not null;
alter table public.interessados enable row level security;
alter table public.interessados force row level security;
revoke all on public.interessados from anon, authenticated;

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values ('interessados.gerenciar', 'Relacionamento', 'Cuidar de interessados', 'Quem procurou a academia, com telefone e aula experimental', 60);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'interessados.gerenciar', 'sempre'), ('gestor', 'interessados.gerenciar', 'ligada'), ('recepcao', 'interessados.gerenciar', 'ligada'), ('professor', 'interessados.gerenciar', 'desligada');

create or replace function privado.modelo(p_academia uuid, p_codigo text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select texto from public.modelos_mensagem where academia_id = p_academia and codigo = p_codigo), case p_codigo
    when 'sem_treino_aluno' then 'Oi, {nome}! Aqui é da {academia}. Sentimos sua falta no tatame. Está tudo bem? Se precisar ajustar horário ou turma, me conta que a gente ajuda.'
    when 'sem_treino_responsavel' then 'Oi, {nome}! Aqui é da {academia}. Sentimos falta de {aluno} nos treinos. Está tudo bem? Se precisar ajustar horário ou turma, me conta que a gente ajuda.'
    when 'queda_aluno' then 'Oi, {nome}! Aqui é da {academia}. Vi que você tem treinado menos neste mês. Posso ajudar com outro horário ou turma?'
    when 'queda_responsavel' then 'Oi, {nome}! Aqui é da {academia}. Vi que {aluno} tem treinado menos neste mês. Posso ajudar com outro horário ou turma?'
    when 'cobranca' then 'Oi, {nome}! Aqui é da {academia}. Consta em aberto {valor}, com vencimento em {vencimento}. Se já pagou, me manda o comprovante, por favor. Se precisar combinar outra data, me avisa por aqui.'
    when 'cobranca_promessa' then 'Oi, {nome}! Aqui é da {academia}. A gente tinha combinado o pagamento para {combinado}, e ainda consta em aberto {valor}. Conseguiu resolver? Se precisar de outra data, me avisa.'
    when 'interessado' then 'Oi, {nome}! Aqui é da {academia}. Vi que você tem interesse em treinar com a gente. Que tal marcar uma aula experimental? Me diz o melhor dia e horário para você.'
    when 'experimental_lembrete' then 'Oi, {nome}! Aqui é da {academia}. Passando para lembrar da sua aula experimental, {quando}. Chegue uns 15 minutos antes, com roupa confortável e sem acessórios. Posso confirmar?'
    when 'experimental_depois' then 'Oi, {nome}! Aqui é da {academia}. Foi muito bom ter você no tatame! O que achou da aula? Se quiser continuar, te mando os horários e os valores.'
    when 'experimental_faltou' then 'Oi, {nome}! Aqui é da {academia}. Sentimos sua falta na aula experimental. Aconteceu alguma coisa? Se quiser, marco outro dia para você.' end);
$$;
alter table public.modelos_mensagem drop constraint modelos_mensagem_codigo_check;
alter table public.modelos_mensagem add constraint modelos_mensagem_codigo_check check (codigo in ('sem_treino_aluno', 'sem_treino_responsavel', 'queda_aluno', 'queda_responsavel', 'cobranca', 'cobranca_promessa',
  'interessado', 'experimental_lembrete', 'experimental_depois', 'experimental_faltou'));

-- ---------------------------------------------------------------- leitura

create function privado.mensagens_interessados(p_academia uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(c, privado.modelo(p_academia, c)) from unnest(array['interessado', 'experimental_lembrete', 'experimental_depois', 'experimental_faltou']) c;
$$;

create function public.ver_interessados(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare hj date := privado.hoje(p_academia);
begin
  perform privado.exigir_permissao(p_academia, 'interessados.gerenciar');
  return jsonb_build_object(
    'demonstracao', (select demonstracao from public.academias where id = p_academia),
    'mensagens', privado.mensagens_interessados(p_academia),
    'abertos', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nome', i.nome, 'telefone', i.telefone, 'origem', i.origem, 'observacao', i.observacao, 'experimental_em', i.experimental_em,
        'experimental_hora', to_char(i.experimental_hora, 'HH24:MI'), 'veio', i.veio, 'falar_em', i.falar_em, 'contatado_em', i.contatado_em, 'criado_em', i.criado_em, 'hoje', x.hoje, 'falar', x.falar)
        order by x.hoje desc, x.falar desc, case when x.hoje then i.experimental_hora end, case when x.falar then i.criado_em end, coalesce(least(i.falar_em, case when i.veio is null then i.experimental_em end), hj), i.nome), '[]')
      from public.interessados i cross join lateral (select i.experimental_em is not distinct from hj and i.veio is null as hoje,
        -- Com aula marcada, espera o dia dela. Sem aula e sem data, é para falar já: ninguém fica esquecido.
        case when i.experimental_em is not null and i.veio is null then i.experimental_em <= hj or coalesce(i.falar_em <= hj, false) else coalesce(i.falar_em <= hj, true) end as falar) x
      where i.academia_id = p_academia and i.fim is null),
    'encerrados', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'fim', e.fim, 'motivo', e.motivo, 'aluno', e.aluno_id, 'em', e.encerrado_em) order by e.encerrado_em desc), '[]')
      from (select * from public.interessados where academia_id = p_academia and encerrado_em > now() - interval '90 days' order by encerrado_em desc limit 200) e),
    -- De onde vem quem procurou a academia nos últimos 90 dias, e até onde foi.
    'origens', (select coalesce(jsonb_agg(jsonb_build_object('origem', o.origem, 'total', o.total, 'vieram', o.vieram, 'alunos', o.alunos) order by o.total desc, o.origem), '[]')
      from (select origem, count(*) as total, count(*) filter (where veio) as vieram, count(*) filter (where fim = 'aluno') as alunos from public.interessados where academia_id = p_academia and criado_em > now() - interval '90 days' group by origem) o));
end $$;

-- ---------------------------------------------------------------- o que se faz

create function privado.exigir_interessado(p_interessado uuid, p_aberto boolean default true) returns public.interessados
language plpgsql security definer set search_path = '' as $$
declare i public.interessados;
begin
  select * into i from public.interessados where id = p_interessado for update;
  if i.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(i.academia_id, 'interessados.gerenciar');
  if p_aberto and i.fim is not null then raise exception 'Este interessado já foi encerrado.' using errcode = 'P0001'; end if;
  return i;
end $$;

create function public.salvar_interessado(p_academia uuid, p_interessado uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.interessados; hj date := privado.hoje(p_academia); novo uuid;
  nom text := privado.texto(p, 'nome'); tel text := regexp_replace(coalesce(p ->> 'telefone', ''), '[^0-9]', '', 'g'); ori public.origem_interessado := (p ->> 'origem')::public.origem_interessado;
  dia date := privado.texto(p, 'experimental_em')::date; hora time := privado.texto(p, 'experimental_hora')::time; obs text := privado.texto(p, 'observacao');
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
  if dia is null and hora is not null then raise exception 'Informe o dia da aula experimental.' using errcode = 'P0001'; end if;
  if dia is distinct from i.experimental_em and dia not between hj - 30 and hj + 90 then raise exception 'A aula experimental precisa ser nos próximos três meses.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.interessados x where x.academia_id = p_academia and x.fim is null and x.id is distinct from i.id and x.telefone = tel and lower(x.nome) = lower(nom)) then
    raise exception 'Esta pessoa já está na lista.' using errcode = 'P0001';
  end if;
  if i.id is null then
    insert into public.interessados (academia_id, nome, telefone, origem, observacao, experimental_em, experimental_hora, por)
      values (p_academia, nom, tel, ori, obs, dia, hora, auth.uid()) returning id into novo;
    return novo;
  end if;
  -- Aula em outro dia é outra aula: a resposta e o retorno antigos deixam de valer.
  update public.interessados set nome = nom, telefone = tel, origem = ori, observacao = obs, experimental_em = dia, experimental_hora = hora,
    veio = case when dia is not distinct from i.experimental_em then veio end, falar_em = case when dia is not distinct from i.experimental_em then falar_em end where id = i.id;
  return i.id;
end $$;

create function public.adiar_interessado(p_interessado uuid, p_data date) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.interessados := privado.exigir_interessado(p_interessado); hj date := privado.hoje(i.academia_id);
begin
  if p_data is null or p_data not between hj + 1 and hj + 90 then raise exception 'Escolha uma data de amanhã até três meses.' using errcode = 'P0001'; end if;
  update public.interessados set falar_em = p_data, contatado_em = now() where id = i.id;
end $$;

create function public.marcar_experimental(p_interessado uuid, p_veio boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.interessados := privado.exigir_interessado(p_interessado);
begin
  if i.experimental_em is null or i.experimental_em > privado.hoje(i.academia_id) then raise exception 'A aula experimental ainda não aconteceu.' using errcode = 'P0001'; end if;
  if p_veio is null then raise exception 'Diga se a pessoa veio.' using errcode = 'P0001'; end if;
  -- Volta para "falar agora": o convite logo depois da aula é o que mais fecha matrícula.
  update public.interessados set veio = p_veio, falar_em = null where id = i.id;
end $$;

create function public.encerrar_interessado(p_interessado uuid, p_fim public.fim_interessado, p_motivo public.motivo_desistencia default null, p_aluno uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.interessados := privado.exigir_interessado(p_interessado);
begin
  if p_fim is null then raise exception 'Diga como terminou.' using errcode = 'P0001'; end if;
  if p_fim = 'desistiu' and p_motivo is null then raise exception 'Diga o motivo.' using errcode = 'P0001'; end if;
  if p_aluno is not null and not exists (select 1 from public.alunos where id = p_aluno and academia_id = i.academia_id and removido_em is null) then perform privado.negar(); end if;
  update public.interessados set fim = p_fim, encerrado_em = now(), motivo = case when p_fim = 'desistiu' then p_motivo end, aluno_id = case when p_fim = 'aluno' then p_aluno end,
    -- A ficha do aluno passa a ser o único lugar com estes dados.
    telefone = case when p_fim = 'desistiu' then telefone end, observacao = case when p_fim = 'desistiu' then observacao end where id = i.id;
end $$;

create function public.reabrir_interessado(p_interessado uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.interessados := privado.exigir_interessado(p_interessado, false);
begin
  if i.fim is distinct from 'desistiu' then raise exception 'Só dá para chamar de novo quem não fechou.' using errcode = 'P0001'; end if;
  update public.interessados set fim = null, motivo = null, encerrado_em = null, falar_em = null where id = i.id;
end $$;

create function public.apagar_interessado(p_interessado uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.interessados := privado.exigir_interessado(p_interessado, false);
begin
  delete from public.interessados where id = i.id;
  perform privado.registrar(i.academia_id, 'interessados', 'delete', null, '{}');
end $$;

create function public.ver_mensagens_interessados(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'academia.editar');
  return privado.mensagens_interessados(p_academia);
end $$;
-- Texto vazio volta ao padrão.
create function public.salvar_mensagens_interessados(p_academia uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare c text; x text;
begin
  perform privado.exigir_permissao(p_academia, 'academia.editar');
  foreach c in array array['interessado', 'experimental_lembrete', 'experimental_depois', 'experimental_faltou'] loop
    x := btrim(coalesce(p ->> c, ''));
    if x = '' then delete from public.modelos_mensagem where academia_id = p_academia and codigo = c;
    elsif char_length(x) not between 10 and 600 then raise exception 'Cada mensagem precisa ter de 10 a 600 letras.' using errcode = 'P0001';
    elsif x <> privado.modelo(p_academia, c) then
      insert into public.modelos_mensagem (academia_id, codigo, texto) values (p_academia, c, x) on conflict (academia_id, codigo) do update set texto = excluded.texto;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- guardar só o necessário

-- Encerrado há seis meses, ou aberto e parado há um ano: apaga.
create function privado.limpar_interessados() returns void
language sql security definer set search_path = '' as $$
  delete from public.interessados where encerrado_em < now() - interval '180 days'
    or (fim is null and greatest(criado_em, contatado_em, experimental_em::timestamptz, falar_em::timestamptz) < now() - interval '1 year');
$$;
select cron.schedule('interessados', '53 6 * * *', 'select privado.limpar_interessados()');

create function privado.esquecer_interessado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.interessados where aluno_id = new.id;
  return null;
end $$;
create trigger esquecer_interessado after update of removido_em on public.alunos for each row when (new.removido_em is not null and old.removido_em is null) execute function privado.esquecer_interessado();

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
