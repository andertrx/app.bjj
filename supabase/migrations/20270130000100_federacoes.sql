-- Registro do aluno em federações: a lista segue o esporte da academia, e cabe mais de uma por aluno.
-- O número é digitado por quem treina ou pela equipe. Nenhuma federação é consultada: quem confere é a academia.

create table public.federacoes (
  id text primary key,
  esporte public.esporte not null,
  sigla text,
  nome text not null,
  -- Vazio: nacional ou internacional.
  uf text check (uf ~ '^[A-Z]{2}$'),
  ordem integer not null,
  unique (esporte, ordem)
);
-- Fontes: judô, relatório anual de 2025 da CBJ; jiu-jitsu, as que a Wikipédia lista com site próprio, e páginas das estaduais da BA, PE e SE;
-- muay thai, sites das entidades (há várias confederações que não se reconhecem, e nenhuma lista única das estaduais).
insert into public.federacoes (id, esporte, sigla, nome, uf, ordem) values
  ('jj_ibjjf', 'jiu_jitsu', 'IBJJF', 'International Brazilian Jiu-Jitsu Federation', null, 1),
  ('jj_cbjj', 'jiu_jitsu', 'CBJJ', 'Confederação Brasileira de Jiu-Jitsu', null, 2),
  ('jj_ajp', 'jiu_jitsu', 'AJP', 'Abu Dhabi Jiu-Jitsu Pro', null, 3),
  ('jj_sjjif', 'jiu_jitsu', 'SJJIF', 'Sport Jiu-Jitsu International Federation', null, 4),
  ('jj_cbjje', 'jiu_jitsu', 'CBJJE', 'Confederação Brasileira de Jiu-Jitsu Esportivo', null, 5),
  ('jj_cbjjd', 'jiu_jitsu', 'CBJJD', 'Confederação Brasileira de Jiu-Jitsu Desportivo', null, 6),
  ('jj_cbjjo', 'jiu_jitsu', 'CBJJO', 'Confederação Brasileira de Jiu-Jitsu Olímpico', null, 7),
  ('jj_cbjji', 'jiu_jitsu', 'CBJJI', 'Confederação Brasileira de Jiu-Jitsu Internacional', null, 8),
  ('jj_cjjb', 'jiu_jitsu', 'CJJB', 'Confederação de Jiu-Jitsu Brasileiro', null, 9),
  ('jj_facjje', 'jiu_jitsu', 'FACJJE', 'Federação Acreana de Jiu-Jitsu Esportivo', 'AC', 10),
  ('jj_faljj', 'jiu_jitsu', 'FALJJ', 'Federação Alagoana de Jiu-Jitsu', 'AL', 11),
  ('jj_fajjo', 'jiu_jitsu', 'FAJJO', 'Federação Amazonense de Jiu-Jitsu Olímpico', 'AM', 12),
  ('jj_fbjj', 'jiu_jitsu', 'FBJJ', 'Federação Baiana de Jiu-Jitsu', 'BA', 13),
  ('jj_fbjjmma', 'jiu_jitsu', 'FBJJMMA', 'Federação Baiana de Jiu-Jitsu e MMA', 'BA', 14),
  ('jj_fbjjo', 'jiu_jitsu', 'FBJJO', 'Federação Baiana de Jiu-Jitsu Olímpico', 'BA', 15),
  ('jj_fjjd_es', 'jiu_jitsu', 'FJJD-ES', 'Federação de Jiu-Jitsu Desportivo do Espírito Santo', 'ES', 16),
  ('jj_fgjj', 'jiu_jitsu', 'FGJJ', 'Federação Goiana de Jiu-Jitsu', 'GO', 17),
  ('jj_fmjj', 'jiu_jitsu', 'FMJJ', 'Federação Mineira de Jiu-Jitsu', 'MG', 18),
  ('jj_lmjj', 'jiu_jitsu', 'LMJJ', 'Liga Mineira de Jiu-Jitsu', 'MG', 19),
  ('jj_fsmjj', 'jiu_jitsu', 'FSMJJ', 'Federação Sul-Mato-Grossense de Jiu-Jitsu', 'MS', 20),
  ('jj_fjjdmt', 'jiu_jitsu', 'FJJDMT', 'Federação de Jiu-Jitsu Desportivo de Mato Grosso', 'MT', 21),
  ('jj_fjjp', 'jiu_jitsu', 'FJJP', 'Federação de Jiu-Jitsu do Pará', 'PA', 22),
  ('jj_fjjpe', 'jiu_jitsu', 'FJJPE', 'Federação de Jiu-Jitsu do Estado de Pernambuco', 'PE', 23),
  ('jj_fjjpr', 'jiu_jitsu', 'FJJPR', 'Federação de Jiu-Jitsu do Paraná', 'PR', 24),
  ('jj_fjjrio', 'jiu_jitsu', 'FJJRio', 'Federação de Jiu-Jitsu do Estado do Rio de Janeiro', 'RJ', 25),
  ('jj_fjjd_rio', 'jiu_jitsu', 'FJJD-Rio', 'Federação de Jiu-Jitsu Desportivo do Rio de Janeiro', 'RJ', 26),
  ('jj_fjje_rio', 'jiu_jitsu', 'FJJE-Rio', 'Federação de Jiu-Jitsu Esportivo do Rio de Janeiro', 'RJ', 27),
  ('jj_ferjji', 'jiu_jitsu', 'FERJJI', 'Federação do Estado do Rio de Janeiro de Jiu-Jitsu', 'RJ', 28),
  ('jj_fjjrs', 'jiu_jitsu', 'FJJRS', 'Federação de Jiu-Jitsu do Rio Grande do Sul', 'RS', 29),
  ('jj_fsjjrs', 'jiu_jitsu', 'FSJJRS', 'Federação Sport Jiu-Jitsu do Estado do Rio Grande do Sul', 'RS', 30),
  ('jj_fesc_jje', 'jiu_jitsu', 'FESC-JJE', 'Federação do Estado de Santa Catarina de Jiu-Jitsu Esportivo', 'SC', 31),
  ('jj_fcjj', 'jiu_jitsu', 'FCJJ', 'Federação Catarinense de Jiu-Jitsu', 'SC', 32),
  ('jj_fjj_sc', 'jiu_jitsu', 'FJJ-SC', 'Federação de Jiu-Jitsu de Santa Catarina', 'SC', 33),
  ('jj_fejj_se', 'jiu_jitsu', 'FEJJ-SE', 'Federação Estadual de Jiu-Jitsu de Sergipe', 'SE', 34),
  ('jj_fpjj', 'jiu_jitsu', 'FPJJ', 'Federação Paulista de Jiu-Jitsu', 'SP', 35),
  ('jj_fpjji', 'jiu_jitsu', 'FPJJI', 'Federação Paulista de Jiu-Jitsu Internacional', 'SP', 36),
  ('judo_cbj', 'judo', 'CBJ', 'Confederação Brasileira de Judô', null, 1),
  ('judo_ac', 'judo', null, 'Federação de Judô do Estado do Acre', 'AC', 2),
  ('judo_al', 'judo', null, 'Federação Alagoana de Judô', 'AL', 3),
  ('judo_am', 'judo', null, 'Federação de Judô do Amazonas', 'AM', 4),
  ('judo_ap', 'judo', null, 'Federação Amapaense de Judô', 'AP', 5),
  ('judo_ba', 'judo', null, 'Federação Baiana de Judô', 'BA', 6),
  ('judo_ce', 'judo', null, 'Federação Cearense de Judô', 'CE', 7),
  ('judo_df', 'judo', null, 'Federação Metropolitana de Judô', 'DF', 8),
  ('judo_es', 'judo', null, 'Federação Espírito-Santense de Judô', 'ES', 9),
  ('judo_go', 'judo', null, 'Federação Goiana de Judô', 'GO', 10),
  ('judo_ma', 'judo', null, 'Federação Maranhense de Judô', 'MA', 11),
  ('judo_mg', 'judo', null, 'Federação Mineira de Judô', 'MG', 12),
  ('judo_ms', 'judo', null, 'Federação de Judô do Mato Grosso do Sul', 'MS', 13),
  ('judo_mt', 'judo', null, 'Federação Mato-Grossense de Judô', 'MT', 14),
  ('judo_pa', 'judo', null, 'Federação Paraense de Judô', 'PA', 15),
  ('judo_pb', 'judo', null, 'Federação Paraibana de Judô', 'PB', 16),
  ('judo_pe', 'judo', null, 'Federação Pernambucana de Judô', 'PE', 17),
  ('judo_pi', 'judo', null, 'Federação Piauiense de Judô', 'PI', 18),
  ('judo_pr', 'judo', null, 'Federação Paranaense de Judô', 'PR', 19),
  ('judo_rj', 'judo', null, 'Federação de Judô do Estado do Rio de Janeiro', 'RJ', 20),
  ('judo_rn', 'judo', null, 'Federação de Judô do Estado do Rio Grande do Norte', 'RN', 21),
  ('judo_ro', 'judo', null, 'Federação de Judô de Rondônia', 'RO', 22),
  ('judo_rr', 'judo', null, 'Federação de Judô do Estado de Roraima', 'RR', 23),
  ('judo_rs', 'judo', null, 'Federação Gaúcha de Judô', 'RS', 24),
  ('judo_sc', 'judo', null, 'Federação Catarinense de Judô', 'SC', 25),
  ('judo_se', 'judo', null, 'Federação Sergipana de Judô', 'SE', 26),
  ('judo_sp', 'judo', null, 'Federação Paulista de Judô', 'SP', 27),
  ('judo_to', 'judo', null, 'Federação de Judô do Estado do Tocantins', 'TO', 28),
  ('mt_cbmtt', 'muay_thai', 'CBMTT', 'Confederação Brasileira de Muaythai Tradicional', null, 1),
  ('mt_cbmt', 'muay_thai', 'CBMT', 'Confederação Brasileira de Muay Thai', null, 2),
  ('mt_cmtb', 'muay_thai', 'CMTB', 'Confederação de Muay Thai do Brasil', null, 3),
  ('mt_cbm', 'muay_thai', 'CBM', 'Confederação do Brasil de Muaythai e Kickboxing', null, 4),
  ('mt_ifma', 'muay_thai', 'IFMA', 'International Federation of Muaythai Associations', null, 5),
  ('mt_wmc', 'muay_thai', 'WMC', 'World Muaythai Council', null, 6),
  ('mt_wmo', 'muay_thai', 'WMO', 'World Muaythai Organization', null, 7),
  ('mt_fdfmtt', 'muay_thai', 'FDFMTT', 'Federação do Distrito Federal de Muaythai Tradicional', 'DF', 8),
  ('mt_fmtt_go', 'muay_thai', 'FMTT-GO', 'Federação de Muaythai Tradicional do Estado de Goiás', 'GO', 9),
  ('mt_fespmtt', 'muay_thai', 'FESPMTT', 'Federação do Estado de São Paulo de Muaythai Tradicional', 'SP', 10);

