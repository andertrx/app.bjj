import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { useLinkMatricula, usePedidos } from '@/dados/matricula';
import { idade } from '@/dados/validar';
import { Divulgar } from '@/telas/Divulgar';
import { Avatar, Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { ClipboardList, Share2 } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Folha } from '@/ui/Sobreposicao';

export default function Matriculas() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const [divulgar, setDivulgar] = useState(false);
  const link = useLinkMatricula(academia.id, divulgar);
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
        {divulgar && (
          <Divulgar
            link={link}
            rpc="mudar_link_matricula"
            caminho="matricula"
            explicacao="Envie o link ou deixe o código na recepção. Cada pedido espera a sua aprovação."
            interruptor="Receber matrículas pelo link"
            abriu="Matrículas abertas."
            fechou="Matrículas fechadas."
            qr="Código para abrir a matrícula com a câmera"
            convite={`Faça sua matrícula na ${academia.nome}:`}
          />
        )}
      </Folha>
    </Pagina>
  );
}
