-- Fase 4.3: Pix, boleto e cartão pelo Asaas. Cada academia usa a própria conta; o dinheiro vai direto para ela.
-- As funções servidor_* só respondem às funções de servidor (Edge Functions), nunca ao app.
-- Número, validade e código do cartão nunca passam por aqui: são digitados na página do Asaas.

create extension if not exists pg_net;

create type public.ambiente_provedor as enum ('teste', 'producao');
create type public.situacao_provedor as enum ('criando', 'aberta', 'a_cancelar', 'cancelada', 'paga');
create type public.tipo_pendencia as enum ('pago_em_dobro', 'valor_menor', 'contestada', 'estorno_negado', 'avisos_parados', 'chave_recusada');

create table public.contas_provedor (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  ambiente public.ambiente_provedor not null,
  externa text not null check (char_length(externa) between 3 and 100), -- a conta no Asaas
  titular text check (char_length(titular) <= 200),
  aprovada boolean not null default false,
  chave_id uuid, -- no cofre; some ao desligar
  aviso_hash text, -- só o resumo do código que o Asaas envia nos avisos
  aviso_externo text,
  ultimo_aviso timestamptz,
  saude_em timestamptz, -- última vez que conferimos a chave e os avisos
  ligada_em timestamptz not null default now(),
  desligada_em timestamptz,
  check ((desligada_em is null) = (chave_id is not null)),
  unique (academia_id, id),
  unique (academia_id, ambiente, externa)
);
create unique index uma_conta_ligada on public.contas_provedor (academia_id) where desligada_em is null;

create table public.clientes_provedor (
  conta_id uuid not null,
  academia_id uuid not null,
  pessoa_id uuid not null,
  externo text not null,
  primary key (conta_id, pessoa_id),
  foreign key (academia_id, conta_id) references public.contas_provedor (academia_id, id),
  foreign key (academia_id, pessoa_id) references public.pessoas (academia_id, id) on delete cascade
);

create table public.cobrancas_provedor (
  id uuid primary key default gen_random_uuid(), -- vai ao Asaas como referência: se a resposta se perder, achamos por ela
  academia_id uuid not null,
  conta_id uuid not null,
  cobranca_id uuid not null,
  externo text,
  situacao public.situacao_provedor not null default 'criando',
  valor integer check (valor > 0),
  vencimento date,
  link text,
  pix text,
  linha text,
  boleto text,
  criado_em timestamptz not null default now(),
  tentado_em timestamptz not null default now(),
  conferido_em timestamptz,
  cartao_tentativas smallint not null default 0,
  cartao_proxima date,
  estorno_valor integer,
  estorno_motivo text,
  estorno_por uuid references public.contas (id) on delete set null,
  estorno_em timestamptz,
  foreign key (academia_id, conta_id) references public.contas_provedor (academia_id, id),
  foreign key (academia_id, cobranca_id) references public.cobrancas (academia_id, id),
  check (situacao in ('criando', 'cancelada') or externo is not null),
  unique (academia_id, id),
  unique (conta_id, externo)
);
-- Uma cobrança nunca tem dois pagamentos abertos ao mesmo tempo.
create unique index um_online_aberto on public.cobrancas_provedor (cobranca_id) where situacao in ('criando', 'aberta', 'a_cancelar');
create index on public.cobrancas_provedor (conta_id, situacao, conferido_em);

alter table public.pagamentos add column provedor_id uuid, add column tarifa integer not null default 0 check (tarifa >= 0),
  add foreign key (academia_id, provedor_id) references public.cobrancas_provedor (academia_id, id);
create unique index uma_baixa_por_online on public.pagamentos (provedor_id) where provedor_id is not null;

-- Autorização de quem paga para usar o mesmo cartão nas próximas mensalidades. Guarda só o código do Asaas, a bandeira e o final.
create table public.cartoes_salvos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  conta_id uuid not null,
  pessoa_id uuid not null,
  codigo text,
  bandeira text check (char_length(bandeira) <= 30),
  final text check (final ~ '^[0-9]{4}$'),
  autorizado_em timestamptz not null default now(),
  removido_em timestamptz,
  foreign key (academia_id, conta_id) references public.contas_provedor (academia_id, id),
  foreign key (academia_id, pessoa_id) references public.pessoas (academia_id, id) on delete cascade,
  check (removido_em is null or codigo is null)
);
create unique index um_cartao on public.cartoes_salvos (pessoa_id) where removido_em is null;

-- Cada aviso entra uma vez. Guarda o mínimo: sem nome, CPF nem dados do cartão.
create table public.eventos_provedor (
  conta_id uuid not null references public.contas_provedor (id),
  evento text not null check (char_length(evento) <= 200),
  academia_id uuid not null references public.academias (id),
  tipo text not null check (char_length(tipo) <= 80),
  externo text,
  recebido_em timestamptz not null default now(),
  primary key (conta_id, evento)
);

create table public.pendencias_provedor (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  tipo public.tipo_pendencia not null,
  chave text not null, -- o que gerou: não repete enquanto estiver aberta
  cobranca_id uuid,
  valor integer,
  criado_em timestamptz not null default now(),
  resolvida_em timestamptz,
  resolvida_por uuid references public.contas (id) on delete set null,
  nota text check (char_length(nota) <= 300),
  foreign key (academia_id, cobranca_id) references public.cobrancas (academia_id, id)
);
create unique index pendencia_unica on public.pendencias_provedor (academia_id, tipo, chave) where resolvida_em is null;

