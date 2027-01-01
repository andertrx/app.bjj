import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { useCertificado, type Certificado } from '@/dados/graduacao';
import { mostrarData } from '@/dados/validar';
import { Compartilhar, site } from '@/telas/Compartilhar';
import { TemaAcademia, useFormato } from '@/tema/Tema';
import { criarCores, espaco, raio } from '@/tema/tokens';
import { Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { nomeGraduacao, Faixa } from '@/ui/Faixa';
import { Award, Printer, Share2 } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Pagina } from '@/ui/Pagina';
import { QrCode } from '@/ui/QrCode';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

/** Ao imprimir, sai só o papel, com as cores da faixa. */
function useImpressao() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const e = document.createElement('style');
    e.textContent = '@media print{@page{size:landscape;margin:12mm}body *{visibility:hidden}#certificado,#certificado *{visibility:visible;-webkit-print-color-adjust:exact;print-color-adjust:exact}#certificado{position:fixed;inset:0;margin:auto;height:fit-content}}';
    document.head.append(e);
    return () => e.remove();
  }, []);
}

function Papel({ c, link }: { c: Certificado; link: string }) {
  const largo = useFormato() !== 'celular';
  // Papel é sempre claro, no tema que for.
  const cores = criarCores('claro', c.cor);
  const tinta = { color: cores.texto };
  const suave = { color: cores.textoSuave };
  return (
    <View nativeID="certificado" style={{ backgroundColor: '#ffffff', borderRadius: raio.lg, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' }}>
      <View style={{ padding: largo ? espaco.xl : espaco.lg, gap: espaco.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
          <Marca nome={c.academia} logo={c.logo} tamanho={56} />
          <View style={{ flex: 1 }}>
            <Texto variante="destaque" style={tinta}>
              {c.academia}
            </Texto>
            <Texto variante="rotulo" style={suave}>
              {c.cidade}
            </Texto>
          </View>
        </View>
        <View style={{ gap: espaco.xs }}>
          <Texto style={suave}>Certificado de graduação em {c.modalidade}</Texto>
          <Texto variante="titulo" style={tinta}>
            {c.nome}
          </Texto>
          <Texto variante="subtitulo" style={tinta}>
            {nomeGraduacao(c.faixa, c.grau)}
          </Texto>
        </View>
      </View>
      <Faixa desenho={c.faixa} graus={c.grau} altura={64} sangrada />
      <View style={{ padding: largo ? espaco.xl : espaco.lg, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco.lg }}>
        <View style={{ gap: espaco.xxs, flexShrink: 1 }}>
          <Texto style={tinta}>{mostrarData(c.data)}</Texto>
          {c.por && <Texto style={tinta}>Graduação registrada por {c.por}</Texto>}
          <Texto variante="legenda" style={suave}>
            Emitido pela academia. O QR confirma se ainda é válido.
          </Texto>
        </View>
        <QrCode texto={link} rotulo="Código para conferir este certificado" tamanho={96} />
      </View>
    </View>
  );
}

/** Página pública: qualquer pessoa com o código confere se o certificado vale. */
export default function TelaCertificado() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const router = useRouter();
  const certificado = useCertificado(codigo);
  const [enviar, setEnviar] = useState(false);
  useImpressao();
  const link = `${site()}/c/${codigo}`;
  return (
    <Pagina titulo="Certificado" voltarPara="/">
      <Consulta consulta={certificado}>
        {(c) =>
          !c ? (
            <Mensagem icone={Award} titulo="Certificado não encontrado" texto="Confira se o endereço está completo ou fale com a academia." acao={{ titulo: 'Ir para o início', aoTocar: () => router.replace('/') }} />
          ) : !c.valido ? (
            <Mensagem icone={Award} titulo="Certificado anulado" texto={`A academia ${c.academia} anulou esta graduação.`} acao={{ titulo: 'Ir para o início', aoTocar: () => router.replace('/') }} />
          ) : (
            <TemaAcademia cor={c.cor}>
              <View style={{ gap: espaco.lg }}>
                <Selo titulo={`Válido em ${new Date().toLocaleDateString('pt-BR')}`} tom="sucesso" />
                <Papel c={c} link={link} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  {Platform.OS === 'web' && <Botao titulo="Imprimir ou salvar em PDF" icone={Printer} aoTocar={() => window.print()} />}
                  <Botao titulo="Enviar" icone={Share2} variante="secundario" aoTocar={() => setEnviar(true)} />
                </View>
                <Folha aberta={enviar} titulo="Enviar certificado" aoFechar={() => setEnviar(false)}>
                  <Texto cor="textoSuave">Quem tiver o link vê o nome, a faixa e a data. De menores de idade, só o primeiro nome.</Texto>
                  <Compartilhar link={link} texto={`${nomeGraduacao(c.faixa, c.grau)}. Certificado da ${c.academia}: ${link}`} />
                </Folha>
              </View>
            </TemaAcademia>
          )
        }
      </Consulta>
    </Pagina>
  );
}
