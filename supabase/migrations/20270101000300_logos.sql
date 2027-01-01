-- Logo é pública (aparece antes do login, no convite). Cada academia grava só na própria pasta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marca', 'marca', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']);

-- Nome de pasta que não é um identificador vira nulo, em vez de erro.
create function privado.academia_do_arquivo(p_nome text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_nome ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$' then split_part(p_nome, '/', 1)::uuid end;
$$;
revoke execute on function privado.academia_do_arquivo(text) from public;
grant execute on function privado.academia_do_arquivo(text) to authenticated;

create policy "logo: ver" on storage.objects for select to authenticated
  using (bucket_id = 'marca' and privado.tem_permissao(privado.academia_do_arquivo(name), 'academia.editar'));
create policy "logo: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'marca' and privado.tem_permissao(privado.academia_do_arquivo(name), 'academia.editar'));
create policy "logo: apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'marca' and privado.tem_permissao(privado.academia_do_arquivo(name), 'academia.editar'));
