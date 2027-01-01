import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';

import { useSessao } from '@/dados/Sessao';
import { configurado } from '@/dados/supabase';
import { NaoConectado } from './NaoConectado';

/** Telas de quem ainda não entrou. */
export function SemConta({ children }: { children: ReactNode }) {
  const { carregando, usuario } = useSessao();
  if (!configurado) return <NaoConectado />;
  if (carregando) return null;
  if (usuario) return <Redirect href="/" />;
  return children;
}
