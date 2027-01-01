-- Em arquivo próprio: o Postgres só deixa usar um valor novo depois de gravado.
alter type public.tipo_termo add value 'matricula';
alter type public.tipo_termo add value 'saude';
