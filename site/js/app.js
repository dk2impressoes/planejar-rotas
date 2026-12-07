// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para mudar seu futuro!
// Controlador do app: primeira abertura, assistente, rotas, preparação e menu.
import { el, botao, limpar, rotularTabelas, escrever, anunciar, selo, campo, recolhido, explicar } from './interface/dom.js';
import { vistaPainel, vistaOutrosGastos } from './interface/painel.js';
import { isoParaBr } from './interface/datas.js';
import { tela1, tela2, telaCarro, telaParadas, tela5, criarListasQueFaltam } from './interface/telas.js';
import { tela6, AVISO_CURTO } from './interface/revisao.js';
import { vistaComparacao } from './interface/comparacao.js';
import { abrir, obter, gravar, listar, remover, meta, migrar, transacao, copiaDeSeguranca, apagarTudo, pedirArmazenamentoPermanente } from './armazenamento/db.js';
import { exportar, conferirImportacao, AVISO_EXPORTACAO } from './armazenamento/exportacao.js';
import { atualizarBases, carregarBases } from './servicos/bases.js';
import { calcularRota, alternativasDoTrecho } from './servicos/roteador.js';
import { configurarLimites, online } from './servicos/http.js';
import { novaViagem, validarTela, registrarAlteracao, chaveRota, pontosDaRota, novoId, viagemConcluida, MODO, ehSimples, telasDoModo, telaPermitida, TELA } from './dominio/viagem.js';
import { localizarNaRota, comCaminhoEmUso } from './dominio/geo.js';
import { reverso } from './servicos/buscador.js';
import { calcularViagem, validarPrecos, precoAutomatico } from './dominio/calculo.js';
import { congelarSeTerminou, basesDaViagem } from './dominio/congelamento.js';
import { noAppAndroid, salvarNoAndroid } from './interface/nativo.js';
import { compartilharRota, compartilharEscolhidos, ultimoLinkWhatsApp, ITENS_COMPARTILHAR, lerViagemCompartilhada, lerRotaCompartilhada, PREFIXO_VIAGEM, PREFIXO_ROTA, LINK_IMPORTAR } from './interface/compartilhar.js';
import { podeDirigirNaSaida } from './dominio/documentos.js';
import { custosDaViagem } from './dominio/comparacao.js';
import { formatarDataHora } from './dominio/tempo.js';
import { SITUACAO } from './dominio/situacao.js';
import { preparar, FUNCIONA_OFFLINE, NAO_FUNCIONA_OFFLINE, VERSAO_APP } from './offline/preparacao.js';

import { VERSAO_TERMOS, DATA_TERMOS, TERMOS, PRIVACIDADE, textoJuridico } from './interface/termos.js';
import { NOVIDADES, novidadesPendentes, assinaturaNota } from './interface/novidades.js';
import { salvarPessoa, esquecerPessoa, viajanteDeSalva, ordenar } from './dominio/pessoas.js';
import { deveMudar, linkDaMudanca, lerMudanca, viagensParaGravar, juntarPessoas, ENDERECO_NOVO, ENDERECO_ANTIGO_FICAR, PREFIXO_MUDANCA } from './interface/mudanca.js';
import { FAIXAS } from './dominio/documentos.js';
import { sugestoesAtivas, abrirSugestao } from './interface/sugestoes.js';
export { VERSAO_TERMOS };
const TITULOS = ['Quando você vai viajar?', 'De onde sai e para onde vai?', 'Sobre o veículo', 'Vai parar no caminho?', 'Quem vai viajar?', 'Resumo da viagem'];
const TITULOS_NOVA = ['Quando vai e volta?', 'Para onde você vai?', 'Veículo e combustível', 'Paradas', 'Pessoas e o que levar', 'Resumo completo'];
const TELAS = [tela1, tela2, telaCarro, telaParadas, tela5, tela6]; // ordem = TELA em dominio/viagem.js

const estado = {
  vista: 'carregando', viagem: null, bases: null, basesConferidas: false, tentou: {},
  parteTela5: 'pessoas', pessoasSalvas: [], novaTela: true, tema: 'site', resumoCompleto: false, listaAberta: null, subtela: null, editandoDoResumo: null, estadoRota: {}, controleRota: null, inventario: null, estadoPreparo: null, importacao: null, mensagem: '',
};
const principal = () => document.getElementById('principal');

// ---------- Persistência ----------
let filaGravacao = Promise.resolve();
let gravacaoFalhou = false;
function salvar() {
  if (estado.somenteVer) return Promise.resolve(); // viagem recebida aberta só para ver: nada é gravado
  const copia = structuredClone(estado.viagem);
  filaGravacao = filaGravacao.then(async () => {
    await gravar('viagens', copia);
    gravacaoFalhou = false;
    pedirArmazenamentoPermanente(); // sem esperar: a resposta do navegador não atrasa a gravação
  }).catch(() => {
    gravacaoFalhou = true;
    anunciar('Não foi possível salvar no aparelho. Verifique o espaço livre.');
  });
  return filaGravacao;
}

function alterar(fn, { render: rerender = false, depois, foco, manterPreparo = false } = {}) {
  const preparoAntes = manterPreparo ? structuredClone(estado.viagem.preparacao) : null;
  fn(estado.viagem);
  registrarAlteracao(estado.viagem);
  // Registrar um abastecimento na estrada não muda o roteiro guardado para uso sem internet.
  if (manterPreparo) estado.viagem.preparacao = preparoAntes;
  salvar();
  if (rerender) render({ foco });
  depois?.();
}

// ---------- Rotas ----------
// completar: procura outros caminhos para uma rota já salva com um só, sem trocar o caminho em uso.
async function calcularRotas({ forcar = false, completar = false } = {}) {
  const v = estado.viagem;
  estado.controleRota?.abort();
  const controle = new AbortController();
  estado.controleRota = controle;
  estado.estadoRota = { calculando: true, mensagem: 'Buscando os caminhos…' };
  let calculou = false;
  if (['assistente', 'painel'].includes(estado.vista)) render(); // o resumo com botões também mostra o resultado
  const mensagens = [];
  for (const s of ['ida', 'volta']) {
    const pontos = pontosDaRota(v, s);
    if (pontos.some((p) => !p)) { mensagens.push(`${s}: faltam origem, destino ou locais das paradas.`); continue; }
    const chave = chaveRota(v, s);
    // Cache: sem alteração, sem nova consulta (Seção 9.3) — a não ser que a pessoa peça "Recalcular".
    const salva = !forcar && v.rotas[s]?.chave === chave && v.rotas[s].situacao !== SITUACAO.DESATUALIZADO ? v.rotas[s] : null;
    if (salva && !(completar && faltaProcurarOpcoes(salva))) continue;
    let resp;
    calculou = true;
    try {
      resp = await calcularRota(pontos, { sinal: controle.signal });
    } catch {
      if (estado.controleRota !== controle) return estado.viagem; // outra busca assumiu: o aviso na tela é dela
      estado.estadoRota = { mensagem: 'Cálculo cancelado.' };
      render();
      return estado.viagem;
    }
    // Resposta atrasada: descartada se os dados mudaram enquanto esperava.
    if (estado.viagem !== v || chaveRota(estado.viagem, s) !== chave || controle.signal.aborted) continue;
    if (resp.status === 'ok') {
      if (v.rotas[s] && v.rotas[s].chave !== chave) {
        v.historicoRotas = [...(v.historicoRotas || []), { sentido: s, chave: v.rotas[s].chave, servico: v.rotas[s].servico, calculado_em: v.rotas[s].calculado_em }].slice(-5);
      }
      if (salva) {
        salva.legs = salva.legs.map((l) => ({ servico: salva.servico, ...l })); // rotas antigas não diziam o serviço em cada trecho
        const { opcoes, escolhida } = pontos.length === 2 ? comCaminhoEmUso(resp.dados.alternativas, salva.legs) : { opcoes: [], escolhida: 0 };
        Object.assign(salva, { alternativas: opcoes.length > 1 ? opcoes.map((legs) => ({ legs })) : [], escolhida });
      } else {
        const alternativas = (resp.dados.alternativas || []).length > 1 ? resp.dados.alternativas.map((legs) => ({ legs })) : [];
        v.rotas[s] = { chave, servico: resp.fonte, calculado_em: resp.obtido_em, revisao_entrada: v.revisao, situacao: SITUACAO.ESTIMADO, legs: resp.dados.legs, alternativas, escolhida: 0 };
      }
      // Com paradas, o serviço devolve um caminho só: busca as opções de cada trecho para a pessoa escolher.
      if (pontos.length > 2) {
        const trechos = [];
        for (let i = 0; i < pontos.length - 1; i++) {
          let opcoes = [];
          try { opcoes = await alternativasDoTrecho(pontos[i], pontos[i + 1], { sinal: controle.signal }); } catch { break; }
          const emUso = v.rotas[s].legs[i];
          const lista = emUso ? comCaminhoEmUso(opcoes.map((l) => [l]), [emUso]) : { opcoes: [], escolhida: 0 };
          trechos.push(lista.opcoes.length > 1 ? { alternativas: lista.opcoes.map(([l]) => l), escolhida: lista.escolhida } : null);
        }
        if (estado.viagem !== v || chaveRota(v, s) !== chave || controle.signal.aborted) continue;
        if (trechos.some(Boolean)) v.rotas[s].trechos = trechos;
      }
      v.rotas[s].opcoesProcuradas = resp.dados.completa; // só depois de tudo: busca cancelada ou incompleta é refeita
    } else if (!salva) { // só procurava outras opções: a rota salva continua valendo
      if (v.rotas[s]?.chave === chave) v.rotas[s].situacao = SITUACAO.DESATUALIZADO;
      mensagens.push(`${s === 'ida' ? 'Ida' : 'Volta'}: ${resp.mensagem}`);
    }
  }
  if (estado.controleRota !== controle) return estado.viagem; // idem: a busca nova grava e avisa
  registrarAlteracao(v);
  await salvar();
  // Diz o que a busca encontrou, para a pessoa saber que algo aconteceu.
  const resumo = ['ida', 'volta'].map((s) => {
    const r = v.rotas[s];
    if (!r || r.chave !== chaveRota(v, s)) return null;
    const opcoes = r.alternativas?.length > 1 ? r.alternativas.length
      : (r.trechos || []).some((t) => t?.alternativas?.length > 1) ? 'várias' : 1;
    return `${s === 'ida' ? 'ida' : 'volta'} com ${opcoes === 1 ? '1 caminho' : `${opcoes} opções de caminho`}`;
  }).filter(Boolean);
  estado.estadoRota = mensagens.length ? { erro: true, mensagem: mensagens.join(' ') }
    : { mensagem: forcar || calculou ? `✔ Caminhos atualizados: ${resumo.join('; ')}.` : '' };
  if (['assistente', 'painel'].includes(estado.vista)) render(); // o resumo com botões também mostra o resultado
  return v;
}

// Troca o caminho em uso sem tirar a pessoa do lugar: redesenhar a tela levava a página para o topo,
// e no celular parecia que a escolha não tinha funcionado.
function usarCaminho(indice, fn) {
  const altura = scrollY;
  alterar(fn, { render: true });
  renderizando.then(() => scrollTo(0, altura));
  anunciar(`Opção ${indice + 1} em uso.`);
}

// Rota salva com um caminho só, de antes da busca completa ou vinda de um arquivo de cópia (que não leva as opções).
const faltaProcurarOpcoes = (r) => !r.opcoesProcuradas && !(r.alternativas?.length > 1) && !(r.trechos || []).some(Boolean);

// ---------- Abastecimento: cidades recomendadas e registro na estrada ----------
const buscandoCidade = new Set();
async function buscarCidadesRecomendadas(resultado) {
  const v = estado.viagem;
  if (!online() || !resultado?.combustivel?.recomendacoes) return;
  const faltam = resultado.combustivel.recomendacoes.filter((x) => x.chave && !x.lugar && !buscandoCidade.has(x.chave)).slice(0, 10);
  if (!faltam.length) return;
  let achou = false;
  for (const x of faltam) {
    buscandoCidade.add(x.chave); // não repete a consulta, nem se falhar
    try {
      const l = await reverso(x.c[1], x.c[0]);
      if (l && estado.viagem === v) {
        v.lugaresSugeridos = { ...(v.lugaresSugeridos || {}), [x.chave]: { cidade: l.cidade || l.nome, uf: l.uf, rotulo: l.rotulo } };
        achou = true;
      }
    } catch { /* sem cidade: o ponto aparece com a distância desde a saída */ }
  }
  if (achou && estado.viagem === v) {
    await salvar(); // é só um cache: não conta como alteração da viagem
    if (estado.vista === 'assistente' && v.tela === 6) render();
  }
}

function registrarAbastecimento(dados) {
  alterar((vv) => {
    vv.abastecimentosReais = [...(vv.abastecimentosReais || []), { id: novoId(), quando: new Date().toISOString(), ...dados }];
  }, { render: true, manterPreparo: true });
  anunciar('Abastecimento registrado. Os próximos pontos foram recalculados.');
}

function editarAbastecimento(id, dados, foco = 'editar-abast-' + id) {
  const registro = estado.viagem.abastecimentosReais?.find((a) => a.id === id);
  if (!registro) {
    anunciar('Este abastecimento não está mais disponível.');
    return;
  }
  alterar(() => Object.assign(registro, dados), { render: true, manterPreparo: true, foco });
  anunciar('Abastecimento atualizado. Os custos e os próximos pontos foram recalculados.');
}

function desfazerAbastecimento(id) {
  alterar((vv) => { vv.abastecimentosReais = (vv.abastecimentosReais || []).filter((a) => a.id !== id); }, { render: true, manterPreparo: true });
}

