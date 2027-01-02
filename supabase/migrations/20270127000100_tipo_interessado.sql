-- Valor novo de um tipo não pode ser usado na mesma transação em que nasce: por isso o arquivo separado.
alter type public.tipo_aviso add value if not exists 'interessado';
alter type public.grupo_aviso add value if not exists 'interessados';
