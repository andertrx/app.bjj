import { useRouter } from 'expo-router';
import { useState } from 'react';

import { mensagemDoErro } from '@/dados/erros';
import { sairDosOutros } from '@/dados/sair';
import { supabase } from '@/dados/supabase';
import { emailValido } from '@/dados/validar';
import { Codigo } from '@/telas/Codigo';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Pagina } from '@/ui/Pagina';
import { useAviso } from '@/ui/Sobreposicao';

export default function Recuperar() {
  const router = useRouter();
  const avisar = useAviso();
  const [etapa, setEtapa] = useState<'email' | 'codigo' | 'senha'>('email');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const mail = email.trim().toLowerCase();

  const pedir = async () => {
    const { error } = await supabase.auth.resetPasswordForEmail(mail);
    if (error) throw error;
  };
  const tentar = async (valido: string | undefined, fazer: () => Promise<void>) => {
    setErro(valido);
    if (valido || enviando) return;
    setEnviando(true);
    try {
      await fazer();
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setEnviando(false);
    }
  };
  const enviarEmail = () =>
    tentar(emailValido(email) ? undefined : 'Informe um e-mail válido.', async () => {
      await pedir();
      setEtapa('codigo');
    });
  const salvar = () =>
    tentar(senha.length >= 8 ? undefined : 'A senha precisa ter pelo menos 8 caracteres.', async () => {
      const { error } = await supabase.auth.updateUser({ password: senha });
      if (error) throw error;
      // Quem estiver com a senha antiga em outro aparelho sai. A senha já mudou: se isto falhar, não trava a pessoa aqui.
      await sairDosOutros().catch(() => undefined);
      avisar({ texto: 'Senha trocada.' });
      router.replace('/inicio');
    });

  return (
    <Pagina estreita centrada titulo={etapa === 'senha' ? 'Nova senha' : 'Recuperar senha'} texto={etapa === 'email' ? 'Enviaremos um código para o seu e-mail.' : undefined} voltarPara={etapa === 'email' ? '/entrar' : undefined}>
      {etapa === 'email' && (
        <>
          <Campo rotulo="E-mail" valor={email} aoMudar={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" erro={erro} onSubmitEditing={() => void enviarEmail()} />
          <Botao titulo="Enviar código" largo carregando={enviando} aoTocar={() => void enviarEmail()} />
        </>
      )}
      {etapa === 'codigo' && (
        <Codigo
          email={mail}
          reenviar={pedir}
          confirmar={async (token) => {
            const { error } = await supabase.auth.verifyOtp({ email: mail, token, type: 'recovery' });
            if (error) throw error;
            setEtapa('senha');
          }}
        />
      )}
      {etapa === 'senha' && (
        <>
          <Campo rotulo="Nova senha" tipo="senha" valor={senha} aoMudar={setSenha} autoComplete="new-password" ajuda="Pelo menos 8 caracteres." erro={erro} onSubmitEditing={() => void salvar()} />
          <Botao titulo="Salvar senha" largo carregando={enviando} aoTocar={() => void salvar()} />
        </>
      )}
    </Pagina>
  );
}