/** Acha, pelo GPS, em que ponto do caminho a pessoa está. Retorna { sentido, trechoDoSentido, kmNoTrecho, distanciaM } ou lança erro. */
function ondeEstouNaRota(resultado) {
  return new Promise((ok, erro) => {
    if (!navigator.geolocation) { erro(new Error('Este aparelho não informa a localização.')); return; }
    navigator.geolocation.getCurrentPosition((pos) => {
      const ida = resultado.sentidos.ida.trechos, volta = resultado.sentidos.volta.trechos;
      const achado = localizarNaRota([...ida, ...volta], [pos.coords.longitude, pos.coords.latitude]);
      if (!achado) { erro(new Error('O caminho ainda não foi calculado.')); return; }
      const ehIda = achado.trecho < ida.length;
      ok({ sentido: ehIda ? 'ida' : 'volta', trechoDoSentido: ehIda ? achado.trecho : achado.trecho - ida.length, kmNoTrecho: achado.kmNoTrecho, distanciaM: achado.distanciaM });
    }, () => erro(new Error('Sem permissão para usar a localização.')), { timeout: 15000, maximumAge: 60000, enableHighAccuracy: true });
  });
}

// ---------- Botão "Atualizar": busca as bases publicadas mais novas (preços, pedágios, regras) ----------
// O app nunca consulta a ANP direto: o robô do repositório confere a ANP todo dia e publica no site do app.
estado.atualizacao = { andamento: false, mensagem: '' };
async function atualizarDados() {
  if (estado.atualizacao.andamento) return;
  if (!online()) {
    estado.atualizacao = { andamento: false, mensagem: 'Sem internet agora. O app continua com os dados salvos no aparelho.' };
    render();
    return;
  }
  estado.atualizacao = { andamento: true, mensagem: 'Buscando dados atualizados…' };
  render();
  let mensagem;
  try {
    const r = await atualizarBasesComCongelamento();
    estado.bases = await carregarBases();
    estado.basesConferidas = true;
    configurarLimites(estado.bases?.regras);
    mensagem = r.atualizado ? '✔ Dados atualizados agora.' : '✔ Você já tem os dados mais recentes.';
  } catch (e) {
    mensagem = `Não foi possível buscar agora (${e.message}). Continuamos com os dados salvos.`;
  }
  const p = estado.bases?.anp?.precos?.[0];
  if (p) mensagem += ` Preços da ANP da semana de ${p.periodo_inicio.split('-').reverse().join('/')} a ${p.periodo_fim.split('-').reverse().join('/')}; a ANP publica uma vez por semana.`;
  estado.atualizacao = { andamento: false, mensagem, em: Date.now() };
  render();
}

// ---------- Congelamento: viagem terminada guarda os valores daquela época ----------
// Roda antes de cada atualização de dados, para a viagem ficar com os preços e pedágios do fim dela.
async function congelarViagensTerminadas() {
  const bases = estado.bases || await carregarBases();
  if (!bases) return;
  for (const v of await listar('viagens')) {
    if (!congelarSeTerminou(v, bases, custosDaViagem)) continue;
    await gravar('viagens', v);
    if (estado.viagem?.id === v.id) estado.viagem = v;
  }
}

async function atualizarBasesComCongelamento(opcoes) {
  try { await congelarViagensTerminadas(); } catch { /* sem congelar, a atualização segue */ }
  return atualizarBases(opcoes);
}

// ---------- Bases ----------
async function iniciarBases() {
  estado.bases = await carregarBases();
  if (online()) {
    try {
      await atualizarBasesComCongelamento();
      estado.bases = await carregarBases();
      estado.basesConferidas = true;
    } catch (e) {
      estado.mensagem = estado.bases ? `Não foi possível atualizar as bases (${e.message}). Usando a versão salva.` : `Bases indisponíveis: ${e.message}`;
    }
  }
  configurarLimites(estado.bases?.regras);
}

/** Na abertura: usa o que está salvo no aparelho, sem esperar a rede. */
async function abrirBasesSalvas() {
  estado.bases = await carregarBases();
  configurarLimites(estado.bases?.regras);
  // Antes da primeira tela, para nunca trocar uma viagem que a pessoa já está editando.
  if (estado.bases && online()) {
    try { await congelarViagensTerminadas(); } catch { /* sem congelar, a abertura segue */ }
  }
}

/** Depois de abrir: busca as bases novas em segundo plano. Com sinal fraco, o app já está em uso. */
let ultimaBuscaBases = 0;
async function atualizarBasesEmSegundoPlano() {
  if (!online()) return;
  ultimaBuscaBases = Date.now();
  const tinhaBases = Boolean(estado.bases);
  let mudou = !tinhaBases;
  try {
    const r = await atualizarBases();
    estado.bases = await carregarBases();
    estado.basesConferidas = true;
    configurarLimites(estado.bases?.regras);
    mudou ||= r.atualizado;
  } catch (e) {
    if (!estado.mensagem) estado.mensagem = tinhaBases ? `Não foi possível atualizar as bases (${e.message}). Usando a versão salva.` : `Bases indisponíveis: ${e.message}`;
    if (estado.vista === 'inicio') render();
    return;
  }
  // Redesenha só o que usa as bases, e nunca enquanto a pessoa preenche um campo (a próxima tela já usa as novas).
  const noResumo = estado.vista === 'painel' || (estado.vista === 'assistente' && estado.viagem?.tela === 6);
  const usaBases = noResumo || (mudou && ['assistente', 'comparar'].includes(estado.vista));
  if (!usaBases || document.activeElement?.matches('input, select, textarea')) return;
  const altura = scrollY;
  await render();
  scrollTo(0, altura);
}

// ---------- Vistas ----------
function cabecalho(titulo, sub) {
  return [el('h1', { tabindex: '-1', id: 'titulo-vista' }, titulo), sub ? el('p', { class: 'ajuda' }, sub) : null];
}

function vistaRotaCompartilhada() {
  const rota = lerRotaCompartilhada(location.hash);
  return el('div', { class: 'estreito' },
    ...cabecalho('Roteiro compartilhado', rota?.titulo),
    rota ? rota.rotas.map(({ sentido, data, hora, lugares, mapa }) => el('section', { class: 'cartao' },
      el('h2', {}, sentido === 'ida' ? 'Ida' : 'Volta'),
      data ? el('p', {}, isoParaBr(data), hora ? ' às ' + hora : '') : null,
      el('ol', {}, ...lugares.map(({ nome, parada }, i) => el('li', {},
        nome, el('small', { class: 'linha-menor' }, parada
          ? parada.tipo + (parada.data ? ' · saída ' + isoParaBr(parada.data) + (parada.hora ? ' às ' + parada.hora : '')
            : parada.duracao !== null ? ' · ' + parada.duracao + ' min' : '')
          : i === 0 ? 'Origem' : 'Destino')))),
      el('a', { href: mapa, class: 'botao secundario', target: '_blank', rel: 'noopener noreferrer' }, 'Abrir no Google Maps')))
      : el('p', { class: 'aviso', role: 'alert' }, 'Este link de roteiro está incompleto ou não é válido. Peça um novo link a quem enviou.'),
    el('p', {}, el('a', { href: '?inicio=1', class: 'botao' }, 'Abrir minhas viagens')));
}

const ehImportacaoDireta = (hash) => hash === '#importar' || hash.startsWith(PREFIXO_VIAGEM);

// ---------- Viagem recebida: ver sem salvar ou salvar ----------
async function salvarViagemRecebida(viagem, id = novoId()) {
  const copia = { ...viagem, id, preparacao: { estado: 'não preparado', preparado_em: null, revisao: null } };
  const modo = (await meta('modo')) || 'online';
  await transacao([
    { store: 'viagens', valor: copia },
    { store: 'meta', valor: { chave: 'viagemAtual', valor: copia.id } },
    { store: 'meta', valor: { chave: 'modo', valor: modo } },
  ]);
  estado.somenteVer = false;
  estado.viagemAnterior = null;
  estado.viagem = copia;
  estado.tentou = {};
  estado.estadoRota = {};
  history.replaceState(null, '', location.pathname + location.search);
  abrirAssistente(telaDeAbertura(copia));
  anunciar('Viagem salva neste aparelho.');
}