do $$
declare t text;
begin
  foreach t in array array['contas_provedor', 'clientes_provedor', 'cobrancas_provedor', 'cartoes_salvos', 'eventos_provedor', 'pendencias_provedor'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
create function privado.nao_muda() returns trigger
language plpgsql set search_path = '' as $$ begin raise exception 'Aviso do provedor não pode ser alterado.' using errcode = '42501'; end $$;
create trigger nao_muda before update or delete on public.eventos_provedor for each row execute function privado.nao_muda();

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values ('provedor.conectar', 'Financeiro', 'Conectar a conta do Asaas', 'Receber por Pix, boleto e cartão', 59);
insert into public.permissoes_padrao (papel, permissao, modo) values ('dono', 'provedor.conectar', 'sempre');

-- ---------------------------------------------------------------- regras internas

create function privado.so_servidor() returns void
language plpgsql stable set search_path = '' as $$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then perform privado.negar(); end if;
end $$;
create function privado.conta_ligada(p_academia uuid) returns public.contas_provedor
language sql stable security definer set search_path = '' as $$ select * from public.contas_provedor where academia_id = p_academia and desligada_em is null $$;
create function privado.pendencia(p_academia uuid, p_tipo public.tipo_pendencia, p_chave text, p_cobranca uuid, p_valor integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.pendencias_provedor (academia_id, tipo, chave, cobranca_id, valor)
  select p_academia, p_tipo, p_chave, p_cobranca, p_valor where not exists (select 1 from public.pendencias_provedor where academia_id = p_academia and tipo = p_tipo and chave = p_chave and p_tipo not in ('avisos_parados', 'chave_recusada'))
  on conflict (academia_id, tipo, chave) where resolvida_em is null do nothing;
$$;
-- Baixa manual ou cancelamento com pagamento online aberto deixaria a pessoa pagar duas vezes.
create function privado.sem_online(p_cobranca uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.cobrancas_provedor where cobranca_id = p_cobranca and situacao in ('criando', 'aberta')) then
    raise exception 'Há um pagamento online aberto. Encerre o pagamento online antes.' using errcode = 'P0001';
  end if;
end $$;
create function privado.estorna_online(p public.pagamentos) returns boolean
language sql stable security definer set search_path = '' as $$
  select p.provedor_id is not null and p.forma in ('pix', 'cartao_credito', 'cartao_debito')
    and exists (select 1 from public.cobrancas_provedor x join public.contas_provedor k on k.id = x.conta_id where x.id = p.provedor_id and k.desligada_em is null);
$$;
-- O link, o Pix e o boleto só valem enquanto o valor e a data não mudaram.
create function privado.online_de(c public.cobrancas) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'disponivel', k.id is not null and c.situacao = 'aberta' and (c.valor + e.multa + e.juros) >= 500,
    'teste', k.ambiente = 'teste',
    'aberto', (select jsonb_build_object('link', x.link, 'pix', x.pix, 'linha', x.linha, 'boleto', x.boleto, 'valor', x.valor, 'vencimento', x.vencimento,
        'atual', x.situacao = 'aberta' and x.valor = c.valor + e.multa + e.juros and x.vencimento >= privado.hoje(c.academia_id), 'falhas_cartao', x.cartao_tentativas)
      from public.cobrancas_provedor x where x.cobranca_id = c.id and x.situacao in ('criando', 'aberta')),
    'estornando', (select x.estorno_valor from public.cobrancas_provedor x where x.cobranca_id = c.id and x.estorno_em is not null limit 1))
  from privado.encargos(c, privado.hoje(c.academia_id)) e left join public.contas_provedor k on k.academia_id = c.academia_id and k.desligada_em is null;
$$;
-- Cobrança cancelada por qualquer caminho também sai do Asaas, na próxima passada do agendador.
create function privado.online_ao_cancelar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cobrancas_provedor set situacao = (case when externo is null then 'cancelada' else 'a_cancelar' end)::public.situacao_provedor where cobranca_id = new.id and situacao in ('criando', 'aberta');
  return null;
end $$;
create trigger online_ao_cancelar after update of situacao on public.cobrancas for each row when (new.situacao = 'cancelada' and old.situacao <> 'cancelada') execute function privado.online_ao_cancelar();
-- Quem exclui a conta do app deixa de ter cartão guardado.
create function privado.cartao_ao_sair() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cartoes_salvos set removido_em = now(), codigo = null where pessoa_id = new.id and removido_em is null;
  return null;
end $$;
create trigger cartao_ao_sair after update of conta_id on public.pessoas for each row when (old.conta_id is not null and new.conta_id is distinct from old.conta_id) execute function privado.cartao_ao_sair();

-- ---------------------------------------------------------------- o que o app chama

-- Confere, com a permissão de quem está logado, se pode pedir algo ao Asaas. Devolve a academia.
create function public.autorizar_online(p_cobranca uuid, p_acao text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare c public.cobrancas; ok boolean := false;
begin
  select * into c from public.cobrancas where id = p_cobranca;
  if c.id is null or not coalesce(privado.eh_membro(c.academia_id), false) then perform privado.negar(); end if;
  ok := case p_acao
    when 'pagar' then privado.paga(c.pagador_id) or privado.tem_permissao(c.academia_id, 'cobrancas.ver')
    when 'liberar' then privado.tem_permissao(c.academia_id, 'cobrancas.receber') or privado.tem_permissao(c.academia_id, 'cobrancas.cancelar')
    when 'estornar' then privado.tem_permissao(c.academia_id, 'cobrancas.estornar') else false end;
  if ok is not true then perform privado.negar(); end if;
  return c.academia_id;
end $$;
create function public.autorizar_conexao(p_academia uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'provedor.conectar');
  return (select demonstracao from public.academias where id = p_academia);
end $$;

-- A chave nunca volta para a tela.
create function public.ver_provedor(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare k public.contas_provedor;
begin
  perform privado.exigir_permissao(p_academia, 'provedor.conectar');
  k := privado.conta_ligada(p_academia);
  return jsonb_build_object('demonstracao', (select demonstracao from public.academias where id = p_academia),
    'conta', case when k.id is not null then jsonb_build_object('ambiente', k.ambiente, 'titular', k.titular, 'aprovada', k.aprovada, 'ligada_em', k.ligada_em, 'ultimo_aviso', k.ultimo_aviso,
      'abertas', (select count(*) from public.cobrancas_provedor where conta_id = k.id and situacao in ('criando', 'aberta', 'a_cancelar')),
      'cartoes', (select count(*) from public.cartoes_salvos where conta_id = k.id and codigo is not null),
      'problema', (select tipo from public.pendencias_provedor where academia_id = p_academia and resolvida_em is null and tipo in ('chave_recusada', 'avisos_parados') order by tipo desc limit 1)) end);
end $$;

create function public.ver_pendencias(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'cobrancas.ver');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'tipo', d.tipo, 'valor', d.valor, 'em', d.criado_em, 'cobranca', d.cobranca_id, 'numero', c.numero, 'pagador', case when c.id is not null then privado.nome_de(c.pagador_id) end) order by d.criado_em), '[]')
    from public.pendencias_provedor d left join public.cobrancas c on c.id = d.cobranca_id where d.academia_id = p_academia and d.resolvida_em is null);
end $$;
create function public.resolver_pendencia(p_pendencia uuid, p_nota text) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.pendencias_provedor;
begin
  select * into d from public.pendencias_provedor where id = p_pendencia for update;
  if d.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(d.academia_id, 'cobrancas.receber');
  if d.resolvida_em is not null then raise exception 'Este aviso já foi resolvido.' using errcode = 'P0001'; end if;
  if char_length(coalesce(btrim(p_nota), '')) < 5 then raise exception 'Escreva como foi resolvido.' using errcode = 'P0001'; end if;
  update public.pendencias_provedor set resolvida_em = now(), resolvida_por = auth.uid(), nota = btrim(p_nota) where id = d.id;
  perform privado.registrar(d.academia_id, 'pendencias_provedor', 'update', d.tipo::text, jsonb_build_object('numero', (select numero from public.cobrancas where id = d.cobranca_id)));
end $$;

