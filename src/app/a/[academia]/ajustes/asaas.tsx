import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { oQueFazer, pedirAsaas, useProvedor, type Provedor } from '@/dados/provedor';
import { useAcao } from '@/dados/useAcao';
import { mostrarData } from '@/dados/validar';
import { Linha } from '@/telas/Linha';
import { Cartao, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Confirmacao, Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

function Chave({ troca, aoSalvar }: { troca?: boolean; aoSalvar?: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [chave, setChave] = useState('');
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    if (!chave.trim()) return setErro('Cole a chave.');
    setErro(undefined);
    const ok = await executar(() => pedirAsaas({ acao: 'ligar', academia: academia.id, chave }), { sucesso: troca ? 'Chave trocada.' : 'Conta do Asaas conectada.', aoErro: setErro });
    if (ok) {
      setChave('');
      aoSalvar?.();
    }
  };
  return (
    <>
      <Campo rotulo="Chave do Asaas" tipo="senha" valor={chave} aoMudar={setChave} autoCapitalize="none" autoCorrect={false} autoComplete="off" ajuda="Começa com $aact_. Depois de salva, não aparece mais para ninguém." />
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo={troca ? 'Trocar chave' : 'Conectar'} largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

const Passos = ({ demonstracao }: { demonstracao: boolean }) => (
  <>
    <Secao titulo="Como conectar">
      <Cartao>
        <Texto>1. Abra uma conta no Asaas em nome da academia, ou entre na que já tem.</Texto>
        <Texto>2. No site do Asaas, em Integrações, crie uma chave de API. Só quem administra a conta consegue, e ela aparece uma vez.</Texto>
        <Texto>3. Para o Pix, cadastre uma chave Pix no Asaas.</Texto>
        <Texto>4. Cole a chave de API aqui.</Texto>
        <Botao titulo="Abrir o site do Asaas" variante="secundario" largo aoTocar={() => void Linking.openURL(demonstracao ? 'https://sandbox.asaas.com' : 'https://www.asaas.com')} />
      </Cartao>
    </Secao>
    <Secao titulo="Chave" texto={demonstracao ? 'Esta é uma academia de demonstração: só aceita a chave do ambiente de teste do Asaas.' : 'O dinheiro cai direto na conta da academia no Asaas. As tarifas são as combinadas entre vocês.'}>
      <Chave />
    </Secao>
  </>
);

function Ligada({ conta }: { conta: NonNullable<Provedor['conta']> }) {
  const { academia } = useAcademia();
  const avisar = useAviso();
  const { executar, executando } = useAcao();
  const [folha, setFolha] = useState<'trocar' | 'desligar' | 'forcar' | null>(null);
  const desligar = (sem_avisar: boolean) => {
    setFolha(null);
    void executar(async () => {
      for (let n = 0; n < 100; n++) {
        const r = await pedirAsaas<{ ok?: boolean; resta?: number; chave_recusada?: boolean }>({ acao: 'desligar', academia: academia.id, sem_avisar });
        if (r.chave_recusada) return setFolha('forcar');
        if (r.ok) return avisar({ texto: 'Conta do Asaas desligada.' });
      }
    });
  };
  return (
    <>
      <Cartao>
        <View style={{ flexDirection: 'row' }}>
          <Selo titulo={conta.problema ? 'Precisa de atenção' : conta.ambiente === 'teste' ? 'Ambiente de teste' : 'Conectada'} tom={conta.problema ? 'perigo' : conta.ambiente === 'teste' ? 'alerta' : 'sucesso'} />
        </View>
        {conta.problema && <Texto cor="perigo">{oQueFazer[conta.problema]}</Texto>}
        {conta.ambiente === 'teste' && <Texto>Nenhum valor é cobrado de verdade, mas a baixa entra no financeiro. Use só para testar.</Texto>}
        {!conta.aprovada && <Texto>O Asaas ainda não aprovou o cadastro da academia. Até lá, alguns pagamentos podem não funcionar. Conclua no site do Asaas e troque a chave aqui para conferir de novo.</Texto>}
        <Linha rotulo="Conta" valor={conta.titular} />
        <Linha rotulo="Conectada em" valor={mostrarData(conta.ligada_em)} />
        <Linha rotulo="Último aviso de pagamento" valor={conta.ultimo_aviso ? new Date(conta.ultimo_aviso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Nenhum ainda'} />
        <Linha rotulo="Pagamentos abertos no app" valor={`${conta.abertas}`} />
        <Linha rotulo="Cartões automáticos" valor={`${conta.cartoes}`} />
      </Cartao>
      <Texto cor="textoSuave">Quem paga vê Pix, cartão e boleto na cobrança. A baixa entra sozinha quando o Asaas confirma, e tudo é conferido de novo uma vez por dia.</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Botao titulo="Trocar chave" variante="secundario" aoTocar={() => setFolha('trocar')} />
        <Botao titulo="Desligar" variante="secundario" carregando={executando} aoTocar={() => setFolha('desligar')} />
      </View>
      <Folha aberta={folha === 'trocar'} titulo="Trocar chave" aoFechar={() => setFolha(null)}>
        <Texto>Use uma chave nova da mesma conta. Para mudar de conta, desligue antes.</Texto>
        <Chave troca aoSalvar={() => setFolha(null)} />
      </Folha>
      <Confirmacao
        aberta={folha === 'desligar'}
        titulo="Desligar o Asaas?"
        texto="O Pix, os boletos e os links abertos deixam de valer, e os cartões automáticos são apagados. As cobranças continuam em aberto, para receber de outra forma. Devoluções dos pagamentos antigos passam a ser feitas pelo site do Asaas."
        acao="Desligar"
        aoFechar={() => setFolha(null)}
        aoConfirmar={() => desligar(false)}
      />
      <Confirmacao
        aberta={folha === 'forcar'}
        titulo="O Asaas não aceita mais a chave"
        texto="Por isso não conseguimos cancelar os pagamentos abertos lá. Se desligar assim, cancele pelo site do Asaas, ou um pagamento feito não vai aparecer aqui. Outra saída é trocar a chave e desligar depois."
        acao="Desligar mesmo assim"
        aoFechar={() => setFolha(null)}
        aoConfirmar={() => desligar(true)}
      />
    </>
  );
}

export default function TelaAsaas() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const voltar = `/a/${academia.id}/ajustes`;
  const consulta = useProvedor(academia.id, pode('provedor.conectar'));
  if (!pode('provedor.conectar')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina estreita titulo="Receber pelo app" texto="Pix, boleto e cartão pela conta da academia no Asaas." voltarPara={voltar}>
      <Consulta consulta={consulta}>{(p) => (p.conta ? <Ligada conta={p.conta} /> : <Passos demonstracao={p.demonstracao} />)}</Consulta>
    </Pagina>
  );
}
