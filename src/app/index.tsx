import { Check } from '@/ui/icones';
import { useState } from 'react';
import { View } from 'react-native';

import { adulto } from '@/galeria/demonstracao';
import { Pagina, Secao } from '@/galeria/Pagina';
import { contraste, COR_VALIDA } from '@/tema/contraste';
import { useTema } from '@/tema/Tema';
import { DESTAQUE_PADRAO, espaco, raio, type Cores } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Faixa } from '@/ui/Faixa';
import { Interruptor, Segmentado } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';
import { Toque } from '@/ui/Toque';

const sugestoes = [
  { cor: DESTAQUE_PADRAO, nome: 'Tatame' },
  { cor: '#3d7be0', nome: 'Azul' },
  { cor: '#d9a21b', nome: 'Ouro' },
  { cor: '#d8492f', nome: 'Brasa' },
  { cor: '#8a5cd6', nome: 'Violeta' },
  { cor: '#dad7cf', nome: 'Kimono' },
];

const paleta: [keyof Cores, string][] = [
  ['fundo', 'Fundo'],
  ['superficie', 'Cartão'],
  ['elevado', 'Elevado'],
  ['destaque', 'Destaque'],
  ['sucesso', 'Sucesso'],
  ['alerta', 'Atenção'],
  ['perigo', 'Problema'],
  ['info', 'Informação'],
];

export default function Base() {
  const { cores, tema, cor, reduzirMovimento, mudar } = useTema();
  const [digitada, setDigitada] = useState(cor);
  const corInvalida = !COR_VALIDA.test(digitada);
  const ajustada = !corInvalida && cores.destaque !== cor.toLowerCase();

  const escolher = (c: string) => {
    setDigitada(c);
    mudar({ cor: c });
  };

  return (
    <Pagina titulo="Sistema visual" texto="A base de todas as telas. Mude o tema e a cor aqui e navegue pelas abas: tudo acompanha.">
      <Cartao semPreenchimento>
        <View style={{ padding: espaco.lg, gap: espaco.xxs }}>
          <Texto variante="legenda" cor="textoSuave">
            Exemplo de faixa
          </Texto>
          <Texto variante="titulo" role="none">
            Roxa, 2 graus
          </Texto>
        </View>
        <Faixa desenho={adulto[2]} graus={2} progresso={0.6} altura={72} sangrada />
        <View style={{ padding: espaco.lg }}>
          <Texto cor="textoSuave">O restante da tela é neutro para que a faixa seja o elemento mais forte.</Texto>
        </View>
      </Cartao>

      <Secao titulo="Aparência">
        <Cartao>
          <Segmentado
            rotulo="Tema"
            valor={tema}
            aoMudar={(t) => mudar({ tema: t })}
            opcoes={[
              { valor: 'escuro', titulo: 'Escuro' },
              { valor: 'claro', titulo: 'Claro' },
              { valor: 'sistema', titulo: 'Do aparelho' },
            ]}
          />
          <Interruptor titulo="Reduzir movimento" descricao="Troca as animações por mudanças simples" ligado={reduzirMovimento} aoMudar={(v) => mudar({ reduzirMovimento: v })} />
        </Cartao>
      </Secao>

      <Secao titulo="Cor da academia" texto="Cada academia escolhe a sua. Se a cor ficar difícil de ler, o sistema corrige o tom sozinho.">
        <Cartao>
          <View role="radiogroup" aria-label="Cores sugeridas" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
            {sugestoes.map((s) => {
              const ativa = s.cor === cor;
              return (
                <Toque key={s.cor} role="radio" aria-checked={ativa} aria-label={s.nome} onPress={() => escolher(s.cor)} style={{ alignItems: 'center', gap: espaco.xxs, width: 64 }}>
                  <View style={{ width: 48, height: 48, borderRadius: raio.md, backgroundColor: s.cor, borderWidth: ativa ? 3 : 1, borderColor: ativa ? cores.texto : cores.bordaControle, alignItems: 'center', justifyContent: 'center' }}>
                    {ativa && <Check size={22} color={contraste(s.cor, '#000000') > 4.5 ? '#000' : '#fff'} strokeWidth={3} />}
                  </View>
                  <Texto variante="legenda">{s.nome}</Texto>
                </Toque>
              );
            })}
          </View>
          <Campo
            rotulo="Outra cor"
            valor={digitada}
            autoCapitalize="none"
            maxLength={7}
            aoMudar={(v) => {
              setDigitada(v);
              if (COR_VALIDA.test(v)) mudar({ cor: v.toLowerCase() });
            }}
            erro={corInvalida ? 'Use o formato #1a2b3c, com 6 letras ou números.' : undefined}
            ajuda={ajustada ? `Tom ajustado para ${cores.destaque} neste tema, para continuar legível.` : 'Esta cor é usada como está.'}
          />
          <Botao titulo="Voltar à cor padrão" variante="secundario" desativado={cor === DESTAQUE_PADRAO} aoTocar={() => escolher(DESTAQUE_PADRAO)} />
        </Cartao>
      </Secao>

      <Secao titulo="Paleta">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          {paleta.map(([chave, nome]) => (
            <View key={chave} style={{ flexGrow: 1, flexBasis: 140, gap: espaco.xxs }}>
              <View style={{ height: 64, borderRadius: raio.md, backgroundColor: cores[chave], borderWidth: 1, borderColor: cores.borda }} />
              <Texto variante="rotulo">{nome}</Texto>
              <Texto variante="legenda" cor="textoSuave">
                {cores[chave]}
              </Texto>
            </View>
          ))}
        </View>
      </Secao>

      <Secao titulo="Tipografia" texto="Archivo em quatro pesos. Os números têm largura igual, para não dançar nas tabelas.">
        <Cartao>
          <Texto variante="numeroGigante">1.284</Texto>
          <Texto variante="numero">R$ 18.420</Texto>
          <Texto variante="titulo" role="none">
            Título de tela
          </Texto>
          <Texto variante="subtitulo" role="none">
            Título de seção
          </Texto>
          <Texto variante="destaque">Nome em uma lista</Texto>
          <Texto>Texto corrido, usado em explicações e comunicados.</Texto>
          <Texto variante="rotulo">Rótulo de campo</Texto>
          <Texto variante="legenda" cor="textoSuave">
            Legenda com informação de apoio
          </Texto>
        </Cartao>
      </Secao>
    </Pagina>
  );
}