create table public.registros_federacao (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  aluno_id uuid not null,
  federacao_id text references public.federacoes (id),
  outra text check (char_length(outra) between 2 and 80),
  numero text check (char_length(numero) between 1 and 40),
  validade date,
  conferido_em timestamptz,
  conferido_por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  check (num_nonnulls(federacao_id, outra) = 1),
  check (conferido_em is null or numero is not null)
);
create unique index registros_federacao_uma on public.registros_federacao (aluno_id, federacao_id) where federacao_id is not null;
create unique index registros_federacao_outra on public.registros_federacao (aluno_id, lower(outra)) where outra is not null;
create index on public.registros_federacao (academia_id, aluno_id);
create index on public.registros_federacao (federacao_id);
create index on public.registros_federacao (conferido_por);

alter table public.federacoes enable row level security;
alter table public.federacoes force row level security;
alter table public.registros_federacao enable row level security;
alter table public.registros_federacao force row level security;
revoke all on public.federacoes, public.registros_federacao from public, anon, authenticated;
create trigger auditar after insert or update or delete on public.registros_federacao for each row execute function privado.auditar_pessoa();

-- ---------------------------------------------------------------- telas

-- Quem vê a ficha vê os registros: a equipe com acesso a alunos, a própria pessoa e quem responde por ela.
create function public.ver_federacoes(p_aluno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos; hj date;
begin
  if privado.acompanha(p_aluno) then select * into a from public.alunos where id = p_aluno and removido_em is null; end if;
  if a.id is null then a := privado.aluno_para(p_aluno, 'alunos.ver'); end if;
  hj := privado.hoje(a.academia_id);
  return jsonb_build_object(
    'pode_editar', privado.cuida(a.id) or privado.tem_permissao(a.academia_id, 'alunos.editar'),
    'pode_conferir', privado.tem_permissao(a.academia_id, 'alunos.editar'),
    'registros', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'federacao', r.federacao_id, 'outra', r.outra, 'sigla', f.sigla, 'nome', coalesce(f.nome, r.outra), 'uf', f.uf, 'numero', r.numero, 'validade', r.validade,
        'prazo', case when r.validade < hj then 'vencido' when r.validade <= hj + 30 then 'vencendo' end, 'conferido_em', r.conferido_em) order by f.ordem nulls last, r.criado_em), '[]')
      from public.registros_federacao r left join public.federacoes f on f.id = r.federacao_id where r.aluno_id = a.id),
    'opcoes', (select jsonb_agg(jsonb_build_object('id', f.id, 'sigla', f.sigla, 'nome', f.nome, 'uf', f.uf) order by f.ordem)
      from public.federacoes f where f.esporte = (select esporte from public.academias where id = a.academia_id)));
