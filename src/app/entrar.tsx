import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { areaDe, guardarArea, type Area } from '@/dados/area';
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
import { Texto } from '@/ui/Texto';

const CHEGADA: Record<Area, { titulo: string; texto: string }> = {
  aluno: { titulo: 'Área do aluno', texto: 'Suas aulas, sua faixa e seus pagamentos.' },
  equipe: { titulo: 'Professor e dono', texto: 'A mesma entrada para os dois. Cada um vê o que pode acessar.' },
  dono: { titulo: 'Entrar', texto: 'Acesse sua academia.' },
};

type Etapa = 'senha' | 'codigo' | 'confirmar';

export default function Entrar() {
  const router = useRouter();
  const [etapa, setEtapa] = useState<Etapa>('senha');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erros, setErros] = useState<{ email?: string; senha?: string }>({});
  const [ocupado, setOcupado] = useState<'senha' | 'codigo' | null>(null);
  const area = areaDe(useLocalSearchParams<{ area?: string }>().area);
  useEffect(() => {
    if (area) void guardarArea(area);
  }, [area]);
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
      <Pagina estreita centrada titulo={area ? CHEGADA[area].titulo : 'Entrar'} texto={area ? CHEGADA[area].texto : `Acesse sua academia${identidade.app ? ` no ${identidade.app}` : ''}.`}>
        <Campo rotulo="E-mail" valor={email} aoMudar={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" erro={erros.email} onSubmitEditing={() => void tentar('senha')} />
        <Campo rotulo="Senha" tipo="senha" valor={senha} aoMudar={setSenha} autoComplete="current-password" erro={erros.senha} onSubmitEditing={() => void tentar('senha')} />
        <View style={{ gap: espaco.xs }}>
          <Botao titulo="Entrar" largo carregando={ocupado === 'senha'} aoTocar={() => void tentar('senha')} />
          <Botao titulo="Entrar com código por e-mail" variante="secundario" largo carregando={ocupado === 'codigo'} aoTocar={() => void tentar('codigo')} />
          <Botao titulo="Esqueci minha senha" variante="discreto" largo aoTocar={() => router.push('/recuperar')} />
          {area !== 'aluno' && <Botao titulo="Criar conta" variante="discreto" largo aoTocar={() => router.push('/criar-conta')} />}
        </View>
        {area === 'aluno' && (
          <Texto variante="legenda" cor="textoSuave" centro>
            Primeira vez? Abra o link de matrícula ou o convite da sua academia. Sem ele, peça na recepção.
          </Texto>
        )}
        <LinksLegais />
      </Pagina>
    </SemConta>
  );
}
