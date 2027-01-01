import { useEffect, useState } from 'react';

import { mensagemDoErro } from '@/dados/erros';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

/** Confirma o código de 6 números enviado por e-mail. */
export function Codigo({ email, confirmar, reenviar }: { email: string; confirmar: (codigo: string) => Promise<void>; reenviar: () => Promise<void> }) {
  const avisar = useAviso();
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [espera, setEspera] = useState(60);

  useEffect(() => {
    if (espera === 0) return;
    const t = setTimeout(() => setEspera(espera - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const enviar = async (c: string) => {
    if (!/^\d{6}$/.test(c)) return setErro('O código tem 6 números.');
    setErro(undefined);
    setEnviando(true);
    try {
      await confirmar(c);
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <Texto cor="textoSuave">Enviamos um código para {email}. Confira também a caixa de spam.</Texto>
      <Campo
        rotulo="Código"
        valor={codigo}
        aoMudar={(v) => {
          const c = v.replace(/\D/g, '').slice(0, 6);
          setCodigo(c);
          if (c.length === 6 && c !== codigo) void enviar(c);
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        erro={erro}
      />
      <Botao titulo="Confirmar" largo carregando={enviando} aoTocar={() => void enviar(codigo)} />
      <Botao
        titulo={espera > 0 ? `Enviar outro código em ${espera}s` : 'Enviar outro código'}
        variante="discreto"
        largo
        desativado={espera > 0}
        aoTocar={() => {
          setEspera(60);
          reenviar().then(
            () => avisar({ texto: 'Enviamos outro código.' }),
            (e) => avisar({ texto: mensagemDoErro(e), tom: 'perigo' }),
          );
        }}
      />
    </>
  );
}
