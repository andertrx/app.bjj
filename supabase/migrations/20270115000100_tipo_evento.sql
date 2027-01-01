-- Valor novo de um tipo não pode ser usado na mesma transação em que nasce: por isso o arquivo separado.
alter type public.tipo_aviso add value if not exists 'evento';
