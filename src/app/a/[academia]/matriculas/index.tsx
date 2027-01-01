import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { useLinkMatricula, usePedidos } from '@/dados/matricula';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { idade } from '@/dados/validar';
import { Compartilhar, site } from '@/telas/Compartilhar';
import { Avatar, Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { ClipboardList, Share2 } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { QrCode } from '@/ui/QrCode';
import { Interruptor } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

function Divulgar() {
  const { academia } = useAcademia();
  const link = useLinkMatricula(academia.id, true);
  const { executar } = useAcao();
  const [trocar, setTrocar] = useState(false);
  const mudar = (p_aberta: boolean, p_trocar = false) => chamar('mudar_link_matricula', { p_academia: academia.id, p_aberta, p_trocar });
  return (
    <Consulta consulta={link} linhas={1}>
      {({ codigo, aberta }) => {
        const url = `${site()}/matricula/${codigo}`;
        return (
          <>
            <Texto cor="textoSuave">Envie o link ou deixe o código na recepção. Cada pedido espera a sua aprovação.</Texto>
            <Interruptor titulo="Receber matrículas pelo link" ligado={aberta} aoMudar={(v) => void executar(() => mudar(v), { sucesso: v ? 'Matrículas abertas.' : 'Matrículas fechadas.' })} />
            {aberta && (
              <>
                <QrCode texto={url} rotulo="Código para abrir a matrícula com a câmera" />
                <Compartilhar link={url} texto={`Faça sua matrícula na ${academia.nome}: ${url}`} />
                <Botao titulo="Trocar o link" variante="discreto" largo aoTocar={() => setTrocar(true)} />
              </>
            )}
            <Confirmacao
              aberta={trocar}
              titulo="Trocar o link?"
              texto="O link e o código impresso atuais param de funcionar. Os pedidos já enviados continuam."
              acao="Trocar link"
              aoFechar={() => setTrocar(false)}
              aoConfirmar={() => {
                setTrocar(false);
                void executar(() => mudar(true, true), { sucesso: 'Link trocado.' });
              }}
            />
          </>
        );
      }}
    </Consulta>
  );
}

export default function Matriculas() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const [divulgar, setDivulgar] = useState(false);
  const pedidos = usePedidos(academia.id, pode('alunos.editar'));
  if (!pode('alunos.editar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina titulo="Matrículas" texto="Pedidos enviados pelo link da academia." voltarPara={`/a/${academia.id}/alunos`} acao={<Botao titulo="Link de matrícula" icone={Share2} aoTocar={() => setDivulgar(true)} />}>
      <Secao titulo="Para analisar">
        <Cartao semPreenchimento>
          <Consulta consulta={pedidos}>
            {(lista) =>
              lista.length === 0 ? (
                <Mensagem icone={ClipboardList} titulo="Nenhum pedido esperando" texto="Divulgue o link: a pessoa preenche pelo celular e o pedido chega aqui." acao={{ titulo: 'Divulgar o link', aoTocar: () => setDivulgar(true) }} />
              ) : (
                lista.map((p, i) => (
                  <Item
                    key={p.id}
                    titulo={p.nome}
                    detalhe={`${idade(p.nascimento)} anos. ${p.turma ?? 'Turma a combinar'}. Enviado ${p.proprio ? 'pela própria pessoa' : `por ${p.enviado_por}`} em ${new Date(p.criado_em).toLocaleDateString('pt-BR')}`}
                    inicio={<Avatar nome={p.nome} />}
                    aoTocar={() => router.push(`/a/${academia.id}/matriculas/${p.id}` as Href)}
                    ultimo={i === lista.length - 1}
                  />
                ))
              )
            }
          </Consulta>
        </Cartao>
      </Secao>
      <Folha aberta={divulgar} titulo="Link de matrícula" aoFechar={() => setDivulgar(false)}>
        {divulgar && <Divulgar />}
      </Folha>
    </Pagina>
  );
}
