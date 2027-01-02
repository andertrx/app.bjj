-- Cobrança de atrasados: com quem falar, o que foi combinado e a promessa que venceu. Uma linha por quem paga, não por cobrança.
-- Também lista os atestados que venceram ou estão para vencer.

create type public.resultado_cobranca as enum ('prometeu', 'negociar', 'ja_pagou', 'sem_resposta', 'outro');

create table public.contatos_cobranca (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  pagador_id uuid not null,
  canal public.canal_contato not null,
  resultado public.resultado_cobranca not null,
  ate date not null, -- o dia prometido; nos outros resultados, quando falar de novo
  observacao text check (char_length(observacao) <= 300),
  por uuid references public.contas (id) on delete set null,
  em timestamptz not null default clock_timestamp(),
  -- Quando a pessoa é apagada do sistema, as conversas vão junto.
  foreign key (academia_id, pagador_id) references public.pessoas (academia_id, id) on delete cascade
);
create index on public.contatos_cobranca (academia_id, pagador_id, em desc);
create index on public.contatos_cobranca (pagador_id);
alter table public.contatos_cobranca enable row level security;
alter table public.contatos_cobranca force row level security;
revoke all on public.contatos_cobranca from anon, authenticated;

create function privado.esquecer_cobrancas() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.contatos_cobranca where pagador_id = new.id;
  return null;
end $$;
create trigger esquecer_cobrancas after update of removido_em on public.alunos for each row when (new.removido_em is not null and old.removido_em is null) execute function privado.esquecer_cobrancas();

-- ---------------------------------------------------------------- a fila

-- Comprovante em análise fica de fora: a pessoa já fez a parte dela.
create function privado.devedores(p_academia uuid, p_pagador uuid default null) returns table (pagador uuid, quantas bigint, total bigint, venceu date)
language sql stable security definer set search_path = '' as $$
  select c.pagador_id, count(*), sum(c.valor + e.multa + e.juros), min(c.vencimento)
  from public.cobrancas c cross join lateral privado.encargos(c, privado.hoje(p_academia)) e
  where c.academia_id = p_academia and c.situacao = 'aberta' and c.vencimento < privado.hoje(p_academia) and (p_pagador is null or c.pagador_id = p_pagador)
    and not exists (select 1 from public.comprovantes x where x.cobranca_id = c.id and x.situacao = 'enviado')
  group by c.pagador_id;
$$;

-- O último contato desta dívida. Conversa de uma dívida antiga, já paga, não conta.
create function privado.contato_da_divida(p_pagador uuid, p_venceu date) returns public.contatos_cobranca
language sql stable security definer set search_path = '' as $$
  select k.* from public.contatos_cobranca k join public.academias a on a.id = k.academia_id
  where k.pagador_id = p_pagador and (k.em at time zone a.fuso)::date >= p_venceu order by k.em desc limit 1;
$$;

create function privado.resumo_contato_cobranca(k public.contatos_cobranca) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', k.id, 'canal', k.canal, 'resultado', k.resultado, 'ate', k.ate, 'observacao', k.observacao, 'em', k.em,
    'por', coalesce((select nome from public.contas where id = k.por), 'Conta excluída'), 'meu', k.por is not distinct from (select auth.uid()));
$$;