// Marca curta do link recebido: o mesmo link aberto de novo reabre a viagem já salva, sem duplicar.
function marcaDoLink(texto) {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < texto.length; i++) { const c = texto.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519); }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${texto.length.toString(36)}`;
}

// Link de viagem recebido: salva sozinho neste aparelho e abre. Um aviso permite desfazer.
async function receberViagemAutomatica(viagem) {
  const marca = marcaDoLink(location.hash);
  const ja = (await listar('viagens')).find((x) => x.recebidaDoLink === marca);
  if (ja) {
    await meta('viagemAtual', ja.id);
    Object.assign(estado, { viagem: ja, tentou: {}, estadoRota: {}, resumoCompleto: false, avisoRecebida: { id: ja.id, nova: false } });
    history.replaceState(null, '', location.pathname + location.search);
    abrirAssistente(telaDeAbertura(ja));
    anunciar('Esta viagem recebida já estava salva neste aparelho.');
    return;
  }
  const id = novoId();
  estado.avisoRecebida = { id, nova: true };
  estado.resumoCompleto = false;
  await salvarViagemRecebida({ ...viagem, recebidaDoLink: marca }, id);
}

function avisoViagemRecebida() {
  const a = estado.avisoRecebida;
  if (!a || a.id !== estado.viagem?.id || estado.somenteVer) return null;
  return el('div', { class: 'cartao destaque-mini nao-imprimir', role: 'status' },
    el('p', {}, el('strong', {}, a.nova ? '📩 Viagem recebida e salva neste aparelho. ' : '📩 Esta viagem recebida já estava salva neste aparelho. '),
      'Ela fica em "Minhas viagens".'),
    el('div', { class: 'acoes' },
      botao('Ok', () => { estado.avisoRecebida = null; render(); }, { classe: 'pequeno' }),
      a.nova ? botao('Não quero esta viagem', async () => {
        if (!confirm('Apagar a viagem recebida deste aparelho?')) return;
        await remover('viagens', a.id);
        Object.assign(estado, { viagem: null, avisoRecebida: null, vista: 'inicio' });
        render({ trocaDeTela: true });
        anunciar('A viagem recebida foi apagada.');
      }, { classe: 'pequeno secundario' }) : null));
}

function verViagemRecebida(viagem) {
  estado.viagemAnterior = estado.somenteVer ? estado.viagemAnterior : estado.viagem;
  estado.somenteVer = true;
  estado.viagemRecebidaOriginal = viagem;
  estado.viagem = { ...structuredClone(viagem), id: novoId(), preparacao: { estado: 'não preparado', preparado_em: null, revisao: null } };
  estado.tentou = {};
  estado.estadoRota = {};
  history.replaceState(null, '', location.pathname + location.search);
  abrirAssistente(6);
}

function fecharVisualizacao() {
  estado.somenteVer = false;
  estado.viagem = estado.viagemAnterior || null;
  estado.viagemAnterior = null;
  estado.viagemRecebidaOriginal = null;
}

function avisoSomenteVer() {
  return el('div', { class: 'cartao destaque-mini nao-imprimir', role: 'region', 'aria-label': 'Viagem recebida' },
    el('p', {}, el('strong', {}, '📩 Viagem recebida. '), 'Você está só vendo: nada foi salvo neste aparelho. Quer salvar?'),
    el('div', { class: 'acoes' },
      botao('Sim, salvar neste aparelho', () => salvarViagemRecebida(estado.viagem), { classe: 'pequeno' }),
      botao('Não, fechar sem salvar', () => { estado.vista = 'inicio'; render({ trocaDeTela: true }); anunciar('A viagem recebida não foi salva.'); }, { classe: 'pequeno secundario' })));
}

// O que veio na viagem recebida (para a pessoa decidir se salva).
function itensRecebidos(v) {
  const itens = [];
  if (v.datas?.ida?.data) itens.push(`📅 Datas: ida ${isoParaBr(v.datas.ida.data)}${v.datas.volta?.data ? `, volta ${isoParaBr(v.datas.volta.data)}` : ''}`);
  const paradas = (v.paradas?.ida?.length || 0) + (v.paradas?.volta?.length || 0);
  if (paradas) itens.push(`📍 ${paradas} ${paradas === 1 ? 'parada' : 'paradas'}`);
  if (v.viajantes?.length) itens.push(`👨‍👩‍👧 ${v.viajantes.length} ${v.viajantes.length === 1 ? 'pessoa' : 'pessoas'}`);
  if (v.veiculo?.consumo || v.veiculo?.consumoGasolina || v.veiculo?.tanque) itens.push('⛽ Combustível e veículo');
  if ((v.listas || []).some((l) => l.itens?.length)) itens.push('🧳 O que levar');
  return itens;
}

function vistaImportacaoDireta() {
  let viagem = estado.viagemRecebida;
  const status = el('p', { class: 'ajuda', role: 'status' }, estado.erroViagemRecebida || '');
  const salvarRecebida = botao('Importar viagem', async () => {
    if (!viagem) return;
    salvarRecebida.disabled = true;
    entrada.disabled = true;
    try {
      const copia = { ...viagem, id: novoId(), preparacao: { estado: 'não preparado', preparado_em: null, revisao: null } };
      const modo = (await meta('modo')) || 'online';
      await transacao([
        { store: 'viagens', valor: copia },
        { store: 'meta', valor: { chave: 'viagemAtual', valor: copia.id } },
        { store: 'meta', valor: { chave: 'modo', valor: modo } },
      ]);
      estado.viagem = copia;
      estado.tentou = {};
      estado.estadoRota = {};
      history.replaceState(null, '', location.pathname + location.search);
      abrirAssistente(telaDeAbertura(copia));
      anunciar('Viagem importada e salva neste aparelho.');
    } catch {
      status.textContent = 'Não foi possível salvar a viagem. Tente novamente.';
      salvarRecebida.disabled = false;
      entrada.disabled = false;
    }
  }, { classe: 'largo', desativado: !viagem });
  const entrada = el('input', { id: 'arquivo-recebido', type: 'file', accept: '.json,application/json' });
  entrada.addEventListener('change', async () => {
    const arquivo = entrada.files[0];
    if (!arquivo) return;
    viagem = null;
    salvarRecebida.disabled = true;
    entrada.disabled = true;
    try {
      if (arquivo.size > 5 * 1024 * 1024) throw new Error('O arquivo ultrapassa o limite de 5 MB.');
      const { viagens } = await conferirImportacao(await arquivo.text());
      if (viagens.length !== 1) throw new Error('Selecione o arquivo de uma única viagem.');
      viagem = viagens[0];
      estado.viagemRecebida = viagem; // mostra a tela que pergunta se quer salvar
      render({ trocaDeTela: true });
      return;
    } catch (e) {
      status.textContent = e.message;
    } finally {
      entrada.disabled = false;
    }
  });
  if (viagem) {
    const titulo = viagem.nome || `${viagem.origem?.cidade || viagem.origem?.nome || '?'} → ${viagem.destino?.cidade || viagem.destino?.nome || '?'}`;
    const itens = itensRecebidos(viagem);
    return el('div', { class: 'estreito' },
      ...cabecalho('Viagem recebida', titulo),
      el('div', { class: 'cartao' },
        el('p', {}, el('strong', {}, `🧭 ${titulo}`)),
        itens.length ? el('ul', { class: 'lista-simples' }, ...itens.map((t) => el('li', {}, t))) : el('p', { class: 'ajuda' }, 'Veio só a origem e o destino.'),
        el('p', { class: 'ajuda' }, 'O caminho é calculado de novo quando a viagem abre.')),
      el('h2', {}, 'Quer salvar esta viagem neste aparelho?'),
      botao('Sim, salvar e abrir', async () => {
        try { await salvarViagemRecebida(viagem); } catch { status.textContent = 'Não foi possível salvar a viagem. Tente novamente.'; }
      }, { classe: 'largo' }),
      botao('Só ver, sem salvar', () => verViagemRecebida(viagem), { classe: 'secundario largo' }),
      status,
      el('p', {}, el('a', { href: '?inicio=1', class: 'botao secundario' }, 'Voltar às minhas viagens')));
  }
  return el('div', { class: 'estreito' },
    ...cabecalho('Importar viagem recebida', viagem ? (viagem.nome || 'Roteiro recebido') : 'Selecione o arquivo recebido pelo WhatsApp.'),
    el('p', {}, 'A viagem será guardada neste aparelho como uma cópia.'),
    viagem ? null : el('div', { class: 'campo' }, el('label', { for: entrada.id }, 'Arquivo da viagem'), entrada),
    salvarRecebida, status, el('p', {}, el('a', { href: '?inicio=1', class: 'botao secundario' }, 'Voltar às minhas viagens')));
}

function abrirCompartilhamento(v) {
  const estado = el('p', { class: 'ajuda', role: 'status' });
  const marcados = new Set(ITENS_COMPARTILHAR.filter((x) => x.padrao).map((x) => x.id));
  const caixas = ITENS_COMPARTILHAR.map((x) => campo({ id: `comp.${x.id}`, rotulo: x.texto, tipo: 'checkbox', valor: marcados.has(x.id), ajuda: x.ajuda,
    aoMudar: (sim) => { if (sim) marcados.add(x.id); else marcados.delete(x.id); } }));
  const enviar = async (acao) => {
    enviarLink.disabled = texto.disabled = true;
    try {
      const r = await acao();
      if (r === 'compartilhado') { janela.close(); return; }
      const mensagens = {
        copiado: 'Link copiado. Cole na conversa do WhatsApp.',
        'whatsapp-web': 'O WhatsApp Web abriu numa aba nova com a mensagem pronta: escolha o contato e envie. O texto também foi copiado.',
        baixado: 'Arquivo baixado. Anexe-o no WhatsApp e envie também o link de importação.',
        'rota-invalida': 'Confira a origem, o destino e todas as paradas.',
        'baixado-roteiro': 'O roteiro completo foi baixado em texto. Anexe-o no WhatsApp.',
        'arquivo-grande': 'A viagem ultrapassa o limite de 5 MB. Desmarque alguns itens e tente de novo.',
        indisponivel: 'O navegador não conseguiu compartilhar nem copiar.',
      };
      estado.textContent = mensagens[r] || '';
      if (r === 'baixado') estado.append(' ', el('a', { href: LINK_IMPORTAR }, 'Link para abrir o arquivo'));
      if (r === 'whatsapp-web') estado.append(' Se não abriu, ', el('a', { href: ultimoLinkWhatsApp, target: '_blank', rel: 'noopener' }, 'clique aqui para abrir o WhatsApp Web'), '.');
    } catch {
      estado.textContent = 'Não foi possível preparar o compartilhamento. Tente novamente.';
    } finally {
      enviarLink.disabled = !(v.origem && v.destino);
      texto.disabled = !(v.origem && v.destino);
    }
  };
  const enviarLink = botao('Enviar link da viagem', () => enviar(() => compartilharEscolhidos(v, [...marcados])), { classe: 'largo', desativado: !(v.origem && v.destino) });
  const texto = botao('Enviar só o roteiro em texto', () => enviar(() => compartilharRota(v)), { classe: 'secundario largo', desativado: !(v.origem && v.destino) });
  const janela = el('dialog', { class: 'aviso-versao nao-imprimir', 'aria-labelledby': 'titulo-compartilhar' },
    el('h2', { id: 'titulo-compartilhar' }, 'Compartilhar viagem'),
    el('p', {}, 'Escolha o que enviar. A origem e o destino vão sempre. Quem receber abre a viagem direto no Planejar Rotas e decide se quer salvar.'),
    el('fieldset', { class: 'itens-compartilhar' }, el('legend', {}, 'O que enviar'), ...caixas),
    enviarLink,
    texto, el('p', { class: 'ajuda' }, 'O texto serve para quem não usa o app: lista a ida, a volta e as paradas.'),
    estado, botao('Fechar', () => janela.close(), { classe: 'secundario' }));
  janela.addEventListener('close', () => janela.remove(), { once: true });
  document.body.append(janela);
  janela.showModal();
}

// ---------- Escolha do modo, a cada viagem nova ----------
function vistaEscolherModo() {
  const comecar = async (modo) => { await novaViagemAtual(modo); abrirAssistente(estado.novaTela ? TELA.LUGARES : TELA.QUANDO); };
  return el('div', { class: 'estreito' },
    ...cabecalho('Como você quer planejar esta viagem?', 'A escolha vale para esta viagem e não muda depois. Para usar o outro jeito, comece outra viagem.'),
    el('div', { class: 'cartao' },
      el('h2', {}, '🧭 Completo, com sugestões'),
      el('p', {}, 'Percurso e pedágios, mais combustível e onde abastecer, paradas e descansos, rodízio de São Paulo, passageiros, documentos e o que levar.' + (estado.novaTela ? ' Diga para onde e quando; o resto abre por botões no resumo.' : ' São 6 passos.')),
      botao('Planejar completo', () => comecar(MODO.COMPLETO), { classe: 'largo' })),
    el('div', { class: 'cartao' },
      el('h2', {}, '🛣️ Só percurso e pedágio'),
      el('p', {}, 'Só o caminho de ida e volta: distância, tempo e pedágios.' + (estado.novaTela ? ' Diga para onde e quando e veja o resumo.' : ' São 4 passos: quando, para onde, tipo de veículo e o resumo.')),
      botao('Planejar só percurso e pedágio', () => comecar(MODO.SIMPLES), { classe: 'secundario largo' })),
    botao('← Minhas viagens', () => { estado.vista = 'inicio'; render({ trocaDeTela: true }); }, { classe: 'secundario' }));
}

// ---------- Pessoas salvas: cadastro de quem costuma viajar ----------
let pessoaEditada = null; // id da pessoa salva aberta para editar ('nova' = cadastro novo)
function vistaPessoas() {
  const salvas = ordenar(estado.pessoasSalvas);
  const gravar = async (lista, msg) => { estado.pessoasSalvas = lista; await meta('pessoasSalvas', lista); pessoaEditada = null; render(); anunciar(msg); };
  const formulario = (p) => {
    const rasc = { nome: p?.nome || '', nascimento: p?.nascimento || '', faixa: p?.faixa || '', condutor: !!p?.condutor };
    const erro = el('p', { class: 'erro', role: 'alert', hidden: true });
    return el('li', { class: 'cartao pessoa-aberta' },
      el('h3', {}, p ? `Editar ${p.nome}` : 'Nova pessoa'),
      campo({ id: 'ps.nome', rotulo: 'Nome ou apelido', ajuda: 'Como você quer chamar essa pessoa no app.', valor: rasc.nome, attrs: { maxlength: 80, autocomplete: 'off' }, aoMudar: (x) => { rasc.nome = x; } }),
      campo({ id: 'ps.nasc', rotulo: 'Data de nascimento (opcional)', tipo: 'data', passado: true, valor: rasc.nascimento, ajuda: 'Serve para saber quais documentos e cadeirinha levar. Fica só neste aparelho.', aoMudar: (x) => { rasc.nascimento = x; } }),
      campo({ id: 'ps.faixa', rotulo: 'Ou a idade aproximada', ajuda: 'Se não quiser informar a data, escolha a faixa de idade. Ela define os documentos.', tipo: 'select', lista: FAIXAS, valor: rasc.faixa, aoMudar: (x) => { rasc.faixa = x; } }),
      campo({ id: 'ps.condutor', rotulo: '🚗 Costuma dirigir', ajuda: 'Quem dirige precisa levar CNH válida e o documento do carro (CRLV).', tipo: 'checkbox', valor: rasc.condutor, aoMudar: (x) => { rasc.condutor = x; } }),
      erro,
      el('div', { class: 'acoes' },
        botao('✔ Salvar', () => {
          if (!rasc.nome.trim()) { erro.hidden = false; erro.textContent = '✖ Escreva o nome ou apelido.'; document.getElementById('ps.nome')?.focus(); return; }
          gravar(salvarPessoa(estado.pessoasSalvas, { ...rasc, salvaId: p?.id }).lista, `${rasc.nome.trim()} salva.`);
        }, { classe: 'pequeno' }),
        botao('Cancelar', () => { pessoaEditada = null; render(); }, { classe: 'pequeno secundario' })));
  };
  return el('div', { class: 'estreito' },
    ...cabecalho('👥 Pessoas salvas', 'Quem costuma viajar com você. Ao planejar uma viagem, é só tocar no nome para incluir, sem digitar de novo.'),
    el('ul', { class: 'lista-cartoes' },
      ...salvas.map((p) => (pessoaEditada === p.id ? formulario(p)
        : el('li', { class: 'cartao pessoa-compacta' },
          el('div', {}, el('strong', {}, p.nome), el('span', { class: 'ajuda' }, ` ${[p.nascimento ? `nascimento ${isoParaBr(p.nascimento)}` : p.faixa, p.condutor ? 'dirige' : ''].filter(Boolean).join(' · ')}`)),
          el('div', { class: 'acoes' },
            botao('Editar', () => { pessoaEditada = p.id; render({ foco: 'ps.nome' }); }, { classe: 'pequeno secundario', rotuloAcessivel: `Editar ${p.nome}` }),
            botao('Excluir', () => gravar(esquecerPessoa(estado.pessoasSalvas, p.id), `${p.nome} excluída da lista.`), { classe: 'pequeno perigo', rotuloAcessivel: `Excluir ${p.nome}` }))))),
      pessoaEditada === 'nova' ? formulario(null) : null),
    salvas.length || pessoaEditada ? null : el('p', { class: 'intro' }, 'Nenhuma pessoa salva ainda.'),
    pessoaEditada ? null : botao('+ Cadastrar pessoa', () => { pessoaEditada = 'nova'; render({ foco: 'ps.nome' }); }, { classe: 'largo' }),
    el('p', { class: 'ajuda' }, 'Excluir aqui tira a pessoa só desta lista. As viagens já planejadas não mudam. Nunca pedimos CPF, número ou foto de documento.'),
    botao('← Minhas viagens', () => { estado.vista = 'inicio'; render({ trocaDeTela: true }); }, { classe: 'secundario' }));
}

// ---------- Novidades: primeira tela depois de uma atualização do app ----------
function listaNovidades(n) {
  return el('ul', { class: 'cartao lista-simples' }, ...n.itens.map((t) => el('li', {}, t)));
}

function vistaNovidades() {
  const lista = estado.novidades?.length ? estado.novidades : [NOVIDADES[0]];
  const varias = lista.length > 1;
  return el('div', { class: 'estreito' },
    ...cabecalho('O app foi atualizado!', varias
      ? `Veja o que mudou desde a última vez que você abriu o app. Versão atual: ${VERSAO_APP}. Suas viagens continuam salvas.`
      : `Veja o que mudou na versão ${lista[0].versao} (${isoParaBr(lista[0].data)}). Suas viagens continuam salvas.`),
    ...lista.flatMap((n) => [varias ? el('h2', {}, `Versão ${n.versao} (${isoParaBr(n.data)})`) : null, listaNovidades(n)]),
    botao('Continuar', async () => {
      await meta('versaoVista', VERSAO_APP);
      await meta('novidadesVistas', assinaturaNota(NOVIDADES[0]));
      await seguirAbertura();
    }, { classe: 'largo' }));
}

function vistaTermos() {
  let marcado = false;
  const continuar = botao('Aceitar e começar', async () => {
    if (!marcado) { anunciar('Marque a caixa para continuar.'); return; }
    await meta('aceite', { versao: VERSAO_TERMOS, aceito_em: new Date().toISOString() });
    if (ehImportacaoDireta(location.hash)) { await seguirAbertura(); return; } // link de viagem: entra sozinha
    if (!(await meta('modo'))) { estado.vista = 'modo'; render(); return; }
    if (estado.viagem) { abrirAssistente(telaDeAbertura(estado.viagem)); return; } // rascunho: reabre na mesma tela
    estado.vista = 'inicio';
    render();
  }, { desativado: true, classe: 'largo' });
  return el('div', { class: 'estreito' },
    ...(estado.termosAtualizados
      ? cabecalho('Os Termos de Uso foram atualizados', 'Leia o resumo abaixo e aceite de novo para continuar. Suas viagens continuam salvas.')
      : cabecalho('Olá! Antes de começar', 'Leia o resumo abaixo. Leva menos de um minuto.')),
    el('ul', { class: 'cartao termos lista-simples' },
      el('li', {}, '💸 O app é gratuito, não tem anúncios e não tem acesso aos seus dados pessoais.'),
      el('li', {}, '📱 O que você digita sobre a viagem fica guardado só neste aparelho.'),
      el('li', {}, '🗺️ Para achar endereços e calcular o caminho, os lugares que você procura vão para serviços de mapas gratuitos. Seu nome e a placa do carro nunca são enviados.'),
      el('li', {}, '🧭 Horários, custos, pedágios e avisos são estimativas, e os dados de fontes externas não são garantidos. Confira nas fontes oficiais antes de sair.'),
      el('li', {}, '🚗 Não use o celular enquanto dirige: deixe os ajustes para um passageiro ou para quando o carro estiver parado.')),
    recolhido('r-termos-completo', `Ler os Termos de Uso completos (versão ${VERSAO_TERMOS}, de ${isoParaBr(DATA_TERMOS)})`, textoJuridico(TERMOS)),
    recolhido('r-privacidade', 'Ler o Aviso de Privacidade', textoJuridico(PRIVACIDADE)),
    campo({ id: 'aceite', tipo: 'checkbox', ajuda: 'Marque para confirmar que leu o resumo acima. Os textos completos estão nos itens que abrem com um toque.', rotulo: 'Li e aceito os Termos de Uso e o Aviso de Privacidade', valor: false, aoMudar: (x) => { marcado = x; continuar.disabled = !x; } }),
    continuar);
}

function vistaModo() {
  const escolher = async (modo) => {
    await meta('modo', modo);
    estado.modoAtual = modo;
    if (modo === 'offline') {
      if (!online()) { estado.mensagem = 'Preparar offline exige internet. Sem conexão agora: você pode ver os dados já salvos e preparar depois.'; estado.vista = 'inicio'; render(); return; }
      if (!estado.viagem) await novaViagemAtual();
      estado.mensagem = 'Preencha a viagem e toque em "Preparar para viagem" na revisão.';
    }
    estado.vista = 'inicio';
    render();
  };
  return el('div', { class: 'estreito' },
    ...cabecalho('Você vai ter internet durante a viagem?', 'Pode mudar depois em Configurações.'),
    estado.modoPelasConfiguracoes ? voltarConfiguracoes() : null,
    el('div', { class: 'cartao' },
      el('h2', {}, '📶 Sim, vou ter internet'),
      el('p', {}, 'O app calcula o caminho e procura os endereços na hora. É o jeito mais simples.'),
      botao('Usar com internet', () => escolher('online'), { classe: 'largo' })),
    el('div', { class: 'cartao' },
      el('h2', {}, '📴 Talvez não'),
      el('p', {}, 'Antes de sair, ainda com internet, o app guarda o roteiro no aparelho para você consultar sem sinal na estrada.'),
      recolhido('r-offline-detalhe', 'O que funciona sem internet?',
        el('p', {}, `✔ Funciona: ${FUNCIONA_OFFLINE.join('; ').toLowerCase()}.`),
        el('p', {}, `✖ Não funciona: ${NAO_FUNCIONA_OFFLINE.join('; ').toLowerCase()}.`)),
      botao('Quero preparar para usar sem internet', () => escolher('offline'), { classe: 'secundario largo' })));
}

async function vistaInicio() {
  const viagens = (await listar('viagens')).sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em));
  const ultimoBackup = await meta('ultimoBackup');
  const primeiroUso = await meta('primeiroUso');
  const precisaBackup = viagens.length && Date.now() - Date.parse(ultimoBackup || primeiroUso || new Date().toISOString()) > 30 * 86400000;
  const pronta = (v) => (estado.novaTela ? telaDeAbertura(v) === TELA.RESUMO : v.tela >= 6);
  const nova = botao(viagens.length ? '+ Planejar outra viagem' : 'Começar a planejar', () => { estado.vista = 'escolher-modo'; render({ trocaDeTela: true }); }, { classe: 'largo' });
  return el('div', {},
    ...cabecalho(viagens.length ? 'Minhas viagens' : 'Vamos planejar sua viagem'),
    estado.mensagem ? el('p', { class: 'aviso', role: 'status' }, estado.mensagem) : null,
    precisaBackup ? el('p', { class: 'aviso' }, '⚠ Faz mais de 30 dias que você não salva uma cópia. Em Configurações, use "Salvar, Importar ou Restaurar": se o navegador for limpo, as viagens podem ser apagadas.') : null,
    viagens.length ? null : el('p', { class: 'intro' }, 'Escolha como quer planejar: só o percurso com os pedágios ou a viagem completa, com combustível, paradas, pessoas e o que levar. Tudo fica salvo enquanto você preenche.'),
    nova,
    botao(`👥 Pessoas salvas (${estado.pessoasSalvas.length})`, () => { estado.vista = 'pessoas'; render({ trocaDeTela: true }); }, { classe: 'secundario largo' }),
    viagens.length >= 2 ? botao('💰 Histórico Gastos de Viagens',() => { estado.vista = 'comparar'; render({ trocaDeTela: true }); }, { classe: 'secundario largo' }) : null,
    viagens.length ? el('ul', { class: 'lista-cartoes' }, ...viagens.map((v) => {
      const p = v.preparacao || {};
      const velha = p.preparado_em && Date.now() - Date.parse(p.preparado_em) > 7 * 86400000;
      const datas = v.datas.ida.data ? `Ida ${isoParaBr(v.datas.ida.data)}${v.datas.volta.data ? ` · volta ${isoParaBr(v.datas.volta.data)}` : ''}` : 'Datas ainda não preenchidas';
      return el('li', { class: 'cartao' },
        el('h2', {}, v.nome || `${v.origem?.cidade || v.origem?.nome || '?'} → ${v.destino?.cidade || v.destino?.nome || '?'}`),
        el('p', {}, `${ehSimples(v) ? 'Só percurso e pedágio' : 'Completa'} · ${datas} · ${pronta(v) ? 'pronta para conferir' : estado.novaTela ? `falta ${telaDeAbertura(v) === TELA.LUGARES ? 'dizer para onde vai' : 'escolher as datas'}` : `parou no passo ${telasDoModo(v).indexOf(telaPermitida(v, v.tela)) + 1} de ${telasDoModo(v).length}`}`),
        p.estado === 'pronto' ? el('p', {}, p.desatualizada ? selo(SITUACAO.DESATUALIZADO, 'Preparação desatualizada') : selo(SITUACAO.CONFIRMADO, `Pronto para usar sem internet — preparado em ${formatarDataHora(p.preparado_em, 'America/Sao_Paulo')}`)) : null,
        velha ? el('p', { class: 'aviso' }, '⚠ Preparada há mais de 7 dias: prepare de novo antes de sair.') : null,
        el('div', { class: 'acoes' },
          botao(pronta(v) ? 'Ver resumo' : 'Continuar', async () => { estado.viagem = v; estado.resumoCompleto = false; await meta('viagemAtual', v.id); abrirAssistente(telaDeAbertura(v)); }, { rotuloAcessivel: `Abrir ${v.nome || 'viagem'}` }),
          botao('📤 Compartilhar', () => abrirCompartilhamento(v), { classe: 'secundario', rotuloAcessivel: `Compartilhar ${v.nome || 'viagem'}` }),
          botao('Apagar', async () => {
            if (!confirm('Apagar esta viagem do aparelho? Uma cópia de segurança interna é feita antes.')) return;
            await copiaDeSeguranca('antes de apagar viagem');
            await remover('viagens', v.id);
            if (estado.viagem?.id === v.id) estado.viagem = null;
            render();
          }, { classe: 'perigo', rotuloAcessivel: `Apagar ${v.nome || 'viagem'}` })));
    })) : null);
}

async function vistaComparar() {
  const viagens = await listar('viagens');
  return el('div', {},
    ...cabecalho('Histórico Gastos de Viagens', 'Valores estimados com os mesmos cálculos do resumo de cada viagem.'),
    vistaComparacao({
      viagens, bases: estado.bases, render: () => render(),
      abrirViagem: async (id) => { const v = viagens.find((x) => x.id === id); if (!v) return; estado.viagem = v; estado.resumoCompleto = false; await meta('viagemAtual', v.id); abrirAssistente(telaDeAbertura(v)); },
    }),
    botao('← Minhas viagens', () => { estado.vista = 'inicio'; render({ trocaDeTela: true }); }, { classe: 'secundario' }));
}

function vistaAssistente() {
  const v = estado.viagem;
  const n = v.tela;
  const tentou = estado.tentou[n];
  const bases = basesDaViagem(v, estado.bases); // viagem terminada: dados congelados do fim dela
  const erros = tentou && n < 6 ? { ...validarTela(v, n), ...validarPrecos(v, n, bases) } : {};
  const ctx = {
    v, erros, alterar, bases, basesConferidas: estado.basesConferidas,
    parteTela5: estado.parteTela5,
    selecionarParteTela5: (parte) => {
      estado.parteTela5 = parte;
      estado.subtela = null;
      render({ foco: parte === 'listas' ? 't-listas' : 'titulo-vista' });
    },
    estadoRota: estado.estadoRota, calcularRotas, cancelarRotas: () => estado.controleRota?.abort(),
    // Saindo do resumo para editar: ao concluir a edição, volta direto ao resumo.
    irPara: (t) => { if (n === 6 && t < 6) estado.editandoDoResumo = v.id; abrirAssistente(t); },
    render: (opcoes) => render(opcoes),
    lugaresUsados, salvarAgora: async () => { await salvar(); anunciar('Viagem salva no aparelho.'); },
    precoAutomatico: (lugar) => precoAutomatico(bases, v.veiculo.combustivel, lugar),
    registrarAbastecimento, editarAbastecimento, desfazerAbastecimento,
    atualizarDados, atualizacao: estado.atualizacao,
    ondeEstouNaRota: () => ondeEstouNaRota(ctx.resultado),
    escolherAlternativa: (s, i) => usarCaminho(i, (vv) => {
      const r = vv.rotas[s];
      if (!r?.alternativas?.[i]) return;
      r.legs = r.alternativas[i].legs;
      r.servico = r.legs[0]?.servico || r.servico;
      r.escolhida = i;
    }),
    pessoasSalvas: estado.pessoasSalvas,
    novaTela: estado.novaTela, listaAberta: estado.listaAberta, subtela: estado.subtela,
    abrirSub: (id) => { estado.subtela = id; render({ trocaDeTela: !id, foco: id ? 't-sub' : null }); },
    abrirLista: (id) => { estado.listaAberta = id; render({ foco: 't-listas' }); },
    ignorarRodizio: (assinatura) => {
      alterar((vv) => { if (assinatura) vv.rodizioIgnorado = assinatura; else delete vv.rodizioIgnorado; }, { render: true });
      anunciar(assinatura ? 'Aviso de rodízio ignorado nesta viagem.' : 'Aviso de rodízio mostrado de novo.');
    },
    // Pessoas salvas: "lembrar" copia a pessoa para a lista; editar uma pessoa lembrada atualiza a lista.
    lembrarPessoa: async (viajanteId, sim) => {
      const p = v.viajantes.find((x) => x.id === viajanteId);
      if (!p) return;
      if (sim) {
        const r = salvarPessoa(estado.pessoasSalvas, p);
        estado.pessoasSalvas = r.lista;
        alterar((vv) => { vv.viajantes.find((x) => x.id === viajanteId).salvaId = r.salvaId; });
      } else {
        estado.pessoasSalvas = esquecerPessoa(estado.pessoasSalvas, p.salvaId);
        alterar((vv) => { delete vv.viajantes.find((x) => x.id === viajanteId).salvaId; });
      }
      await meta('pessoasSalvas', estado.pessoasSalvas);
      render();
      anunciar(sim ? `${p.nome || 'Pessoa'} salva para as próximas viagens.` : `${p.nome || 'Pessoa'} não será mais lembrada.`);
    },
    sincronizarPessoa: (viajanteId) => {
      const p = estado.viagem.viajantes.find((x) => x.id === viajanteId);
      if (!p?.salvaId || !estado.pessoasSalvas.some((s) => s.id === p.salvaId)) return;
      estado.pessoasSalvas = salvarPessoa(estado.pessoasSalvas, p).lista;
      meta('pessoasSalvas', estado.pessoasSalvas);
    },
    adicionarSalva: (salvaId) => {
      const s = estado.pessoasSalvas.find((x) => x.id === salvaId);
      if (!s) return;
      alterar((vv) => { vv.viajantes.push(viajanteDeSalva(s)); }, { render: true });
      anunciar(`${s.nome} entrou na viagem.`);
    },
    esquecerSalva: async (salvaId) => {
      estado.pessoasSalvas = esquecerPessoa(estado.pessoasSalvas, salvaId);
      await meta('pessoasSalvas', estado.pessoasSalvas);
      render();
    },
    escolherAlternativaTrecho: (s, trecho, k) => usarCaminho(k, (vv) => {
      const t = vv.rotas[s]?.trechos?.[trecho];
      if (!t?.alternativas?.[k] || !vv.rotas[s].legs[trecho]) return;
      vv.rotas[s].legs[trecho] = t.alternativas[k];
      t.escolhida = k;
    }),
    compartilhar: () => abrirCompartilhamento(v),
    exportar: () => baixarExportacao([v]), preparar: () => { estado.vista = 'preparacao'; render(); iniciarPreparacao(); },
  };
  if (n === 6) {
    ctx.resultado = calcularViagem(v, bases);
    setTimeout(() => buscarCidadesRecomendadas(ctx.resultado), 0);
  }
  // Passo "Para onde": busca os caminhos sozinho para a pessoa escolher (uma vez por combinação de lugares).
  if (n === 2 && online() && v.origem && v.destino && !estado.estadoRota.calculando) {
    const chaves = [v.id, ...['ida', 'volta'].map((s) => chaveRota(v, s))].join('|');
    const falta = (s) => v.rotas[s]?.chave !== chaveRota(v, s) || (!viagemConcluida(v) && faltaProcurarOpcoes(v.rotas[s]));
    if (['ida', 'volta'].some(falta) && estado.ultimaBuscaCaminhos !== chaves) {
      estado.ultimaBuscaCaminhos = chaves;
      setTimeout(() => calcularRotas({ completar: !viagemConcluida(v) }), 0);
    }
  }
  const conteudo = TELAS[n - 1](ctx);
  // Nova tela: a viagem nova começa por "Para onde" e "Quando"; o resto abre pelos botões do resumo.
  const passos = estado.novaTela ? [TELA.LUGARES, TELA.QUANDO, TELA.RESUMO] : telasDoModo(v);
  const passo = passos.indexOf(n);
  const proxima = passos[passo + 1];
  const editando = n < 6 && estado.editandoDoResumo === v.id;
  const listaAberta = estado.novaTela && n === TELA.PESSOAS && estado.parteTela5 === 'listas' && v.listas.some((l) => l.id === estado.listaAberta);
  // Nova tela: o resumo completo já tem "← Voltar ao resumo" no alto; sub-telas e listas têm o próprio Concluir.
  const nav = listaAberta || (estado.novaTela && (estado.subtela || n === 6)) ? null : editando
    ? el('div', { class: 'navegacao nao-imprimir' },
      botao(estado.novaTela ? '✔ Concluir e voltar ao resumo' : '✔ Concluir edição e voltar ao resumo', () => avancar(v.escolhaLista || 'usada', true), { classe: 'largo' }))
    : el('div', { class: 'navegacao nao-imprimir' },
      passo > 0 ? botao('← Voltar', () => abrirAssistente(passos[passo - 1]), { classe: 'secundario' }) : null,
      n === 5 && estado.parteTela5 === 'listas' ? botao('Ignorar a lista e continuar', () => avancar('ignorada'), { classe: 'secundario' }) : null,
      n < 6 ? botao(n === 5 ? (estado.parteTela5 === 'listas' ? 'Usar a lista e continuar →' : 'Ver o que levar →') : 'Continuar →',
        () => avancar('usada')) : null);
  function avancar(escolha, voltarAoResumo = false) {
    const e = { ...validarTela(v, n), ...validarPrecos(v, n, bases) };
    if (Object.keys(e).length) {
      estado.tentou[n] = true;
      if (n === 5) estado.parteTela5 = 'pessoas';
      render();
      const primeiro = document.querySelector('[aria-invalid="true"]');
      primeiro?.focus();
      anunciar(`Corrija ${Object.keys(e).length} campo(s) antes de avançar.`);
      return;
    }
    if (n === 5 && estado.parteTela5 === 'pessoas' && !voltarAoResumo) {
      ctx.selecionarParteTela5('listas');
      return;
    }
    if (n === 5 && v.escolhaLista !== escolha) {
      v.escolhaLista = escolha;
      registrarAlteracao(v);
    }
    abrirAssistente(voltarAoResumo ? 6 : proxima);
  }
  // Depois de uma tentativa de avançar, os erros são refeitos quando um campo perde o foco.
  const contaPassos = estado.novaTela ? 2 : passos.length;
  const mostrarPassos = !(estado.novaTela && (editando || n === 6));
  const raiz = el('div', {},
    estado.novaTela && n === 6 ? botao('← Voltar ao resumo', () => { estado.resumoCompleto = false; abrirAssistente(6); }, { classe: 'secundario pequeno nao-imprimir' }) : null,
    mostrarPassos ? el('p', { class: 'progresso nao-imprimir' }, `Passo ${passo + 1} de ${contaPassos}${ehSimples(v) ? ' · só percurso e pedágio' : ''}`) : null,
    mostrarPassos ? el('progress', { max: contaPassos, value: passo + 1, class: 'nao-imprimir', 'aria-label': `Passo ${passo + 1} de ${contaPassos}` }) : null,
    ...cabecalho(estado.novaTela ? (n === TELA.PESSOAS ? (estado.parteTela5 === 'listas' ? 'O que levar' : 'Pessoas') : TITULOS_NOVA[n - 1]) : TITULOS[n - 1]),
    estado.somenteVer ? avisoSomenteVer() : avisoViagemRecebida(),
    editando && !estado.novaTela ? el('p', { class: 'destaque-mini nao-imprimir', role: 'status' }, '✏️ Você está editando. Ao terminar, toque em "Concluir edição" para voltar ao resumo.') : null,
    conteudo, nav);
  if (tentou) raiz.addEventListener('change', () => render());
  return raiz;
}

// ---------- Nova tela (padrão): resumo com um botão para cada assunto ----------
function vistaPainelApp() {
  const v = estado.viagem;
  const bases = basesDaViagem(v, estado.bases);
  let resultado = null;
  try { resultado = calcularViagem(v, bases); } catch { /* sem caminho ainda: os números aparecem depois */ }
  const painel = vistaPainel({
    v, bases, resultado, calculando: estado.estadoRota.calculando,
    abrirTela: (t, parte) => {
      estado.editandoDoResumo = v.id;
      if (t === TELA.PESSOAS && parte === 'listas') alterar((vv) => criarListasQueFaltam(vv));
      abrirAssistente(t, { parte });
    },
    abrirOutros: () => { estado.vista = 'outros'; render({ trocaDeTela: true }); },
    abrirResumoCompleto: () => { estado.resumoCompleto = true; abrirAssistente(6); },
    compartilhar: () => abrirCompartilhamento(v),
    imprimir: () => { estado.resumoCompleto = true; abrirAssistente(6); setTimeout(() => window.print(), 400); },
    preparar: () => { estado.vista = 'preparacao'; render(); iniciarPreparacao(); },
    minhasViagens: () => { estado.vista = 'inicio'; render({ trocaDeTela: true }); },
    dispensarRevisao: () => alterar((vv) => { vv.lembreteRevisaoVisto = true; }, { render: true }),
  });
  return estado.somenteVer ? el('div', {}, avisoSomenteVer(), painel) : el('div', {}, avisoViagemRecebida(), painel);
}

function vistaNovidadesVer() {
  return el('div', { class: 'estreito' },
    ...cabecalho('Novidades da versão', `Versão ${NOVIDADES[0].versao} (${isoParaBr(NOVIDADES[0].data)}).`),
    voltarConfiguracoes(),
    listaNovidades(NOVIDADES[0]),
    recolhido('s-novidades-antigas', 'Versões anteriores', ...NOVIDADES.slice(1).flatMap((n) => [el('h3', {}, `Versão ${n.versao} (${isoParaBr(n.data)})`), listaNovidades(n)])));
}

function vistaPreparacao() {
  const inv = estado.inventario || [];
  const st = estado.estadoPreparo;
  const v = estado.viagem;
  const p = v?.preparacao || {};
  return el('div', { class: 'estreito' },
    ...cabecalho('Preparar para viagem', 'Exige internet. Baixa as bases, recalcula a viagem, confere os arquivos e faz um teste sem rede.'),
    el('ol', { class: 'inventario', 'aria-live': 'polite' }, ...inv.map((i) => el('li', {},
      el('strong', {}, `${i.ok === null ? '…' : i.ok ? '✔' : '✖'} ${i.nome}${i.obrigatorio ? '' : ' (opcional)'}`), i.detalhe ? ` — ${i.detalhe}` : ''))),
    st === 'pronto' ? el('p', { class: 'destaque' }, selo(SITUACAO.CONFIRMADO, `Pronto para usar sem internet — preparado em ${formatarDataHora(p.preparado_em, 'America/Sao_Paulo')}`)) : null,
    st === 'incompleto' ? [el('p', { class: 'erro', role: 'alert' }, '✖ Offline incompleto. O pacote anterior válido, se houver, foi preservado.'), botao('Tentar de novo', () => iniciarPreparacao())] : null,
    st && st !== 'pronto' && st !== 'incompleto' ? el('p', { role: 'status' }, `Estado: ${st}…`) : null,
    el('h2', {}, 'Funciona sem internet'), el('ul', {}, ...FUNCIONA_OFFLINE.map((x) => el('li', {}, `✔ ${x}`))),
    el('h2', {}, 'Não funciona sem internet'), el('ul', {}, ...NAO_FUNCIONA_OFFLINE.map((x) => el('li', {}, `✖ ${x}`))),
    el('div', { class: 'acoes' },
      st === 'pronto' ? botao('Salvar o roteiro em PDF', () => { estado.resumoCompleto = true; abrirAssistente(6); setTimeout(() => window.print(), 300); }, { classe: 'secundario' }) : null,
      botao('Voltar para a revisão', () => abrirAssistente(6), { classe: 'secundario' })));
}

async function iniciarPreparacao() {
  try { await congelarViagensTerminadas(); } catch { /* segue sem congelar */ }
  estado.inventario = [];
  estado.estadoPreparo = 'preparando';
  await salvar();
  await preparar(estado.viagem.id, {
    calcularRotas: async () => { await iniciarBases(); return calcularRotas(); },
    aoAtualizar: (inv, st) => { estado.inventario = [...inv]; estado.estadoPreparo = st; if (estado.vista === 'preparacao') render(); },
  });
  estado.viagem = await obter('viagens', estado.viagem.id);
  render();
}

function vistaDados() {
  const imp = estado.importacao;
  const entrada = el('input', { type: 'file', id: 'arquivo', accept: 'application/json,.json' });
  entrada.addEventListener('change', async () => {
    const f = entrada.files[0];
    if (!f) return;
    try {
      if (f.size > 5 * 1024 * 1024) throw new Error('Arquivo maior que 5 MB.');
      estado.importacao = await conferirImportacao(await f.text());
    } catch (e) { estado.importacao = { erro: e.message }; }
    render();
  });
  return el('div', { class: 'estreito' },
    ...cabecalho('Salvar, Importar ou Restaurar'),
    voltarConfiguracoes(),
    el('p', {}, AVISO_EXPORTACAO, ' O arquivo não é criptografado.'),
    botao('Exportar todas as viagens', async () => baixarExportacao(await listar('viagens'))),
    el('h2', {}, 'Importar'),
    el('label', { for: 'arquivo' }, 'Arquivo exportado pelo app (até 5 MB)'), entrada,
    imp?.erro ? el('p', { class: 'erro', role: 'alert' }, `✖ ${imp.erro} Nada foi alterado.`) : null,
    imp?.viagens ? el('div', { class: 'cartao' },
      el('p', {}, `Encontrado: ${imp.resumo}. Viagens com o mesmo identificador serão substituídas; as outras ficam como estão.`),
      botao('Confirmar importação', async () => {
        await copiaDeSeguranca('antes da importação');
        try {
          await transacao(imp.viagens.map((valor) => ({ store: 'viagens', valor })));
          estado.mensagem = 'Importação concluída.';
        } catch { estado.mensagem = 'A importação falhou e foi desfeita. Nada foi alterado.'; }
        estado.importacao = null;
        estado.vista = 'inicio';
        render();
      }),
      botao('Cancelar', () => { estado.importacao = null; render(); }, { classe: 'secundario' })) : null,
    el('h2', {}, 'Apagar todos os dados'),
    el('p', {}, 'Remove viagens, listas, bases, cópias de segurança e arquivos do app deste aparelho. Não dá para desfazer: exporte antes.'),
    botao('Apagar todos os dados locais', async () => {
      if (!confirm('Apagar TODOS os dados deste aparelho? Não dá para desfazer.')) return;
      await apagarTudo();
      location.reload();
    }, { classe: 'perigo' }));
}

// ---------- Baixar e instalar (para quem não tem prática: um botão por aparelho) ----------
// Os instaladores ficam no domínio do Grupo DK², ao lado do app.
const BAIXAR = 'https://grupodk2.com.br/rotas/baixar/';
let pedidoInstalacao = null; // aviso do navegador "pode instalar este app" (Android/Chrome/Edge)
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalacao = e; if (estado.vista === 'baixar') render(); });

async function vistaBaixar() {
  // No domínio os arquivos estão no mesmo site; fora dele (programa do Windows, testes) vêm do domínio.
  const noSite = location.origin === new URL(BAIXAR).origin;
  const base = noSite ? new URL(BAIXAR).pathname : BAIXAR;
  const existe = async (arq) => { try { return (await fetch(base + arq, { method: 'HEAD', cache: 'no-store' })).ok; } catch { return false; } };
  const temApk = online() && await existe('planejar-rotas-android.apk');
  const link = (arq, nome, texto, classe = 'botao largo') => el('a', { class: classe, href: base + arq, download: noSite ? nome : null, rel: 'noopener' }, texto);
  const instalado = matchMedia('(display-mode: standalone)').matches;
  return el('div', { class: 'estreito' },
    ...cabecalho('Instalar aplicativo', 'Escolha o seu aparelho. Tudo gratuito.'),
    voltarConfiguracoes(),
    online() ? null : el('p', { class: 'aviso' }, '⚠ Sem internet agora: para baixar, conecte-se e volte aqui.'),
    instalado ? el('p', { class: 'destaque-mini' }, '✔ Este app já está instalado neste aparelho.') : null,
    el('section', { class: 'cartao baixar' },
      el('h2', {}, '📱 Celular Android'),
      pedidoInstalacao ? botao('📲 Instalar neste celular agora', async () => { pedidoInstalacao.prompt(); await pedidoInstalacao.userChoice; pedidoInstalacao = null; render(); }, { classe: 'largo' }) : null,
      temApk ? link('planejar-rotas-android.apk', 'Rotas DK2 - INSTALAR no Android.apk', '⬇ Baixar o app Rotas DK² para Android (APK)') : null,
      el('p', { class: 'ajuda' }, temApk
        ? 'Depois de baixar, toque no arquivo. Se o celular pedir, permita "instalar apps desta fonte".'
        : 'No Chrome: toque em ⋮ (canto de cima) e depois em "Instalar app" ou "Adicionar à tela inicial".')),
    el('section', { class: 'cartao baixar' },
      el('h2', {}, '🍎 iPhone'),
      el('p', {}, 'No Safari: toque em Compartilhar (quadrado com seta para cima) e depois em "Adicionar à Tela de Início".')),
    el('section', { class: 'cartao baixar' },
      el('h2', {}, '💻 Computador Windows'),
      link('planejar-rotas-windows.exe', 'Rotas DK2 - INSTALAR no Windows.exe', '⬇ Baixar o Rotas DK² para Windows'),
      el('p', { class: 'ajuda' }, 'Abra o arquivo baixado e toque em "Sim". Se aparecer "O Windows protegeu o computador": "Mais informações" → "Executar assim mesmo".'),
      el('p', { class: 'ajuda' }, 'Sem baixar nada: no Edge ou no Chrome, abra este site e toque no ícone "Instalar" na barra de endereço (ou em ⋯ → Aplicativos → Instalar este site como aplicativo).')),
    el('section', { class: 'cartao baixar' },
      el('h2', {}, '📄 Guia simples (PDF)'),
      link('planejar-rotas-guia.pdf', 'Planejar Rotas - Guia como manter online.pdf', '⬇ Baixar o guia', 'botao secundario largo')),
    botao('← Minhas viagens', () => { estado.vista = 'inicio'; render({ trocaDeTela: true }); }, { classe: 'secundario' }));
}

function vistaSobre() {
  return el('div', { class: 'estreito' },
    ...cabecalho('Sobre e avisos legais', `Versão ${VERSAO_APP} · Termos ${VERSAO_TERMOS} (${isoParaBr(DATA_TERMOS)})`),
    voltarConfiguracoes(),
    el('p', {}, AVISO_CURTO),
    sugestoesAtivas() ? el('p', {}, botao('💡 Enviar sugestão de melhoria', () => abrirSugestao(VERSAO_APP), { classe: 'secundario' })) : null,
    recolhido('s-novidades', 'Novidades das versões', ...NOVIDADES.flatMap((n) => [el('h3', {}, `Versão ${n.versao} (${isoParaBr(n.data)})`), listaNovidades(n)])),
    recolhido('s-termos', `Termos de Uso e isenção de responsabilidade (versão ${VERSAO_TERMOS})`, textoJuridico(TERMOS)),
    recolhido('s-privacidade', 'Aviso de Privacidade', textoJuridico(PRIVACIDADE)),
    el('p', {}, 'Gratuito, sem anúncios e sem login. O Grupo DK² não tem acesso aos seus dados pessoais: nenhum dado pessoal é enviado a servidores do Grupo DK².'),
    el('h2', {}, 'Dados de fontes externas'),
    el('p', { class: 'aviso' }, 'Preços, tarifas de pedágio, rotas, endereços e regras vêm de fontes externas. O app confere e filtra o que parece errado, mas não garante esses dados e valores: confira na fonte oficial antes de sair.'),
    el('p', {}, 'Quando uma fonte não responde ou não encontra o que foi pedido, o app tenta a próxima da lista. As fontes com limite de uso só são consultadas quando as outras falham.'),
    el('h2', {}, 'Créditos e fontes'),
    el('ul', {},
      el('li', {}, 'Dados de mapa © colaboradores do OpenStreetMap (licença ODbL).'),
      el('li', {}, 'Rotas: OSRM e Valhalla, servidores públicos da FOSSGIS; reserva: servidor público do projeto OSRM.'),
      el('li', {}, 'Busca de endereços: Photon (komoot) e Nominatim (OpenStreetMap), um como reserva do outro.'),
      el('li', {}, 'Praças de pedágio: base aberta do Sem Parar (CC BY 4.0), ANTT (dados abertos) e OpenStreetMap (ODbL), que cobre todos os estados. Tarifas: tabelas da ANTT, da ARTESP e das concessionárias; onde não há tabela recente, a tarifa conferida pelos colaboradores do OpenStreetMap.'),
      el('li', {}, 'Preços: ANP. Rodízio: Prefeitura de São Paulo/CET.'),
      el('li', {}, 'Guia (em desenvolvimento): Cadastur, do Ministério do Turismo (hospedagens cadastradas, ODbL); Overture Maps Places (lugares e comércios); Wikipedia e Wikidata (pontos turísticos).')),
    el('h2', {}, 'Autoria'),
    el('div', { class: 'cartao sobre-dk2' },
      el('img', { src: 'icons/abertura-dk2.jpg', alt: 'Logo do Grupo DK².', width: 240, height: 269 }),
      el('p', {}, 'Planejar Rotas com Checklist foi idealizado e desenvolvido pelo ', el('strong', {}, 'Grupo DK²'), '.'),
      el('p', { class: 'assinatura' }, '© 2026 Grupo DK² — Forjada para mudar seu futuro!')));
}

function lugaresUsados() {
  const out = new Map();
  const v = estado.viagem;
  for (const l of [v?.origem, v?.destino, ...(v?.paradas.ida || []).map((p) => p.lugar), ...(v?.paradas.volta || []).map((p) => p.lugar)]) if (l) out.set(l.rotulo, l);
  return [...out.values()];
}

async function baixarExportacao(viagens) {
  const texto = await exportar(viagens);
  const nome = `planejar-rotas-${new Date().toISOString().slice(0, 10)}.json`;
  if (noAppAndroid()) {
    salvarNoAndroid(nome, 'application/json', texto); // o Android pergunta onde salvar
    await meta('ultimoBackup', new Date().toISOString());
    return;
  }
  const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  const a = el('a', { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  await meta('ultimoBackup', new Date().toISOString());
  anunciar(`Arquivo exportado. ${AVISO_EXPORTACAO}`);
}

async function novaViagemAtual(modo = MODO.COMPLETO) {
  estado.viagem = novaViagem(modo);
  estado.tentou = {};
  estado.estadoRota = {};
  await salvar();
  await meta('viagemAtual', estado.viagem.id);
}

// Tela em que uma viagem abre. Com a nova tela: falta o lugar → "Para onde"; faltam as datas → "Quando";
// com os dois preenchidos → o resumo com os botões. Sem a nova tela: a tela onde a pessoa parou.
function telaDeAbertura(v) {
  if (!estado.novaTela) return v.tela || 1;
  if (Object.keys(validarTela(v, TELA.LUGARES)).length) return TELA.LUGARES;
  if (Object.keys(validarTela(v, TELA.QUANDO)).length) return TELA.QUANDO;
  return TELA.RESUMO;
}

function abrirAssistente(tela, { parte } = {}) {
  tela = telaPermitida(estado.viagem, tela); // no modo simples, telas de paradas e pessoas não existem
  if (tela === 6) estado.editandoDoResumo = null;
  estado.subtela = null;
  if (tela === 5) { estado.parteTela5 = parte || 'pessoas'; estado.listaAberta = null; }
  // Nova tela: veículo, paradas e pessoas só abrem pelos botões do resumo, e voltam para ele ao concluir.
  if (estado.novaTela && tela >= 3 && tela <= 5) estado.editandoDoResumo = estado.viagem.id;
  estado.vista = estado.novaTela && tela === 6 && !estado.resumoCompleto ? 'painel' : 'assistente';
  estado.viagem.tela = tela;
  if (estado.viagem.viajantes?.some((p) => p.condutor && podeDirigirNaSaida(p, estado.viagem.datas?.ida?.data) === false)) {
    registrarAlteracao(estado.viagem);
  }
  salvar();
  render({ trocaDeTela: true });
  if (tela === 6 && online() && ['ida', 'volta'].some((s) => estado.viagem.rotas[s]?.chave !== chaveRota(estado.viagem, s)) && !estado.estadoRota.calculando) {
    calcularRotas();
  }
}

// ---------- Render ----------
let renderizando = Promise.resolve();
function render({ foco, trocaDeTela } = {}) {
  // Saiu da viagem recebida sem salvar: ela é descartada e volta a viagem que estava aberta.
  if (estado.somenteVer && !['assistente', 'painel', 'outros'].includes(estado.vista)) fecharVisualizacao();
  renderizando = renderizando.then(async () => {
    const ativo = foco || document.activeElement?.id;
    const m = principal();
    let conteudo;
    switch (estado.vista) {
      case 'novidades': conteudo = vistaNovidades(); break;
      case 'escolher-modo': conteudo = vistaEscolherModo(); break;
      case 'termos': conteudo = vistaTermos(); break;
      case 'modo': conteudo = vistaModo(); break;
      case 'inicio': conteudo = await vistaInicio(); break;
      case 'assistente': conteudo = vistaAssistente(); break;
      case 'painel': conteudo = vistaPainelApp(); break;
      case 'outros': conteudo = vistaOutrosGastos({ v: estado.viagem, alterar, voltar: () => abrirAssistente(6) }); break;
      case 'novidades-ver': conteudo = vistaNovidadesVer(); break;
      case 'preparacao': conteudo = vistaPreparacao(); break;
      case 'configuracoes': conteudo = vistaConfiguracoes(); break;
      case 'importacao-direta': conteudo = vistaImportacaoDireta(); break;
      case 'dados': conteudo = vistaDados(); break;
      case 'sobre': conteudo = vistaSobre(); break;
      case 'pessoas': conteudo = vistaPessoas(); break;
      case 'comparar': conteudo = await vistaComparar(); break;
      case 'baixar': conteudo = await vistaBaixar(); break;
      case 'menu': conteudo = vistaMenu(); break;
      case 'guia': conteudo = vistaGuia(); break;
      case 'verificar': conteudo = vistaVerificar(); break;
      default: conteudo = el('p', {}, 'Carregando…');
    }
    limpar(m).append(conteudo);
    rotularTabelas(m);
    if (trocaDeTela) document.getElementById('titulo-vista')?.focus();
    else if (ativo && document.getElementById(ativo)) document.getElementById(ativo).focus();
  }).catch((e) => { principal().replaceChildren(el('p', { class: 'erro' }, `Erro ao exibir a tela: ${e.message}`)); });
  return renderizando;
}

// Itens do Menu, na ordem em que aparecem (no menu do topo e na tela "Menu").
// A ação retorna true quando ela mesma já mostrou a tela.
const ITENS_MENU = [
  ['Viagem atual', () => { if (estado.viagem) { estado.resumoCompleto = false; abrirAssistente(telaDeAbertura(estado.viagem)); return true; } estado.vista = 'inicio'; }],
  ['Minhas viagens', () => { estado.vista = 'inicio'; estado.mensagem = ''; }],
  ['Preparar para viagem', () => { if (!estado.viagem) { estado.vista = 'inicio'; estado.mensagem = 'Abra uma viagem primeiro.'; return; } estado.vista = 'preparacao'; setTimeout(iniciarPreparacao); }],
  ['Pessoas salvas', () => { estado.vista = 'pessoas'; }],
  ['Histórico Gastos de Viagens', () => { estado.vista = 'comparar'; }],
  ['Guia (hospedagem, passeios e compras)', () => { estado.vista = 'guia'; estado.avisoGuia = ''; }],
  ['Configurações e ajuda', () => { estado.vista = 'configuracoes'; }],
  [emAplicativo() ? '🌐 Abrir o site do Grupo DK²' : '← Voltar ao site do Grupo DK²', () => { abrirSiteDK2(); return true; }],
];
// Site do Grupo DK². No navegador, o app volta para o site na mesma aba; no APK e no programa do Windows, o site
// abre no navegador (o programa e o APK só mostram o app).
const SITE_DK2 = 'https://grupodk2.com.br/';
function emAplicativo() {
  return noAppAndroid() || matchMedia('(display-mode: standalone)').matches || (location.hostname === 'localhost' && location.port === '47800');
}
function abrirSiteDK2() {
  if (emAplicativo()) window.open(SITE_DK2, '_blank', 'noopener');
  else location.href = SITE_DK2;
}
const executarItemMenu = (acao) => { if (!acao()) render({ trocaDeTela: true }); };

// Cores do app: as atuais do site ou as novas, neutras (acompanham o modo claro ou escuro do aparelho).
function aplicarTema(tema) {
  estado.tema = tema === 'novo' ? 'novo' : 'site';
  if (estado.tema === 'novo') document.documentElement.dataset.tema = 'novo';
  else delete document.documentElement.dataset.tema;
}

// Configurações e ajuda: grupos com título, como na maioria dos aplicativos. Toda explicação fica no "?".
function grupoConfig(titulo, linhas) {
  return el('section', { class: 'config-grupo', 'aria-label': titulo },
    el('h2', { class: 'config-titulo' }, titulo),
    el('div', { class: 'config-caixa' }, ...linhas.flat()));
}
function linhaConfig({ id, icone, texto, valor, chave, ajuda, acao }) {
  const [bt, painel] = explicar(id, texto, ajuda);
  const principal = botao('', acao, { classe: 'config-linha', rotuloAcessivel: chave === undefined ? texto : `${texto}: ${chave ? 'ligado' : 'desligado'}` });
  principal.id = id;
  if (chave !== undefined) principal.setAttribute('role', 'switch'), principal.setAttribute('aria-checked', String(chave));
  principal.replaceChildren(...[el('span', { class: 'config-icone', 'aria-hidden': 'true' }, icone), el('span', { class: 'config-texto' }, texto),
    valor ? el('span', { class: 'config-valor' }, valor) : null,
    chave !== undefined ? el('span', { class: `chave${chave ? ' ligada' : ''}`, 'aria-hidden': 'true' }) : el('span', { class: 'config-seta', 'aria-hidden': 'true' }, '›')].filter(Boolean));
  return [el('div', { class: 'config-item' }, principal, bt), painel];
}
const irPara = (vista, extra) => () => { extra?.(); estado.vista = vista; render({ trocaDeTela: true }); };

function vistaConfiguracoes() {
  const modo = estado.modoAtual === 'offline' ? 'Preparar sem internet' : 'Com internet';
  return el('div', { class: 'estreito' },
    ...cabecalho('Configurações e ajuda'),
    grupoConfig('Aparência', [
      linhaConfig({ id: 'cfg-cores', icone: '🎨', texto: 'Cores do app', valor: estado.tema === 'novo' ? 'Novas' : 'Atuais do site',
        ajuda: 'Troca as cores do app. "Atuais do site" é o verde de sempre; "Novas" são neutras e acompanham o modo claro ou escuro do aparelho.',
        acao: async () => { aplicarTema(estado.tema === 'novo' ? 'site' : 'novo'); await meta('tema', estado.tema); render({ foco: 'cfg-cores' }); } }),
      linhaConfig({ id: 'cfg-nova', icone: '🗂️', texto: 'Usar a tela anterior (opcional)', chave: !estado.novaTela,
        ajuda: 'O app usa o resumo da viagem em cima e um botão para cada assunto. Ligue aqui se preferir a tela anterior, com os passos em sequência. Você pode trocar quando quiser, sem perder nada.',
        acao: async () => {
          estado.novaTela = !estado.novaTela; estado.resumoCompleto = false; estado.editandoDoResumo = null;
          await meta('telaAnterior', !estado.novaTela);
          document.documentElement.toggleAttribute('data-nova', estado.novaTela);
          // Já mostra a mudança: abre a viagem atual no jeito escolhido (ou "Minhas viagens", se não houver).
          if (estado.viagem) abrirAssistente(telaDeAbertura(estado.viagem));
          else { estado.vista = 'inicio'; render({ trocaDeTela: true }); }
          anunciar(estado.novaTela ? 'Tela anterior desligada: a viagem abre no resumo com um botão para cada assunto.' : 'Tela anterior ligada: a viagem segue os passos em sequência.');
        } }),
    ]),
    grupoConfig('Dados e conexão', [
      linhaConfig({ id: 'cfg-modo', icone: '📶', texto: 'Modo online / offline', valor: modo,
        ajuda: 'Diz se você vai ter internet durante a viagem. Sem internet, o app guarda o roteiro no aparelho antes de sair.',
        acao: irPara('modo', () => { estado.modoPelasConfiguracoes = true; }) }),
      linhaConfig({ id: 'cfg-dados', icone: '💾', texto: 'Salvar, importar ou restaurar',
        ajuda: 'Faz uma cópia de segurança das suas viagens em arquivo, traz de volta uma cópia salva ou apaga os dados do aparelho.', acao: irPara('dados') }),
    ]),
    grupoConfig('Aplicativo', [
      linhaConfig({ id: 'cfg-instalar', icone: '📲', texto: 'Instalar aplicativo',
        ajuda: 'Coloca o app na tela inicial do celular ou no computador, como um aplicativo comum.', acao: irPara('baixar') }),
      linhaConfig({ id: 'cfg-verificar', icone: '🔄', texto: 'Verificar atualização', valor: VERSAO_APP,
        ajuda: 'Procura uma versão nova do app e os dados mais recentes (preços, pedágios, feriados). O número ao lado é a versão que você está usando.',
        acao: () => { estado.vista = 'verificar'; render({ trocaDeTela: true }); verificarAtualizacoes(); } }),
    ]),
    grupoConfig('Ajuda e suporte', [
      sugestoesAtivas() ? linhaConfig({ id: 'cfg-sugestao', icone: '💡', texto: 'Enviar sugestão de melhoria',
        ajuda: 'Abre o e-mail para mandar uma ideia de melhoria para a DK² Impressões 3D.', acao: () => abrirSugestao(VERSAO_APP) }) : [],
      linhaConfig({ id: 'cfg-guia', icone: '🧭', texto: 'Guia (hospedagem, passeios e compras)', valor: 'Em breve',
        ajuda: 'Lugares para dormir, passear e comprar no caminho da viagem (em desenvolvimento).', acao: irPara('guia', () => { estado.avisoGuia = ''; }) }),
      linhaConfig({ id: 'cfg-novidades', icone: '✨', texto: 'Novidades da versão',
        ajuda: 'Mostra de novo as notas do que mudou na última atualização do app.', acao: irPara('novidades-ver') }),
    ]),
    grupoConfig('Sobre', [
      linhaConfig({ id: 'cfg-sobre', icone: 'ℹ️', texto: 'Sobre e avisos legais',
        ajuda: 'Fontes dos dados, créditos, Termos de Uso, Aviso de Privacidade e avisos de responsabilidade.', acao: irPara('sobre') }),
    ]),
    el('p', { class: 'config-versao' }, `Planejar Rotas com Checklist · versão ${VERSAO_APP}`));
}

function voltarConfiguracoes() {
  return botao('← Configurações e ajuda', () => {
    estado.vista = 'configuracoes';
    render({ trocaDeTela: true });
  }, { classe: 'secundario' });
}

// ---------- Verificar atualização (menu): versão do app + dados (preços, pedágios, feriados, regras) ----------
estado.verificacao = { andamento: false, app: null, dados: null, em: null };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function verificarAtualizacoes() {
  if (estado.verificacao.andamento) return;
  if (!online()) {
    estado.verificacao = { andamento: false, em: Date.now(),
      app: { ok: false, texto: 'Sem internet agora: não dá para procurar versão nova.' },
      dados: { ok: false, texto: 'Sem internet agora. O app continua com os dados salvos no aparelho.' } };
    render();
    return;
  }
  estado.verificacao = { andamento: true, app: { texto: 'Procurando versão nova do app…' }, dados: { texto: 'Esperando…' } };
  render();
  // 1. O próprio app (telas, cálculos, textos).
  let app;
  try {
    if (!registroSW) {
      app = { ok: false, texto: 'Este navegador não permite atualizar o app por aqui. Feche e abra o app de novo.' };
    } else {
      await registroSW.update();
      for (let i = 0; i < 30 && registroSW.installing; i++) await esperar(500); // a versão nova termina de baixar
      app = registroSW.waiting
        ? { ok: true, nova: true, texto: '🔄 Há uma versão nova do app, já baixada.' }
        : { ok: true, texto: `✔ O app já está na versão mais nova (${VERSAO_APP}).` };
    }
  } catch (e) {
    app = { ok: false, texto: `Não foi possível procurar versão nova agora (${e.message}).` };
  }
  estado.verificacao = { ...estado.verificacao, app, dados: { texto: 'Procurando dados novos (preços, pedágios, feriados e regras)…' } };
  render();
  // 2. Os dados que o robô publica todo dia.
  let dados;
  try {
    const r = await atualizarBasesComCongelamento({ progresso: (t) => { estado.verificacao.dados = { texto: `${t}…` }; render(); } });
    estado.bases = await carregarBases();
    estado.basesConferidas = true;
    configurarLimites(estado.bases?.regras);
    const p = estado.bases?.anp?.precos?.[0];
    const semana = p ? ` Preços da ANP da semana de ${isoParaBr(p.periodo_inicio)} a ${isoParaBr(p.periodo_fim)}.` : '';
    dados = { ok: true, novos: r.atualizado, texto: `${r.atualizado ? '✔ Dados atualizados agora.' : '✔ Os dados já são os mais recentes.'}${semana}` };
  } catch (e) {
    dados = { ok: false, texto: `Não foi possível buscar os dados agora (${e.message}). O app continua com os dados salvos.` };
  }
  estado.verificacao = { andamento: false, app, dados, em: Date.now() };
  render();
}

function vistaVerificar() {
  const v = estado.verificacao;
  const preparada = estado.viagem?.preparacao?.estado === 'pronto';
  const linha = (titulo, r) => el('li', { class: 'cartao' },
    el('h2', {}, titulo),
    el('p', { class: r?.ok === false ? 'erro' : '' }, r?.texto || 'Ainda não verificado.'));
  return el('div', { class: 'estreito' },
    ...cabecalho('Verificar atualização', 'Procura a versão nova do app e os dados mais recentes: preços dos combustíveis, pedágios, feriados e regras.'),
    voltarConfiguracoes(),
    botao(v.andamento ? 'Verificando…' : 'Verificar agora', verificarAtualizacoes, { classe: 'largo', desativado: v.andamento }),
    el('ul', { class: 'lista-cartoes', 'aria-live': 'polite' },
      linha('📱 App', v.app),
      linha('📊 Dados', v.dados)),
    v.app?.nova ? botao('Atualizar o app agora', aplicarVersaoNova, { classe: 'largo' }) : null,
    v.app?.nova ? el('p', { class: 'ajuda' }, 'A página recarrega com a versão nova. Suas viagens continuam salvas.') : null,
    v.dados?.novos && preparada ? el('p', { class: 'aviso' }, '⚠ Os dados mudaram. Se for viajar sem internet, prepare a viagem de novo em "Preparar para viagem".') : null,
    v.em ? el('p', { class: 'ajuda' }, `Última verificação: ${new Date(v.em).toLocaleString('pt-BR')}.`) : null);
}

// Tela "Guia": hospedagem, turismo e compras ao longo da rota (em desenvolvimento).
const AVISO_GUIA = 'Recurso em desenvolvimento: em breve você poderá consultar opções direto na sua rota.';
function vistaGuia() {
  const aviso = el('p', { class: 'aviso', role: 'status', id: 'aviso-guia' }, estado.avisoGuia || '');
  const escolher = () => {
    estado.avisoGuia = AVISO_GUIA;
    escrever(aviso, AVISO_GUIA);
    anunciar(AVISO_GUIA);
  };
  return el('div', { class: 'estreito' },
    ...cabecalho('Guia', 'Lugares para dormir, passear e comprar no caminho da sua viagem.'),
    voltarConfiguracoes(),
    el('ul', { class: 'menu-tela lista-simples' },
      ...['Guia Hospedagem (em breve)', 'Guia Turísticos (em breve)', 'Guia de Compras'].map((nome) =>
        el('li', {}, botao(nome, escolher, { classe: 'secundario largo' })))),
    aviso);
}

// Tela "Menu": primeira tela quando a viagem aberta já terminou.
function vistaMenu() {
  return el('div', { class: 'estreito' },
    ...cabecalho('Menu', estado.viagem?.nome ? `A viagem "${estado.viagem.nome}" já terminou. Escolha o que fazer agora.` : 'A última viagem já terminou. Escolha o que fazer agora.'),
    el('ul', { class: 'menu-tela lista-simples' }, ...ITENS_MENU.map(([texto, acao]) =>
      el('li', {}, botao(texto, () => executarItemMenu(acao), { classe: 'secundario largo' })))));
}

function montarMenu() {
  // Botão fixo no topo para voltar ao site do Grupo DK² (só no navegador; no APK e no programa do Windows fica no Menu).
  if (emAplicativo()) document.getElementById('voltar-site')?.remove();
  const botaoMenu = document.getElementById('menu-botao');
  const menu = document.getElementById('menu');
  for (const [texto, acao] of ITENS_MENU) {
    menu.append(el('li', {}, botao(texto, () => {
      menu.hidden = true;
      botaoMenu.setAttribute('aria-expanded', 'false');
      executarItemMenu(acao);
    }, { classe: 'item-menu' })));
  }
  botaoMenu.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
    botaoMenu.setAttribute('aria-expanded', String(!menu.hidden));
    if (!menu.hidden) menu.querySelector('button')?.focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) { menu.hidden = true; botaoMenu.setAttribute('aria-expanded', 'false'); botaoMenu.focus(); }
  });
}

function indicadorConexao() {
  const n = document.getElementById('conexao');
  // No celular fica só a bolinha (o texto aparece para leitores de tela e em telas largas).
  const atualizar = () => {
    const ligado = online();
    n.replaceChildren(ligado ? '●' : '○', el('span', { class: 'so-largo' }, ligado ? ' Online' : ' Sem internet'));
    n.title = ligado ? 'Online' : 'Sem internet';
  };
  addEventListener('online', () => { atualizar(); if (['assistente', 'painel'].includes(estado.vista)) render(); });
  addEventListener('offline', () => { atualizar(); if (['assistente', 'painel'].includes(estado.vista)) render(); });
  atualizar();
}

// Versão nova do app: entra sozinha, sem perguntar, num momento em que não perde nada (nada sendo digitado, rascunho
// gravado). Depois de recarregar, a tela "O app foi atualizado!" mostra o que mudou.
let registroSW = null;
let pediuAtualizacao = false;

/** Aguarda a gravação do rascunho antes de ativar a nova versão. */
async function aplicarVersaoNova({ sozinho = false } = {}) {
  if (pediuAtualizacao) return;
  const nova = registroSW?.waiting;
  if (!nova) {
    anunciar('A versão já mudou em outra janela. Verifique novamente.');
    return;
  }
  pediuAtualizacao = true;
  await filaGravacao;
  if (gravacaoFalhou) {
    pediuAtualizacao = false;
    const texto = 'A viagem ainda não foi salva. Volte, salve o rascunho e tente atualizar novamente.';
    const mensagem = document.getElementById('estado-atualizacao-app');
    if (mensagem) mensagem.textContent = texto;
    if (!sozinho) anunciar(texto); // na atualização automática, só tenta de novo mais tarde
    return;
  }
  const mensagem = document.getElementById('estado-atualizacao-app');
  if (mensagem) mensagem.textContent = 'Aplicando a atualização…';
  nova.postMessage('atualizar-agora');
}

// Atualização sem perguntar só quando não perde nada: fora de uma viagem recebida aberta só para ver e da preparação.
const podeAtualizarSozinho = () => Boolean(registroSW?.waiting) && !pediuAtualizacao && !estado.somenteVer && estado.estadoPreparo !== 'preparando';
// Alguém digitando num campo ou com uma janela aberta: espera terminar para não perder o que está na tela.
const ocupado = () => !document.hidden && (document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]') || Boolean(document.querySelector('dialog[open]')));
function atualizarSozinho() {
  if (podeAtualizarSozinho() && !ocupado()) aplicarVersaoNova({ sozinho: true });
}

// O app fica aberto por dias no celular: ao voltar para ele ou a internet voltar, busca os dados de novo
// (preços, pedágios, feriados) se a última busca tem mais de 30 minutos, e a viagem é recalculada na hora.
function buscarDadosDeTemposEmTempos() {
  const talvez = () => { if (!document.hidden && Date.now() - ultimaBuscaBases > 30 * 60000) atualizarBasesEmSegundoPlano(); };
  document.addEventListener('visibilitychange', talvez);
  addEventListener('online', talvez);
  setInterval(talvez, 10 * 60000);
}

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (pediuAtualizacao) location.reload(); });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    registroSW = reg;
    if (reg.waiting && navigator.serviceWorker.controller) atualizarSozinho();
    reg.addEventListener('updatefound', () => {
      const novo = reg.installing;
      novo?.addEventListener('statechange', () => {
        if (novo.state === 'installed' && navigator.serviceWorker.controller) atualizarSozinho();
      });
    });
    // Procura versão nova de tempos em tempos e quando o app volta a ficar visível.
    setInterval(() => reg.update().catch(() => {}), 30 * 60000);
    // Versão nova esperando porque a pessoa estava digitando: tenta de novo ao sair do campo e a cada 15 segundos.
    document.addEventListener('focusout', () => setTimeout(atualizarSozinho, 300));
    setInterval(atualizarSozinho, 15000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { atualizarSozinho(); return; } // saiu do app: aplica agora; na volta, já está atualizado
      reg.update().catch(() => {});
    });
  }).catch(() => {});
}

// Na impressão, tudo o que está recolhido aparece; depois volta como estava.
function prepararImpressao() {
  let abertosPeloApp = [];
  addEventListener('beforeprint', () => {
    abertosPeloApp = [...document.querySelectorAll('details:not([open])')];
    for (const d of abertosPeloApp) d.open = true;
  });
  addEventListener('afterprint', () => {
    for (const d of abertosPeloApp) d.open = false;
    abertosPeloApp = [];
  });
}

// ---------- Mudança de endereço (github.io → grupodk2.com.br/rotas/app/) ----------
// No endereço antigo: mostra a página de passagem e leva tudo para o endereço novo, sem a pessoa fazer nada.
async function passarParaEnderecoNovo(fecharAbertura) {
  document.getElementById('menu-botao').hidden = true;
  const depois = location.hash.startsWith(PREFIXO_ROTA) || ehImportacaoDireta(location.hash) ? location.hash : '';
  let viagens = [];
  let pessoas = [];
  let jaMudou = null;
  let preferencias = {};
  try {
    await abrir();
    await migrar();
    jaMudou = await meta('mudouDeEndereco');
    // Depois da primeira passagem, só vai junto o que mudou aqui desde então (normalmente nada).
    viagens = (await listar('viagens')).filter((v) => !jaMudou || String(v.atualizado_em || '') > jaMudou);
    pessoas = jaMudou ? [] : (await meta('pessoasSalvas')) || [];
    preferencias = { aceite: await meta('aceite'), modo: await meta('modo'), tema: await meta('tema'), telaAnterior: (await meta('telaAnterior')) === true };
  } catch { /* sem acesso aos dados: segue para o endereço novo sem eles */ }
  if (!viagens.length && !pessoas.length) {
    if (!jaMudou) await meta('mudouDeEndereco', new Date().toISOString()).catch(() => {});
    location.replace(ENDERECO_NOVO + depois);
    return;
  }
  fecharAbertura();
  const qtd = viagens.length === 1 ? 'sua viagem' : viagens.length ? `suas ${viagens.length} viagens` : 'suas pessoas salvas';
  const status = el('p', { class: 'aviso', role: 'status' }, `Levando ${qtd} para o endereço novo…`);
  const corpo = el('div', { class: 'estreito' },
    ...cabecalho('O Planejar Rotas mudou de endereço', 'Agora ele fica no site do Grupo DK²: grupodk2.com.br/rotas/app/. Suas viagens vão junto, sem você precisar fazer nada.'),
    status);
  principal().replaceChildren(corpo);
  document.getElementById('titulo-vista')?.focus();
  try {
    const link = await linkDaMudanca({ viagens, pessoas, ...preferencias, depois });
    await meta('mudouDeEndereco', new Date().toISOString());
    status.textContent = `Pronto. Abrindo o endereço novo com ${qtd}…`;
    corpo.append(botao('Abrir agora', () => location.replace(link), { classe: 'largo' }));
    setTimeout(() => location.replace(link), 1500);
  } catch (e) {
    status.className = 'erro';
    status.textContent = `Não deu para levar as viagens sozinho (${e.message}). Elas continuam guardadas aqui.`;
    corpo.append(
      el('p', {}, '1. Salve as viagens num arquivo. 2. Abra o endereço novo. 3. Lá, em Configurações e ajuda > Salvar, importar ou restaurar, escolha o arquivo.'),
      botao('1. Salvar minhas viagens num arquivo', () => baixarExportacao(viagens), { classe: 'largo' }),
      el('p', {}, el('a', { href: ENDERECO_NOVO, class: 'botao largo' }, '2. Abrir o endereço novo')));
  }
}

// No endereço novo: recebe o que veio do antigo. Devolve o link que a pessoa tinha aberto lá (viagem ou rota).
async function receberMudanca() {
  const limparLink = (resto) => history.replaceState(null, '', location.pathname + location.search + resto);
  try {
    const m = await lerMudanca(location.hash);
    const existentes = await listar('viagens');
    const novas = viagensParaGravar(m.viagens, existentes);
    if (existentes.length && novas.length) await copiaDeSeguranca('antes de trazer as viagens do endereço antigo');
    if (novas.length) await transacao(novas.map((valor) => ({ store: 'viagens', valor })));
    if (m.pessoas.length) await meta('pessoasSalvas', ordenar(juntarPessoas((await meta('pessoasSalvas')) || [], m.pessoas)));
    if (m.aceite && !(await meta('aceite'))) await meta('aceite', m.aceite);
    if (m.modo && !(await meta('modo'))) await meta('modo', m.modo);
    if (m.tema && !(await meta('tema'))) await meta('tema', m.tema);
    if (m.telaAnterior && (await meta('telaAnterior')) == null) await meta('telaAnterior', true);
    if (!(await meta('versaoVista'))) { await meta('versaoVista', VERSAO_APP); await meta('novidadesVistas', assinaturaNota(NOVIDADES[0])); }
    estado.mensagem = novas.length
      ? `✔ ${novas.length === 1 ? 'Sua viagem veio' : `Suas ${novas.length} viagens vieram`} do endereço antigo. Daqui em diante, use este: grupodk2.com.br/rotas/app/.`
      : '✔ Tudo certo: suas viagens já estão neste endereço novo, grupodk2.com.br/rotas/app/.';
    limparLink(m.depois);
    return m.depois;
  } catch (e) {
    limparLink('');
    estado.mensagem = `Não foi possível trazer as viagens do endereço antigo (${e.message}). Elas continuam guardadas lá: abra ${ENDERECO_ANTIGO_FICAR}, salve as viagens num arquivo e importe aqui em Configurações e ajuda > Salvar, importar ou restaurar.`;
    return '';
  }
}

async function iniciar() {
  prepararImpressao();
  // Abertura com a logo do Grupo DK²: some sozinha pelo CSS; tocar ou apertar uma tecla pula.
  const abertura = document.getElementById('abertura');
  const fecharAbertura = () => abertura?.classList.add('fechada');
  abertura?.addEventListener('click', fecharAbertura);
  addEventListener('keydown', fecharAbertura, { once: true });
  abertura?.addEventListener('animationend', fecharAbertura);
  setTimeout(fecharAbertura, 3500); // garantia: a página volta a rolar mesmo se a animação não avisar o fim (aba em segundo plano)
  indicadorConexao();
  registrarServiceWorker();
  addEventListener('hashchange', () => {
    if (location.hash.startsWith(PREFIXO_ROTA) || ehImportacaoDireta(location.hash)) location.reload();
  });
  if (deveMudar()) { await passarParaEnderecoNovo(fecharAbertura); return; }
  if (location.hash.startsWith(PREFIXO_ROTA)) {
    document.getElementById('menu-botao').hidden = true;
    fecharAbertura();
    principal().replaceChildren(vistaRotaCompartilhada());
    document.getElementById('titulo-vista')?.focus();
    return;
  }
  montarMenu();
  try {
    await abrir();
    await migrar();
  } catch (e) {
    principal().replaceChildren(el('p', { class: 'erro' }, `Este navegador não permite guardar dados (${e.message}). Em navegação anônima, os dados podem não ser salvos.`));
    return;
  }
  if (location.hash.startsWith(PREFIXO_MUDANCA) && (await receberMudanca()).startsWith(PREFIXO_ROTA)) { location.reload(); return; }
  if (!(await meta('primeiroUso'))) await meta('primeiroUso', new Date().toISOString());
  estado.pessoasSalvas = (await meta('pessoasSalvas')) || [];
  // A nova tela é a padrão; a anterior só aparece para quem a ligar. A chave antiga 'novaTela', do período de teste, não vale mais.
  estado.novaTela = (await meta('telaAnterior')) !== true;
  document.documentElement.toggleAttribute('data-nova', estado.novaTela);
  estado.modoAtual = await meta('modo');
  aplicarTema(await meta('tema'));
  await abrirBasesSalvas();
  const idAtual = await meta('viagemAtual');
  if (idAtual) estado.viagem = (await obter('viagens', idAtual)) || null;
  atualizarBasesEmSegundoPlano();
  buscarDadosDeTemposEmTempos();
  if (location.hash.startsWith(PREFIXO_VIAGEM)) {
    try { estado.viagemRecebida = await lerViagemCompartilhada(location.hash); }
    catch { estado.erroViagemRecebida = 'Não foi possível abrir o link. Se você recebeu um arquivo, escolha-o abaixo.'; }
  }
  // Depois de uma atualização, a primeira tela mostra as novidades (só para quem já usava o app).
  const aceite = await meta('aceite');
  const versaoVista = await meta('versaoVista');
  const pendentes = novidadesPendentes(versaoVista, await meta('novidadesVistas'), VERSAO_APP);
  if (!aceite) { await meta('versaoVista', VERSAO_APP); await meta('novidadesVistas', assinaturaNota(NOVIDADES[0])); } // primeiro uso: nada mudou para esta pessoa
  else if (pendentes.length) {
    estado.novidades = pendentes;
    estado.vista = 'novidades';
    render({ trocaDeTela: true });
    return;
  }
  await seguirAbertura();
}

// Escolhe a tela de abertura: termos, importação, modo, menu, rascunho ou "Minhas viagens".
async function seguirAbertura() {
  const aceite = await meta('aceite');
  if (!aceite || aceite.versao !== VERSAO_TERMOS) { estado.vista = 'termos'; estado.termosAtualizados = Boolean(aceite); }
  else if (ehImportacaoDireta(location.hash) && estado.viagemRecebida) { // link de viagem: entra sozinha
    try { await receberViagemAutomatica(estado.viagemRecebida); return; } catch { estado.vista = 'importacao-direta'; }
  } else if (ehImportacaoDireta(location.hash)) estado.vista = 'importacao-direta';
  else if (!(await meta('modo'))) estado.vista = 'modo';
  else if (estado.viagem && viagemConcluida(estado.viagem)) estado.vista = 'menu'; // viagem já terminou: abre no Menu
  else if (estado.viagem) { abrirAssistente(telaDeAbertura(estado.viagem)); return; } // rascunho: reabre na mesma tela
  else estado.vista = 'inicio';
  render({ trocaDeTela: true });
}

iniciar();
