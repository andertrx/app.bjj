-- Cada academia escolhe o esporte ao nascer, e recebe a graduação pronta dele: faixas no jiu-jitsu e no judô, cordas no muay thai.
-- Quem tem duas academias cadastra duas, cada uma com o seu esporte, os seus alunos e a sua mensalidade.

create type public.esporte as enum ('jiu_jitsu', 'judo', 'muay_thai');
-- O muay thai brasileiro tem duas escalas em uso. Nos outros esportes, sistema fica vazio.
alter table public.academias add column esporte public.esporte not null default 'jiu_jitsu', add column sistema text,
  add constraint academias_sistema check (case when esporte = 'muay_thai' then sistema is not null and sistema in ('cbmtt', 'cbmt') else sistema is null end);
alter table public.modelos_graduacao add column sistema text;
-- Vai junto com a faixa para qualquer tela, inclusive o certificado, saber o que desenhar.
alter table public.niveis add column esporte public.esporte not null default 'jiu_jitsu';

create function privado.esporte_do_nivel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.esporte := (select esporte from public.academias where id = new.academia_id);
  return new;
end $$;
create trigger esporte before insert on public.niveis for each row execute function privado.esporte_do_nivel();

create or replace function privado.faixa(n public.niveis) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', n.id, 'nome', n.nome, 'cor', n.cor, 'corCentral', n.cor_central, 'corAlternada', n.cor_alternada,
    'corPonteira', n.cor_ponteira, 'corBordaPonteira', n.cor_borda, 'corGrau', n.cor_grau, 'grausMaximo', n.graus_max, 'esporte', nullif(n.esporte, 'jiu_jitsu')));
$$;

-- ---------------------------------------------------------------- modelos
-- PONTO DE PARTIDA, A CONFERIR COM A FEDERAÇÃO.
-- Judô: Regulamento para Exame e Outorga de Faixas e Graus da CBJ (2021). A carência publicada na linha de uma faixa se cumpre na anterior, como aqui.
--   Fora do modelo: 1 ano de marrom, em vez de 2, para quem tem mais de 20 anos. O professor gradua com justificativa.
-- Muay thai, CBMTT: 16 khans. O tempo publicado é o mínimo em cada khan, então entra como exigência do seguinte. Do 14º em diante é por nomeação.
-- Muay thai, CBMT: 11 cordas. Não há prazo publicado, então nenhuma exigência.
-- Quantidade de aulas não existe em nenhum deles: cada academia põe a sua.

do $$
declare
  branco text := '#f3f1ea'; cinza text := '#83898f'; azul text := '#1f4fa3'; amarelo text := '#e5b421'; laranja text := '#d9691e'; verde text := '#2b7a45';
  roxo text := '#5b2d86'; marrom text := '#5f3a22'; preto text := '#17181a'; vermelho text := '#b3201f'; prata text := '#b9bec4'; ouro text := '#c99a2e'; celeste text := '#5aa9dd';
  crianca jsonb; adulto jsonb; dan jsonb; khan jsonb; cbmt jsonb;
