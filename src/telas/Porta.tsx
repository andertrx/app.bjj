import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useAcesso, type Acesso } from '@/dados/acesso';
import { useSessao } from '@/dados/Sessao';
import { configurado } from '@/dados/supabase';
import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Consulta } from '@/ui/Consulta';
import { CarregandoLista } from '@/ui/Estados';
import { Aceite } from './Aceite';
import { NaoConectado } from './NaoConectado';

/** Só deixa passar quem entrou e aceitou os termos. */
export function Porta({ children }: { children: (acesso: Acesso) => ReactNode }) {
  const { cores } = useTema();
  const { carregando, usuario } = useSessao();
  const acesso = useAcesso();
  const moldura = (c: ReactNode) => <View style={{ flex: 1, justifyContent: 'center', padding: espaco.md, backgroundColor: cores.fundo }}>{c}</View>;

  if (!configurado) return <NaoConectado />;
  if (carregando) return moldura(<CarregandoLista />);
  if (!usuario) return <Redirect href="/entrar" />;
  if (!acesso.data) return moldura(<Consulta consulta={acesso}>{() => null}</Consulta>);
  if (!acesso.data.termos_em_dia) return <Aceite />;
  return children(acesso.data);
}
