import { useState } from 'react';
import { View } from 'react-native';

import { Aluno } from '@/galeria/Aluno';
import { Dono } from '@/galeria/Dono';
import { Pagina } from '@/galeria/Pagina';
import { Professor } from '@/galeria/Professor';
import { Selo } from '@/ui/Basicos';
import { Segmentado } from '@/ui/Selecao';

export default function Telas() {
  const [perfil, setPerfil] = useState<'aluno' | 'professor' | 'dono'>('aluno');
  return (
    <Pagina titulo="Telas de amostra" texto="Três telas montadas com as peças, para você sentir o resultado. Nada aqui é salvo.">
      <Selo titulo="Dados de demonstração" tom="info" />
      <Segmentado
        rotulo="Perfil"
        valor={perfil}
        aoMudar={setPerfil}
        opcoes={[
          { valor: 'aluno', titulo: 'Aluno' },
          { valor: 'professor', titulo: 'Professor' },
          { valor: 'dono', titulo: 'Dono' },
        ]}
      />
      <View style={{ width: '100%', maxWidth: perfil === 'dono' ? undefined : 480, alignSelf: 'center' }}>
        {perfil === 'aluno' ? <Aluno /> : perfil === 'professor' ? <Professor /> : <Dono />}
      </View>
    </Pagina>
  );
}
