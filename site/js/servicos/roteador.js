// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// Adaptador Roteador (Seção 9.1/9.2): OSRM (FOSSGIS); se falhar, Valhalla (FOSSGIS); se falhar,
// o servidor público do projeto OSRM (com limite de uso: só é chamado quando os dois primeiros falham). Sem chave.
import { consultarJSON, disjuntorAberto, ErroServico } from './http.js';
import { distanciaM, mesmoCaminho } from '../dominio/geo.js';

export const SERVICOS_ROTA = {
  osrm: { nome: 'OSRM (FOSSGIS)', url: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/' },
  valhalla: { nome: 'Valhalla (FOSSGIS)', url: 'https://valhalla1.openstreetmap.de/route' },
  osrm_publico: { nome: 'OSRM (servidor público do projeto)', url: 'https://router.project-osrm.org/route/v1/driving/' },
};

const r5 = (n) => Math.round(n * 1e5) / 1e5;

// Reduz pontos (mínimo de ~80 m entre pontos) e arredonda, para caber no armazenamento e na exportação.
function simplificar(amostras, minM = 80) {
  const out = [];
  for (const a of amostras) {
    const ult = out[out.length - 1];
    if (!ult || ult.via !== a.via || distanciaM(ult.c, a.c) >= minM) out.push({ c: [r5(a.c[0]), r5(a.c[1])], dt: Math.round(a.dt), via: a.via });
  }
  const fim = amostras[amostras.length - 1];
  if (fim && out[out.length - 1] !== fim) out.push({ c: [r5(fim.c[0]), r5(fim.c[1])], dt: Math.round(fim.dt), via: fim.via });
  return out;
}

// Distribui o tempo de um pedaço entre os pontos, proporcional à distância.
function comTempos(coords, t0, duracao, via) {
  const dist = [0];
  for (let i = 1; i < coords.length; i++) dist.push(dist[i - 1] + distanciaM(coords[i - 1], coords[i]));
  const total = dist[dist.length - 1] || 1;
  return coords.map((c, i) => ({ c, dt: t0 + (duracao * dist[i]) / total, via }));
}

function viaDe(nome, ref) {
  return [ref, nome].filter(Boolean).join('; ');
}

async function osrm(pontos, sinal, id = 'osrm') {
  const coords = pontos.map((p) => `${p.lon},${p.lat}`).join(';');
  // Rotas alternativas só existem sem paradas intermediárias (limite do OSRM).
  const alt = pontos.length === 2 ? '3' : 'false';
  const url = `${SERVICOS_ROTA[id].url}${coords}?overview=false&steps=true&geometries=geojson&alternatives=${alt}`;
  const j = await consultarJSON(id, url, { sinal });
  if (j.code !== 'Ok' || !j.routes?.length) throw new ErroServico('sem_rota', 'OSRM não encontrou rota.');
  return j.routes.slice(0, 3).map(legsOsrm);
}

function legsOsrm(rota) {
  return rota.legs.map((leg) => {
    let t = 0;
    const amostras = [];
    for (const s of leg.steps) {
      amostras.push(...comTempos(s.geometry.coordinates, t, s.duration, viaDe(s.name, s.ref)));
      t += s.duration;
    }
    return { km: leg.distance / 1000, duracao_s: leg.duration, amostras: simplificar(amostras) };
  });
}

function decodificarPolyline6(str) {
  const out = [];
  let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    for (const eixo of [0, 1]) {
      let res = 0, shift = 0, b;
      do { b = str.charCodeAt(i++) - 63; res |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = res & 1 ? ~(res >> 1) : res >> 1;
      if (eixo === 0) lat += d; else lon += d;
    }
    out.push([lon / 1e6, lat / 1e6]);
  }
  return out;
}

async function valhalla(pontos, sinal, tentativas) {
  const corpo = { locations: pontos.map((p) => ({ lat: p.lat, lon: p.lon, type: 'break' })), costing: 'auto', units: 'kilometers', directions_options: { language: 'pt-BR' } };
  // Caminhos alternativos: o Valhalla só oferece sem paradas no meio (dois pontos), como o OSRM.
  if (pontos.length === 2) corpo.alternates = 2;
  const url = `${SERVICOS_ROTA.valhalla.url}?json=${encodeURIComponent(JSON.stringify(corpo))}`;
  const j = await consultarJSON('valhalla', url, { sinal, tentativas });
  if (!j.trip?.legs?.length) throw new ErroServico('sem_rota', 'Valhalla não encontrou rota.');
  const viagens = [j.trip, ...(j.alternates || []).map((a) => a?.trip).filter((t) => t?.legs?.length)];
  return viagens.slice(0, 3).map((trip) => trip.legs.map((leg) => {
    const shape = decodificarPolyline6(leg.shape);
    const amostras = [];
    let t = 0;
    for (const m of leg.maneuvers) {
      const pedaco = shape.slice(m.begin_shape_index, m.end_shape_index + 1);
      if (pedaco.length) amostras.push(...comTempos(pedaco, t, m.time, (m.street_names || []).join('; ')));
      t += m.time;
    }
    return { km: leg.summary.length, duracao_s: leg.summary.time, amostras: simplificar(amostras) };
  }));
}

const comServico = (opcoes, id) => opcoes.map((legs) => legs.map((l) => ({ ...l, servico: SERVICOS_ROTA[id].nome })));

/**
 * O OSRM muitas vezes responde com um caminho só mesmo quando há outros. Nesse caso, o Valhalla completa a lista
 * com os caminhos diferentes. Uma tentativa só: se ele falhar ou demorar, fica o caminho já encontrado
 * (completa: false, para o app procurar de novo em outra hora).
 */
async function completarOpcoes(opcoes, id, pontos, sinal) {
  if (opcoes.length > 1 || pontos.length !== 2 || id === 'valhalla') return { opcoes, completa: true };
  if (disjuntorAberto('valhalla')) return { opcoes, completa: false };
  try {
    const todas = [...opcoes];
    for (const o of comServico(await valhalla(pontos, sinal, 1), 'valhalla')) if (!todas.some((t) => mesmoCaminho(t, o))) todas.push(o);
    return { opcoes: todas.slice(0, 3), completa: true };
  } catch (e) {
    if (e.codigo === 'cancelado') throw e;
    return { opcoes, completa: false };
  }
}

/**
 * Caminhos possíveis de um trecho só (entre dois pontos), para a pessoa escolher quando a viagem tem paradas.
 * Devolve uma lista de trechos ({ km, duracao_s, amostras }); com menos de 2 opções, devolve [].
 * Falhas não atrapalham a viagem: o caminho principal já foi calculado.
 */
export async function alternativasDoTrecho(a, b, { sinal } = {}) {
  for (const id of ['osrm', 'valhalla', 'osrm_publico']) {
    if (disjuntorAberto(id)) continue;
    try {
      const achadas = comServico(await (id === 'valhalla' ? valhalla([a, b], sinal) : osrm([a, b], sinal, id)), id);
      const opcoes = (await completarOpcoes(achadas, id, [a, b], sinal)).opcoes.map((legs) => legs[0]).filter(Boolean);
      return opcoes.length > 1 ? opcoes : [];
    } catch (e) {
      if (e.codigo === 'cancelado') throw e;
    }
  }
  return [];
}

/**
 * Calcula a rota de um sentido. Resposta padronizada (Seção 9.1).
 * Tenta OSRM, depois Valhalla, depois o OSRM público; a rota salva e a entrada manual são tratadas no núcleo (calculo.js).
 */
export async function calcularRota(pontos, { sinal } = {}) {
  const tentativas = [];
  const servicos = [['osrm', osrm], ['valhalla', valhalla], ['osrm_publico', (p, s) => osrm(p, s, 'osrm_publico')]];
  for (const [id, fn] of servicos) {
    if (disjuntorAberto(id)) { tentativas.push(`${SERVICOS_ROTA[id].nome}: pausado`); continue; }
    try {
      const { opcoes, completa } = await completarOpcoes(comServico(await fn(pontos, sinal), id), id, pontos, sinal);
      const agora = new Date().toISOString();
      return { status: 'ok', dados: { legs: opcoes[0], alternativas: opcoes, completa }, fonte: SERVICOS_ROTA[id].nome, obtido_em: agora, valido_ate: null, desatualizado: false, confianca: 'estimado', codigo_erro: null };
    } catch (e) {
      if (e.codigo === 'cancelado') throw e;
      tentativas.push(`${SERVICOS_ROTA[id].nome}: ${e.message}`);
    }
  }
  return {
    status: 'erro', dados: null, fonte: null, obtido_em: new Date().toISOString(), desatualizado: true, confianca: null,
    codigo_erro: 'todos_falharam', tentativas,
    mensagem: 'Não foi possível calcular a rota agora. Tente novamente em alguns minutos ou informe a distância manualmente.',
  };
}
