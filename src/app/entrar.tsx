import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { mensagemDoErro } from '@/dados/erros';
import { identidade } from '@/dados/identidade';
import { supabase } from '@/dados/supabase';
import { emailValido } from '@/dados/validar';
import { Codigo } from '@/telas/Codigo';
import { SemConta } from '@/telas/Acesso';
import { espaco } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Pagina } from '@/ui/Pagina';
import { LinksLegais } from '@/telas/TextoLegal';

type Etapa = 'senha' | 'codigo' | 'confirmar';

export default function Entrar() {
  const router = useRouter();
  const [etapa, setEtapa] = useState<Etapa>('senha');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erros, setErros] = useState<{ email?: string; senha?: string }>({});
  const [ocupado, setOcupado] = useState<'senha' | 'codigo' | null>(null);
  const mail = email.trim().toLowerCase();

  const pedirCodigo = async () => {
    const { error } = await supabase.auth.signInWithOtp({ email: mail, options: { shouldCreateUser: false } });
    if (error) throw error;
  };

  const tentar = async (como: 'senha' | 'codigo') => {
    const e = { email: emailValido(email) ? undefined : 'Informe um e-mail válido.', senha: como === 'codigo' || senha ? undefined : 'Informe sua senha.' };
    setErros(e);
    if (e.email || e.senha || ocupado) return;
    setOcupado(como);
    try {
      if (como === 'codigo') {
        await pedirCodigo();
        setEtapa('codigo');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password: senha });
        if (error?.code === 'email_not_confirmed') {
          await supabase.auth.resend({ type: 'signup', email: mail });
          setEtapa('confirmar');
        } else if (error) throw error;
      }
    } catch (x) {
      setErros(como === 'codigo' ? { email: mensagemDoErro(x) } : { senha: mensagemDoErro(x) });
    } finally {
      setOcupado(null);
    }
  };

  if (etapa !== 'senha')
    return (
      <SemConta>
        <Pagina estreita centrada titulo={etapa === 'codigo' ? 'Digite o código' : 'Confirme seu e-mail'}>
          <Codigo
            email={mail}
            confirmar={async (token) => {
              const { error } = await supabase.auth.verifyOtp({ email: mail, token, type: 'email' });
              if (error) throw error;
            }}
            reenviar={async () => {
              if (etapa === 'codigo') return pedirCodigo();
              const { error } = await supabase.auth.resend({ type: 'signup', email: mail });
              if (error) throw error;
            }}
          />
          <Botao titulo="Voltar" variante="discreto" largo aoTocar={() => setEtapa('senha')} />
        </Pagina>
      </SemConta>
    );

  return (
    <SemConta>
      <Pagina estreita centrada titulo="Entrar" texto={`Acesse sua academia${identidade.app ? ` no ${identidade.app}` : ''}.`}>
        <Campo rotulo="E-mail" valor={email} aoMudar={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" erro={erros.email} onSubmitEditing={() => void tentar('senha')} />
        <Campo rotulo="Senha" tipo="senha" valor={senha} aoMudar={setSenha} autoComplete="current-password" erro={erros.senha} onSubmitEditing={() => void tentar('senha')} />
        <View style={{ gap: espaco.xs }}>
          <Botao titulo="Entrar" largo carregando={ocupado === 'senha'} aoTocar={() => void tentar('senha')} />
          <Botao titulo="Entrar com código por e-mail" variante="secundario" largo carregando={ocupado === 'codigo'} aoTocar={() => void tentar('codigo')} />
          <Botao titulo="Esqueci minha senha" variante="discreto" largo aoTocar={() => router.push('/recuperar')} />
          <Botao titulo="Criar conta" variante="discreto" largo aoTocar={() => router.push('/criar-conta')} />
        </View>
        <LinksLegais />
      </Pagina>
    </SemConta>
  );
}
