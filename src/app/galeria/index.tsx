import { View } from 'react-native';

import { adulto } from '@/galeria/demonstracao';
import { Pagina, Secao } from '@/ui/Pagina';
import { useTema } from '@/tema/Tema';
import { DESTAQUE_PADRAO, espaco, raio, type Cores } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { EscolhaCor } from '@/ui/EscolhaCor';
import { Faixa } from '@/ui/Faixa';
import { Interruptor, Segmentado } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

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
          <EscolhaCor cor={cor} aoMudar={(c) => mudar({ cor: c })} />
          <Botao titulo="Voltar à cor padrão" variante="secundario" desativado={cor === DESTAQUE_PADRAO} aoTocar={() => mudar({ cor: DESTAQUE_PADRAO })} />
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
