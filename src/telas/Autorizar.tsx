import { useState } from 'react';
import { View } from 'react-native';

import { Botao } from '@/ui/Botao';
import { Interruptor } from '@/ui/Selecao';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { useTermos, type Termo } from './Aceite';
import { TextoLegal } from './TextoLegal';

export function useTermo(tipo: Termo['tipo']) {
  const termos = useTermos();
  return { ...termos, data: termos.data?.find((t) => t.tipo === tipo) };
}

/** Autorização em destaque, com o texto completo a um toque. */
export function Autorizar({ termo, titulo, descricao, ligado, aoMudar, erro }: { termo: Termo; titulo: string; descricao?: string; ligado: boolean; aoMudar: (v: boolean) => void; erro?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <View>
      <Interruptor titulo={titulo} descricao={descricao} ligado={ligado} aoMudar={aoMudar} />
      {erro && (
        <Texto variante="legenda" cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <View style={{ alignItems: 'flex-start' }}>
        <Botao titulo={`Ler: ${termo.titulo}`} variante="discreto" aoTocar={() => setAberto(true)} />
      </View>
      <Folha aberta={aberto} titulo={termo.titulo} aoFechar={() => setAberto(false)}>
        <TextoLegal texto={termo.texto} />
      </Folha>
    </View>
  );
}
