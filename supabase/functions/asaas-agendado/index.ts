// Chamada pelo agendador do banco a cada 15 minutos: cancela, confere, atualiza valores e cobra os cartões autorizados.
import { asaas, cobrarCartao, contaDe, liberar, preparar, Recusa, sincronizar, type Conta } from '../_shared/asaas.ts';
import { banco, emGrupos } from '../_shared/banco.ts';

type Tarefa = { academia: string; saude: boolean; cancelar: string[]; renovar: string[]; conferir: string[]; cobrar: string[] };

async function saude(conta: Conta) {
  await asaas(conta, 'GET', '/myAccount/status/');
  await banco('servidor_pendencia', { p_academia: conta.academia, p_tipo: 'chave_recusada', p_aberta: false });
  let certo = false;
  try {
    const w = await asaas<{ enabled: boolean; interrupted: boolean }>(conta, 'GET', `/webhooks/${conta.aviso_externo}`);
    certo = w.enabled && !w.interrupted;
    // Os avisos parados ficam guardados no Asaas e voltam a chegar quando a fila é religada.
    if (!certo) certo = Boolean(await asaas(conta, 'PUT', `/webhooks/${conta.aviso_externo}`, { enabled: true, interrupted: false }));
  } catch (e) {
    if (!(e instanceof Recusa) || e.status === 401) throw e;
  }
  await banco('servidor_pendencia', { p_academia: conta.academia, p_tipo: 'avisos_parados', p_aberta: !certo });
}

async function cuidar(t: Tarefa) {
  const conta = await contaDe(t.academia);
  let parar = false;
  const tentar = (fazer: (id: string) => Promise<unknown>) => async (id: string) => {
    if (parar) return;
    try {
      await fazer(id);
    } catch (e) {
      if (e instanceof Recusa && e.status === 401) {
        parar = true;
        await banco('servidor_pendencia', { p_academia: t.academia, p_tipo: 'chave_recusada', p_aberta: true });
      } else console.error(e instanceof Error ? e.message : 'falha'); // uma que falha não segura as outras
    }
  };
  if (t.saude) await tentar(() => saude(conta))('');
  await emGrupos(t.cancelar, tentar((id) => liberar(conta, id)));
  await emGrupos(
    t.conferir,
    tentar(async (id) =>
      sincronizar(
        conta,
        await asaas(conta, 'GET', `/payments/${id}`).catch((e) => {
          if (e instanceof Recusa && e.status === 404) return { id, deleted: true };
          throw e;
        }),
      ),
    ),
  );
  await emGrupos(t.renovar, tentar((id) => preparar(conta, id)));
  await emGrupos(t.cobrar, tentar((id) => cobrarCartao(conta, id)), 2);
}

Deno.serve(async (req) => {
  const segredo = req.headers.get('x-segredo') ?? '';
  if (req.method !== 'POST' || segredo.length < 32 || !(await banco<boolean>('servidor_segredo', { p_segredo: segredo }).catch(() => false))) return new Response(null, { status: 401 });
  await emGrupos(await banco<Tarefa[]>('servidor_fila', {}), (t) => cuidar(t).catch((e) => console.error(e instanceof Error ? e.message : 'falha')), 4);
  return Response.json({ ok: true });
});
