-- A página de venda mostra a mesma tabela que a Central edita. Só preço e dias grátis: nada de academia nenhuma.
create function public.precos_publicos() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('dias_teste', (select dias_teste from public.ajustes_preco),
    'faixas', (select jsonb_agg(jsonb_build_object('de', de, 'valor', valor) order by de) from public.faixas_preco));
$$;
revoke execute on function public.precos_publicos() from public;
grant execute on function public.precos_publicos() to anon, authenticated;
