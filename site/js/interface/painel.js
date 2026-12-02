// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// "Nova tela (teste)": resumo da viagem em cima e um botão para cada assunto. Cada botão abre uma tela
// própria; ao concluir, a pessoa volta para cá. Usa os mesmos dados e cálculos da tela de sempre.
import { el, botao, reais, km, campo, explicar } from './dom.js';
import { isoParaBr } from './datas.js';
import { custosDaViagem } from '../dominio/comparacao.js';
import { TELA, ehSimples } from '../dominio/viagem.js';

/** Soma dos outros gastos que a pessoa informou (estacionamento, hospedagem, ingressos e outros). */
export const OUTROS_GASTOS = [
  { id: 'estacionamento', rotulo: 'Estacionamento (R$)', ajuda: 'Valor dos estacionamentos durante a viagem. Entra no custo total.' },
  { id: 'hospedagem', rotulo: 'Hospedagem (R$)', ajuda: 'Valor total de hotel, pousada ou aluguel por temporada.' },
  { id: 'ingressos', rotulo: 'Ingressos e passeios (R$)', ajuda: 'Entradas de parques, museus, passeios e atrações.' },
  { id: 'outros', rotulo: 'Outros (R$)', ajuda: 'Qualquer outro gasto que você queira somar ao total.' },
];
export function totalOutrosGastos(v) {
  return OUTROS_GASTOS.reduce((t, g) => t + (Number.isFinite(v?.outrosGastos?.[g.id]) ? v.outrosGastos[g.id] : 0), 0);
}

/** Valores do topo do painel. Tudo o que é estimativa vem marcado (≈). */
export function numerosDoPainel(v, bases, r) {
  const c = custosDaViagem(v, bases, () => r);
  const alimentacao = ['ida', 'volta'].flatMap((s) => v.paradas[s]).map((p) => p.custoAlimentacao).filter(Number.isFinite).reduce((t, x) => t + x, 0);
  const aluguel = r?.aluguel?.total || 0;
  const outros = totalOutrosGastos(v);
  const pedagios = c.pedagioConfirmado + c.pedagioAConfirmar;
  const combustivel = ehSimples(v) ? 0 : c.combustivel;
  const partes = { aluguel, alimentacao, combustivel, outros, pedagios };
  const conhecido = !c.semCaminho && combustivel !== null;
  const total = conhecido ? aluguel + alimentacao + combustivel + outros + pedagios : null;
  const pessoas = (v.viajantes || []).length;
  return { ...c, partes, total, porPessoa: total !== null && pessoas ? total / pessoas : null, pessoas };
}

