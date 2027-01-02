const SEM_INTERNET = 'Sem internet. Confira a conexão e tente de novo.';
const GENERICO = 'Não deu certo agora. Tente de novo em instantes.';

const porCodigo: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_not_confirmed: 'Falta confirmar seu e-mail.',
  user_already_exists: 'Já existe uma conta com esse e-mail. Entre ou recupere a senha.',
  email_exists: 'Já existe uma conta com esse e-mail. Entre ou recupere a senha.',
  otp_expired: 'Código incorreto ou vencido. Confira ou peça outro.',
  otp_disabled: 'Não encontramos uma conta com esse e-mail.',
  over_email_send_rate_limit: 'Muitos códigos pedidos. Espere um pouco e tente de novo.',
  over_request_rate_limit: 'Muitas tentativas. Espere um pouco e tente de novo.',
  weak_password: 'Escolha uma senha mais forte, com pelo menos 8 caracteres.',
  current_password_invalid: 'A senha atual não confere.',
  current_password_required: 'Informe a senha atual.',
  same_password: 'A nova senha precisa ser diferente da atual.',
  '23505': 'Já existe um cadastro com esse nome.',
  '23514': 'Confira os dados: algum campo está fora do formato.',
};

type ErroConhecido = { code?: string; message?: string; name?: string; status?: number };

export function semInternet(erro: unknown): boolean {
  const e = erro as ErroConhecido;
  // O login usa o mesmo nome de erro quando o servidor responde com falha: aí a internet está boa.
  return (e?.name === 'AuthRetryableFetchError' && !e.status) || /failed to fetch|network request failed|networkerror|load failed/i.test(e?.message ?? '');
}

/** Traduz qualquer falha para uma frase que a pessoa entende. */
export function mensagemDoErro(erro: unknown): string {
  const e = (erro ?? {}) as ErroConhecido;
  if (semInternet(e)) return SEM_INTERNET;
  // Escritas por nós no servidor, próprias para a tela.
  if (e.code === 'P0001' && e.message) return e.message;
  if (e.code === '42501') return /^(Você|Só|Entre) /.test(e.message ?? '') ? e.message! : 'Você não tem permissão para fazer isso.';
  return (e.code && porCodigo[e.code]) || GENERICO;
}
