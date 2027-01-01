-- Impressão digital do banco. O resultado deve ser igual no ambiente local e no projeto de verdade.
with x as (
  select 'funções' o, pg_get_functiondef(p.oid) || coalesce((select string_agg(a::text, ',' order by a::text) from unnest(p.proacl) a), '') d from pg_proc p where p.pronamespace in ('public'::regnamespace, 'privado'::regnamespace) and p.prokind = 'f' and p.prorettype <> 'event_trigger'::regtype -- o Supabase cria uma dele
  union all select 'colunas', concat_ws('|', table_schema, table_name, column_name, udt_name, is_nullable, column_default, is_generated) from information_schema.columns where table_schema in ('public', 'privado')
  union all select 'regras', concat_ws('|', conrelid::regclass, conname, pg_get_constraintdef(oid)) from pg_constraint where connamespace in ('public'::regnamespace, 'privado'::regnamespace)
  union all select 'índices', indexdef from pg_indexes where schemaname in ('public', 'privado')
  union all select 'políticas', concat_ws('|', schemaname, tablename, policyname, cmd, roles, qual, with_check) from pg_policies where schemaname in ('public', 'privado', 'storage')
  union all select 'gatilhos', pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and (c.relnamespace in ('public'::regnamespace, 'privado'::regnamespace) or t.tgfoid in (select oid from pg_proc where pronamespace in ('public'::regnamespace, 'privado'::regnamespace)))
  union all select 'tabelas', concat_ws('|', c.oid::regclass, c.relkind, c.relrowsecurity, c.relforcerowsecurity, (select string_agg(a::text, ',' order by a::text) from unnest(c.relacl) a)) from pg_class c where c.relnamespace in ('public'::regnamespace, 'privado'::regnamespace) and c.relkind in ('r', 'v')
  union all select 'tipos', concat_ws('|', t.typname, e.enumlabel, rank() over (partition by t.oid order by e.enumsortorder)) from pg_type t join pg_enum e on e.enumtypid = t.oid where t.typnamespace = 'public'::regnamespace
  union all select 'tarefas', concat_ws('|', jobname, schedule, command, active) from cron.job
  union all select 'arquivos', concat_ws('|', id, public, file_size_limit, allowed_mime_types) from storage.buckets
  union all select 'termos', concat_ws('|', tipo, versao, vigente, md5(texto)) from public.termos
  union all select 'permissões', concat_ws('|', codigo, ordem) from public.permissoes
  union all select 'padrões', p::text from public.permissoes_padrao p
  union all select 'modelos', md5(m::text) from public.modelos_graduacao m
  union all select 'migrações', version from supabase_migrations.schema_migrations
)
select o, count(*), md5(string_agg(md5(d), '' order by md5(d))) from x group by o order by o;
