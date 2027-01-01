import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { sairDaConta } from '@/dados/sair';
import { chamar, supabase } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Pagina } from '@/ui/Pagina';
import { Interruptor } from '@/ui/Selecao';
import { Folha } from '@/ui/Sobreposicao';
import { TextoLegal } from './TextoLegal';

export type Termo = { id: string; tipo: 'uso' | 'privacidade' | 'matricula' | 'saude'; titulo: string; texto: string; versao: string; publicado_em: string };

export function useTermos() {
  return useQuery({
    queryKey: ['termos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('termos').select('id, tipo, titulo, texto, versao, publicado_em').eq('vigente', true).order('tipo');
      if (error) throw error;
      return data as Termo[];
    },
  });
}

export function Aceite() {
  const termos = useTermos();
  const { executar, executando } = useAcao();
  const [li, setLi] = useState(false);
  const [aberto, setAberto] = useState<Termo | null>(null);
  const [visivel, setVisivel] = useState(false);

  return (
    <Pagina estreita titulo="Antes de começar" texto="Leia os documentos abaixo. Eles explicam como o sistema funciona e como cuidamos dos seus dados.">
      <Consulta consulta={termos} linhas={2}>
        {(todos) => {
          const lista = todos.filter((t) => t.tipo === 'uso' || t.tipo === 'privacidade');
          return (
            <>
              <Cartao semPreenchimento>
                {lista.map((t, i) => (
                  <Item
                    key={t.id}
                    titulo={t.titulo}
                    ultimo={i === lista.length - 1}
                    aoTocar={() => {
                      setAberto(t);
                      setVisivel(true);
                    }}
                  />
                ))}
              </Cartao>
              <Interruptor titulo="Li e aceito os documentos" ligado={li} aoMudar={setLi} />
              <View style={{ gap: espaco.xs }}>
                <Botao titulo="Continuar" largo desativado={!li} carregando={executando} aoTocar={() => void executar(() => chamar('aceitar_termos', { p_termos: lista.map((t) => t.id) }))} />
                <Botao titulo="Sair da conta" variante="discreto" largo aoTocar={() => void sairDaConta()} />
              </View>
            </>
          );
        }}
      </Consulta>
      <Folha aberta={visivel} titulo={aberto?.titulo ?? ''} aoFechar={() => setVisivel(false)}>
        {aberto && <TextoLegal texto={aberto.texto} />}
      </Folha>
    </Pagina>
  );
}