create function public.ver_atrasados(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare hj date := privado.hoje(p_academia); fz text;
begin
  perform privado.exigir_permissao(p_academia, 'cobrancas.ver');
  select fuso into fz from public.academias where id = p_academia;
  return (
    with d as (
      select x.*, privado.nome_de(x.pagador) as nome, p.foto, k.id as contato, k.resultado, k.ate, case when k.id is not null then privado.resumo_contato_cobranca(k) end as conversa,
        k.id is not null and k.resultado = 'prometeu' and k.ate < hj as quebrou,
        -- No dia prometido ainda se espera; nos outros casos, é o dia de falar.
        case when k.id is null then true when k.resultado = 'prometeu' then k.ate < hj else k.ate <= hj end as falar
      from privado.devedores(p_academia) x join public.pessoas p on p.id = x.pagador left join lateral privado.contato_da_divida(x.pagador, x.venceu) k on true)
    select jsonb_build_object(
      'total', coalesce(sum(total), 0), 'prometido', coalesce(sum(total) filter (where resultado = 'prometeu' and not quebrou), 0),
      -- Pago até 30 dias atrás, depois do vencimento e de uma conversa. Mostra se cobrar está adiantando.
      'recuperado', (select coalesce(sum(g.valor), 0) from public.pagamentos g join public.cobrancas c on c.id = g.cobranca_id and c.situacao = 'paga'
        where c.academia_id = p_academia and g.em > hj - 30 and not exists (select 1 from public.estornos s where s.pagamento_id = g.id)
          and exists (select 1 from public.contatos_cobranca k where k.pagador_id = c.pagador_id and (k.em at time zone fz)::date between c.vencimento and g.em)),
      'devedores', coalesce(jsonb_agg(jsonb_build_object('id', pagador, 'nome', nome, 'foto', foto, 'quantas', quantas, 'total', total, 'venceu', venceu, 'dias', hj - venceu, 'contato', conversa, 'falar', falar, 'quebrou', quebrou,
        'alunos', (select coalesce(jsonb_agg(distinct privado.nome_de(i.aluno_id)), '[]') from public.cobranca_itens i join public.cobrancas c on c.id = i.cobranca_id where c.pagador_id = d.pagador and c.situacao = 'aberta' and c.vencimento < hj and i.aluno_id <> d.pagador))
        order by quebrou desc, venceu, nome), '[]')) from d);
end $$;

create or replace function privado.modelo(p_academia uuid, p_codigo text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select texto from public.modelos_mensagem where academia_id = p_academia and codigo = p_codigo), case p_codigo
    when 'sem_treino_aluno' then 'Oi, {nome}! Aqui é da {academia}. Sentimos sua falta no tatame. Está tudo bem? Se precisar ajustar horário ou turma, me conta que a gente ajuda.'
    when 'sem_treino_responsavel' then 'Oi, {nome}! Aqui é da {academia}. Sentimos falta de {aluno} nos treinos. Está tudo bem? Se precisar ajustar horário ou turma, me conta que a gente ajuda.'
    when 'queda_aluno' then 'Oi, {nome}! Aqui é da {academia}. Vi que você tem treinado menos neste mês. Posso ajudar com outro horário ou turma?'
    when 'queda_responsavel' then 'Oi, {nome}! Aqui é da {academia}. Vi que {aluno} tem treinado menos neste mês. Posso ajudar com outro horário ou turma?'
    when 'cobranca' then 'Oi, {nome}! Aqui é da {academia}. Consta em aberto {valor}, com vencimento em {vencimento}. Se já pagou, me manda o comprovante, por favor. Se precisar combinar outra data, me avisa por aqui.'
    when 'cobranca_promessa' then 'Oi, {nome}! Aqui é da {academia}. A gente tinha combinado o pagamento para {combinado}, e ainda consta em aberto {valor}. Conseguiu resolver? Se precisar de outra data, me avisa.' end);
$$;
alter table public.modelos_mensagem drop constraint modelos_mensagem_codigo_check;
alter table public.modelos_mensagem add constraint modelos_mensagem_codigo_check check (codigo in ('sem_treino_aluno', 'sem_treino_responsavel', 'queda_aluno', 'queda_responsavel', 'cobranca', 'cobranca_promessa'));

create function privado.exigir_pagador(p_pagador uuid) returns public.pessoas
language plpgsql stable security definer set search_path = '' as $$
declare p public.pessoas;
begin
  select * into p from public.pessoas where id = p_pagador;
  if p.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(p.academia_id, 'cobrancas.ver');
  return p;
end $$;

