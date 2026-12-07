// Aviso do Mercado Pago: quando um pagamento é aprovado, manda um e-mail com o pedido
// (cor, tamanho, quantidade e endereço) pelo Formspree, o mesmo serviço da lista de e-mails.
// O pagamento é sempre consultado de novo no Mercado Pago, então um aviso falso não gera e-mail.
const FORM = process.env.FORMSPREE_PEDIDOS || 'https://formspree.io/f/xoevwynq';
const ok = () => new Response('ok', { status: 200 });

export async function POST(request) {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return ok();
  const u = new URL(request.url);
  let body = {};
  try { body = await request.json(); } catch {}
  const tipo = body.type || u.searchParams.get('type') || u.searchParams.get('topic');
  const id = String(body?.data?.id || u.searchParams.get('data.id') || u.searchParams.get('id') || '').replace(/\D/g, '');
  if (tipo !== 'payment' || !id) return ok();

  const r = await fetch(`https://api.mercadopago.com/v1/payments/${id}`, { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
  if (!r?.ok) return ok();
  const pg = await r.json();
  if (pg.status !== 'approved') return ok();

  const m = pg.metadata || {};
  const resumo = {
    _subject: `Pedido pago ${pg.external_reference || ''}: ${m.quantidade || 1}x ${m.cor || ''} ${m.tamanho || ''}`,
    pedido: pg.external_reference, pagamento: id, valor: `R$ ${Number(pg.transaction_amount || 0).toFixed(2).replace('.', ',')}`,
    forma: pg.payment_method_id, cor: m.cor, tamanho: m.tamanho, quantidade: m.quantidade,
    nome: m.nome, email: m.email, whatsapp: m.whatsapp, endereco: m.endereco
  };
  await fetch(FORM, {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(resumo)
  }).catch((e) => console.error('formspree', e));
  return ok();
}

export const GET = ok;
