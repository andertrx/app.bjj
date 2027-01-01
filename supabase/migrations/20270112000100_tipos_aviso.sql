-- Separado porque o Postgres só deixa usar um valor novo depois que ele está gravado.
alter type public.tipo_aviso add value 'vencimento';
alter type public.tipo_aviso add value 'lembrete_aula';