end $$;

create function public.salvar_federacao(p_aluno uuid, p_id uuid, p_dados jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a public.alunos;
  fed text := privado.texto(p_dados, 'federacao');
  out_ text := privado.texto(p_dados, 'outra');
  num text := privado.texto(p_dados, 'numero');
  val date;
  esp public.esporte;
  novo uuid;
begin
  val := privado.texto(p_dados, 'validade')::date;
  if privado.cuida(p_aluno) then select * into a from public.alunos where id = p_aluno and removido_em is null; end if;
  if a.id is null then a := privado.aluno_para(p_aluno, 'alunos.editar'); end if;
  -- Trava o aluno: dois cadastros ao mesmo tempo não passam do limite.
  perform 1 from public.alunos where id = a.id for no key update;
  select esporte into esp from public.academias where id = a.academia_id;
  if fed is null and out_ is null then raise exception 'Escolha a federação.' using errcode = 'P0001'; end if;
  if fed is not null then
    out_ := null;
    -- Um registro antigo continua podendo ser corrigido, mesmo se a academia trocou de esporte.
    if not exists (select 1 from public.federacoes f where f.id = fed and (f.esporte = esp or exists (select 1 from public.registros_federacao r where r.id = p_id and r.aluno_id = a.id and r.federacao_id = fed))) then
      raise exception 'Esta federação não é do esporte da academia.' using errcode = 'P0001';
    end if;
  else
    if char_length(out_) not between 2 and 80 then raise exception 'Escreva o nome da federação, com até 80 letras.' using errcode = 'P0001'; end if;
    -- Quem escreve à mão uma federação que já está na lista fica com a da lista.
    select f.id into fed from public.federacoes f where f.esporte = esp and lower(extensions.unaccent(out_)) in (lower(f.sigla), lower(extensions.unaccent(f.nome))) limit 1;
    if fed is not null then out_ := null; end if;
  end if;
  if char_length(num) > 40 then raise exception 'O número pode ter até 40 caracteres.' using errcode = 'P0001'; end if;
  if val not between '2000-01-01' and privado.hoje(a.academia_id) + 3660 then raise exception 'Confira a validade.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.registros_federacao r where r.aluno_id = a.id and r.id is distinct from p_id and (r.federacao_id = fed or lower(r.outra) = lower(out_))) then
    raise exception 'Esta federação já está no cadastro.' using errcode = 'P0001';
  end if;
  if p_id is null then
    if (select count(*) from public.registros_federacao where aluno_id = a.id) >= 10 then raise exception 'Cabem até 10 federações por aluno.' using errcode = 'P0001'; end if;
    insert into public.registros_federacao (academia_id, aluno_id, federacao_id, outra, numero, validade) values (a.academia_id, a.id, fed, out_, num, val) returning id into novo;
  else
    -- Mudou alguma coisa: a academia precisa conferir de novo.
    update public.registros_federacao r set federacao_id = fed, outra = out_, numero = num, validade = val,
      conferido_em = case when (r.federacao_id, r.outra, r.numero, r.validade) is not distinct from (fed, out_, num, val) then r.conferido_em end,
      conferido_por = case when (r.federacao_id, r.outra, r.numero, r.validade) is not distinct from (fed, out_, num, val) then r.conferido_por end
    where r.id = p_id and r.aluno_id = a.id returning r.id into novo;
    if novo is null then raise exception 'Este registro não existe mais.' using errcode = 'P0001'; end if;
  end if;
  return novo;
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Data inválida.' using errcode = 'P0001';
end $$;

create function public.remover_federacao(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare al uuid := (select aluno_id from public.registros_federacao where id = p_id);
begin
  if privado.cuida(al) is not true then perform privado.aluno_para(al, 'alunos.editar'); end if;
  delete from public.registros_federacao where id = p_id;
end $$;

-- O número vai junto: se o aluno trocou enquanto a equipe olhava, a marca não cai no número errado.
create function public.conferir_federacao(p_id uuid, p_numero text, p_conferido boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.aluno_para((select aluno_id from public.registros_federacao where id = p_id), 'alunos.editar');
  update public.registros_federacao set conferido_em = case when p_conferido then now() end, conferido_por = case when p_conferido then auth.uid() end where id = p_id and numero = p_numero;
  if not found then raise exception 'O número mudou. Confira de novo.' using errcode = 'P0001'; end if;
end $$;

-- ---------------------------------------------------------------- exclusão, meus dados e histórico

create function privado.limpar_federacoes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.registros_federacao where aluno_id = new.id;
  return null;
end $$;
create trigger limpar_federacoes after update of removido_em on public.alunos for each row when (old.removido_em is null and new.removido_em is not null) execute function privado.limpar_federacoes();

alter function public.exportar_meus_dados() set schema privado;
alter function privado.exportar_meus_dados() rename to exportar_com_contatos;
create function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_contatos() || jsonb_build_object('federacoes', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'aluno', privado.nome_de(p.id), 'federacao', coalesce(f.nome, r.outra), 'numero', r.numero, 'validade', r.validade, 'conferido_em', r.conferido_em) order by r.criado_em), '[]')
    from public.registros_federacao r join public.pessoas p on p.id = r.aluno_id join public.academias ac on ac.id = r.academia_id left join public.federacoes f on f.id = r.federacao_id
    where (p.conta_id = (select auth.uid()) and not privado.menor(p.id)) or privado.cuida(p.id)));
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
      when a.tabela in ('pessoas', 'pessoa_privado', 'alunos', 'responsabilidades', 'turma_alunos', 'matriculas', 'aluno_saude', 'aluno_documentos', 'acessos_pessoa', 'exclusoes', 'graduacoes', 'contratos', 'cobrancas', 'pagamentos', 'estornos', 'comprovantes', 'cartoes_salvos', 'evento_inscricoes', 'competicao_resultados', 'registros_federacao')
        then case when ve_alunos then coalesce((select coalesce(p.nome_social, p.nome) from public.pessoas p where p.id::text = a.alvo and p.academia_id = p_academia), 'pessoa removida') else 'uma pessoa' end
      else a.alvo end,
    a.antes, a.depois, a.criado_em
  from public.auditoria a left join public.contas c on c.id = a.conta_id
  where a.academia_id = p_academia and (p_antes_de is null or a.id < p_antes_de)
  order by a.id desc limit 50;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text), public.ver_certificado(text), public.ver_experimental(text), public.pedir_experimental(text, jsonb), public.precos_publicos() to anon;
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
