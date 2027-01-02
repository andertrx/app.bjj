import { CircleAlert, CircleCheck, X } from '@/ui/icones';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormato, useTema } from '@/tema/Tema';
import { espaco, movimento, raio } from '@/tema/tokens';
import { Botao, BotaoIcone } from './Botao';
import { Superficie } from './superficie';
import { Texto } from './Texto';
import { Toque } from './Toque';
import { curva, Vista } from './animado';

const descer = { from: { opacity: 0, transform: [{ translateY: -24 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };
const subir = { from: { opacity: 0, transform: [{ translateY: 24 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };

function useEntrada(quadros: typeof subir = subir) {
  const { semMovimento } = useTema();
  return semMovimento
    ? null
    : ({ animationName: quadros, animationDuration: movimento.entrada, animationTimingFunction: curva(...movimento.curva) } as const);
}

/** Sobe de baixo no celular; abre no centro em telas maiores. */
export function Folha({ aberta, titulo, aoFechar, children }: { aberta: boolean; titulo: string; aoFechar: () => void; children: ReactNode }) {
  const { cores, semMovimento } = useTema();
  const celular = useFormato() === 'celular';
  const margens = useSafeAreaInsets();
  const entrada = useEntrada();
  return (
    <Modal aria-label={titulo} visible={aberta} transparent statusBarTranslucent animationType={semMovimento ? 'none' : 'fade'} onRequestClose={aoFechar}>
      <View style={{ flex: 1, justifyContent: celular ? 'flex-end' : 'center', alignItems: 'center', padding: celular ? 0 : espaco.lg }}>
        <Pressable aria-hidden tabIndex={-1} onPress={aoFechar} style={{ position: 'absolute', inset: 0, backgroundColor: cores.veu, cursor: 'auto' }} />
        <Vista
          // Na web, o próprio Modal já se anuncia como diálogo.
          {...(Platform.OS === 'web' ? null : { role: 'dialog', 'aria-modal': true, 'aria-label': titulo })}
          style={[
            {
              width: '100%',
              maxWidth: celular ? undefined : 480,
              maxHeight: '86%',
              backgroundColor: cores.superficie,
              borderTopLeftRadius: raio.xl,
              borderTopRightRadius: raio.xl,
              borderBottomLeftRadius: celular ? 0 : raio.xl,
              borderBottomRightRadius: celular ? 0 : raio.xl,
              paddingBottom: celular ? margens.bottom : 0,
              boxShadow: cores.sombra,
            },
            entrada,
          ]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: espaco.lg, paddingRight: espaco.sm, paddingTop: espaco.sm }}>
            <Texto variante="subtitulo" style={{ flex: 1 }}>
              {titulo}
            </Texto>
            <BotaoIcone icone={X} rotulo="Fechar" aoTocar={aoFechar} />
          </View>
          {/* Na web, quem usa só o teclado precisa alcançar a área para rolar. */}
          <ScrollView {...(Platform.OS === 'web' ? { tabIndex: 0 } : null)} contentContainerStyle={{ padding: espaco.lg, paddingTop: espaco.xs, gap: espaco.md }}>
            <Superficie value>{children}</Superficie>
          </ScrollView>
        </Vista>
      </View>
    </Modal>
  );
}

/** Confirmação de ação destrutiva. O botão diz o que vai acontecer. */
export function Confirmacao({ aberta, titulo, texto, acao, tom = 'perigo', aoConfirmar, aoFechar }: { aberta: boolean; titulo: string; texto: string; acao: string; tom?: 'perigo' | 'primario'; aoConfirmar: () => void; aoFechar: () => void }) {
  return (
    <Folha aberta={aberta} titulo={titulo} aoFechar={aoFechar}>
      <Texto cor="textoSuave">{texto}</Texto>
      <View style={{ gap: espaco.xs }}>
        <Botao titulo={acao} variante={tom} largo aoTocar={aoConfirmar} />
        <Botao titulo="Voltar" variante="secundario" largo aoTocar={aoFechar} />
      </View>
    </Folha>
  );
}

type Aviso = { texto: string; tom?: 'sucesso' | 'perigo'; desfazer?: () => void };
const AvisoContexto = createContext<((a: Aviso) => void) | null>(null);

export function useAviso() {
  const avisar = use(AvisoContexto);
  if (!avisar) throw new Error('useAviso precisa estar dentro de AvisoProvider');
  return avisar;
}

/**
 * Mostra o resultado de uma ação, com opção de desfazer. Um aviso por vez.
 * No celular fica no topo, para não cobrir o próximo botão.
 */
export function AvisoProvider({ children }: { children: ReactNode }) {
  const { cores } = useTema();
  const celular = useFormato() === 'celular';
  const margens = useSafeAreaInsets();
  const entrada = useEntrada(celular ? descer : subir);
  const contador = useRef(0);
  const [aviso, setAviso] = useState<(Aviso & { id: number }) | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.desfazer ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [aviso]);

  const avisar = (a: Aviso) => setAviso({ ...a, id: ++contador.current });

  const falha = aviso?.tom === 'perigo';
  const Icone = falha ? CircleAlert : CircleCheck;
  return (
    <AvisoContexto value={avisar}>
      {children}
      <View
        role="status"
        aria-live="polite"
        pointerEvents="box-none"
        style={{ position: 'absolute', left: espaco.md, right: espaco.md, ...(celular ? { top: margens.top + espaco.xs } : { bottom: espaco.lg }), alignItems: celular ? 'stretch' : 'flex-end' }}>
        {aviso && (
          <Vista
            key={aviso.id}
            style={[
              { flexDirection: 'row', alignItems: 'center', gap: espaco.sm, minHeight: 56, paddingLeft: espaco.md, paddingRight: espaco.xs, borderRadius: raio.controle, backgroundColor: cores.texto, boxShadow: cores.sombra, maxWidth: celular ? undefined : 440 },
              entrada,
            ]}>
            <Icone size={20} color={cores.fundo} />
            <Texto variante="rotulo" cor="fundo" style={{ flex: 1, paddingVertical: espaco.sm, paddingRight: espaco.xs }}>
              {aviso.texto}
            </Texto>
            {aviso.desfazer && (
              <Toque
                onPress={() => {
                  aviso.desfazer?.();
                  setAviso(null);
                }}
                style={{ minHeight: 48, paddingHorizontal: espaco.sm, justifyContent: 'center' }}>
                <Texto variante="destaque" cor="fundo" style={{ textDecorationLine: 'underline' }}>
                  Desfazer
                </Texto>
              </Toque>
            )}
          </Vista>
        )}
      </View>
    </AvisoContexto>
  );
}