-- Telefone só para quem pode ver contato. Professor: só o de quem paga por um aluno dele.
create function public.ver_devedor(p_pagador uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.pessoas := privado.exigir_pagador(p_pagador); hj date := privado.hoje(p.academia_id); d record; k public.contatos_cobranca; ve boolean; quebrou boolean;
begin
  select * into d from privado.devedores(p.academia_id, p.id);
  k := privado.contato_da_divida(p.id, d.venceu);
  quebrou := coalesce(k.resultado = 'prometeu' and k.ate < hj, false);
  ve := privado.tem_permissao(p.academia_id, 'alunos.contato') and (privado.alcance_total(p.academia_id, 'alunos.contato')
    or exists (select 1 from public.cobranca_itens i join public.cobrancas c on c.id = i.cobranca_id where c.pagador_id = p.id and privado.meu_aluno(i.aluno_id)));
  return jsonb_build_object('nome', privado.nome_de(p.id), 'demonstracao', (select demonstracao from public.academias where id = p.academia_id), 've_telefone', ve,
    'telefone', case when ve then (select telefone from public.pessoa_privado where pessoa_id = p.id) end,
    'total', coalesce(d.total, 0), 'venceu', d.venceu, 'combinado', case when quebrou then k.ate end,
    'mensagem', privado.modelo(p.academia_id, case when quebrou then 'cobranca_promessa' else 'cobranca' end),
    'pix', (select case when r.pix_chave is not null then jsonb_build_object('chave', r.pix_chave, 'nome', r.pix_nome) end from public.regras_cobranca r where r.academia_id = p.academia_id),
    'cobrancas', (select coalesce(jsonb_agg(privado.resumo_cobranca(c) order by c.vencimento, c.numero), '[]') from public.cobrancas c where c.pagador_id = p.id and c.situacao = 'aberta' and c.vencimento < hj),
    'contatos', (select coalesce(jsonb_agg(privado.resumo_contato_cobranca(x) order by x.em desc), '[]') from (select * from public.contatos_cobranca where pagador_id = p.id order by em desc limit 20) x));
end $$;

create function public.registrar_contato_cobranca(p_pagador uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare q public.pessoas := privado.exigir_pagador(p_pagador); hj date := privado.hoje(q.academia_id); r public.resultado_cobranca := (p ->> 'resultado')::public.resultado_cobranca; dia date := (p ->> 'ate')::date; novo uuid;
begin
  if p ->> 'canal' is null or r is null then raise exception 'Diga como foi o contato e o resultado.' using errcode = 'P0001'; end if;
  if dia is null then raise exception 'Informe a data.' using errcode = 'P0001'; end if;
  if r = 'prometeu' and dia not between hj and hj + 90 then raise exception 'A promessa precisa ser de hoje até três meses.' using errcode = 'P0001'; end if;
  if r <> 'prometeu' and dia not between hj + 1 and hj + 90 then raise exception 'O retorno precisa ser de amanhã até três meses.' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p ->> 'observacao', ''))) > 300 then raise exception 'Escreva até 300 letras.' using errcode = 'P0001'; end if;
  if not exists (select 1 from privado.devedores(q.academia_id, q.id)) then raise exception 'Esta pessoa não tem mais nada atrasado.' using errcode = 'P0001'; end if;
  insert into public.contatos_cobranca (academia_id, pagador_id, canal, resultado, ate, observacao, por)
    values (q.academia_id, q.id, (p ->> 'canal')::public.canal_contato, r, dia, nullif(btrim(p ->> 'observacao'), ''), auth.uid()) returning id into novo;
  return novo;
end $$;

