// Cria o checkout do Mercado Pago (Pix e cartão) para um pedido do site.
// Precisa da variável MP_ACCESS_TOKEN na Vercel (Settings → Environment Variables).
// Preço, frete e tamanhos vêm do catalogo.json, nunca do navegador.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const catalogo = JSON.parse(readFileSync(join(process.cwd(), 'catalogo.json'), 'utf8'));

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});
const txt = (v, max) => String(v ?? '').trim().slice(0, max);
const so = (v) => String(v ?? '').replace(/\D/g, '');

export async function POST(request) {
  let d;
  try { d = await request.json(); } catch { return json(400, { erro: 'Pedido inválido.' }); }

  if (!catalogo.vendaAberta) return json(403, { erro: 'A loja ainda não abriu.' });
  const p = catalogo.produtos.find((x) => x.id === d.produto);
  if (!p) return json(400, { erro: 'Escolha uma cor.' });
  const tam = txt(d.tamanho, 4);
  if (!catalogo.tamanhos.includes(tam)) return json(400, { erro: 'Escolha um tamanho.' });
  if ((p.esgotados || []).includes(tam)) return json(409, { erro: `O ${tam} na cor ${p.nome} esgotou.` });
  const qtd = Math.trunc(Number(d.quantidade));
  if (!(qtd >= 1 && qtd <= (catalogo.maxPorPedido || 5))) return json(400, { erro: 'Quantidade inválida.' });

  const c = d.cliente || {};
  const cli = {
    nome: txt(c.nome, 80), email: txt(c.email, 120), whatsapp: so(c.whatsapp).slice(0, 13),
    cep: so(c.cep).slice(0, 8), rua: txt(c.rua, 120), numero: txt(c.numero, 12), complemento: txt(c.complemento, 60),
    bairro: txt(c.bairro, 60), cidade: txt(c.cidade, 60), uf: txt(c.uf, 2).toUpperCase()
  };
  if (!cli.nome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cli.email) || cli.whatsapp.length < 10 ||
      cli.cep.length !== 8 || !cli.rua || !cli.numero || !cli.cidade || cli.uf.length !== 2) {
    return json(400, { erro: 'Confira seus dados de entrega.' });
  }

  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return json(503, { erro: 'O pagamento ainda está sendo configurado. Volte em breve!', semToken: true });

  const origin = new URL(request.url).origin;
  const pedido = 'ODRE-' + randomUUID().slice(0, 8).toUpperCase();
  const endereco = `${cli.rua}, ${cli.numero}${cli.complemento ? ' - ' + cli.complemento : ''} · ${cli.bairro} · ${cli.cidade}/${cli.uf} · CEP ${cli.cep}`;
  const titulo = `Camiseta Odre ${p.nome} · Tamanho ${tam}`;
  const [nome, ...sobrenome] = cli.nome.split(/\s+/);

  const pref = {
    items: [{
      id: `${p.id}-${tam}`, title: titulo, description: `Oversized ${p.nome}, tamanho ${tam}. Entrega: ${endereco}`.slice(0, 250),
      picture_url: `${origin}/${p.img}`, category_id: 'fashion', quantity: qtd, currency_id: 'BRL', unit_price: Number(catalogo.preco)
    }],
    shipments: catalogo.frete > 0 ? { mode: 'not_specified', cost: Number(catalogo.frete) } : undefined,
    payer: {
      name: nome, surname: sobrenome.join(' '), email: cli.email,
      phone: { area_code: cli.whatsapp.slice(-11, -9), number: cli.whatsapp.slice(-9) },
      address: { zip_code: cli.cep, street_name: cli.rua, street_number: cli.numero }
    },
    external_reference: pedido,
    metadata: { pedido, cor: p.nome, tamanho: tam, quantidade: qtd, nome: cli.nome, whatsapp: cli.whatsapp, email: cli.email, endereco },
    statement_descriptor: 'ODRE',
    back_urls: { success: `${origin}/?pedido=ok`, pending: `${origin}/?pedido=pendente`, failure: `${origin}/?pedido=erro` },
    auto_return: 'approved',
    notification_url: `${origin}/api/mp-aviso`
  };

  let r, out = {};
  try {
    r = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'x-idempotency-key': pedido },
      body: JSON.stringify(pref)
    });
    out = await r.json().catch(() => ({}));
  } catch (e) { console.error('mercado pago fora do ar', e); }
  if (!r?.ok || !out.init_point) {
    console.error('mercado pago', r?.status, JSON.stringify(out).slice(0, 500));
    return json(502, { erro: 'Não conseguimos abrir o pagamento agora. Tenta de novo em instantes.' });
  }
  return json(200, { url: out.init_point, pedido });
}