begin
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('nome', nome, 'cor', cor, 'cor_ponteira', coalesce(ponta, cor), 'cor_grau', branco, 'graus_max', 0,
      'exigencias', case when idade is null then '[]' else jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('grau', 0, 'meses', meses, 'idade', idade))) end)) order by o) into crianca
  from (values (1, 'branca', branco, null, null, null), (2, 'branca ponta cinza', branco, cinza, 3, 4), (3, 'cinza', cinza, null, 3, 5), (4, 'cinza ponta azul', cinza, azul, 6, 6), (5, 'azul', azul, null, 6, 7),
    (6, 'azul ponta amarela', azul, amarelo, 6, 8), (7, 'amarela', amarelo, null, 6, 9), (8, 'amarela ponta laranja', amarelo, laranja, 12, 10), (9, 'laranja', laranja, null, 12, 11), (10, 'verde', verde, null, 12, 12),
    (11, 'roxa', roxo, null, 12, 13), (12, 'marrom', marrom, null, 12, 14)) v(o, nome, cor, ponta, meses, idade);
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('nome', nome || ', ' || o || 'º dan', 'cor', cor, 'cor_alternada', alternada, 'cor_ponteira', cor, 'cor_grau', branco, 'graus_max', 0,
      'exigencias', jsonb_build_array(jsonb_build_object('grau', 0, 'meses', anos * 12, 'idade', idade)))) order by o) into dan
  from (values (1, 'preta', preto, null, 2, 16), (2, 'preta', preto, null, 4, 20), (3, 'preta', preto, null, 5, 25), (4, 'preta', preto, null, 5, 30), (5, 'preta', preto, null, 6, 36),
    (6, 'vermelha e branca', vermelho, branco, 6, 44), (7, 'vermelha e branca', vermelho, branco, 7, 52), (8, 'vermelha e branca', vermelho, branco, 7, 59), (9, 'vermelha', vermelho, null, 8, 66), (10, 'vermelha', vermelho, null, 8, 74)) v(o, nome, cor, alternada, anos, idade);
  -- Acima de 16 anos a CBJ não exige a sequência nem o tempo nas faixas básicas: as de ponta saem, e as outras ficam sem exigência.
  select jsonb_agg(case when (x ->> 'nome') in ('cinza', 'azul', 'amarela') then x || '{"exigencias": []}' else x end order by o) into adulto
  from jsonb_array_elements(crianca) with ordinality v(x, o) where x ->> 'nome' not like '%ponta%';
  insert into public.modelos_graduacao (codigo, modalidade, ordem, dados) values
    ('judo-crianca', 'Judô', 1, jsonb_build_object('nome', 'Desde criança', 'criterio', 'ano', 'niveis', crianca || dan)),
    ('judo-adulto', 'Judô', 2, jsonb_build_object('nome', 'Começou com 16 ou mais', 'criterio', 'ano', 'idade_min', 16, 'niveis', adulto || dan));

  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('nome', nome || ', ' || o || 'º khan', 'cor', cor, 'cor_alternada', trama, 'cor_ponteira', cor, 'cor_grau', branco, 'graus_max', 0,
      'exigencias', case when meses is null then '[]' else jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('grau', 0, 'meses', meses, 'idade', idade))) end)) order by o) into khan
  from (values (1, 'branca', branco, null, null, null), (2, 'amarela', amarelo, null, 3, null), (3, 'amarela e branca', amarelo, branco, 3, null), (4, 'verde', verde, null, 3, null), (5, 'verde e branca', verde, branco, 3, null),
    (6, 'azul', azul, null, 6, null), (7, 'azul e branca', azul, branco, 6, null), (8, 'marrom', marrom, null, 6, null), (9, 'marrom e branca', marrom, branco, 6, null), (10, 'vermelha', vermelho, null, 6, null),
    (11, 'vermelha e branca', vermelho, branco, 6, 18), (12, 'preta', preto, null, 12, 20), (13, 'preta e branca', preto, branco, 24, 22), (14, 'prata', prata, null, null, null), (15, 'ouro', ouro, null, null, null), (16, 'ouro e prata', ouro, prata, null, null)) v(o, nome, cor, trama, meses, idade);
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('nome', nome, 'cor', cor, 'cor_ponteira', coalesce(ponta, cor), 'cor_borda', borda, 'cor_grau', branco, 'graus_max', 0, 'exigencias', '[]'::jsonb)) order by o) into cbmt
  from (values (1, 'branca', branco, null, null), (2, 'branca ponta vermelha', branco, vermelho, null), (3, 'vermelha', vermelho, null, null), (4, 'vermelha ponta azul-clara', vermelho, celeste, null), (5, 'azul-clara', celeste, null, null),
    (6, 'azul-clara ponta azul-escura', celeste, azul, null), (7, 'azul-escura', azul, null, null), (8, 'azul-escura ponta preta', azul, preto, null), (9, 'preta', preto, null, null), (10, 'preta ponta branca', preto, branco, null),
    (11, 'preta ponta branca e vermelha', preto, branco, vermelho)) v(o, nome, cor, ponta, borda);
  insert into public.modelos_graduacao (codigo, modalidade, ordem, sistema, dados) values
    ('muaythai-cbmtt', 'Muay thai', 1, 'cbmtt', jsonb_build_object('nome', 'Khan', 'criterio', 'completa', 'niveis', khan)),
    ('muaythai-cbmt', 'Muay thai', 1, 'cbmt', jsonb_build_object('nome', 'Cordas', 'criterio', 'completa', 'niveis', cbmt));
