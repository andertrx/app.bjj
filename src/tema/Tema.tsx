import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { COR_VALIDA } from './contraste';
import { criarCores, DESTAQUE_PADRAO, type Cores, type NomeTema } from './tokens';

type Preferencias = { tema: NomeTema | 'sistema'; cor: string; reduzirMovimento: boolean };
type Contexto = Preferencias & {
  cores: Cores;
  temaAtual: NomeTema;
  /** Preferência do app somada à do aparelho. */
  semMovimento: boolean;
  mudar: (p: Partial<Preferencias>) => void;
};

const CHAVE = 'preferencias-visuais';
const inicial: Preferencias = { tema: 'escuro', cor: DESTAQUE_PADRAO, reduzirMovimento: false };
const TemaContexto = createContext<Contexto | null>(null);

function lerPreferencias(texto: string | null): Preferencias {
  if (!texto) return inicial;
  try {
    const p = JSON.parse(texto) as Partial<Preferencias>;
    return {
      tema: p.tema === 'claro' || p.tema === 'sistema' ? p.tema : 'escuro',
      cor: p.cor && COR_VALIDA.test(p.cor) ? p.cor : inicial.cor,
      reduzirMovimento: p.reduzirMovimento === true,
    };
  } catch {
    return inicial;
  }
}

export function TemaProvider({ children }: { children: ReactNode }) {
  const [pref, setPref] = useState<Preferencias | null>(null);
  const doAparelho = useColorScheme();
  const movimentoReduzido = useReducedMotion();

  useEffect(() => {
    AsyncStorage.getItem(CHAVE)
      .then((t) => setPref(lerPreferencias(t)))
      .catch(() => setPref(inicial));
  }, []);

  if (!pref) return null;

  const temaAtual: NomeTema = pref.tema === 'sistema' ? (doAparelho === 'light' ? 'claro' : 'escuro') : pref.tema;
  const mudar = (p: Partial<Preferencias>) => {
    const novo = { ...pref, ...p };
    setPref(novo);
    // Falhar ao guardar não impede o uso: a escolha vale até fechar o app.
    AsyncStorage.setItem(CHAVE, JSON.stringify(novo)).catch(() => {});
  };

  return (
    <TemaContexto
      value={{
        ...pref,
        temaAtual,
        cores: criarCores(temaAtual, pref.cor),
        semMovimento: pref.reduzirMovimento || movimentoReduzido,
        mudar,
      }}>
      {children}
    </TemaContexto>
  );
}

/** Aplica a cor da academia a tudo que está dentro. */
export function TemaAcademia({ cor, children }: { cor: string; children: ReactNode }) {
  const tema = useTema();
  return <TemaContexto value={{ ...tema, cores: criarCores(tema.temaAtual, cor) }}>{children}</TemaContexto>;
}

export function useTema(): Contexto {
  const c = use(TemaContexto);
  if (!c) throw new Error('useTema precisa estar dentro de TemaProvider');
  return c;
}

export type Formato = 'celular' | 'tablet' | 'computador';
export function useFormato(): Formato {
  const { width } = useWindowDimensions();
  return width < 768 ? 'celular' : width < 1100 ? 'tablet' : 'computador';
}