const fmtCurto = new Map();
function horaCurta(iso, tz = 'America/Sao_Paulo') {
  if (!iso) return null;
  if (!fmtCurto.has(tz)) fmtCurto.set(tz, new Intl.DateTimeFormat('pt-BR', { timeZone: tz, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
  const p = Object.fromEntries(fmtCurto.get(tz).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute} de ${p.weekday} ${p.day}/${p.month}`;
}
const nome = (l) => (l ? (l.cidade || l.nome) : '?');
const horas = (h) => (Number.isFinite(h) && h > 0 ? `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : '—');

/** Linha com texto à esquerda e "?" sempre na mesma coluna, à direita (o balão abre logo abaixo). */
export function linhaComAjuda(id, conteudo, texto) {
  const [b, painel] = explicar(id, typeof conteudo === 'string' ? conteudo : id, texto);
  return [el('div', { class: 'linha-ajuda' }, typeof conteudo === 'string' ? el('span', {}, conteudo) : conteudo, b), painel];
}

function botaoAssunto({ id, icone, titulo, detalhe, acao }) {
  const b = botao('', acao, { classe: 'assunto', rotuloAcessivel: `${titulo}: ${detalhe}` });
  b.id = id;
  b.replaceChildren(el('span', { class: 'assunto-icone', 'aria-hidden': 'true' }, icone), el('span', { class: 'assunto-titulo' }, titulo), el('small', {}, detalhe));
  return b;
}

/**
 * Painel da viagem. ctx: { v, bases, resultado, calculando, abrirTela(tela, parte?), abrirOutros(), abrirResumoCompleto(),
 * compartilhar(), imprimir(), preparar(), minhasViagens(), dispensarRevisao() }
 */
export function vistaPainel(ctx) {
  const { v, resultado: r } = ctx;
  const simples = ehSimples(v);
  const n = numerosDoPainel(v, ctx.bases, r);
  const ida = r?.sentidos?.ida, volta = r?.sentidos?.volta;
  const chegada = ida?.chegadaUTC ? horaCurta(ida.chegadaUTC, ida.etapas?.[ida.etapas.length - 1]?.fusoChegada) : null;
  const chegadaCasa = volta?.chegadaUTC ? horaCurta(volta.chegadaUTC, volta.etapas?.[volta.etapas.length - 1]?.fusoChegada) : null;
  const avisos = (r?.erros?.length || 0) + (r?.alertas?.length || 0);
  const p = r?.pedagios;
  const pracas = p && !p.indisponivel ? p.confirmadas.length + p.manuais.length + p.possiveis.length + p.desconhecidas.length : null;
  const listas = (v.listas || []).reduce((s, l) => [s[0] + l.itens.filter((i) => i.feito).length, s[1] + l.itens.length], [0, 0]);
  const pessoas = v.viajantes.length;
  const ve = v.veiculo;
  const alugado = ve.aluguel === 'Sim';
  const outros = totalOutrosGastos(v);
  const aprox = (x) => (Number.isFinite(x) ? `≈ ${reais(x)}` : '—');

  const metricas = el('div', { class: 'painel-numeros' },
    el('div', {}, el('small', {}, 'Custo total'), el('strong', { id: 'painel-total' }, n.total !== null ? aprox(n.total) : '—')),
    el('div', {}, el('small', {}, 'Por pessoa'), el('strong', {}, n.porPessoa !== null ? aprox(n.porPessoa) : '—')),
    el('div', {}, el('small', {}, 'Distância (ida e volta)'), el('strong', {}, n.km ? km(n.km) : '—')),
    el('div', {}, el('small', {}, 'Dirigindo (ida e volta)'), el('strong', {}, horas(n.horas))));

  const linhasGasto = [
    ['Aluguel do carro', n.partes.aluguel, r?.aluguel && r.aluguel.origem !== 'total'],
    ['Alimentação nas paradas', n.partes.alimentacao, false],
    simples ? null : ['Combustível', n.partes.combustivel, true, true],
    ['Outros gastos', n.partes.outros, false],
    [`Pedágios${pracas !== null ? ` (${pracas} ${pracas === 1 ? 'praça' : 'praças'})` : ''}`, n.km ? n.partes.pedagios : null, true, true],
  ].filter((x) => x && (x[1] > 0 || x[3]));

  const assuntos = [
    { id: 'p-caminho', icone: '🗺️', titulo: 'Caminho e pedágios', detalhe: n.km ? `${km(n.km)} · ${pracas ?? 0} ${pracas === 1 ? 'praça' : 'praças'}` : 'Escolher o caminho', acao: () => ctx.abrirTela(TELA.LUGARES) },
    simples ? null : { id: 'p-levar', icone: '🧳', titulo: 'O que levar', detalhe: `${listas[0]} de ${listas[1]} itens separados`, acao: () => ctx.abrirTela(TELA.PESSOAS, 'listas') },
    simples ? null : { id: 'p-outros', icone: '🧾', titulo: 'Outros gastos', detalhe: outros ? reais(outros) : 'Nenhum', acao: () => ctx.abrirOutros() },
    simples ? null : { id: 'p-paradas', icone: '☕', titulo: 'Paradas', detalhe: (() => { const q = v.paradas.ida.length + v.paradas.volta.length; return q ? `${q} ${q === 1 ? 'parada' : 'paradas'}` : 'Nenhuma'; })(), acao: () => ctx.abrirTela(TELA.PARADAS) },
    simples ? null : { id: 'p-pessoas', icone: '👨‍👩‍👧', titulo: 'Pessoas', detalhe: pessoas ? `${pessoas} ${pessoas === 1 ? 'pessoa' : 'pessoas'}` : 'Ninguém ainda', acao: () => ctx.abrirTela(TELA.PESSOAS, 'pessoas') },
    { id: 'p-quando', icone: '📅', titulo: 'Quando', detalhe: v.datas.ida.data ? `${isoParaBr(v.datas.ida.data)} a ${isoParaBr(v.datas.volta.data) || '?'}` : 'Escolher as datas', acao: () => ctx.abrirTela(TELA.QUANDO) },
    { id: 'p-veiculo', icone: alugado ? '🚘' : '🚗', titulo: simples ? 'Veículo' : 'Veículo e combustível', detalhe: simples ? ve.categoria : `${alugado ? 'Alugado' : 'Próprio'} · ${ve.combustivel}`, acao: () => ctx.abrirTela(TELA.CARRO) },
  ].filter(Boolean);

  return el('div', { class: 'painel' },
    el('h1', { tabindex: '-1', id: 'titulo-vista' }, v.nome || `${nome(v.origem)} → ${nome(v.destino)}`),
    v.nome ? el('p', { class: 'ajuda' }, `${nome(v.origem)} → ${nome(v.destino)}`) : null,
    ctx.calculando ? el('p', { class: 'aviso', role: 'status' }, '⏳ Calculando o caminho… aguarde alguns segundos.') : null,
    metricas,
    chegada ? el('p', { class: 'painel-chegada' }, '🕒 ', `Chega em ${nome(v.destino)} às ${chegada}.`, chegadaCasa ? el('br') : null, chegadaCasa ? `Chega em casa às ${chegadaCasa}.` : null) : null,
    avisos ? botao(`👀 ${avisos} ${avisos === 1 ? 'aviso para conferir' : 'avisos para conferir'}`, () => ctx.abrirResumoCompleto(), { classe: 'secundario largo painel-avisos' }) : null,
    !simples && !alugado && !v.lembreteRevisaoVisto ? el('div', { class: 'painel-lembrete', role: 'note' },
      el('span', { 'aria-hidden': 'true' }, '🔧'),
      el('div', {},
        el('p', {}, 'Lembrete, não é obrigatório: antes de pegar a estrada, vale conferir a revisão do carro (pneus e estepe calibrados, óleo e água do radiador, macaco e triângulo no porta-malas).'),
        botao('Entendi', () => ctx.dispensarRevisao(), { classe: 'secundario pequeno' }))) : null,
    linhasGasto.length ? el('div', { class: 'painel-gastos' },
      ...linhasGasto.map(([t, valor, estimado]) => el('div', {}, el('span', {}, t), el('span', {}, Number.isFinite(valor) ? `${estimado ? '≈ ' : ''}${reais(valor)}` : '—'))),
      el('p', { class: 'ajuda' }, '≈ valor aproximado: confira antes de sair.')) : null,
    el('div', { class: 'painel-assuntos' }, ...assuntos.map(botaoAssunto)),
    botao('📋 Resumo completo: onde abastecer, horários e detalhes', () => ctx.abrirResumoCompleto(), { classe: 'largo' }),
    el('div', { class: 'painel-acoes' },
      botao('📤 Compartilhar', ctx.compartilhar, { classe: 'secundario' }),
      botao('🖨️ Imprimir', ctx.imprimir, { classe: 'secundario' }),
      botao('📴 Sem internet', ctx.preparar, { classe: 'secundario' }),
      botao('🧭 Minhas viagens', ctx.minhasViagens, { classe: 'secundario' })));
}

/** Tela "Outros gastos" (estacionamento, hospedagem, ingressos e outros). */
export function vistaOutrosGastos(ctx) {
  const { v } = ctx;
  const total = el('p', { class: 'resumo', 'aria-live': 'polite' }, `Total: ${reais(totalOutrosGastos(v))}`);
  return el('div', { class: 'estreito' },
    botao('← Voltar ao resumo', ctx.voltar, { classe: 'secundario pequeno' }),
    el('h1', { tabindex: '-1', id: 'titulo-vista' }, '🧾 Outros gastos'),
    ...OUTROS_GASTOS.map((g) => campo({ id: `outros.${g.id}`, rotulo: g.rotulo, tipo: 'dinheiro', casasDecimais: 2, valor: v.outrosGastos?.[g.id] ?? null, ajuda: g.ajuda,
      aoMudar: (x) => ctx.alterar((vv) => { vv.outrosGastos = { ...(vv.outrosGastos || {}), [g.id]: x }; }, { depois: () => { total.textContent = `Total: ${reais(totalOutrosGastos(ctx.v))}`; } }) })),
    total,
    botao('✔ Concluir e voltar ao resumo', ctx.voltar, { classe: 'largo' }));
}

