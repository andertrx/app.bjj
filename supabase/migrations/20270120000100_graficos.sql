-- Gráficos: só totais por semana e por mês, sem nome de ninguém. Cada parte respeita a permissão de quem olha.

create function public.ver_evolucao(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  hj date := privado.hoje(p_academia);
  semana date := date_trunc('week', hj)::date;
  mes date := date_trunc('month', hj)::date;
  al boolean := privado.tem_permissao(p_academia, 'alunos.ver');
  fi boolean := privado.tem_permissao(p_academia, 'financeiro.ver');
begin
  if (al or fi) is not true then perform privado.negar(); end if;
  return jsonb_build_object(
    'presencas', case when al then (
      select jsonb_agg(jsonb_build_object('de', s.de, 'total', (
        select count(*) from public.presencas p join public.aulas a on a.id = p.aula_id and a.academia_id = p.academia_id
        where p.academia_id = p_academia and p.situacao = 'confirmada' and a.data >= s.de and a.data < s.de + 7)) order by s.de)
      from (select semana - n * 7 as de from generate_series(0, 7) n) s) end,
    'alunos', case when al then (
      select jsonb_agg(jsonb_build_object('mes', m.de,
        'entraram', (select count(*) from public.alunos x where x.academia_id = p_academia and x.inicio >= m.de and x.inicio < m.ate),
        'sairam', (select count(distinct x.aluno_id) from public.aluno_situacoes x join public.academias ac on ac.id = x.academia_id
          where x.academia_id = p_academia and x.situacao = 'inativo' and (x.criado_em at time zone ac.fuso)::date >= m.de and (x.criado_em at time zone ac.fuso)::date < m.ate)) order by m.de)
      from (select (mes - make_interval(months => n))::date as de, (mes - make_interval(months => n - 1))::date as ate from generate_series(0, 5) n) m) end,
    'dinheiro', case when fi then (
      select jsonb_agg(jsonb_build_object('mes', m.de,
        'entrou', (select coalesce(sum(valor), 0) from privado.lancamentos(p_academia, m.de, m.ate) where valor > 0),
        'saiu', (select coalesce(-sum(valor), 0) from privado.lancamentos(p_academia, m.de, m.ate) where valor < 0)) order by m.de)
      from (select (mes - make_interval(months => n))::date as de, (mes - make_interval(months => n - 1))::date as ate from generate_series(0, 5) n) m) end);
end $$;

create function public.central_evolucao() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare mes timestamp := date_trunc('month', now() at time zone 'America/Sao_Paulo');
begin
  if not privado.eh_admin() then raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501'; end if;
  return (
    with ac as (select a.id, a.criado_em at time zone 'America/Sao_Paulo' as em from public.academias a where a.situacao = 'ativa' and not a.demonstracao),
      m as (select mes - make_interval(months => n) as de, mes - make_interval(months => n - 1) as ate from generate_series(0, 5) n)
    select jsonb_agg(jsonb_build_object('mes', m.de::date,
      'clientes', (select count(*) from ac where ac.em < m.ate),
      'novas', (select count(*) from ac where ac.em >= m.de and ac.em < m.ate),
      'alunos', (select count(*) from ac join public.alunos al on al.academia_id = ac.id
        where al.criado_em at time zone 'America/Sao_Paulo' >= m.de and al.criado_em at time zone 'America/Sao_Paulo' < m.ate)) order by m.de)
    from m);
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