end $$;

create or replace function privado.copiar_modelos(p_academia uuid, p_modalidade uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; n record; tr uuid; ni uuid;
begin
  perform set_config('privado.copiando', 'sim', true);
  for m in select mo.ordem, mo.dados from public.modelos_graduacao mo join public.modalidades d on d.id = p_modalidade and d.nome = mo.modalidade join public.academias a on a.id = p_academia where mo.sistema is not distinct from a.sistema order by mo.ordem loop
    insert into public.trilhas (academia_id, modalidade_id, nome, criterio, idade_min, idade_max, ordem)
    values (p_academia, p_modalidade, m.dados ->> 'nome', (m.dados ->> 'criterio')::public.criterio_idade, (m.dados ->> 'idade_min')::smallint, (m.dados ->> 'idade_max')::smallint, m.ordem) returning id into tr;
    for n in select x, o from jsonb_array_elements(m.dados -> 'niveis') with ordinality v(x, o) loop
      insert into public.niveis (academia_id, trilha_id, ordem, nome, cor, cor_central, cor_alternada, cor_ponteira, cor_borda, cor_grau, graus_max)
      values (p_academia, tr, n.o, n.x ->> 'nome', n.x ->> 'cor', n.x ->> 'cor_central', n.x ->> 'cor_alternada', n.x ->> 'cor_ponteira', n.x ->> 'cor_borda', n.x ->> 'cor_grau', (n.x ->> 'graus_max')::smallint) returning id into ni;
      perform privado.gravar_exigencias(p_academia, ni, n.x -> 'exigencias');
    end loop;
  end loop;
  insert into public.nivel_equivalencias (academia_id, de_nivel, para_nivel)
  select p_academia, de.id, para.id from public.modelos_graduacao mo join public.modalidades d on d.id = p_modalidade and d.nome = mo.modalidade join public.academias a on a.id = p_academia and mo.sistema is not distinct from a.sistema, jsonb_array_elements(mo.dados -> 'niveis') x, jsonb_array_elements_text(x -> 'vira') v,
    public.niveis de, public.trilhas td, public.niveis para, public.trilhas tp
  where de.academia_id = p_academia and td.id = de.trilha_id and td.modalidade_id = p_modalidade and td.nome = mo.dados ->> 'nome' and de.nome = x ->> 'nome'
    and para.academia_id = p_academia and tp.id = para.trilha_id and tp.modalidade_id = p_modalidade and tp.id <> td.id and para.nome = v;
  perform set_config('privado.copiando', '', true);
end $$;

create function privado.nome_esporte(p public.esporte) returns text
language sql immutable set search_path = '' as $$ select case p when 'judo' then 'Judô' when 'muay_thai' then 'Muay thai' else 'Jiu-jitsu' end; $$;
create function privado.conferir_esporte(p_esporte public.esporte, p_sistema text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_esporte is null then raise exception 'Escolha o esporte.' using errcode = 'P0001'; end if;
  if (p_esporte = 'muay_thai') <> (coalesce(p_sistema, '') in ('cbmtt', 'cbmt')) or (p_esporte <> 'muay_thai' and p_sistema is not null) then raise exception 'Escolha a escala de cordas da sua academia.' using errcode = 'P0001'; end if;
end $$;

create or replace function privado.nova_academia() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  insert into public.modalidades (academia_id, nome) values (new.id, privado.nome_esporte(new.esporte)) returning id into m;
  insert into public.regras_presenca (academia_id) values (new.id);
  insert into public.chaves_checkin (academia_id) values (new.id);
  perform privado.copiar_modelos(new.id, m);
  return null;
end $$;

drop function public.criar_academia(text, text, text, text, text, boolean);
create function public.criar_academia(p_nome text, p_cidade text, p_cor text, p_unidade text, p_telefone text default null, p_da_aulas boolean default false, p_esporte public.esporte default 'jiu_jitsu', p_sistema text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := privado.exigir_login();
  tel text := nullif(regexp_replace(coalesce(p_telefone, ''), '[^0-9]', '', 'g'), '');
  ac uuid;
  vi uuid;
begin
  perform privado.exigir_termos(u);
  if tel is not null and length(tel) not in (10, 11) then raise exception 'Informe o telefone com DDD.' using errcode = 'P0001'; end if;
  perform privado.conferir_esporte(p_esporte, p_sistema);
  -- Serializa por conta: o limite vale mesmo com vários toques ao mesmo tempo.
  perform 1 from public.contas where id = u for update;
  if (select count(*) from public.vinculos v join public.vinculo_papeis p on p.vinculo_id = v.id and p.papel = 'dono'
      join public.academias a on a.id = v.academia_id where v.conta_id = u and a.situacao <> 'encerrada') >= 5 then
    raise exception 'Você já tem 5 academias. Fale com o suporte para criar outra.' using errcode = 'P0001';
  end if;
  insert into public.academias (nome, cidade, cor, telefone, esporte, sistema) values (btrim(p_nome), btrim(p_cidade), lower(p_cor), tel, p_esporte, p_sistema) returning id into ac;
  insert into public.unidades (academia_id, nome) values (ac, btrim(p_unidade));
  insert into public.vinculos (academia_id, conta_id) values (ac, u) returning id into vi;
  insert into public.vinculo_papeis (academia_id, vinculo_id, papel) values (ac, vi, 'dono');
  if p_da_aulas then insert into public.vinculo_papeis (academia_id, vinculo_id, papel) values (ac, vi, 'professor'); end if;
  return ac;
end $$;

-- Para quem escolheu errado. Depois da primeira graduação, ou de um vídeo por faixa, não dá mais: o histórico perderia o sentido.
create function public.mudar_esporte(p_academia uuid, p_esporte public.esporte, p_sistema text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  perform privado.exigir_permissao(p_academia, 'academia.editar');
  perform privado.exigir_permissao(p_academia, 'graduacao.configurar');
  perform privado.conferir_esporte(p_esporte, p_sistema);
  perform 1 from public.academias where id = p_academia for update;
  -- Segura as trilhas: ninguém registra uma graduação no meio da troca.
  perform 1 from public.niveis where academia_id = p_academia for update;
  if exists (select 1 from public.graduacoes where academia_id = p_academia) then raise exception 'Já há alunos graduados nesta academia. Para outro esporte, crie outra academia.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.video_niveis where academia_id = p_academia) then raise exception 'Há vídeos ligados à graduação atual. Libere-os para todos antes de trocar.' using errcode = 'P0001'; end if;
  perform set_config('privado.copiando', 'sim', true);
  delete from public.niveis where academia_id = p_academia;
  delete from public.trilhas where academia_id = p_academia;
  update public.academias set esporte = p_esporte, sistema = p_sistema where id = p_academia;
  update public.modalidades set nome = privado.nome_esporte(p_esporte) where academia_id = p_academia returning id into m;
  perform privado.copiar_modelos(p_academia, m);
  perform privado.registrar(p_academia, 'esporte', 'update', null, jsonb_build_object('nome', privado.nome_esporte(p_esporte) || coalesce(', ' || upper(p_sistema), '')));
end $$;

alter function public.meu_acesso() set schema privado;
alter function privado.meu_acesso() rename to meu_acesso_com_pedidos;
create function public.meu_acesso() returns jsonb
language sql stable security definer set search_path = '' as $$
  select r || jsonb_build_object('academias', (select coalesce(jsonb_agg(x || jsonb_build_object('esporte', a.esporte, 'sistema', a.sistema) order by o), '[]')
    from jsonb_array_elements(r -> 'academias') with ordinality v(x, o) join public.academias a on a.id = (x ->> 'id')::uuid))
  from privado.meu_acesso_com_pedidos() r;
$$;

drop function public.central_academias();
create function public.central_academias()
returns table (id uuid, nome text, cidade text, telefone text, cnpj text, situacao public.situacao_academia, demonstracao boolean, criado_em timestamptz,
  donos jsonb, unidades bigint, equipe bigint, alunos bigint, pessoas bigint, ativas bigint, ultimo_acesso timestamptz, esporte public.esporte)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_admin() then raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501'; end if;
  return query select a.id, a.nome, a.cidade, a.telefone, a.cnpj, a.situacao, a.demonstracao, a.criado_em,
    (select coalesce(jsonb_agg(jsonb_build_object('nome', c.nome, 'email', c.email) order by v.criado_em), '[]') from public.vinculos v
      join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel = 'dono' join public.contas c on c.id = v.conta_id where v.academia_id = a.id and v.ativo),
    (select count(*) from public.unidades u where u.academia_id = a.id and u.ativa),
    (select count(*) from public.vinculos v where v.academia_id = a.id and v.ativo
      and exists (select 1 from public.vinculo_papeis vp where vp.vinculo_id = v.id and vp.papel not in ('aluno', 'responsavel'))),
    (select count(*) from public.alunos al where al.academia_id = a.id and al.situacao = 'ativo'),
    (select count(*) from public.vinculos v where v.academia_id = a.id and v.ativo),
    (select count(*) from public.acessos x join public.vinculos v on v.academia_id = x.academia_id and v.conta_id = x.conta_id where x.academia_id = a.id and v.ativo and x.ultimo_em > now() - interval '30 days'),
    (select max(x.ultimo_em) from public.acessos x where x.academia_id = a.id), a.esporte
  from public.academias a order by a.criado_em desc;
end $$;

-- Os textos do servidor que diziam faixa e agora servem aos três esportes.
do $$
declare f record; novo text;
begin
  for f in select * from (values
    ('public.registrar_graduacoes(uuid, jsonb, date, text)', 'informe antes a faixa atual.', 'informe antes a graduação atual.'),
    ('public.registrar_graduacoes(uuid, jsonb, date, text)', 'faixa ou grau não existe.', 'esta graduação não existe.'),
    ('public.informar_faixas(uuid, jsonb)', 'já tem faixa registrada.', 'já tem graduação registrada.'),
    ('public.salvar_nivel(uuid, uuid, jsonb)', 'graus do que isso nesta faixa.', 'graus do que isso.'),
    ('privado.avisar_graduacao()', '''Faixa '' ||', 'case n.esporte when ''muay_thai'' then ''Corda '' else ''Faixa '' end ||')) v(funcao, de, para) loop
    novo := replace(pg_get_functiondef(f.funcao::regprocedure), f.de, f.para);
    if novo = pg_get_functiondef(f.funcao::regprocedure) then raise exception 'texto não encontrado em %', f.funcao; end if;
    execute novo;
  end loop;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text), public.ver_certificado(text), public.ver_experimental(text), public.pedir_experimental(text, jsonb) to anon;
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