create function public.ver_meu_cartao(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(privado.eh_membro(p_academia), false) then perform privado.negar(); end if;
  return jsonb_build_object('disponivel', (privado.conta_ligada(p_academia)).id is not null,
    'cartao', (select jsonb_build_object('bandeira', r.bandeira, 'final', r.final, 'ativo', r.codigo is not null) from public.cartoes_salvos r join public.pessoas p on p.id = r.pessoa_id where p.academia_id = p_academia and p.conta_id = auth.uid() and r.removido_em is null));
end $$;
create function public.autorizar_cartao(p_academia uuid, p_ligado boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p uuid := (select id from public.pessoas where academia_id = p_academia and conta_id = auth.uid()); k public.contas_provedor := privado.conta_ligada(p_academia); mudou boolean := false;
begin
  if p is null or not coalesce(privado.eh_membro(p_academia), false) then perform privado.negar(); end if;
  if p_ligado then
    if k.id is null then raise exception 'A academia ainda não recebe por cartão no app.' using errcode = 'P0001'; end if;
    insert into public.cartoes_salvos (academia_id, conta_id, pessoa_id) values (p_academia, k.id, p) on conflict (pessoa_id) where removido_em is null do nothing;
  else
    update public.cartoes_salvos set removido_em = now(), codigo = null where pessoa_id = p and removido_em is null;
  end if;
  mudou := found;
  if mudou then perform privado.registrar(p_academia, 'cartoes_salvos', case when p_ligado then 'insert' else 'delete' end, p::text, '{}'); end if;
end $$;

-- Quem paga informa o próprio CPF, exigido pelo Asaas, só se ainda não houver um cadastrado.
create function public.informar_meu_cpf(p_academia uuid, p_cpf text) returns void
language plpgsql security definer set search_path = '' as $$
declare p uuid := (select id from public.pessoas where academia_id = p_academia and conta_id = auth.uid()); n text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
begin
  if p is null or not coalesce(privado.eh_membro(p_academia), false) then perform privado.negar(); end if;
  if not privado.cpf_valido(n) then raise exception 'CPF inválido. Confira os números.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.pessoa_privado where academia_id = p_academia and cpf = n and pessoa_id <> p) then raise exception 'Não foi possível usar este CPF. Fale com a academia.' using errcode = 'P0001'; end if;
  insert into public.pessoa_privado (pessoa_id, academia_id, cpf) values (p, p_academia, n) on conflict (pessoa_id) do update set cpf = excluded.cpf where public.pessoa_privado.cpf is null;
  if not found then raise exception 'Já há um CPF no seu cadastro. Para mudar, fale com a academia.' using errcode = 'P0001'; end if;
end $$;

-- ---------------------------------------------------------------- o que só as funções de servidor chamam

create function public.servidor_conta(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare k public.contas_provedor;
begin
  perform privado.so_servidor();
  k := privado.conta_ligada(p_academia);
  if k.id is null then return null; end if;
  return jsonb_build_object('id', k.id, 'academia', k.academia_id, 'ambiente', k.ambiente, 'externa', k.externa, 'aviso_externo', k.aviso_externo, 'chave', (select decrypted_secret from vault.decrypted_secrets where id = k.chave_id));
end $$;

create function public.servidor_ligar(p_academia uuid, p_usuario uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k public.contas_provedor; s uuid; antiga public.contas_provedor;
begin
  perform privado.so_servidor();
  perform pg_advisory_xact_lock(hashtextextended('provedor' || p_academia, 0));
  if p ->> 'ambiente' = 'producao' and (select demonstracao from public.academias where id = p_academia) then raise exception 'A academia de demonstração só usa o ambiente de teste.' using errcode = 'P0001'; end if;
  antiga := privado.conta_ligada(p_academia);
  if antiga.id is not null and (antiga.ambiente::text <> p ->> 'ambiente' or antiga.externa <> p ->> 'externa') then
    raise exception 'Já existe outra conta ligada. Desligue antes de trocar.' using errcode = 'P0001';
  end if;
  s := vault.create_secret(p ->> 'chave', 'asaas-' || gen_random_uuid(), 'Chave do Asaas de uma academia');
  insert into public.contas_provedor (academia_id, ambiente, externa, titular, aprovada, chave_id, aviso_hash, aviso_externo)
  values (p_academia, (p ->> 'ambiente')::public.ambiente_provedor, p ->> 'externa', p ->> 'titular', (p ->> 'aprovada')::boolean, s, p ->> 'aviso_hash', p ->> 'aviso_externo')
  on conflict (academia_id, ambiente, externa) do update set titular = excluded.titular, aprovada = excluded.aprovada, chave_id = excluded.chave_id, aviso_hash = excluded.aviso_hash, aviso_externo = excluded.aviso_externo, ligada_em = now(), desligada_em = null
  returning * into k;
  if antiga.chave_id is not null then delete from vault.secrets where id = antiga.chave_id; end if;
  update public.pendencias_provedor set resolvida_em = now(), nota = 'Conta ligada de novo' where academia_id = p_academia and tipo in ('chave_recusada', 'avisos_parados') and resolvida_em is null;
  -- O agendador do banco precisa saber onde ficam as funções.
  if not exists (select 1 from vault.secrets where name = 'funcoes_url') then perform vault.create_secret(p ->> 'funcoes', 'funcoes_url');
  else perform vault.update_secret((select id from vault.secrets where name = 'funcoes_url'), p ->> 'funcoes'); end if;
  insert into public.auditoria (academia_id, conta_id, tabela, acao, alvo, depois) values (p_academia, p_usuario, 'contas_provedor', 'insert', k.titular, jsonb_build_object('ambiente', k.ambiente));
  return k.id;
end $$;

create function public.servidor_desligar(p_academia uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.contas_provedor;
begin
  perform privado.so_servidor();
  select * into k from public.contas_provedor where academia_id = p_academia and desligada_em is null for update;
  if k.id is null then return; end if;
  update public.contas_provedor set desligada_em = now(), chave_id = null, aviso_hash = null, aviso_externo = null where id = k.id;
  delete from vault.secrets where id = k.chave_id;
  update public.cobrancas_provedor set situacao = 'cancelada' where conta_id = k.id and situacao in ('criando', 'aberta', 'a_cancelar');
  update public.cobrancas_provedor set estorno_valor = null, estorno_motivo = null, estorno_por = null, estorno_em = null where conta_id = k.id and estorno_em is not null;
  update public.cartoes_salvos set removido_em = now(), codigo = null where conta_id = k.id and removido_em is null;
  insert into public.auditoria (academia_id, conta_id, tabela, acao, alvo, depois) values (p_academia, p_usuario, 'contas_provedor', 'delete', k.titular, jsonb_build_object('ambiente', k.ambiente));
end $$;

-- Reserva o lugar antes de falar com o Asaas: dois cliques juntos não criam duas cobranças.
create function public.servidor_reservar(p_cobranca uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas; k public.contas_provedor; x public.cobrancas_provedor; e record; hj date; nova boolean := false; d record;
begin
  perform privado.so_servidor();
  select * into c from public.cobrancas where id = p_cobranca for update;
  k := privado.conta_ligada(c.academia_id);
  if k.id is null then raise exception 'A academia ainda não recebe pelo app.' using errcode = 'P0001'; end if;
  if c.situacao <> 'aberta' then raise exception 'Esta cobrança não está mais em aberto.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.comprovantes where cobranca_id = c.id and situacao = 'enviado') then raise exception 'Há um comprovante em análise. Espere a academia conferir.' using errcode = 'P0001'; end if;
  hj := privado.hoje(c.academia_id);
  select * into e from privado.encargos(c, hj);
  if c.valor + e.multa + e.juros < 500 then raise exception 'O pagamento pelo app começa em R$ 5,00.' using errcode = 'P0001'; end if;
  select pp.cpf, p.nome into d from public.pessoas p left join public.pessoa_privado pp on pp.pessoa_id = p.id where p.id = c.pagador_id;
  if d.cpf is null then raise exception 'FALTA_CPF' using errcode = 'P0001'; end if;
  select * into x from public.cobrancas_provedor where cobranca_id = c.id and situacao in ('criando', 'aberta', 'a_cancelar') for update;
  if x.id is null then
    insert into public.cobrancas_provedor (academia_id, conta_id, cobranca_id) values (c.academia_id, k.id, c.id) returning * into x;
    nova := true;
  elsif x.situacao = 'criando' then
    if x.tentado_em > now() - interval '20 seconds' then raise exception 'Estamos preparando o pagamento. Tente de novo em instantes.' using errcode = 'P0001'; end if;
    update public.cobrancas_provedor set tentado_em = now() where id = x.id;
  end if;
  return jsonb_build_object('id', x.id, 'nova', nova, 'situacao', x.situacao, 'externo', x.externo, 'atual', x.situacao = 'aberta' and x.valor = c.valor + e.multa + e.juros and x.vencimento >= hj,
    'valor', c.valor + e.multa + e.juros, 'vencimento', greatest(c.vencimento, hj), 'descricao', left((select string_agg(distinct i.descricao, ', ') from public.cobranca_itens i where i.cobranca_id = c.id) || ', cobrança ' || c.numero, 500),
    'pessoa', c.pagador_id, 'cliente', (select externo from public.clientes_provedor where conta_id = k.id and pessoa_id = c.pagador_id), 'nome', d.nome, 'cpf', d.cpf,
    'cartao', (select codigo from public.cartoes_salvos where pessoa_id = c.pagador_id and conta_id = k.id and removido_em is null));
end $$;
create function public.servidor_cliente(p_conta uuid, p_pessoa uuid, p_externo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  insert into public.clientes_provedor (conta_id, academia_id, pessoa_id, externo) select p_conta, academia_id, p_pessoa, p_externo from public.contas_provedor where id = p_conta on conflict (conta_id, pessoa_id) do update set externo = excluded.externo;
end $$;
create function public.servidor_guardar(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  update public.cobrancas_provedor set externo = p ->> 'externo', valor = (p ->> 'valor')::int, vencimento = (p ->> 'vencimento')::date, link = p ->> 'link', pix = p ->> 'pix', linha = p ->> 'linha', boleto = p ->> 'boleto', conferido_em = now(),
    situacao = (case when situacao = 'criando' then 'aberta' when situacao = 'cancelada' then 'a_cancelar' else situacao::text end)::public.situacao_provedor where id = p_id;
end $$;
-- Chamada que falhou com certeza, sem criar nada no Asaas.
create function public.servidor_soltar(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  update public.cobrancas_provedor set situacao = 'cancelada' where id = p_id and situacao = 'criando' and externo is null;
end $$;
create function public.servidor_online(p_cobranca uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  return (select to_jsonb(x) from public.cobrancas_provedor x where x.cobranca_id = p_cobranca order by (x.situacao in ('criando', 'aberta', 'a_cancelar')) desc, x.criado_em desc limit 1);
end $$;
create function public.servidor_abertas(p_conta uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  return (select jsonb_build_object('total', count(*), 'lista', coalesce(jsonb_agg(cobranca_id) filter (where n <= 40), '[]')) from (select cobranca_id, row_number() over (order by criado_em) n from public.cobrancas_provedor where conta_id = p_conta and situacao in ('criando', 'aberta', 'a_cancelar')) q);
end $$;
create function public.servidor_aviso(p_academia uuid, p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  update public.contas_provedor set ultimo_aviso = now() where academia_id = p_academia and desligada_em is null and aviso_hash = p_hash;
  return found;
end $$;
create function public.servidor_repetido(p_conta uuid, p_evento text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  return exists (select 1 from public.eventos_provedor where conta_id = p_conta and evento = p_evento);
end $$;

-- Coração da baixa. Recebe a cobrança como o Asaas a mostra agora, consultada com a chave da academia, e leva o nosso lado ao mesmo estado.
-- Rodar de novo com a mesma informação não muda nada: serve para avisos repetidos, fora de ordem e para a conferência diária.
create function public.servidor_sincronizar(p_conta uuid, p jsonb, p_evento text default null, p_tipo text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare k public.contas_provedor; x public.cobrancas_provedor; c public.cobrancas; pg public.pagamentos; e record; hj date; s text := p ->> 'status'; v integer := round((p ->> 'value')::numeric * 100); em date; fm public.forma_pagamento;
  extra integer; mu integer; volta integer; ja integer; r text := 'sem_mudanca'; pago boolean; cod text := p #>> '{creditCard,creditCardToken}'; contestada boolean;
begin
  perform privado.so_servidor();
  select * into k from public.contas_provedor where id = p_conta;
  select * into x from public.cobrancas_provedor where conta_id = p_conta and (externo = p ->> 'id' or (externo is null and id::text = p ->> 'externalReference'));
  if x.id is null then r := 'de_fora'; -- cobrança criada pela academia direto no Asaas
  else
    select * into c from public.cobrancas where id = x.cobranca_id for update;
    select * into x from public.cobrancas_provedor where id = x.id for update;
  end if;
  -- A trava acima vem antes: o mesmo aviso chegando duas vezes juntas espera a vez e cai aqui.
  if p_evento is not null then
    insert into public.eventos_provedor (conta_id, evento, academia_id, tipo, externo) values (p_conta, p_evento, k.academia_id, coalesce(p_tipo, '?'), p ->> 'id') on conflict do nothing;
    if not found then return 'repetido'; end if;
  end if;
  if x.id is null then return r; end if;
  hj := privado.hoje(c.academia_id);
  update public.cobrancas_provedor set conferido_em = now(), externo = p ->> 'id' where id = x.id;
  contestada := s in ('CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL');
  pago := s in ('RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DUNNING_RECEIVED', 'REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS') or contestada;
  select * into pg from public.pagamentos where provedor_id = x.id;

  if pago and pg.id is null then
    em := least(coalesce((p ->> 'clientPaymentDate')::date, (p ->> 'confirmedDate')::date, (p ->> 'paymentDate')::date, hj), hj);
    fm := case when s = 'RECEIVED_IN_CASH' then 'dinheiro' when p ->> 'billingType' = 'PIX' or p ->> 'pixTransaction' is not null then 'pix' when p ->> 'billingType' = 'DEBIT_CARD' then 'cartao_debito'
      when p ->> 'billingType' = 'CREDIT_CARD' or jsonb_typeof(p -> 'creditCard') = 'object' then 'cartao_credito' when p ->> 'billingType' in ('BOLETO', 'UNDEFINED') then 'boleto' else 'transferencia' end;
    update public.cobrancas_provedor set situacao = 'paga' where id = x.id;
    if c.situacao <> 'aberta' then
      perform privado.pendencia(c.academia_id, 'pago_em_dobro', x.id::text, c.id, v);
      return 'pago_em_dobro';
    elsif v < c.valor then
      perform privado.pendencia(c.academia_id, 'valor_menor', x.id::text, c.id, v);
      return 'valor_menor';
    end if;
    select * into e from privado.encargos(c, em);
    extra := v - c.valor; mu := least(extra, e.multa);
    insert into public.pagamentos (academia_id, cobranca_id, valor, multa, juros, dispensado, forma, em, provedor_id, tarifa)
    values (c.academia_id, c.id, v, mu, extra - mu, greatest(e.multa + e.juros - extra, 0), fm, em, x.id, case when s = 'RECEIVED_IN_CASH' or p ->> 'netValue' is null then 0 else greatest(v - round((p ->> 'netValue')::numeric * 100)::int, 0) end) returning * into pg;
    update public.cobrancas set situacao = 'paga' where id = c.id; c.situacao := 'paga';
    update public.comprovantes set situacao = 'recusado', motivo = 'A cobrança foi paga pelo app.', avaliado_em = now() where cobranca_id = c.id and situacao = 'enviado';
    perform privado.registrar(c.academia_id, 'pagamentos', 'insert', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', v, 'forma', fm, 'dispensado', pg.dispensado, 'asaas', true));
    r := 'baixa';
  end if;

  -- Cartão: só guarda o código se a pessoa autorizou antes.
  if pago and cod is not null and p ->> 'billingType' = 'CREDIT_CARD' and not contestada then
    update public.cartoes_salvos set codigo = cod, bandeira = left(p #>> '{creditCard,creditCardBrand}', 30), final = substring(p #>> '{creditCard,creditCardNumber}' from '[0-9]{4}$') where pessoa_id = c.pagador_id and conta_id = p_conta and removido_em is null and codigo is null;
  end if;

  if pg.id is not null then
    volta := (select coalesce(sum(round((z ->> 'value')::numeric * 100)), 0) from jsonb_array_elements(case when jsonb_typeof(p -> 'refunds') = 'array' then p -> 'refunds' else '[]' end) z where z ->> 'status' = 'DONE');
    if s = 'REFUNDED' then volta := pg.valor; end if;
    ja := (select coalesce(sum(valor), 0) from public.estornos where pagamento_id = pg.id);
    volta := least(volta, pg.valor) - ja;
    if volta > 0 then
      insert into public.estornos (academia_id, pagamento_id, tipo, valor, em, motivo, por) values (c.academia_id, pg.id, 'devolucao', volta, hj, coalesce(x.estorno_motivo, 'Devolvido pelo Asaas'), x.estorno_por);
      update public.cobrancas set situacao = (case when ja + volta = pg.valor then 'estornada' else 'estornada_parcial' end)::public.situacao_cobranca where id = c.id returning * into c;
      update public.cobrancas_provedor set estorno_valor = null, estorno_motivo = null, estorno_por = null, estorno_em = null where id = x.id;
      insert into public.auditoria (academia_id, conta_id, tabela, acao, alvo, depois) values (c.academia_id, x.estorno_por, 'estornos', 'insert', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', volta, 'tipo', 'devolucao'));
      r := 'estorno';
    -- Negado pelo Asaas, ou pedido que se perdeu no caminho e um dia depois não aparece lá.
    elsif x.estorno_em is not null and (p_tipo = 'PAYMENT_REFUND_DENIED' or (x.estorno_em < now() - interval '1 day' and s in ('RECEIVED', 'CONFIRMED') and not coalesce(jsonb_path_exists(p, '$.refunds[*] ? (@.status == "PENDING" || @.status == "AWAITING_CRITICAL_ACTION_AUTHORIZATION" || @.status == "AWAITING_CUSTOMER_EXTERNAL_AUTHORIZATION")'), false))) then
      perform privado.pendencia(c.academia_id, 'estorno_negado', x.id::text || '-' || x.estorno_em, c.id, x.estorno_valor);
      update public.cobrancas_provedor set estorno_valor = null, estorno_motivo = null, estorno_por = null, estorno_em = null where id = x.id;
      r := 'estorno_negado';
    end if;
    if contestada and c.situacao in ('paga', 'estornada_parcial') then
      update public.cobrancas set situacao = 'contestada' where id = c.id;
      perform privado.pendencia(c.academia_id, 'contestada', x.id::text, c.id, v);
      r := 'contestada';
    elsif s in ('RECEIVED', 'CONFIRMED') and c.situacao = 'contestada' then
      update public.cobrancas set situacao = (case when ja > 0 then 'estornada_parcial' else 'paga' end)::public.situacao_cobranca where id = c.id;
      r := 'contestacao_encerrada';
    end if;
  elsif coalesce((p ->> 'deleted')::boolean, false) and x.situacao <> 'paga' then
    update public.cobrancas_provedor set situacao = 'cancelada' where id = x.id;
    r := 'cancelada';
  end if;
  return r;
end $$;

create function public.servidor_estorno(p_cobranca uuid, p_usuario uuid, p_valor integer, p_motivo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas; pg public.pagamentos; x public.cobrancas_provedor; ja integer;
begin
  perform privado.so_servidor();
  select * into c from public.cobrancas where id = p_cobranca for update;
  select * into pg from public.pagamentos where cobranca_id = c.id order by criado_em desc limit 1;
  if c.situacao not in ('paga', 'estornada_parcial') or not coalesce(privado.estorna_online(pg), false) then raise exception 'Esta cobrança não tem pagamento para devolver pelo Asaas.' using errcode = 'P0001'; end if;
  if char_length(coalesce(btrim(p_motivo), '')) not between 5 and 300 then raise exception 'Escreva o motivo.' using errcode = 'P0001'; end if;
  ja := (select coalesce(sum(valor), 0) from public.estornos where pagamento_id = pg.id);
  if p_valor is null or p_valor < 1 or p_valor > pg.valor - ja then raise exception 'O valor precisa ser menor ou igual ao que foi pago.' using errcode = 'P0001'; end if;
  select * into x from public.cobrancas_provedor where id = pg.provedor_id for update;
  if x.estorno_em is not null then raise exception 'Já há uma devolução em andamento. Espere o Asaas concluir.' using errcode = 'P0001'; end if;
  update public.cobrancas_provedor set estorno_valor = p_valor, estorno_motivo = btrim(p_motivo), estorno_por = p_usuario, estorno_em = now() where id = x.id;
  return jsonb_build_object('id', x.id, 'externo', x.externo);
end $$;
create function public.servidor_desistir_estorno(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  update public.cobrancas_provedor set estorno_valor = null, estorno_motivo = null, estorno_por = null, estorno_em = null where id = p_id;
end $$;

-- Cartão recusado: tenta de novo em 2 dias, no máximo 3 vezes.
create function public.servidor_cartao(p_cobranca uuid, p_passou boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  if p_passou then return; end if;
  update public.cobrancas_provedor set cartao_tentativas = cartao_tentativas + 1, cartao_proxima = privado.hoje(academia_id) + 2 where cobranca_id = p_cobranca and situacao = 'aberta';
end $$;
create function public.servidor_pendencia(p_academia uuid, p_tipo public.tipo_pendencia, p_aberta boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  if p_aberta then perform privado.pendencia(p_academia, p_tipo, p_tipo::text, null, null);
  else update public.pendencias_provedor set resolvida_em = now(), nota = 'Voltou ao normal' where academia_id = p_academia and tipo = p_tipo and resolvida_em is null; end if;
end $$;

-- O que o agendador faz em cada passada, em pedaços pequenos.
create function public.servidor_fila() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  update public.contas_provedor set saude_em = now() where desligada_em is null and coalesce(saude_em, '-infinity') < now() - interval '1 hour';
  return (select coalesce(jsonb_agg(jsonb_build_object('academia', k.academia_id,
    'cancelar', (select coalesce(jsonb_agg(q.cobranca_id), '[]') from (select cobranca_id from public.cobrancas_provedor where conta_id = k.id and situacao = 'a_cancelar' limit 30) q),
    -- Abertas: todo dia. Pagas: toda semana por 4 meses, para achar devolução ou contestação que o aviso não trouxe.
    'saude', k.saude_em = now(),
    -- Passou da carência: o pagamento aberto ganha a multa e os juros, uma vez.
    'renovar', (select coalesce(jsonb_agg(q.id), '[]') from (select c.id from public.cobrancas_provedor x join public.cobrancas c on c.id = x.cobranca_id cross join lateral privado.encargos(c, privado.hoje(c.academia_id)) e
        where x.conta_id = k.id and x.situacao = 'aberta' and c.situacao = 'aberta' and x.valor = c.valor and e.multa + e.juros > 0 limit 20) q),
    'conferir', (select coalesce(jsonb_agg(q.externo), '[]') from (select externo from public.cobrancas_provedor where conta_id = k.id and externo is not null and ((situacao = 'aberta' and conferido_em < now() - interval '20 hours') or (estorno_em is not null and conferido_em < now() - interval '1 hour') or (situacao = 'paga' and criado_em > now() - interval '120 days' and conferido_em < now() - interval '7 days')) order by conferido_em limit 40) q),
    'cobrar', (select coalesce(jsonb_agg(q.id), '[]') from (select c.id from public.cobrancas c join public.cartoes_salvos r on r.pessoa_id = c.pagador_id and r.conta_id = k.id and r.codigo is not null and r.removido_em is null
        left join public.cobrancas_provedor x on x.cobranca_id = c.id and x.situacao in ('criando', 'aberta', 'a_cancelar')
        where c.academia_id = k.academia_id and c.situacao = 'aberta' and c.automatica and c.valor >= 500 and c.vencimento <= privado.hoje(k.academia_id) and c.vencimento >= (r.autorizado_em at time zone a.fuso)::date
          and coalesce(x.cartao_tentativas, 0) < 3 and coalesce(x.cartao_proxima, '-infinity') <= privado.hoje(k.academia_id) and not exists (select 1 from public.comprovantes z where z.cobranca_id = c.id and z.situacao = 'enviado')
          and extract(hour from now() at time zone a.fuso) between 8 and 20 order by c.vencimento limit 20) q))), '[]')
    from public.contas_provedor k join public.academias a on a.id = k.academia_id and a.situacao = 'ativa' where k.desligada_em is null);
end $$;
create function public.servidor_segredo(p_segredo text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_servidor();
  return exists (select 1 from vault.decrypted_secrets where name = 'agendado_segredo' and decrypted_secret = p_segredo);
end $$;

do $$ begin perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'agendado_segredo'); end $$;
-- Sem nenhuma conta ligada não há o que chamar.
create function privado.chamar_agendado() returns void
language plpgsql security definer set search_path = '' as $$
declare u text := (select decrypted_secret from vault.decrypted_secrets where name = 'funcoes_url');
begin
  if u is null or not exists (select 1 from public.contas_provedor where desligada_em is null) then return; end if;
  perform net.http_post(url := u || '/asaas-agendado', body := '{}'::jsonb, headers := jsonb_build_object('content-type', 'application/json', 'x-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'agendado_segredo')), timeout_milliseconds := 55000);
end $$;
select cron.schedule('asaas', '*/15 * * * *', 'select privado.chamar_agendado()');

-- ---------------------------------------------------------------- o que já existia, agora com o Asaas

create or replace function privado.baixar(c public.cobrancas, p_forma public.forma_pagamento, p_em date, p_dispensar boolean, p_observacao text) returns void
language plpgsql security definer set search_path = '' as $$
declare e record; pg uuid;
begin
  if c.situacao <> 'aberta' then raise exception 'Esta cobrança já foi %.', case when c.situacao = 'cancelada' then 'cancelada' else 'paga' end using errcode = 'P0001'; end if;
  perform privado.sem_online(c.id);
  if p_em is null or p_em > privado.hoje(c.academia_id) then raise exception 'A data do pagamento não pode ser no futuro.' using errcode = 'P0001'; end if;
  if p_em < (c.criado_em at time zone (select fuso from public.academias where id = c.academia_id))::date - 60 then raise exception 'Confira a data do pagamento.' using errcode = 'P0001'; end if;
  select * into e from privado.encargos(c, p_em);
  insert into public.pagamentos (academia_id, cobranca_id, valor, multa, juros, dispensado, forma, em, observacao, por)
  values (c.academia_id, c.id, c.valor + case when p_dispensar then 0 else e.multa + e.juros end, case when p_dispensar then 0 else e.multa end, case when p_dispensar then 0 else e.juros end, case when p_dispensar then e.multa + e.juros else 0 end, p_forma, p_em, nullif(btrim(p_observacao), ''), auth.uid()) returning id into pg;
  -- Dinheiro recebido hoje entra no caixa aberto de quem recebeu. Sem caixa aberto, vale a baixa, mas não entra na conferência.
  if p_forma = 'dinheiro' and p_em = privado.hoje(c.academia_id) then
    perform privado.mover_caixa(privado.meu_caixa(c.academia_id), 'recebimento', c.valor + case when p_dispensar then 0 else e.multa + e.juros end, 'Cobrança ' || c.numero || ', ' || privado.nome_de(c.pagador_id), pg, null);
  end if;
  update public.cobrancas set situacao = 'paga' where id = c.id;
  perform privado.registrar(c.academia_id, 'pagamentos', 'insert', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', c.valor + case when p_dispensar then 0 else e.multa + e.juros end, 'forma', p_forma, 'dispensado', case when p_dispensar then e.multa + e.juros else 0 end));
end $$;

create or replace function public.cancelar_cobranca(p_cobranca uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas := privado.cobranca_para(p_cobranca, 'cobrancas.cancelar');
begin
  if c.situacao <> 'aberta' then raise exception 'Só dá para cancelar uma cobrança em aberto.' using errcode = 'P0001'; end if;
  perform privado.sem_online(c.id);
  if char_length(coalesce(btrim(p_motivo), '')) < 5 then raise exception 'Escreva o motivo do cancelamento.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.comprovantes where cobranca_id = c.id and situacao = 'enviado') then raise exception 'Há um comprovante esperando. Aprove ou recuse antes.' using errcode = 'P0001'; end if;
  update public.cobrancas set situacao = 'cancelada', motivo = btrim(p_motivo) where id = c.id;
  perform privado.registrar(c.academia_id, 'cobrancas', 'delete', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', c.valor));
end $$;

create or replace function public.estornar_cobranca(p_cobranca uuid, p_tipo public.tipo_estorno, p_valor integer, p_motivo text, p_do_caixa boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas := privado.cobranca_para(p_cobranca, 'cobrancas.estornar'); p public.pagamentos; ja integer; v integer; cx uuid;
begin
  if c.situacao not in ('paga', 'estornada_parcial') then raise exception 'Esta cobrança não tem pagamento para estornar.' using errcode = 'P0001'; end if;
  if char_length(coalesce(btrim(p_motivo), '')) < 5 then raise exception 'Escreva o motivo.' using errcode = 'P0001'; end if;
  select * into p from public.pagamentos where cobranca_id = c.id order by criado_em desc limit 1;
  if p.provedor_id is not null then
    if p_tipo = 'engano' then raise exception 'Este pagamento foi confirmado pelo Asaas. Se for o caso, devolva o dinheiro.' using errcode = 'P0001'; end if;
    -- Pix e cartão voltam pelo próprio Asaas. Boleto, ou conta que já foi desligada, a academia devolve por fora e registra aqui.
    if privado.estorna_online(p) then raise exception 'A devolução deste pagamento sai pelo Asaas.' using errcode = 'P0001'; end if;
  end if;
  ja := (select coalesce(sum(valor), 0) from public.estornos where pagamento_id = p.id);
  if p_tipo = 'engano' and ja > 0 then raise exception 'Parte do valor já foi devolvida. Devolva o restante.' using errcode = 'P0001'; end if;
  v := case when p_tipo = 'engano' then p.valor else p_valor end;
  if v is null or v < 1 or v > p.valor - ja then raise exception 'O valor precisa ser menor ou igual ao que foi pago.' using errcode = 'P0001'; end if;
  -- O engano corrige o mês em que a baixa foi lançada; a devolução sai no dia em que acontece.
  insert into public.estornos (academia_id, pagamento_id, tipo, valor, em, motivo, por) values (c.academia_id, p.id, p_tipo, v, case when p_tipo = 'engano' then p.em else privado.hoje(c.academia_id) end, btrim(p_motivo), auth.uid());
  if p_tipo = 'engano' then
    -- Só desfaz no caixa que ainda está aberto: o que já foi contado e fechado não muda.
    select m.caixa_id into cx from public.caixa_movimentos m join public.caixas x on x.id = m.caixa_id and x.fechado_em is null where m.pagamento_id = p.id and m.tipo = 'recebimento';
  elsif p_do_caixa then
    cx := privado.meu_caixa(c.academia_id);
    if cx is null then raise exception 'Abra o seu caixa antes, ou desmarque a saída pelo caixa.' using errcode = 'P0001'; end if;
  end if;
  perform privado.mover_caixa(cx, 'estorno', -v, 'Cobrança ' || c.numero || ', ' || privado.nome_de(c.pagador_id), p.id, null);
  update public.cobrancas set situacao = (case when p_tipo = 'engano' then 'aberta' when ja + v = p.valor then 'estornada' else 'estornada_parcial' end)::public.situacao_cobranca where id = c.id;
  perform privado.registrar(c.academia_id, 'estornos', 'insert', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', v, 'tipo', p_tipo));
end $$;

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
    'itens', (select jsonb_agg(jsonb_build_object('aluno', privado.nome_de(i.aluno_id), 'aluno_id', i.aluno_id, 'descricao', i.descricao, 'referencia', i.referencia, 'valor', i.valor, 'desconto', i.desconto) order by privado.nome_de(i.aluno_id)) from public.cobranca_itens i where i.cobranca_id = c.id),
    'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'valor', p.valor, 'multa', p.multa, 'juros', p.juros, 'dispensado', p.dispensado, 'forma', p.forma, 'em', p.em, 'asaas', p.provedor_id is not null, 'estorna_online', equipe and privado.estorna_online(p), 'tarifa', case when equipe then p.tarifa end, 'observacao', case when equipe then p.observacao end, 'por', case when equipe then (select nome from public.contas where id = p.por) end,
        'estornos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', e.tipo, 'valor', e.valor, 'em', e.em, 'motivo', case when equipe then e.motivo end) order by e.criado_em), '[]') from public.estornos e where e.pagamento_id = p.id)) order by p.criado_em desc), '[]')
      from public.pagamentos p where p.cobranca_id = c.id and (equipe or not exists (select 1 from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano'))),
    'comprovantes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'arquivo', x.arquivo, 'situacao', x.situacao, 'motivo', x.motivo, 'em', x.criado_em) order by x.criado_em desc), '[]') from public.comprovantes x where x.cobranca_id = c.id));
end $$;

create or replace function public.resumo_financeiro(p_academia uuid, p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i date := date_trunc('month', p_mes)::date; f date := (date_trunc('month', p_mes) + interval '1 month')::date; hj date := privado.hoje(p_academia);
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.ver');
  return jsonb_build_object(
    'tarifas', (select coalesce(sum(tarifa), 0) from public.pagamentos where academia_id = p_academia and em >= i and em < f),
    'despesas', (select coalesce(sum(valor), 0) from public.despesas where academia_id = p_academia and pago_em >= i and pago_em < f),
    'despesas_abertas', (select coalesce(sum(valor), 0) from public.despesas where academia_id = p_academia and pago_em is null and cancelada_em is null and vencimento >= i and vencimento < f),
    'despesas_vencidas', (select count(*) from public.despesas where academia_id = p_academia and pago_em is null and cancelada_em is null and vencimento < hj),
    'recebido', (select coalesce(sum(valor), 0) from public.pagamentos where academia_id = p_academia and em >= i and em < f) - (select coalesce(sum(valor), 0) from public.estornos where academia_id = p_academia and em >= i and em < f),
    'devolvido', (select coalesce(sum(valor), 0) from public.estornos where academia_id = p_academia and tipo = 'devolucao' and em >= i and em < f),
    'previsto', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao <> 'cancelada' and vencimento >= i and vencimento < f),
    'a_receber', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento >= greatest(i, hj) and vencimento < f),
    'atrasado', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento < hj),
    'devedores', (select count(distinct pagador_id) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento < hj),
    'sem_plano', (select count(*) from public.alunos a where a.academia_id = p_academia and a.situacao = 'ativo' and a.removido_em is null and not exists (select 1 from public.contratos c where c.aluno_id = a.id and c.fim is null)),
    'formas', (select coalesce(jsonb_agg(jsonb_build_object('forma', q.forma, 'valor', q.v) order by q.v desc), '[]') from (select p.forma, sum(p.valor - coalesce((select sum(e.valor) from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano'), 0)) as v from public.pagamentos p where p.academia_id = p_academia and p.em >= i and p.em < f group by p.forma) q where q.v > 0));
end $$;

create or replace function privado.lancamentos(p_academia uuid, p_de date, p_ate date) returns table (em date, tipo text, descricao text, pessoa text, forma text, valor integer)
language sql stable security definer set search_path = '' as $$
  select p.em, 'recebimento', 'Cobrança ' || c.numero || ': ' || (select string_agg(distinct i.descricao, ', ') from public.cobranca_itens i where i.cobranca_id = c.id), privado.nome_de(c.pagador_id), p.forma::text, p.valor
    from public.pagamentos p join public.cobrancas c on c.id = p.cobranca_id where p.academia_id = p_academia and p.em >= p_de and p.em < p_ate and not exists (select 1 from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano')
  union all
  select e.em, 'devolucao', 'Cobrança ' || c.numero || ': ' || e.motivo, privado.nome_de(c.pagador_id), p.forma::text, -e.valor
    from public.estornos e join public.pagamentos p on p.id = e.pagamento_id join public.cobrancas c on c.id = p.cobranca_id where e.academia_id = p_academia and e.tipo = 'devolucao' and e.em >= p_de and e.em < p_ate
  union all
  select p.em, 'tarifa', 'Tarifa do Asaas, cobrança ' || c.numero, null, p.forma::text, -p.tarifa
    from public.pagamentos p join public.cobrancas c on c.id = p.cobranca_id where p.academia_id = p_academia and p.tarifa > 0 and p.em >= p_de and p.em < p_ate
  union all
  select d.pago_em, 'despesa', k.nome || ': ' || d.descricao, null, d.forma::text, -d.valor
    from public.despesas d join public.categorias_despesa k on k.id = d.categoria_id where d.academia_id = p_academia and d.pago_em >= p_de and d.pago_em < p_ate;
$$;

create or replace function privado.mes_financeiro(p_academia uuid, i date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with l as (select * from privado.lancamentos(p_academia, i, (i + interval '1 month')::date)),
    pg as (select p.* from public.pagamentos p where p.academia_id = p_academia and p.em >= i and p.em < i + interval '1 month' and not exists (select 1 from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano')),
    co as (select * from public.cobrancas where academia_id = p_academia and situacao <> 'cancelada' and vencimento >= i and vencimento < i + interval '1 month')
  select jsonb_build_object(
    'recebido', (select coalesce(sum(valor), 0) from pg), 'encargos', (select coalesce(sum(multa + juros), 0) from pg), 'dispensado', (select coalesce(sum(dispensado), 0) from pg), 'pagamentos', (select count(*) from pg), 'tarifas', (select coalesce(sum(tarifa), 0) from pg),
    'devolvido', (select coalesce(-sum(valor), 0) from l where tipo = 'devolucao'), 'despesas', (select coalesce(-sum(valor), 0) from l where tipo = 'despesa'), 'resultado', (select coalesce(sum(valor), 0) from l),
    'cobrado', (select coalesce(sum(valor), 0) from co), 'nao_pago', (select coalesce(sum(valor), 0) from co where situacao = 'aberta' and vencimento < privado.hoje(p_academia)),
    'formas', (select coalesce(jsonb_agg(jsonb_build_object('nome', q.forma, 'valor', q.v) order by q.v desc), '[]') from (select forma, sum(valor) as v from pg group by forma) q),
    'categorias', (select coalesce(jsonb_agg(jsonb_build_object('nome', q.nome, 'valor', q.v) order by q.v desc), '[]') from (select k.nome, sum(d.valor) as v from public.despesas d join public.categorias_despesa k on k.id = d.categoria_id where d.academia_id = p_academia and d.pago_em >= i and d.pago_em < i + interval '1 month' group by k.nome) q));
$$;

create or replace function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_graduacoes() || jsonb_build_object('cobrancas', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'numero', c.numero, 'vencimento', c.vencimento, 'valor_centavos', c.valor, 'situacao', c.situacao, 'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('em', g.em, 'valor_centavos', g.valor, 'forma', g.forma)), '[]') from public.pagamentos g where g.cobranca_id = c.id)) order by c.vencimento), '[]')
    from public.cobrancas c join public.pessoas p on p.id = c.pagador_id join public.academias ac on ac.id = c.academia_id where p.conta_id = (select auth.uid())),
    'cartoes_autorizados', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'bandeira', r.bandeira, 'final', r.final, 'autorizado_em', r.autorizado_em, 'removido_em', r.removido_em) order by r.autorizado_em), '[]')
    from public.cartoes_salvos r join public.pessoas p on p.id = r.pessoa_id join public.academias ac on ac.id = r.academia_id where p.conta_id = (select auth.uid())));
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
      when a.tabela in ('pessoas', 'pessoa_privado', 'alunos', 'responsabilidades', 'turma_alunos', 'matriculas', 'aluno_saude', 'aluno_documentos', 'acessos_pessoa', 'exclusoes', 'graduacoes', 'contratos', 'cobrancas', 'pagamentos', 'estornos', 'comprovantes', 'cartoes_salvos')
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