-- Só quem registrou apaga, para corrigir um engano. Apagar fica no histórico.
create function public.apagar_contato_cobranca(p_contato uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.contatos_cobranca;
begin
  select * into k from public.contatos_cobranca where id = p_contato;
  if k.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(k.academia_id, 'cobrancas.ver');
  if k.por is distinct from auth.uid() then raise exception 'Só quem registrou pode apagar.' using errcode = 'P0001'; end if;
  delete from public.contatos_cobranca where id = k.id;
  perform privado.registrar(k.academia_id, 'contatos_cobranca', 'delete', null, jsonb_build_object('resultado', k.resultado, 'ate', k.ate));
end $$;

create function public.ver_mensagens_cobranca(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.planos');
  return jsonb_build_object('cobranca', privado.modelo(p_academia, 'cobranca'), 'cobranca_promessa', privado.modelo(p_academia, 'cobranca_promessa'));
end $$;

-- Texto vazio volta ao padrão.
create function public.salvar_mensagens_cobranca(p_academia uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare c text; x text;
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.planos');
  foreach c in array array['cobranca', 'cobranca_promessa'] loop
    x := btrim(coalesce(p ->> c, ''));
    if x = '' then delete from public.modelos_mensagem where academia_id = p_academia and codigo = c;
    elsif char_length(x) not between 10 and 600 then raise exception 'Cada mensagem precisa ter de 10 a 600 letras.' using errcode = 'P0001';
    elsif x <> privado.modelo(p_academia, c) then
      insert into public.modelos_mensagem (academia_id, codigo, texto) values (p_academia, c, x) on conflict (academia_id, codigo) do update set texto = excluded.texto;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- atestados

-- A mesma pessoa que já vê a validade na ficha. O arquivo continua fechado para quem não pode ver saúde.
create function public.ver_atestados(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare hj date := privado.hoje(p_academia); todos boolean := privado.alcance_total(p_academia, 'alunos.contato');
begin
  perform privado.exigir_permissao(p_academia, 'alunos.contato');
  return (select coalesce(jsonb_agg(jsonb_build_object('aluno', x.aluno_id, 'nome', privado.nome_de(x.aluno_id), 'foto', p.foto, 'validade', x.ate, 'dias', x.ate - hj) order by x.ate, p.nome), '[]')
    from (select d.aluno_id, max(d.validade) as ate from public.aluno_documentos d where d.academia_id = p_academia and d.tipo = 'atestado' and d.validade is not null group by d.aluno_id) x
    join public.alunos a on a.id = x.aluno_id and a.situacao = 'ativo' and a.removido_em is null join public.pessoas p on p.id = a.id
    where x.ate between hj - 90 and hj + 15 and (todos or privado.meu_aluno(a.id)));
end $$;

-- ---------------------------------------------------------------- lembrete automático e promessa

-- Quem prometeu uma data não recebe lembrete de atraso até ela chegar.
create function privado.promessa_de_pe(p_pagador uuid, p_venceu date) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select k.resultado = 'prometeu' and k.ate >= privado.hoje(k.academia_id) from privado.contato_da_divida(p_pagador, p_venceu) k where k.id is not null), false);
$$;
create or replace function privado.lembrar(p_academia uuid) returns void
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
          and not (r.tipo <> 'vence' and privado.promessa_de_pe(c.pagador_id, c.vencimento))
          and not (r.tipo = 'vence' and c.automatica and exists (select 1 from public.cartoes_salvos k where k.pessoa_id = c.pagador_id and k.codigo is not null and k.removido_em is null)) loop
        perform privado.avisar(p_academia, array[x.conta_id], 'vencimento', r.tipo || ':' || x.id || ':' || x.vencimento, case r.tipo when 'vence' then 'Cobrança perto de vencer' when 'venceu' then 'Cobrança vencida' else 'Cobrança em aberto' end,
          replace(replace(replace(modelo, '{nome}', split_part(privado.nome_de(x.pessoa), ' ', 1)), '{valor}', privado.em_reais(x.valor)), '{vencimento}', to_char(x.vencimento, 'DD/MM')), 'pagamentos/' || x.id);
      end loop;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- a pessoa baixa também as conversas de cobrança

alter function public.exportar_meus_dados() set schema privado;
alter function privado.exportar_meus_dados() rename to exportar_com_acessos;
create function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_acessos() || jsonb_build_object('contatos_de_cobranca', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'em', k.em, 'canal', k.canal, 'resultado', k.resultado, 'data', k.ate, 'observacao', k.observacao) order by k.em), '[]')
    from public.contatos_cobranca k join public.pessoas p on p.id = k.pagador_id join public.academias ac on ac.id = k.academia_id where p.conta_id = (select auth.uid())));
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
