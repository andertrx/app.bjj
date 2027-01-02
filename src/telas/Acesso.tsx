import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useSessao } from '@/dados/Sessao';
import { configurado } from '@/dados/supabase';
import { useFormato, useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Degrade } from '@/ui/Degrade';
import { Faixa, type DesenhoFaixa } from '@/ui/Faixa';
import { Texto } from '@/ui/Texto';
import { NaoConectado } from './NaoConectado';

const AREAS: [string, string][] = [
  ['Tatame', 'Aulas, chamada e check-in por QR'],
  ['Graduação', 'O caminho de cada aluno até a próxima faixa'],
  ['Financeiro', 'Mensalidades, despesas e resultado do mês'],
];

/** Só enfeite da apresentação. As faixas de verdade vêm do cadastro de cada academia. */
const PRETA: DesenhoFaixa = { nome: 'preta', cor: '#1b1b1d', corPonteira: '#b3262b', corBordaPonteira: '#f4f4f4', corGrau: '#f4f4f4', grausMaximo: 6 };

/** Telas de quem ainda não entrou. No computador, o formulário divide a tela com a apresentação. */
export function SemConta({ children }: { children: ReactNode }) {
  const { carregando, usuario } = useSessao();
  const { cores } = useTema();
  const computador = useFormato() === 'computador';
  if (!configurado) return <NaoConectado />;
  if (carregando) return null;
  if (usuario) return <Redirect href="/inicio" />;
  const branco = { color: cores.sobrePainel };
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: cores.fundo }}>
      {computador && (
        <View style={{ flex: 1, margin: espaco.md, marginRight: 0, padding: espaco.xxl, borderRadius: raio.xl, overflow: 'hidden', justifyContent: 'space-between', backgroundColor: cores.painelAte }}>
          <Degrade de={cores.painelDe} ate={cores.painelAte} />
          <Texto variante="tituloGrande" role="none" style={[branco, { maxWidth: 460 }]}>
            Sua academia inteira em um só lugar.
          </Texto>
          <View aria-hidden style={{ marginHorizontal: -espaco.xxl }}>
            <Faixa desenho={PRETA} graus={3} altura={76} sangrada />
          </View>
          <View style={{ gap: espaco.lg }}>
            {AREAS.map(([titulo, texto]) => (
              <View key={titulo}>
                <Texto variante="subtitulo" role="none" style={branco}>
                  {titulo}
                </Texto>
                <Texto style={branco}>{texto}</Texto>
              </View>
            ))}
          </View>
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
    </View>
  );
}
