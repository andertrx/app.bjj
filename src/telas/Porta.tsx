import { Redirect, usePathname } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';

import { useAcesso, type Acesso } from '@/dados/acesso';
import { destinoInterno, guardarDestino } from '@/dados/destinoPendente';
import { useSessao } from '@/dados/Sessao';
import { configurado } from '@/dados/supabase';
import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Abertura } from '@/ui/Abertura';
import { Consulta } from '@/ui/Consulta';
import { Aceite } from './Aceite';
import { NaoConectado } from './NaoConectado';

/** Só deixa passar quem entrou e aceitou os termos. */
export function Porta({ children }: { children: (acesso: Acesso) => ReactNode }) {
  const { cores } = useTema();
  const { carregando, usuario } = useSessao();
  const acesso = useAcesso();
  const caminho = usePathname();
  // Abriu o link de um e-mail sem ter entrado: depois de entrar, volta para ele. Quem acabou de sair não deixa rastro.
  const entrou = useRef(false);
  useEffect(() => {
    if (usuario) entrou.current = true;
    else if (!carregando && !entrou.current && destinoInterno(caminho)) void guardarDestino(caminho);
  }, [usuario, carregando, caminho]);
  const moldura = (c: ReactNode) => <View style={{ flex: 1, justifyContent: 'center', padding: espaco.md, backgroundColor: cores.fundo }}>{c}</View>;

  if (!configurado) return <NaoConectado />;
  if (carregando) return moldura(<Abertura />);
  if (!usuario) return <Redirect href="/entrar" />;
  if (!acesso.data) return moldura(<Consulta consulta={acesso} espera={<Abertura />}>{() => null}</Consulta>);
  if (!acesso.data.termos_em_dia) return <Aceite />;
  return children(acesso.data);
}
