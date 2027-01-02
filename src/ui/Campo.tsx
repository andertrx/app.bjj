import { CircleAlert, Eye, EyeOff, Search, X } from '@/ui/icones';
import { useId, useState } from 'react';
import { Platform, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio, TOQUE_MINIMO, tipografia } from '@/tema/tokens';
import { BotaoIcone } from './Botao';
import { Texto } from './Texto';

// O navegador pinta de azul o que ele preenche sozinho. A espera longa mantém a cor do campo.
const SEM_PINTURA = Platform.OS === 'web' ? ({ transitionProperty: 'background-color', transitionDuration: '86400s' } as TextStyle) : null;

type Props = Omit<TextInputProps, 'style' | 'onChangeText' | 'value'> & {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  ajuda?: string;
  erro?: string;
  tipo?: 'texto' | 'senha' | 'busca';
  /** Altura inicial de um texto longo. */
  linhas?: number;
};

export function Campo({ rotulo, valor, aoMudar, ajuda, erro, tipo = 'texto', linhas = 3, ...resto }: Props) {
  const { cores } = useTema();
  const [foco, setFoco] = useState(false);
  const [visivel, setVisivel] = useState(false);
  const id = useId();
  const busca = tipo === 'busca';
  return (
    <View style={{ gap: espaco.xxs + 2, alignSelf: 'stretch' }}>
      {!busca && (
        <Texto variante="rotulo" nativeID={id}>
          {rotulo}
        </Texto>
      )}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: TOQUE_MINIMO + 2,
          paddingLeft: espaco.md,
          borderRadius: busca ? raio.cheio : raio.md,
          backgroundColor: cores.superficie,
          borderWidth: 1,
          borderColor: erro ? cores.perigo : foco ? cores.texto : cores.bordaControle,
          boxShadow: foco ? `0 0 0 1px ${erro ? cores.perigo : cores.texto}` : undefined,
        }}>
        {busca && <Search size={20} color={cores.textoSuave} style={{ marginRight: espaco.xs }} />}
        <TextInput
          {...resto}
          value={valor}
          onChangeText={aoMudar}
          aria-label={resto['aria-label'] ?? rotulo}
          aria-labelledby={busca || resto['aria-label'] ? undefined : id}
          accessibilityHint={erro ?? ajuda}
          placeholder={busca ? rotulo : resto.placeholder}
          placeholderTextColor={cores.textoSuave}
          secureTextEntry={tipo === 'senha' && !visivel}
          onFocus={() => setFoco(true)}
          onBlur={() => setFoco(false)}
          style={[
            tipografia.corpo,
            SEM_PINTURA,
            { lineHeight: undefined, flex: 1, minHeight: resto.multiline ? 24 + linhas * 24 : undefined, textAlignVertical: resto.multiline ? 'top' : undefined, minWidth: 0, color: cores.texto, paddingVertical: espaco.sm, paddingRight: espaco.sm, outlineWidth: 0 },
          ]}
        />
        {tipo === 'senha' && (
          <BotaoIcone icone={visivel ? EyeOff : Eye} rotulo={visivel ? 'Esconder senha' : 'Mostrar senha'} aoTocar={() => setVisivel(!visivel)} />
        )}
        {busca && valor !== '' && <BotaoIcone icone={X} rotulo="Limpar busca" aoTocar={() => aoMudar('')} />}
      </View>
      {erro ? (
        <View role="alert" style={{ flexDirection: 'row', gap: espaco.xxs + 2, alignItems: 'center' }}>
          <CircleAlert size={16} color={cores.perigo} />
          <Texto variante="legenda" cor="perigo" style={{ flex: 1 }}>
            {erro}
          </Texto>
        </View>
      ) : ajuda ? (
        <Texto variante="legenda" cor="textoSuave">
          {ajuda}
        </Texto>
      ) : null}
    </View>
  );
}
