import { useState } from 'react';
import { Linking, Platform, Share, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { reais, type Cobranca } from '@/dados/financeiro';
import { pedirAsaas } from '@/dados/provedor';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { cpfValido, mascaraCpf, mostrarData } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Copy, CreditCard, FileText, Link2 } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { QrCode } from '@/ui/QrCode';
import { Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Compartilhar } from './Compartilhar';

type Resposta = { paga?: boolean; falta_cpf?: boolean };

const Teste = () => (
  <View style={{ flexDirection: 'row' }}>
    <Selo titulo="Teste: nada é cobrado" tom="alerta" />
  </View>
);

function useCopiar() {
  const avisar = useAviso();
  return (texto: string, oQue: string) =>
    Platform.OS === 'web'
      ? void navigator.clipboard.writeText(texto).then(
          () => avisar({ texto: `${oQue} copiado.` }),
          () => avisar({ texto: 'Não foi possível copiar. Selecione o código e copie.', tom: 'perigo' }),
        )
      : void Share.share({ message: texto });
}

/** Pix, boleto ou cartão. Os dados do cartão são digitados só na página do Asaas. */
export function PagarPeloApp({ c }: { c: Cobranca }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const avisar = useAviso();
  const copiar = useCopiar();
  const [pedeCpf, setPedeCpf] = useState(false);
  const [cpf, setCpf] = useState('');
  const [erro, setErro] = useState<string>();
  const o = c.online.aberto;
  const abrir = () => {
    if (pedeCpf && !cpfValido(cpf)) return setErro('CPF inválido. Confira os números.');
    setErro(undefined);
    void executar(
      async () => {
        if (pedeCpf) await chamar('informar_meu_cpf', { p_academia: academia.id, p_cpf: cpf });
        const r = await pedirAsaas<Resposta>({ acao: 'pagar', cobranca: c.id });
        setPedeCpf(Boolean(r.falta_cpf));
        if (r.paga) avisar({ texto: 'Este pagamento já foi confirmado.' });
      },
      { aoErro: setErro },
    );
  };
  return (
    <Secao titulo="Pagar pelo app">
      <Cartao>
        {c.online.teste && <Teste />}
        {o && o.falhas_cartao > 0 && (
          <Texto cor="perigo" role="alert">
            O cartão autorizado foi recusado. Pague por aqui{o.falhas_cartao < 3 ? ' ou aguarde a próxima tentativa' : ''}.
          </Texto>
        )}
        {o?.atual ? (
          <>
            {o.pix && (
              <>
                <QrCode texto={o.pix} rotulo={`Código Pix de ${reais(o.valor ?? c.valor)}`} />
                <Botao titulo="Copiar código Pix" icone={Copy} largo aoTocar={() => copiar(o.pix!, 'Código Pix')} />
              </>
            )}
            {o.link && <Botao titulo="Pagar com cartão" icone={CreditCard} variante="secundario" largo aoTocar={() => void Linking.openURL(o.link!)} />}
            {o.boleto && <Botao titulo="Abrir boleto" icone={FileText} variante="secundario" largo aoTocar={() => void Linking.openURL(o.boleto!)} />}
            {o.linha && <Botao titulo="Copiar código do boleto" icone={Copy} variante="secundario" largo aoTocar={() => copiar(o.linha!, 'Código do boleto')} />}
            <Texto cor="textoSuave">
              {reais(o.valor ?? c.valor)}
              {o.vencimento ? `, para pagar até ${mostrarData(o.vencimento)}` : ''}. A confirmação aparece aqui sozinha: no Pix e no cartão, em instantes; no boleto, em até 3 dias úteis.
            </Texto>
          </>
        ) : (
          <>
            {pedeCpf && <Campo rotulo="Seu CPF" valor={cpf} aoMudar={(v) => setCpf(mascaraCpf(v))} inputMode="numeric" placeholder="000.000.000-00" ajuda="O Asaas exige o CPF de quem paga. Ele fica no seu cadastro." />}
            {erro && (
              <Texto cor="perigo" role="alert">
                {erro}
              </Texto>
            )}
            <Botao titulo="Pagar com Pix, cartão ou boleto" largo carregando={executando} aoTocar={abrir} />
            <Texto variante="legenda" cor="textoSuave">
              O pagamento é feito pelo Asaas, que recebe seu nome e CPF. Os dados do cartão são digitados na página dele e não passam pelo app.
            </Texto>
          </>
        )}
      </Cartao>
    </Secao>
  );
}

/** A recepção gera o link e envia para quem paga. */
export function LinkDePagamento({ c }: { c: Cobranca }) {
  const { executar, executando } = useAcao();
  const avisar = useAviso();
  const { academia } = useAcademia();
  const [aberto, setAberto] = useState(false);
  const link = c.online.aberto?.atual ? c.online.aberto.link : null;
  const gerar = () =>
    void executar(async () => {
      const r = await pedirAsaas<Resposta>({ acao: 'pagar', cobranca: c.id });
      if (r.falta_cpf) throw { code: 'P0001', message: 'Falta o CPF de quem paga. Inclua no cadastro e tente de novo.' };
      if (r.paga) avisar({ texto: 'Este pagamento já foi confirmado.' });
      else setAberto(true);
    });
  return (
    <>
      <View style={{ flexDirection: 'row' }}>
        <Botao titulo="Enviar link de pagamento" icone={Link2} variante="secundario" carregando={executando} aoTocar={() => (link ? setAberto(true) : gerar())} />
      </View>
      <Folha aberta={aberto && Boolean(link)} titulo="Link de pagamento" aoFechar={() => setAberto(false)}>
        {c.online.teste && <Teste />}
        <Texto>Quem abrir paga por Pix, cartão ou boleto, sem precisar entrar no app. A baixa entra sozinha.</Texto>
        {link && <Compartilhar link={link} texto={`${academia.nome}: cobrança de ${reais(c.online.aberto?.valor ?? c.valor)}. Pague por aqui: ${link}`} />}
      </Folha>
    </>
  );
}
