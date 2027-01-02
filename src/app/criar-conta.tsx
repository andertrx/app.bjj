import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { areaDe, guardarArea } from '@/dados/area';
import { guardarDestino } from '@/dados/destinoPendente';
import { mensagemDoErro } from '@/dados/erros';
import { supabase } from '@/dados/supabase';
import { emailValido } from '@/dados/validar';
import { Codigo } from '@/telas/Codigo';
import { SemConta } from '@/telas/Acesso';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Pagina } from '@/ui/Pagina';
import { LinksLegais } from '@/telas/TextoLegal';
import { Texto } from '@/ui/Texto';

export default function CriarConta() {
  // Veio do "Testar grátis": depois da conta, o próximo passo é a academia.
  const dono = areaDe(useLocalSearchParams<{ area?: string }>().area) === 'dono';
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erros, setErros] = useState<{ nome?: string; email?: string; senha?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const [aguardando, setAguardando] = useState(false);
  const mail = email.trim().toLowerCase();

  const criar = async () => {
    const e = {
      nome: nome.trim().length >= 2 ? undefined : 'Informe seu nome.',
      email: emailValido(email) ? undefined : 'Informe um e-mail válido.',
      senha: senha.length >= 8 ? undefined : 'A senha precisa ter pelo menos 8 caracteres.',
    };
    setErros(e);
    if (e.nome || e.email || e.senha || enviando) return;
    setEnviando(true);
    try {
      if (dono) await Promise.all([guardarArea('dono'), guardarDestino('/criar-academia')]);
      const { data, error } = await supabase.auth.signUp({ email: mail, password: senha, options: { data: { nome: nome.trim() } } });
      if (error) throw error;
      // O servidor não acusa erro quando o e-mail já existe; devolve a conta sem identidade.
      if (data.user?.identities?.length === 0) throw { code: 'user_already_exists' };
      if (!data.session) setAguardando(true);
    } catch (x) {
      setErros({ email: mensagemDoErro(x) });
    } finally {
      setEnviando(false);
    }
  };

  if (aguardando)
    return (
      <SemConta>
        <Pagina estreita centrada titulo="Confirme seu e-mail">
          <Codigo
            email={mail}
            confirmar={async (token) => {
              const { error } = await supabase.auth.verifyOtp({ email: mail, token, type: 'email' });
              if (error) throw error;
            }}
            reenviar={async () => {
              const { error } = await supabase.auth.resend({ type: 'signup', email: mail });
              if (error) throw error;
            }}
          />
          <Botao titulo="Corrigir o e-mail" variante="discreto" largo aoTocar={() => setAguardando(false)} />
        </Pagina>
      </SemConta>
    );

  return (
    <SemConta>
      <Pagina estreita centrada titulo={dono ? 'Testar grátis' : 'Criar conta'} texto={dono ? 'Primeiro a sua conta. Em seguida, os dados da academia.' : 'Uma conta serve para dono, equipe, aluno e responsável.'} voltarPara="/entrar">
        <Campo rotulo="Seu nome" valor={nome} aoMudar={setNome} autoComplete="name" maxLength={120} erro={erros.nome} />
        <Campo rotulo="E-mail" valor={email} aoMudar={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" erro={erros.email} />
        <Campo rotulo="Senha" tipo="senha" valor={senha} aoMudar={setSenha} autoComplete="new-password" ajuda="Pelo menos 8 caracteres." erro={erros.senha} onSubmitEditing={() => void criar()} />
        <Botao titulo="Criar conta" largo carregando={enviando} aoTocar={() => void criar()} />
        <Texto variante="legenda" cor="textoSuave" centro>
          É aluno ou responsável? Abra primeiro o link de matrícula da sua academia.
        </Texto>
        <LinksLegais />
      </Pagina>
    </SemConta>
  );
}
