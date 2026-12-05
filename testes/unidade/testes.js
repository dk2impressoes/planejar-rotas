// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// Testes de unidade do núcleo (Seção 15, "Cálculos"). Rodam no navegador: testes/unidade/index.html
import { derivados, simularTanque, validarVeiculo, compararFlex, estimativaSimplificada } from '../../site/js/dominio/combustivel.js';
import { diasDaViagem, localParaUTC, calcularItinerario, formatarDataHora, dataLocal } from '../../site/js/dominio/tempo.js';
import { verificarRodizio } from '../../site/js/dominio/rodizio.js';
import { identificarPedagios, avisosFreeFlow, aplicarSentidoProvavel } from '../../site/js/dominio/pedagios.js';
import { documentosDoViajante, idadeNaViagem, podeDirigirNaSaida, situacaoDocumentos } from '../../site/js/dominio/documentos.js';
import { regraVigente, SITUACAO, COBRANCA } from '../../site/js/dominio/situacao.js';
import { novaViagem, chaveRota, validarTela, novaParada, registrarAlteracao } from '../../site/js/dominio/viagem.js';
import { calcularViagem } from '../../site/js/dominio/calculo.js';
import { exportar, conferirImportacao } from '../../site/js/armazenamento/exportacao.js';
import { validar } from '../../site/js/servicos/esquema.js';
import { baixarTexto } from '../../site/js/servicos/bases.js';
import { mesmoCaminho, comCaminhoEmUso } from '../../site/js/dominio/geo.js';
import { linkDaMudanca, lerMudanca, viagensParaGravar, juntarPessoas, ENDERECO_NOVO, PREFIXO_MUDANCA } from '../../site/js/interface/mudanca.js';
import { calcularRota } from '../../site/js/servicos/roteador.js';
import { pedirArmazenamentoPermanente } from '../../site/js/armazenamento/db.js';
import { registrarResultado, disjuntorAberto, consultarJSON } from '../../site/js/servicos/http.js';
import { sugerirDescansos } from '../../site/js/dominio/descanso.js';
import { retencaoInfantil } from '../../site/js/dominio/documentos.js';
import { resumoAlternativas } from '../../site/js/dominio/calculo.js';
import { urlGoogleMaps, urlWaze, linkOficial } from '../../site/js/interface/revisao.js';
import { interpretarData, interpretarHora, mascararData, mascararHora } from '../../site/js/interface/datas.js';
import { campo, explicar, el, anexar, escrever, textoSeguro, lerDinheiro, formatarDinheiro, configurarCampoDinheiro, digitosParaDinheiro } from '../../site/js/interface/dom.js';
import { seletorLugar } from '../../site/js/interface/telas.js';
import { vistaComparacao } from '../../site/js/interface/comparacao.js';
import { congelarSeTerminou, basesDaViagem, congelamentoValido } from '../../site/js/dominio/congelamento.js';
import { textoDaRota, lerRotaCompartilhada, linkViagemCompleta, lerViagemCompartilhada } from '../../site/js/interface/compartilhar.js';
import { modeloListaIndividual, separadorDaLista, migrarViagem, TELA, viagemConcluida, MODO, ehSimples, telasDoModo, telaPermitida } from '../../site/js/dominio/viagem.js';
import { novidadesDesde, novidadesPendentes, assinaturaNota, compararVersoes, NOVIDADES } from '../../site/js/interface/novidades.js';
import { salvarPessoa, esquecerPessoa, viajanteDeSalva, salvasDisponiveis } from '../../site/js/dominio/pessoas.js';
import { resumoAlternativasTrechos } from '../../site/js/dominio/calculo.js';
import { calcularAluguel, contarDiarias, validarAluguel, CATEGORIAS_ALUGUEL } from '../../site/js/dominio/aluguel.js';
import { viagemParaCompartilhar, ITENS_COMPARTILHAR } from '../../site/js/interface/compartilhar.js';
import { VERSAO_APP } from '../../site/js/offline/preparacao.js';
import { SUGESTOES_COLETIVA, sugestoesIndividuais, TITULO_LISTA_COLETIVA, ITENS_POR_DIA } from '../../site/js/dominio/viagem.js';
import { totalOutrosGastos, numerosDoPainel } from '../../site/js/interface/painel.js';
import { juntarAjuda } from '../../site/js/interface/dom.js';
import { sugeridosDaLista, criarListasQueFaltam } from '../../site/js/interface/telas.js';
import { precoAutomatico, ondeFica } from '../../site/js/dominio/calculo.js';
import { dePhoton, ufPorNome, buscar, reverso } from '../../site/js/servicos/buscador.js';
import { custosDaViagem, gruposParaComparar, custosDoAno, anosComViagem, chaveDestino } from '../../site/js/dominio/comparacao.js';

export const testes = [];
const teste = (nome, fn) => testes.push({ nome, fn });
const igual = (a, b, msg = '') => { if (a !== b) throw new Error(`${msg} esperado ${JSON.stringify(b)}, obtido ${JSON.stringify(a)}`); };
const perto = (a, b, tol = 1e-9, msg = '') => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${msg} esperado ≈${b}, obtido ${a}`); };
const verdade = (x, msg = 'condição falsa') => { if (!x) throw new Error(msg); };

const veic = (o = {}) => ({ categoria: 'Automóvel', combustivel: 'Gasolina comum', flex: 'Não', consumo: 12, tanque: 50, saida: 100, reserva: 15, perda: 10, finalPlaca: '', ...o });

// ---------- Combustível ----------
teste('Consumo zero é recusado', () => verdade(validarVeiculo(veic({ consumo: 0 })).consumo));
teste('Exemplo da Seção 4.3 dá 459 km', () => {
  const d = derivados(veic());
  perto(d.ajustado, 10.8, 1e-12); perto(d.reservaL, 7.5); perto(d.autonomiaInicial, 459, 1e-9);
});
teste('Saída abaixo da reserva: autonomia 0 e alerta imediato', () => {
  const v = veic({ saida: 10 });
  igual(derivados(v).autonomiaInicial, 0);
  const s = simularTanque({ veiculo: v, trechos: [{ km: 1 }], custoInicial: { valor: 6, situacao: 'manual' } });
  igual(s.alertas[0].km, 0);
});
teste('50 L sem compra: desembolso 0, custo > 0, sobra correta', () => {
  const v = veic({ perda: 0 }); // 12 km/L
  const s = simularTanque({ veiculo: v, trechos: [{ km: 120 }, { km: 120 }], custoInicial: { valor: 6, situacao: 'manual' } });
  igual(s.desembolso, 0); perto(s.custoConsumido, 20 * 6); perto(s.sobraL, 30); perto(s.sobraValor, 180);
});
teste('Custo médio ponderado com duas compras (conferido à mão)', () => {
  const v = veic({ perda: 0, consumo: 10, tanque: 50, saida: 100, reserva: 0 });
  // Saldo 50 L a R$ 5. Trecho 1: 300 km = 30 L -> saldo 20. Compra completar 30 L a R$ 6:
  //   médio = (20*5 + 30*6)/50 = 5,6. Trecho 2: 200 km = 20 L -> saldo 30. Compra parcial 10 L a R$ 7:
  //   médio = (30*5,6 + 10*7)/40 = 5,95. Trecho 3: 100 km = 10 L -> saldo 30.
  const s = simularTanque({
    veiculo: v, trechos: [{ km: 300 }, { km: 200 }, { km: 100 }], custoInicial: { valor: 5, situacao: 'manual' },
    compras: { 0: { modo: 'completar', preco: 6, situacaoPreco: 'manual' }, 1: { modo: 'parcial', litros: 10, preco: 7, situacaoPreco: 'manual' } },
  });
  perto(s.custoConsumido, 30 * 5 + 20 * 5.6 + 10 * 5.95, 1e-9, 'custo consumido');
  perto(s.desembolso, 30 * 6 + 10 * 7, 1e-9, 'desembolso');
  perto(s.sobraL, 30); perto(s.sobraValor, 30 * 5.95, 1e-9);
});
teste('Reserva atingida e plano inviável', () => {
  const v = veic({ perda: 0, consumo: 10, tanque: 50, reserva: 20 }); // reserva 10 L
  const s = simularTanque({ veiculo: v, trechos: [{ km: 450 }, { km: 100 }], custoInicial: { valor: 5, situacao: 'manual' } });
  igual(s.alertas[0].tipo, 'reserva'); perto(s.alertas[0].km, 400);
  verdade(s.inviavel, 'deveria ser inviável'); perto(s.inviavel.km, 500); igual(s.custoConsumido, null);
});
teste('Compra acima do espaço livre é recusada', () => {
  const s = simularTanque({ veiculo: veic(), trechos: [{ km: 10 }, { km: 10 }], compras: { 0: { modo: 'parcial', litros: 40, preco: 6 } }, custoInicial: { valor: 6 } });
  verdade(s.erros.length === 1, 'erro esperado'); igual(s.desembolso, 0);
});
teste('Preço sem fonte deixa o desembolso indisponível, sem inventar', () => {
  const s = simularTanque({ veiculo: veic(), trechos: [{ km: 300 }, { km: 10 }], compras: { 0: { modo: 'completar', preco: null } }, custoInicial: { valor: 6 } });
  igual(s.desembolso, null); igual(s.custoConsumido, null);
});
teste('Flex: custo por km com dois consumos; 70% com um', () => {
  const a = compararFlex({ precoEtanol: 4, precoGasolina: 6, consumoEtanol: 7, consumoGasolina: 10 });
  igual(a.metodo, 'custo por km'); igual(a.vence, 'Etanol');
  const b = compararFlex({ precoEtanol: 4.5, precoGasolina: 6 });
  igual(b.metodo, 'referência de 70%'); igual(b.vence, 'Gasolina comum');
});
teste('Estimativa simplificada usa o preço da origem e fica "estimado"', () => {
  const e = estimativaSimplificada(108, veic(), 6);
  perto(e.litros, 10); perto(e.valor, 60); igual(e.situacao, SITUACAO.ESTIMADO);
});

// ---------- Tempo ----------
teste('Contagem inclusiva: 12/01 a 14/01 = 3 dias', () => {
  igual(diasDaViagem(localParaUTC('2027-01-12', '08:00', 'America/Sao_Paulo'), 'America/Sao_Paulo', localParaUTC('2027-01-14', '20:00', 'America/Sao_Paulo'), 'America/Sao_Paulo'), 3);
});
teste('Ida e volta no mesmo dia = 1 dia', () => {
  igual(diasDaViagem(localParaUTC('2027-01-12', '06:00', 'America/Sao_Paulo'), 'America/Sao_Paulo', localParaUTC('2027-01-12', '22:00', 'America/Sao_Paulo'), 'America/Sao_Paulo'), 1);
});
teste('Fuso: São Paulo → Cuiabá mostra cada horário no fuso local', () => {
  const partida = localParaUTC('2027-01-12', '08:00', 'America/Sao_Paulo');
  igual(partida, '2027-01-12T11:00:00.000Z');
  const it = calcularItinerario(partida, [{ duracao_s: 3600 * 20 }]);
  igual(it.chegadaFinal, '2027-01-13T07:00:00.000Z');
  verdade(formatarDataHora(it.chegadaFinal, 'America/Cuiaba').startsWith('13/01/2027 03:00'), formatarDataHora(it.chegadaFinal, 'America/Cuiaba'));
});
teste('Pernoite com saída agendada não soma o tempo de novo; virada de dia', () => {
  const p = localParaUTC('2027-01-12', '20:00', 'America/Sao_Paulo');
  const it = calcularItinerario(p, [{ duracao_s: 5 * 3600 }, { duracao_s: 3600 }], [{ saidaAgendadaUTC: localParaUTC('2027-01-13', '08:00', 'America/Sao_Paulo') }]);
  igual(it.erros.length, 0);
  igual(dataLocal(it.etapas[0].chegadaUTC, 'America/Sao_Paulo'), '2027-01-13');
  igual(it.chegadaFinal, localParaUTC('2027-01-13', '09:00', 'America/Sao_Paulo'));
});
teste('Saída agendada antes da chegada e duração negativa geram erro', () => {
  const p = localParaUTC('2027-01-12', '08:00', 'America/Sao_Paulo');
  igual(calcularItinerario(p, [{ duracao_s: 7200 }, { duracao_s: 60 }], [{ saidaAgendadaUTC: localParaUTC('2027-01-12', '09:00', 'America/Sao_Paulo') }]).erros.length, 1);
  igual(calcularItinerario(p, [{ duracao_s: 7200 }, { duracao_s: 60 }], [{ duracaoMin: -5 }]).erros.length, 1);
  igual(calcularItinerario(p, [{ duracao_s: 0 }, { duracao_s: 60 }], [{ duracaoMin: 0 }]).erros.length, 0);
});
teste('Tela 1: volta antes da ida é recusada', () => {
  const v = novaViagem();
  v.datas = { ida: { data: '2027-01-14', hora: '08:00' }, volta: { data: '2027-01-12', hora: '08:00' } };
  verdade(validarTela(v, 1)['volta.data'].includes('depois'));
  v.datas.volta = { data: '2027-01-14', hora: '18:00' };
  igual(Object.keys(validarTela(v, 1)).length, 0);
});

// ---------- Rodízio ----------
const quadrado = { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[-46.70, -23.60], [-46.60, -23.60], [-46.60, -23.50], [-46.70, -23.50], [-46.70, -23.60]]] } }] };
const regraRod = { fuso: 'America/Sao_Paulo', tabela: { 1: [1, 2], 2: [3, 4], 3: [5, 6], 4: [7, 8], 5: [9, 0] }, horarios: [{ inicio: '07:00', fim: '10:00' }, { inicio: '17:00', fim: '20:00' }], margem_min_padrao: 30, nivel_verificacao: 'primaria', vigente_de: '2026-01-01', revisar_ate: '2099-01-01' };
// Segunda-feira, 15/03/2027: atravessa o quadrado de oeste a leste em 20 min.
const travessia = (hora) => {
  const t0 = Date.parse(localParaUTC('2027-03-15', hora, 'America/Sao_Paulo'));
  return [{ c: [-46.75, -23.55], t: t0 }, { c: [-46.65, -23.55], t: t0 + 10 * 60000 }, { c: [-46.55, -23.55], t: t0 + 20 * 60000 }];
};
const rod = (o) => verificarRodizio({ amostras: travessia('08:00'), finalPlaca: 1, regra: regraRod, area: quadrado, nivelArea: 'primaria', feriados: new Set(), suspensoes: [], hojeISO: '2027-01-01T00:00:00Z', ...o });
teste('Rodízio: final 1 na segunda às 8h gera alerta', () => igual(rod().alertas[0].tipo, 'rodizio'));
teste('Rodízio: final 3 na segunda não gera alerta', () => igual(rod({ finalPlaca: 3 }).alertas.length, 0));
teste('Rodízio: 6h20 a 6h40 fica na margem (risco)', () => igual(rod({ amostras: travessia('06:20') }).alertas[0].tipo, 'risco'));
teste('Rodízio: margem 0 em 6h20 não gera alerta', () => igual(rod({ amostras: travessia('06:20'), margemMin: 0 }).alertas.length, 0));
// A borda oeste fica a 2,5 min do início da travessia.
teste('Rodízio: entrar na área às 9h57 é restrição; às 10h01, só risco', () => {
  igual(rod({ amostras: travessia('09:55') }).alertas[0].tipo, 'rodizio');
  igual(rod({ amostras: travessia('09:59') }).alertas[0].tipo, 'risco');
});
teste('Rodízio: feriado e suspensão não geram alerta', () => {
  igual(rod({ feriados: new Set(['2027-03-15']) }).alertas.length, 0);
  igual(rod({ suspensoes: [{ inicio: '2027-03-15', fim: '2027-03-15' }] }).alertas.length, 0);
});
teste('Rodízio: passagem fora da área não gera alerta', () => {
  const t0 = Date.parse(localParaUTC('2027-03-15', '08:00', 'America/Sao_Paulo'));
  igual(rod({ amostras: [{ c: [-46.80, -23.70], t: t0 }, { c: [-46.50, -23.70], t: t0 + 600000 }] }).alertas.length, 0);
});
teste('Rodízio: sem placa fica indisponível com pedido do dígito', () => {
  const r = rod({ finalPlaca: '' });
  igual(r.situacao, SITUACAO.INDISPONIVEL); verdade(r.mensagem.includes('final da placa'));
});
teste('Rodízio: rota manual e área não verificada dão "Possível restrição"', () => {
  igual(rod({ rotaManual: true }).alertas[0].tipo, 'possivel');
  igual(rod({ nivelArea: 'nao_verificado' }).alertas[0].tipo, 'possivel');
});
teste('Regra com revisar_ate vencido aparece como desatualizado', () => {
  igual(regraVigente({ ...regraRod, revisar_ate: '2026-01-01' }, '2027-03-15', '2027-01-01T00:00:00Z').situacao, SITUACAO.DESATUALIZADO);
});

// ---------- Pedágios ----------
const ponto = (o = {}) => ({ id: 'p1', tipo: 'praca', rodovia: 'SP-160', km: 30, coordenadas: { lat: -23.80, lon: -46.50 }, coordenadas_verificadas: true, sentido: 180, regras_acesso: [], vigencias: [{ inicio: '2026-01-01', fim: null, estado: 'confirmada', nivel_verificacao: 'primaria', categorias: { automovel: 10 } }], ...o });
const descendo = (lon = -46.50, t0 = Date.parse('2027-03-15T12:00:00Z'), via = 'SP-160; Rodovia dos Imigrantes') => [
  { c: [lon, -23.78], t: t0, via }, { c: [lon, -23.80], t: t0 + 60000, via }, { c: [lon, -23.82], t: t0 + 120000, via }];
const subindo = (t0) => descendo(-46.50, t0).reverse().map((a, i) => ({ ...a, t: t0 + i * 60000 }));
const ped = (amostras, pontos, veiculo = veic()) => identificarPedagios({ amostras, base: { pontos, cobertura_completa: true }, parametros: { distancia_m: 150, angulo_graus: 45 }, veiculo });
teste('Pedágio: sentido em texto (crescente, da ANTT) não some do cálculo', () => {
  const r = ped(descendo(), [ponto({ sentido: 'crescente', sentido_texto: 'crescente', coordenadas_verificadas: false })]);
  igual(r.possiveis.length + r.confirmadas.length, 1, 'praça encontrada');
});
teste('Pedágio: sentido em graus só conta no rumo certo', () => {
  igual(ped(subindo(Date.parse('2027-03-15T12:00:00Z')), [ponto()]).confirmadas.length, 0);
  igual(ped(descendo(), [ponto()]).confirmadas.length, 1);
});
teste('Pedágio: via e sentido conferidos = confirmada', () => {
  const r = ped(descendo(), [ponto()]);
  igual(r.confirmadas.length, 1); igual(r.totalConfirmado, 10); igual(r.rotulo, 'Total confirmado conhecido');
});
teste('Pedágio: coordenada não verificada = possível, fora do total', () => {
  const r = ped(descendo(), [ponto({ coordenadas_verificadas: false })]);
  igual(r.possiveis.length, 1); igual(r.totalConfirmado, 0); verdade(r.coberturaParcial);
  verdade(!r.textoVazio.toLowerCase().startsWith('sem pedágio'));
});
teste('Pedágio: sentido oposto não cobra', () => igual(ped(subindo(Date.parse('2027-03-15T12:00:00Z')), [ponto()]).cobrancas.length, 0));
teste('Pedágio: pista paralela a 500 m não cobra', () => igual(ped(descendo(-46.495), [ponto()]).cobrancas.length, 0));
teste('Pedágio: via diferente no ponto (marginal) fica possível', () => igual(ped(descendo(-46.50, undefined, 'Marginal'), [ponto()]).possiveis.length, 1));
teste('Pedágio: retorno ao mesmo ponto cobra de novo', () => {
  const t0 = Date.parse('2027-03-15T12:00:00Z');
  const ida = descendo(-46.50, t0);
  const longe = { c: [-46.50, -23.90], t: t0 + 600000, via: 'SP-160' };
  const outra = descendo(-46.50, t0 + 3600000).map((a) => ({ ...a }));
  const volta = [{ ...longe, c: [-46.50, -23.70], t: t0 + 3500000 }];
  igual(ped([...ida, longe, ...volta, ...outra], [ponto()]).confirmadas.length, 2);
});
teste('Pedágio: moto sem tarifa própria = metade do carro, estimado e fora do total confirmado', () => {
  const r = ped(descendo(), [ponto()], veic({ categoria: 'Motocicleta' }));
  igual(r.possiveis.length, 1); igual(r.confirmadas.length, 0); igual(r.totalConfirmado, 0);
  igual(r.possiveis[0].valor, 5); igual(r.possiveis[0].situacaoValor, SITUACAO.ESTIMADO);
});
teste('Pedágio: moto com tarifa própria usa o valor da base', () => {
  const p = ponto({ vigencias: [{ inicio: '2026-01-01', fim: null, estado: 'confirmada', nivel_verificacao: 'primaria', categorias: { automovel: 10, motocicleta: 0 } }] });
  const r = ped(descendo(), [p], veic({ categoria: 'Motocicleta' }));
  igual(r.confirmadas.length, 1); igual(r.totalConfirmado, 0);
});
teste('Pedágio: moto sem tarifa nenhuma na praça continua desconhecida', () => {
  const p = ponto({ vigencias: [{ inicio: '2026-01-01', fim: null, estado: 'confirmada', nivel_verificacao: 'primaria', categorias: {} }] });
  igual(ped(descendo(), [p], veic({ categoria: 'Motocicleta' })).desconhecidas.length, 1);
});
teste('Pedágio: utilitário com rodas simples paga como carro', () => {
  igual(ped(descendo(), [ponto()], veic({ categoria: 'Utilitário', rodagemDupla: 'Não' })).totalConfirmado, 10);
});
teste('Pedágio: utilitário com rodas duplas fica desconhecido (tarifa comercial)', () => {
  igual(ped(descendo(), [ponto()], veic({ categoria: 'Utilitário', rodagemDupla: 'Sim' })).desconhecidas.length, 1);
});
teste('Veículo: Utilitário é aceito e a rodagem precisa ser Sim ou Não', () => {
  verdade(!validarVeiculo(veic({ categoria: 'Utilitário', rodagemDupla: 'Sim' })).categoria);
  verdade(validarVeiculo(veic({ categoria: 'Utilitário', rodagemDupla: 'talvez' })).rodagemDupla);
});
teste('Pedágio: vigência prevista nunca entra como confirmada (Anchieta-Imigrantes)', () => {
  const ff = ponto({ id: 'ff', tipo: 'free_flow', sentido: 'ambos', vigencias: [{ inicio: '2026-12-01', estado: 'prevista', nivel_verificacao: 'secundaria', categorias: { automovel: 20.3 } }] });
  const r = ped(descendo(-46.50, Date.parse('2026-12-05T12:00:00Z')), [ff]);
  igual(r.possiveis.length, 1); igual(r.totalConfirmado, 0);
  igual(ped(descendo(-46.50, Date.parse('2026-11-25T12:00:00Z')), [ff]).desconhecidas.length, 1);
});
teste('Valor secundário aparece como estimado', () => igual(ped(descendo(), [ponto({ vigencias: [{ inicio: '2026-01-01', estado: 'confirmada', nivel_verificacao: 'secundaria', categorias: { automovel: 10 } }] })]).confirmadas[0].situacaoValor, SITUACAO.ESTIMADO));
teste('Free flow: regra de regras.json muda o aviso; vencida dá texto genérico', () => {
  const regras = { free_flow: { periodos: [{ vigente_de: '2026-01-01', nivel_verificacao: 'secundaria', revisar_ate: '2099-01-01', prazo_dias: 45, multa_reais: 100, pontos: 3, orgao: 'X', tipo_ato: 'Res', numero_ato: '1', consultado_em: 'hoje' }] } };
  verdade(avisosFreeFlow(regras, '2027-01-01', '2027-01-01').textos.some((t) => t.includes('45 dias')));
  regras.free_flow.periodos[0].revisar_ate = '2026-06-01';
  verdade(avisosFreeFlow(regras, '2027-01-01', '2027-01-01').textos[0].startsWith('Pagamento eletrônico'));
});

// ---------- Documentos ----------
teste('Condutor precisa ter 18 anos na data da ida', () => {
  const v = novaViagem();
  v.datas.ida.data = '2027-04-10';
  const p = { nome: 'Pessoa de teste', nascimento: '2009-04-11', condutor: true };
  v.viajantes = [p];
  igual(podeDirigirNaSaida(p, v.datas.ida.data), false);
  verdade(validarTela(v, TELA.PESSOAS).condutor);
  registrarAlteracao(v);
  igual(p.condutor, false);
  igual(podeDirigirNaSaida(p, '2027-04-11'), true);
  igual(podeDirigirNaSaida({ faixa: '15 anos' }, v.datas.ida.data), false);
  igual(podeDirigirNaSaida({ faixa: '16 ou 17 anos' }, v.datas.ida.data), false);
  igual(podeDirigirNaSaida({ faixa: '18 anos ou mais' }, v.datas.ida.data), true);
  igual(podeDirigirNaSaida({}, v.datas.ida.data), null);
});

teste('Faixa "15 anos" pede a data de nascimento', () => verdade(idadeNaViagem({ faixa: '15 anos' }, '2027-01-10', '2027-01-20').precisaNascimento));
teste('Faz 16 durante a viagem: autorização exigida na ida', () => {
  const r = documentosDoViajante({ nome: 'A', nascimento: '2011-01-15' }, '2027-01-10', '2027-01-20');
  verdade(r.itens.some((i) => i.id === 'autorizacao'));
});
teste('Condutor com 17 anos é recusado; lista geral só conclui com tudo confirmado', () => {
  igual(documentosDoViajante({ nome: 'B', nascimento: '2010-01-01', condutor: true }, '2027-02-01', '2027-02-02').erros.length, 1);
  const p = [{ id: 'x', nome: 'C', faixa: '18 anos ou mais', condutor: true }];
  igual(situacaoDocumentos(p, { x: { 'documento-foto': true, cnh: true } }, '2027-02-01', '2027-02-02').concluida, false);
  igual(situacaoDocumentos(p, { x: { 'documento-foto': true, cnh: true, crlv: true } }, '2027-02-01', '2027-02-02').concluida, true);
});

// ---------- Invalidação, rota manual e núcleo ----------
const lugar = (lat, lon, uf = 'SP') => ({ nome: 'L', uf, lat, lon, fuso: 'America/Sao_Paulo', rotulo: 'L' });
teste('Invalidação: placa não muda a chave da rota; parada muda', () => {
  const v = novaViagem(); v.origem = lugar(-23.5, -46.6); v.destino = lugar(-22.9, -47.0);
  const k = chaveRota(v, 'ida');
  v.veiculo.finalPlaca = '5'; igual(chaveRota(v, 'ida'), k);
  v.paradas.ida.push({ ...novaParada(), lugar: lugar(-23.2, -46.8) });
  verdade(chaveRota(v, 'ida') !== k);
});
teste('Alteração depois da preparação marca "desatualizada"', () => {
  const v = novaViagem(); v.preparacao = { estado: 'pronto', revisao: v.revisao };
  registrarAlteracao(v); igual(v.preparacao.desatualizada, true);
});
teste('Rota manual: sem pedágio nem rodízio confirmado; nenhuma distância inventada', () => {
  const v = novaViagem(); v.origem = lugar(-23.5, -46.6); v.destino = lugar(-22.9, -47.0);
  v.datas = { ida: { data: '2027-03-15', hora: '08:00' }, volta: { data: '2027-03-16', hora: '08:00' } };
  Object.assign(v.veiculo, { consumo: 10, tanque: 50, finalPlaca: '1' });
  let r = calcularViagem(v, null, '2027-01-01T00:00:00Z');
  igual(r.sentidos.ida.km, 0); igual(r.sentidos.ida.etapas.length, 0);
  v.manual = { ida: [{ km: 100, horas: 1.5 }], volta: [{ km: 100, horas: 1.5 }] };
  r = calcularViagem(v, null, '2027-01-01T00:00:00Z');
  igual(r.sentidos.ida.situacao, SITUACAO.MANUAL); igual(r.pedagios.situacao, SITUACAO.INDISPONIVEL);
  igual(r.rodizio.alertas[0].tipo, 'possivel'); igual(r.dias, 2);
});
teste('Volta antes da chegada da ida é acusada no núcleo', () => {
  const v = novaViagem(); v.origem = lugar(-23.5, -46.6); v.destino = lugar(-22.9, -47.0);
  v.datas = { ida: { data: '2027-03-15', hora: '08:00' }, volta: { data: '2027-03-15', hora: '09:00' } };
  v.manual = { ida: [{ km: 100, horas: 2 }], volta: [{ km: 100, horas: 2 }] };
  verdade(calcularViagem(v, null).voltaAntesDaChegada);
});

// ---------- Importação e segurança ----------
teste('Exportação válida é restaurada', async () => {
  const v = novaViagem(); v.nome = 'Teste';
  const r = await conferirImportacao(await exportar([v]));
  igual(r.viagens[0].nome, 'Teste');
});
teste('Arquivo alterado, malicioso ou grande é recusado', async () => {
  const v = novaViagem();
  const txt = await exportar([v]);
  const falha = async (t) => { try { await conferirImportacao(t); return false; } catch { return true; } };
  verdade(await falha(txt.replace('"revisao": 1', '"revisao": 2')), 'alterado');
  verdade(await falha(txt.replace('"nome": ""', '"nome": "", "__proto__": {"x": 1}')), 'prototype');
  verdade(await falha('x'.repeat(5 * 1024 * 1024 + 1)), 'grande');
  verdade(await falha('{"formato":"outro"}'), 'formato');
});
teste('Campos desconhecidos são descartados na importação', async () => {
  const v = { ...novaViagem(), campoEstranho: '<img src=x onerror=alert(1)>' };
  const r = await conferirImportacao(await exportar([v]));
  igual(r.viagens[0].campoEstranho, undefined);
});
teste('Base fora do esquema é recusada', () => verdade(validar({ versao: 1 }, { type: 'object', required: ['pontos'], properties: { versao: { type: 'string' } } }).length === 2));
// ---------- Trazido do v5 ----------
teste('Descanso: sugestão a cada 2 h ao volante; parada longa zera a contagem', () => {
  const t0 = '2027-03-15T11:00:00.000Z';
  const e = (dur, saidaParada) => ({ saidaUTC: t0, chegadaUTC: new Date(Date.parse(t0) + dur * 1000).toISOString(), duracao_s: dur, saidaParadaUTC: saidaParada, amostras: [{ c: [-46, -23], dt: 0 }, { c: [-47, -22], dt: dur }] });
  const s1 = sugerirDescansos([e(5 * 3600)]);
  igual(s1.length, 2); igual(s1[0].segundosNoTrecho, 7200); igual(s1[1].segundosNoTrecho, 14400);
  // 1h30 + parada de 30 min + 1h30: sem sugestão. Com parada de 5 min: sugestão no segundo trecho.
  const longa = e(5400, new Date(Date.parse(t0) + 5400000 + 30 * 60000).toISOString());
  igual(sugerirDescansos([longa, e(5400)]).length, 0);
  const curta = e(5400, new Date(Date.parse(t0) + 5400000 + 5 * 60000).toISOString());
  const s3 = sugerirDescansos([curta, e(5400)]);
  igual(s3.length, 1); igual(s3[0].trecho, 2); igual(s3[0].segundosNoTrecho, 1800);
});
teste('Descanso: trecho de exatamente 2 h não trava (bug do laço infinito)', () => {
  const t0 = '2027-03-15T11:00:00.000Z';
  const e = (dur) => ({ saidaUTC: t0, chegadaUTC: new Date(Date.parse(t0) + dur * 1000).toISOString(), duracao_s: dur, saidaParadaUTC: null, amostras: [] });
  const s = sugerirDescansos([e(7200), e(3600), e(3600), e(7200)]);
  // 2 h exatas: descanso no início do 2º trecho; depois 1 h + 1 h = 2 h: descanso no início do 4º.
  igual(s.map((x) => `${x.trecho}@${x.segundosNoTrecho}`).join(' '), '2@0 4@0');
  igual(sugerirDescansos([e(7200)], { intervaloH: 0 }).length, 0);
});
teste('Cadeirinha: faixa pela idade em meses no início da viagem; regra só vem da base', () => {
  const regra = { orgao: 'Contran', tipo_ato: 'Resolução', numero_ato: 'X', nivel_verificacao: 'secundaria', url_oficial: 'https://www.planalto.gov.br/', faixas: [{ ate_meses: 12, texto: 'Bebê-conforto.' }, { ate_meses: 48, texto: 'Cadeirinha.' }, { ate_meses: 90, texto: 'Assento de elevação.' }, { ate_meses: 120, texto: 'Cinto.' }] };
  verdade(retencaoInfantil({ nascimento: '2026-06-01' }, '2027-03-15', regra).item.texto.startsWith('Bebê-conforto'));
  verdade(retencaoInfantil({ nascimento: '2020-01-01' }, '2027-03-15', regra).item.texto.startsWith('Assento'));  // 7 anos e 2 meses
  igual(retencaoInfantil({ nascimento: '2010-01-01' }, '2027-03-15', regra), null);
  verdade(retencaoInfantil({ faixa: '0 a 14 anos' }, '2027-03-15', regra).pendencia);
  igual(retencaoInfantil({ nascimento: '2026-06-01' }, '2027-03-15', null), null);
});
teste('Pedágio: coordenada imprecisa amplia a busca, mas só gera "possível"', () => {
  const longe = ponto({ coordenadas: { lat: -23.80, lon: -46.509 }, coordenadas_verificadas: false, tolerancia_m: 1500 }); // ~900 m
  const r = ped(descendo(), [longe]);
  igual(r.possiveis.length, 1); igual(r.totalConfirmado, 0); perto(r.totalPossivel, 10);
  igual(ped(descendo(), [ponto({ coordenadas: { lat: -23.80, lon: -46.509 } })]).cobrancas.length, 0);
});
teste('Pedágio: praça só do sentido oposto (pela ordem dos km) sai dos possíveis', () => {
  const t0 = Date.parse('2027-03-15T12:00:00Z');
  const c = (km, sentido_texto, i) => ({ km, sentido_texto, rodovia: 'BR-116', sentidoViagem: 'ida', t: t0 + i * 60000, situacao: COBRANCA.POSSIVEL, motivo: '' });
  const lista = [c(204.8, 'decrescente', 0), c(182.4, 'decrescente', 1), c(180.7, 'crescente', 2), c(87, 'ambos', 3)];
  // a rota passa do km 204 ao km 87: sentido decrescente
  const r = lista.map((x) => ({ ...x }));
  aplicarSentidoProvavel(r);
  igual(r[2].situacao, COBRANCA.FORA_DO_SENTIDO);
  igual(r[1].situacao, COBRANCA.POSSIVEL); igual(r[3].situacao, COBRANCA.POSSIVEL);
  // poucos km de diferença: não dá para deduzir, nada muda
  const curto = [c(182.4, 'decrescente', 0), c(180.7, 'crescente', 1)];
  aplicarSentidoProvavel(curto);
  igual(curto[1].situacao, COBRANCA.POSSIVEL);
});
teste('Pedágio: praça "sul" não cobra de quem passa indo para o norte (Caieiras × Campo Limpo)', () => {
  const t0 = Date.parse('2027-03-15T12:00:00Z');
  const subindo = [{ c: [-46.50, -23.82], t: t0, via: 'SP-160' }, { c: [-46.50, -23.80], t: t0 + 60000, via: 'SP-160' }, { c: [-46.50, -23.78], t: t0 + 120000, via: 'SP-160' }];
  const sul = ponto({ id: 'sul', sentido: 'ambos', sentido_texto: 'sul', coordenadas_verificadas: false });
  const norte = ponto({ id: 'norte', sentido: 'ambos', sentido_texto: 'norte', coordenadas_verificadas: false });
  const r = ped(subindo, [sul, norte]);
  igual(r.possiveis.map((c) => c.id).join(), 'norte');
  igual(r.foraDoSentido.map((c) => c.id).join(), 'sul');
  perto(r.totalPossivel, 10);                                  // só a praça do sentido certo entra na soma
});
teste('Pedágio: a cobrança diz de qual fonte veio o valor e traz as alternativas', () => {
  const p = ponto({
    vigencias: [{ inicio: '2026-07-01', estado: 'confirmada', nivel_verificacao: 'secundaria', categorias: { automovel: 14.5 }, tipo_fonte: 'pesquisa' }],
    alternativas: [{ valor: 13.7, inicio: '2025-07-01', tipo_fonte: 'oficial', fonte: 'tabela oficial' }],
  });
  const c = ped(descendo(-46.50, Date.parse('2026-11-28T12:00:00Z')), [p]).cobrancas[0];
  igual(c.tipoFonte, 'pesquisa'); igual(c.valor, 14.5); igual(c.alternativas[0].valor, 13.7);
});
teste('Pedágio: tabela oficial antiga, depois do reajuste anual, aparece como "pode ter reajuste"', () => {
  const p = ponto({ vigencias: [{ inicio: '2025-07-01', estado: 'confirmada', nivel_verificacao: 'primaria', categorias: { automovel: 13.7 }, revisar_desde: '2026-07-01', tipo_fonte: 'oficial' }] });
  const antes = ped(descendo(-46.50, Date.parse('2026-03-10T12:00:00Z')), [p]).cobrancas[0];
  const depois = ped(descendo(-46.50, Date.parse('2026-11-28T12:00:00Z')), [p]).cobrancas[0];
  igual(antes.situacaoValor, SITUACAO.CONFIRMADO); igual(antes.valorAntigo, undefined);
  igual(depois.situacaoValor, SITUACAO.DESATUALIZADO); verdade(depois.valorAntigo.includes('2025'));
});
teste('Rotas alternativas: resumo com km, tempo e pedágios de cada opção', () => {
  const v = novaViagem(); v.origem = lugar(-23.78, -46.50); v.destino = lugar(-23.82, -46.50);
  v.datas = { ida: { data: '2027-03-15', hora: '08:00' }, volta: { data: '2027-03-16', hora: '08:00' } };
  const legA = { km: 5, duracao_s: 600, amostras: descendo().map((a, i) => ({ c: a.c, dt: i * 60, via: a.via })) };
  const legB = { km: 9, duracao_s: 900, amostras: descendo(-46.40).map((a, i) => ({ c: a.c, dt: i * 60, via: a.via })) };
  v.rotas.ida = { chave: chaveRota(v, 'ida'), legs: [legA], alternativas: [{ legs: [legA] }, { legs: [legB] }], escolhida: 0 };
  const alts = resumoAlternativas(v, { pedagios: { pontos: [ponto()] }, regras: { pedagios_identificacao: { distancia_m: 150, angulo_graus: 45 } } }, 'ida');
  igual(alts.length, 2); igual(alts[0].pedagios.confirmados, 10); igual(alts[1].pedagios.confirmados, 0); verdade(alts[0].escolhida);
  v.paradas.ida.push({ ...novaParada(), lugar: lugar(-23.8, -46.45) });
  igual(resumoAlternativas(v, null, 'ida').length, 0); // trajeto mudou: alternativas antigas não valem
});
teste('Google Maps e Waze: só coordenadas, sem nomes', () => {
  const u = urlGoogleMaps([{ lat: -23.5, lon: -46.6, nome: 'Casa da Ana' }, { lat: -23.2, lon: -46.8 }, { lat: -22.9, lon: -47.0 }]);
  verdade(u.startsWith('https://www.google.com/maps/dir/?api=1'));
  verdade(!u.includes('Ana') && u.includes('waypoints=-23.20000%2C-46.80000'));
  igual(urlWaze({ lat: -22.9, lon: -47 }), 'https://waze.com/ul?ll=-22.90000,-47.00000&navigate=yes');
});
teste('Link de tarifa: só https em gov.br', () => {
  verdade(linkOficial('https://www.gov.br/antt/x'));
  igual(linkOficial('http://www.gov.br/antt/x'), null);
  igual(linkOficial('https://gov.br.exemplo.com/x'), null);
  igual(linkOficial('javascript:alert(1)'), null);
});
teste('Exportação deixa de fora as rotas alternativas', async () => {
  const v = novaViagem();
  v.rotas.ida = { chave: 'k', legs: [], alternativas: [{ legs: [] }, { legs: [] }], escolhida: 1 };
  const r = await conferirImportacao(await exportar([v]));
  igual(r.viagens[0].rotas.ida.alternativas.length, 0);
  igual(v.rotas.ida.alternativas.length, 2); // o original não é alterado
});
teste('Base inicial de pedágios passa no esquema e tem tarifas', async () => {
  const [dados, esquema] = await Promise.all(['../../site/dados/pedagios.json', '../../site/esquemas/pedagios.schema.json'].map((u) => fetch(u).then((r) => r.json())));
  igual(validar(dados, esquema).length, 0);
  verdade(dados.pontos.length > 300);
  verdade(dados.pontos.filter((p) => p.vigencias.length).length > 200);
  verdade(dados.pontos.every((p) => p.coordenadas_verificadas === false), 'nenhum ponto pode ser confirmado sem conferência');
});

// ---------- Abastecimento recomendado e registrado ----------
const v10 = () => veic({ perda: 0, consumo: 10, tanque: 50, saida: 100, reserva: 20 }); // reserva 10 L; anda 400 km até a reserva
const auto = (o = {}) => ({ margemKm: 0, preco: () => ({ preco: 6, situacaoPreco: 'estimado' }), ...o });
teste('Recomendação: completa o tanque onde chegaria à reserva, quantas vezes precisar', () => {
  const s = simularTanque({ veiculo: v10(), trechos: [{ km: 1000 }], custoInicial: { valor: 6 }, automatico: auto() });
  igual(s.recomendados.map((x) => x.km).join(','), '400,800');
  perto(s.recomendados[0].litros, 40); igual(s.inviavel, null); igual(s.alertas.length, 0);
  perto(s.sobraL, 30);                                    // 50 L depois do km 800, gasta 20 L até o km 1000
  perto(s.desembolso, 80 * 6); perto(s.custoConsumido, 100 * 6);
});
teste('Recomendação: margem antecipa o ponto; distância máxima entre abastecimentos é respeitada', () => {
  igual(simularTanque({ veiculo: v10(), trechos: [{ km: 500 }], custoInicial: { valor: 6 }, automatico: auto({ margemKm: 50 }) }).recomendados[0].km, 350);
  igual(simularTanque({ veiculo: v10(), trechos: [{ km: 500 }], custoInicial: { valor: 6 }, automatico: auto({ distanciaMaxima: 150 }) }).recomendados.map((x) => x.km).join(','), '150,300,450');
});
teste('Recomendação: tanque pequeno demais para a margem não trava e avisa', () => {
  const s = simularTanque({ veiculo: v10(), trechos: [{ km: 510 }], custoInicial: { valor: 6 }, automatico: auto({ margemKm: 450 }) });
  igual(s.recomendados.length, 0); verdade(s.erros.length === 1); verdade(s.inviavel);
});
teste('Abasteci de verdade: o plano recomeça a partir dali', () => {
  // Abasteceu 20 L no km 300 (saldo 20 L → 40 L): a reserva agora chega no km 300 + 300 = 600.
  const s = simularTanque({
    veiculo: v10(), trechos: [{ km: 900 }], custoInicial: { valor: 6 }, automatico: auto(),
    abastecidos: [{ id: 'a1', trecho: 0, kmNoTrecho: 300, modo: 'parcial', litros: 20, preco: 7, situacaoPreco: 'manual' }],
  });
  igual(s.reais.length, 1); igual(s.reais[0].km, 300);
  igual(s.recomendados.map((x) => x.km).join(','), '600');
  perto(s.desembolso, 20 * 7 + 40 * 6);
});
teste('Parada marcada "vou abastecer aqui" é contada mesmo quando a reserva viria antes', () => {
  // Antes: o combustível "acabava" no caminho e a parada nunca era alcançada. Agora o app recomenda antes e a parada conta.
  const s = simularTanque({
    veiculo: v10(), trechos: [{ km: 450 }, { km: 100 }], custoInicial: { valor: 6 }, automatico: auto(),
    compras: { 0: { modo: 'completar', preco: 5, situacaoPreco: 'manual' } },
  });
  igual(s.compras.length, 1); verdade(s.compras[0].litros > 0); igual(s.inviavel, null);
});

// ---------- Lista individual e explicações ----------
teste('Lista individual já vem com o básico; criança ganha itens a mais', () => {
  const adulto = modeloListaIndividual({ id: 'a', nome: 'Ana' }, 35);
  verdade(adulto.itens.length >= 10); igual(adulto.viajanteId, 'a'); igual(adulto.titulo, 'Lista de Ana');
  verdade(!adulto.itens.some((i) => i.texto.includes('Fraldas')));
  const bebe = modeloListaIndividual({ id: 'b', nome: 'Bia' }, 1);
  verdade(bebe.itens.some((i) => i.texto.includes('Fraldas')) && bebe.itens.length > adulto.itens.length);
});
teste('Migração das listas remove duplicatas sem perder marcações e quantidades', () => {
  const v = novaViagem();
  v.versao_esquema = 2;
  // Viagem antiga: a lista de todos ainda tinha "Água e lanches" junto (as sugestões de hoje são outras).
  v.listas[0].itens.push({ texto: 'Água e lanches', feito: false }, { texto: 'Carregador de celular', feito: false });
  const l = modeloListaIndividual({ id: 'a', nome: 'Ana' }, 1);
  l.itens.push({ texto: 'Lanche e água à mão no carro', feito: false }, { texto: '  escova e pasta de dente ', feito: true, quantidade: '2' });
  v.listas.push(l);
  const revisada = migrarViagem(v);
  verdade(!revisada.listas[0].itens.some((i) => i.texto === 'Carregador de celular'));
  verdade(!revisada.listas[1].itens.some((i) => i.texto === 'Lanche e água à mão no carro'));
  const escova = revisada.listas[1].itens.find((i) => i.texto === 'Escova e pasta de dente');
  igual(escova.feito, true);
  igual(escova.quantidade, '2');
  igual(revisada.listas[1].itens.length, l.itens.length - 2);
  igual(l.itens.find((i) => i.texto === 'Escova e pasta de dente').feito, false);
});

teste('Entrada de dinheiro: sempre com ,00 e os centavos se completam ao digitar', () => {
  igual(lerDinheiro('1450'), 14.5);
  igual(lerDinheiro('14,50'), 14.5);
  igual(lerDinheiro('1.234,56'), 1234.56);
  igual(lerDinheiro(''), null);
  igual(formatarDinheiro(6), '6,00');
  igual(formatarDinheiro(1234.5), '1.234,50');
  igual(digitosParaDinheiro('6'), 0.06); igual(digitosParaDinheiro('62'), 0.62); igual(digitosParaDinheiro('629'), 6.29);
  igual(digitosParaDinheiro('6,29'), 6.29); igual(digitosParaDinheiro(''), null); igual(digitosParaDinheiro('000'), null);
  const entrada = new EventTarget();
  let salvo;
  configurarCampoDinheiro(entrada, 2, (v) => { salvo = v; });
  for (const parcial of ['1', '14', '145', '1450']) { entrada.value = parcial; entrada.dispatchEvent(new Event('input')); }
  igual(salvo, 14.5);
  igual(entrada.value, '14,50');
  entrada.value = '14,5'; entrada.dispatchEvent(new Event('input')); // apagou um dígito
  igual(entrada.value, '1,45'); igual(salvo, 1.45);
});

teste('Lista individual: roupas vêm com a quantidade de dias', () => {
  const l = modeloListaIndividual({ id: 'a', nome: 'Ana' }, 35, 4);
  igual(l.itens.find((i) => i.texto.startsWith('Roupas para')).quantidade, '4');
  igual(l.itens.find((i) => i.texto.startsWith('Escova')).quantidade, '');
});
teste('Preço da ANP: usa a média da cidade quando existe, senão a do estado', () => {
  const v = novaViagem(); v.origem = { ...lugar(-20.8, -49.4), cidade: 'São José do Rio Preto' }; v.destino = lugar(-23.5, -46.6);
  v.datas = { ida: { data: '2027-03-15', hora: '08:00' }, volta: { data: '2027-03-16', hora: '08:00' } };
  Object.assign(v.veiculo, { combustivel: 'Etanol', consumo: 10, tanque: 50 });
  v.manual = { ida: [{ km: 100, horas: 1 }], volta: [{ km: 100, horas: 1 }] };
  const bases = { anp: {
    precos: [{ uf: 'SP', combustivel: 'Etanol', preco: 4.05, periodo_inicio: '2026-11-08', periodo_fim: '2026-11-14' }],
    precos_municipios: [{ uf: 'SP', municipio: 'Sao Jose Do Rio Preto', chave: 'SAO JOSE DO RIO PRETO', combustivel: 'Etanol', preco: 3.641, postos: 19 }],
  } };
  const r = calcularViagem(v, bases);
  perto(r.combustivel.precoOrigem.valor, 3.641); igual(r.combustivel.precoOrigem.ambito, 'cidade');
  v.origem.cidade = 'Bálsamo';                              // cidade sem pesquisa da ANP: média do estado
  perto(calcularViagem(v, bases).combustivel.precoOrigem.valor, 4.05);
});
teste('Botão "?" abre e fecha a explicação e tem nome acessível', () => {
  const [b, painel] = explicar('t-x', 'Consumo', 'Texto simples');
  verdade(painel.hidden); igual(b.getAttribute('aria-label'), 'O que é: Consumo');
  b.click(); igual(painel.hidden, false); igual(b.getAttribute('aria-expanded'), 'true');
  b.click(); igual(painel.hidden, true);
  igual(explicar('t-y', 'Sem', null)[0], null);
});

// ---------- Datas e horas digitadas ----------
teste('Data digitada: formatos aceitos e erros claros', () => {
  const hoje = new Date(2026, 10, 23);
  igual(interpretarData('15/03/2027', { hoje }).iso, '2027-03-15');
  igual(interpretarData('15032027', { hoje }).iso, '2027-03-15');
  igual(interpretarData('15-3-27', { hoje }).iso, '2027-03-15');
  igual(interpretarData('25/12', { hoje }).iso, '2026-12-25');      // sem ano: próxima ocorrência
  igual(interpretarData('10/01', { hoje }).iso, '2027-01-10');
  igual(interpretarData('amanhã', { hoje }).iso, '2026-11-24');
  verdade(interpretarData('31/02/2027', { hoje }).erro.includes('não existe'));
  verdade(interpretarData('15/13/2027', { hoje }).erro);
});
teste('Nascimento: ano com 2 dígitos vai para o passado; sem ano e futuro são recusados', () => {
  const hoje = new Date(2026, 10, 23);
  igual(interpretarData('16/05/84', { hoje, passado: true }).iso, '1984-05-16');
  igual(interpretarData('16/05/19', { hoje, passado: true }).iso, '2019-05-16');
  verdade(interpretarData('16/05', { hoje, passado: true }).erro);
  verdade(interpretarData('16/05/2030', { hoje, passado: true }).erro);
});
teste('Hora digitada: 8, 830, 8h30, 0830, meio-dia', () => {
  igual(interpretarHora('8').hhmm, '08:00');
  igual(interpretarHora('830').hhmm, '08:30');
  igual(interpretarHora('8h30').hhmm, '08:30');
  igual(interpretarHora('0830').hhmm, '08:30');
  igual(interpretarHora('meio-dia').hhmm, '12:00');
  verdade(interpretarHora('25:00').erro);
  verdade(interpretarHora('8:75').erro);
});
teste('Máscara: barra e dois-pontos automáticos só ao inserir', () => {
  igual(mascararData('15', true), '15/');
  igual(mascararData('15/03', true), '15/03/');
  igual(mascararData('15/0', false), '15/0');   // apagando: não mexe
  igual(mascararData('1/5', true), '1/5');      // quem digita a barra não é atrapalhado
  igual(mascararHora('08', true), '08:');
  igual(mascararHora('083', true), '08:3');
});
teste('Campo de data: ano de 2 dígitos não completa enquanto a pessoa digita (bug "15/03/19" → 2019)', async () => {
  const mudancas = [];
  const raiz = campo({ id: 'teste-nasc', rotulo: 'Nascimento', tipo: 'data', passado: true, valor: '', aoMudar: (x) => mudancas.push(x) });
  document.body.append(raiz);
  const i = raiz.querySelector('input[type="text"]');
  for (const ch of '15031990') {
    i.value += ch;
    i.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: ch }));
  }
  igual(i.value, '15/03/1990');
  igual(mudancas.join(','), '1990-03-15'); // nada de 2019 no meio do caminho
  // Atalho de 2 dígitos continua valendo ao sair do campo.
  i.value = '16/05/84';
  i.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: '4' }));
  igual(mudancas.length, 1);
  i.dispatchEvent(new Event('blur'));
  igual(mudancas[mudancas.length - 1], '1984-05-16');
  igual(i.value, '16/05/1984');
  raiz.remove();
});

teste('Disjuntor: 3 falhas seguidas pausam o serviço', () => {
  const s = 'teste-disjuntor';
  registrarResultado(s, false); registrarResultado(s, false); igual(disjuntorAberto(s), false);
  registrarResultado(s, false); igual(disjuntorAberto(s), true);
});
teste('Quem separa: cada um, uma pessoa, sem resposta e responsável removido', () => {
  const v = novaViagem();
  v.viajantes = [{ id: 'a', nome: 'Ana' }, { id: 'b', nome: 'Beto' }];
  const la = modeloListaIndividual(v.viajantes[0]), coletiva = v.listas[0];
  igual(separadorDaLista(v, la), null, 'sem resposta');
  v.separacao = { modo: 'cada_um', responsavelId: null };
  igual(separadorDaLista(v, la), 'Ana'); igual(separadorDaLista(v, coletiva), null);
  v.separacao = { modo: 'uma_pessoa', responsavelId: 'b' };
  igual(separadorDaLista(v, la), 'Beto'); igual(separadorDaLista(v, coletiva), 'Beto');
  v.separacao.responsavelId = 'x';
  igual(separadorDaLista(v, la), null, 'responsável que não está na viagem');
});
// ---------- Nunca mostrar null / undefined / NaN (bug da tela 2, 24/11/2026) ----------
teste('Texto seguro: null, undefined e NaN viram vazio', () => {
  igual(textoSeguro(null), ''); igual(textoSeguro(undefined), ''); igual(textoSeguro(NaN), ''); igual(textoSeguro(false), '');
  igual(textoSeguro(0), '0'); igual(textoSeguro('ok'), 'ok');
  const p = anexar(document.createElement('p'), 'a', null, undefined, NaN, el('b', {}, 'b'));
  igual(p.textContent, 'ab');
  igual(escrever(document.createElement('p'), null).textContent, '');
});
teste('GPS preserva rua, número, bairro e CEP e mantém as coordenadas capturadas', async () => {
  const photon = { geometry: { coordinates: [-47.06, -22.9] }, properties: {
    street: 'Rua das Flores', housenumber: '52', district: 'Centro', city: 'Campinas', state: 'São Paulo', postcode: '13010100',
  } };
  const esperado = 'Rua das Flores, 52, Centro, Campinas — SP · CEP 13010-100';
  igual(dePhoton(photon).rotulo, esperado);
  const fetchOriginal = globalThis.fetch;
  delete photon.properties.housenumber;
  globalThis.fetch = async (endereco) => {
    const url = new URL(endereco);
    if (url.hostname === 'photon.komoot.io') return new Response(JSON.stringify({ features: [photon] }));
    igual(url.searchParams.get('zoom'), '18');
    return new Response(JSON.stringify({ lat: '-22.901', lon: '-47.061', address: {
      road: 'Rua das Flores', house_number: '52', suburb: 'Centro', city: 'Campinas',
      'ISO3166-2-lvl4': 'BR-SP', postcode: '13010-100',
    } }));
  };
  try {
    const gps = await reverso(-22.9, -47.06, { enderecoCompleto: true });
    igual(gps.rotulo, esperado);
    igual(gps.numero, '52');
    igual(gps.lat, -22.9);
    igual(gps.lon, -47.06);
  } finally { globalThis.fetch = fetchOriginal; }
});
teste('Busca de endereço: Nominatim fora do ar → usa o Photon', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('nominatim')) return new Response('erro', { status: 503 });
    return new Response(JSON.stringify({ features: [{ geometry: { coordinates: [-47.06, -22.9] }, properties: { name: 'Campinas', osm_value: 'city', state: 'São Paulo', countrycode: 'BR' } }] }), { status: 200 });
  };
  try {
    const r = await buscar('Campinas');
    igual(r.length, 1); igual(r[0].uf, 'SP'); igual(r[0].servico, 'Photon');
  } finally { globalThis.fetch = original; }
});
// ---------- Congelamento: viagem terminada guarda os valores da época ----------
function viagemTerminada() {
  const v = novaViagem();
  v.datas.ida.data = '2026-03-10'; v.datas.volta.data = '2026-03-12';
  v.origem = { cidade: 'Campinas', uf: 'SP', lat: -22.9, lon: -47.06 };
  v.destino = { cidade: 'Santos', uf: 'SP', lat: -23.96, lon: -46.33 };
  for (const s of ['ida', 'volta']) {
    v.rotas[s] = { chave: chaveRota(v, s), legs: [{ km: 160, duracao_s: 7200, amostras: [{ c: [-47.06, -22.9], dt: 0 }, { c: [-46.33, -23.96], dt: 7200 }] }] };
  }
  return v;
}
const basesTeste = () => ({
  versao: 'antiga',
  anp: { precos: [{ uf: 'SP', combustivel: 'gasolina', preco: 6 }], precos_municipios: [{ uf: 'SP', chave: 'CAMPINAS', preco: 6.1 }, { uf: 'BA', chave: 'SALVADOR', preco: 6.5 }] },
  pedagios: { pontos: [{ id: 'perto', coordenadas: { lat: -23.4, lon: -46.7 } }, { id: 'longe', coordenadas: { lat: -12.9, lon: -38.5 } }] },
});
teste('Congelamento: viagem terminada guarda o recorte e os totais da época', () => {
  const v = viagemTerminada();
  const custos = (_v, b) => ({ km: 320, horas: 4, combustivel: b.anp.precos[0].preco * 10, pedagioConfirmado: 20, pedagioAConfirmar: 0, pracasSemValor: 0, total: b.anp.precos[0].preco * 10 + 20 });
  verdade(congelarSeTerminou(v, basesTeste(), custos, new Date('2026-11-24T12:00:00Z')), 'congelou');
  igual(v.congelado.custos.total, 80);
  igual(v.basesCongeladas.pedagios.pontos.map((p) => p.id).join(), 'perto', 'só praças perto do caminho');
  igual(v.basesCongeladas.anp.precos_municipios.length, 1, 'só cidades dos estados da viagem');
  // Dados novos (preço sobe): a viagem terminada continua com o valor antigo.
  const novas = basesTeste(); novas.anp.precos[0].preco = 9;
  igual(congelarSeTerminou(v, novas, custos, new Date('2026-12-01T12:00:00Z')), false, 'não recongela');
  igual(basesDaViagem(v, novas).anp.precos[0].preco, 6);
  // Mudou o destino depois: o congelamento antigo deixa de valer.
  v.destino = { cidade: 'Guarujá', uf: 'SP', lat: -23.99, lon: -46.25 };
  igual(congelamentoValido(v), false);
  igual(basesDaViagem(v, novas).anp.precos[0].preco, 9);
});
teste('Congelamento: viagem futura ou sem caminho não congela', () => {
  const v = viagemTerminada();
  v.datas.volta.data = '2027-01-10';
  igual(congelarSeTerminou(v, basesTeste(), () => ({}), new Date('2026-11-24T12:00:00Z')), false, 'futura');
  const w = viagemTerminada(); w.rotas.ida = null;
  igual(congelarSeTerminou(w, basesTeste(), () => ({}), new Date('2026-11-24T12:00:00Z')), false, 'sem caminho');
});
teste('Congelamento: viagem importada (sem o recorte) usa os totais guardados no histórico', async () => {
  const v = viagemTerminada();
  congelarSeTerminou(v, basesTeste(), () => ({ km: 320, horas: 4, combustivel: 60, pedagioConfirmado: 20, pedagioAConfirmar: 0, pracasSemValor: 0, total: 80 }), new Date('2026-11-24T12:00:00Z'));
  const texto = await exportar([v]);
  verdade(!texto.includes('basesCongeladas'), 'recorte fora do arquivo');
  const imp = await conferirImportacao(texto);
  const w = imp.viagens[0];
  igual(w.congelado.custos.total, 80, 'totais vieram no arquivo');
  igual(custosDaViagem(w, null).total, 80, 'histórico usa os totais guardados');
});
teste('Compartilhar rota: só lugares, datas e link; nunca nomes nem placa', () => {
  const v = viagemTerminada();
  v.nome = 'Praia';
  v.viajantes = [{ id: 'a', nome: 'Maria Teste', nascimento: '1990-01-01' }];
  v.veiculo.finalPlaca = '7';
  const { titulo, texto, url } = textoDaRota(v);
  igual(titulo, 'Praia');
  verdade(texto.includes('Campinas/SP → Santos/SP'), 'ida com os lugares');
  verdade(texto.includes('10/03/2026'), 'data da ida');
  verdade(texto.includes(url), 'link direto do roteiro');
  const roteiro = lerRotaCompartilhada(new URL(url).hash);
  igual(roteiro.titulo, 'Praia');
  igual(roteiro.rotas[0].lugares.map((l) => l.nome).join(' → '), 'Campinas/SP → Santos/SP');
  verdade(roteiro.rotas[0].mapa.startsWith('https://www.google.com/maps/dir/'));
  igual(lerRotaCompartilhada('#rota=invalido'), null);
  verdade(!texto.includes('Maria') && !texto.includes('1990'), 'sem nomes nem nascimento');
});
teste('Link mantém endereço, ordem das paradas e pernoite nos dois sentidos', () => {
  const v = viagemTerminada();
  v.paradas.ida = [{ tipo: 'Pernoite', lugar: { ...v.origem, rotulo: 'Hotel na Rua A' },
    saidaAgendada: { data: '2026-03-11', hora: '07:00' }, duracaoMin: 15 }];
  v.paradas.volta = [{ tipo: 'Parada rápida', lugar: { ...v.destino, rotulo: 'Posto na Rodovia B' }, duracaoMin: 25 }];
  const { url } = textoDaRota(v);
  const roteiro = lerRotaCompartilhada(new URL(url).hash);
  igual(roteiro.rotas[0].lugares.map(p => p.nome).join(' | '), 'Campinas/SP | Hotel na Rua A | Santos/SP');
  igual(roteiro.rotas[0].lugares[1].parada.tipo, 'Pernoite');
  igual(roteiro.rotas[0].lugares[1].parada.hora, '07:00');
  igual(roteiro.rotas[1].lugares.map(p => p.nome).join(' | '), 'Santos/SP | Posto na Rodovia B | Campinas/SP');
  igual(roteiro.rotas[1].lugares[1].parada.duracao, 25);
  v.paradas.volta[0].lugar = null;
  igual(textoDaRota(v).texto, '', 'evita compartilhar uma volta incompleta');
});
teste('Viagem completa abre por link e preserva o checklist e as paradas', async () => {
  const v = viagemTerminada();
  v.paradas.ida.push({ ...novaParada(), lugar: { ...v.origem, rotulo: 'Parada no Centro' } });
  v.listas[0].itens[0].feito = true;
  const arquivo = new Blob([await exportar([v])], { type: 'application/json' });
  const link = await linkViagemCompleta(arquivo);
  verdade(link.includes('#viagem='));
  const recebida = await lerViagemCompartilhada(new URL(link).hash);
  igual(recebida.paradas.ida[0].lugar.rotulo, 'Parada no Centro');
  igual(recebida.listas[0].itens[0].feito, true);
  let rejeitou = false;
  try { await lerViagemCompartilhada('#viagem=incompleto'); } catch { rejeitou = true; }
  verdade(rejeitou);
});
teste('Histórico de gastos: só aparecem os meses com viagem', () => {
  const v1 = novaViagem(); v1.datas.ida.data = '2026-03-10'; v1.datas.volta.data = '2026-03-12';
  const v2 = novaViagem(); v2.datas.ida.data = '2026-07-05'; v2.datas.volta.data = '2026-07-08';
  const tela = vistaComparacao({ viagens: [v1, v2], bases: null, abrirViagem: () => {}, render: () => {} });
  const meses = [...tela.querySelectorAll('.barras-mes .mes')].map((e) => e.textContent);
  igual(meses.length, 2, 'dois meses');
  verdade(/mar/i.test(meses[0]) && /jul/i.test(meses[1]), `meses: ${meses.join(', ')}`);
});
teste('Viagem concluída: só depois que o dia da volta passa', () => {
  const v = novaViagem();
  igual(viagemConcluida(v), false, 'sem data');
  v.datas.volta.data = '2026-11-20';
  v.origem = { uf: 'SP' };
  igual(viagemConcluida(v, new Date('2026-11-20T23:00:00-03:00')), false, 'no dia da volta');
  igual(viagemConcluida(v, new Date('2026-11-21T00:30:00-03:00')), true, 'dia seguinte');
});
teste('Tela de lugares vazia (origem e destino) não escreve "null"', () => {
  const ctx = { lugaresUsados: () => [] };
  for (const geo of [true, false]) {
    const n = seletorLugar({ id: `t-${geo}`, rotulo: 'X', valor: null, erro: null, ctx, comGeolocalizacao: geo, aoEscolher: () => {} });
    verdade(!/\b(null|undefined|NaN)\b/.test(n.textContent), n.textContent);
  }
});

// ---------- Preço automático: lugar sem UF ou sem cidade ----------
const basesPreco = {
  anp: {
    precos: [{ uf: 'SP', combustivel: 'Etanol', preco: 4.05, periodo_inicio: '2026-11-08', periodo_fim: '2026-11-14' }],
    precos_municipios: [
      { uf: 'SP', chave: 'SAO PAULO', combustivel: 'Etanol', preco: 4.09, postos: 210 },
      { uf: 'SP', chave: 'SAO JOSE DO RIO PRETO', combustivel: 'Etanol', preco: 3.64, postos: 19 },
      { uf: 'SP', chave: 'BOM JESUS', combustivel: 'Etanol', preco: 4.5, postos: 2 },
      { uf: 'PI', chave: 'BOM JESUS', combustivel: 'Etanol', preco: 5.1, postos: 3 },
    ],
  },
};
teste('Preço: estado "São Paulo" escolhido sem sigla ainda acha o preço (bug relatado)', () => {
  // Como a busca devolvia o estado: nome "São Paulo", sem cidade e sem UF.
  igual(precoAutomatico(basesPreco, 'Etanol', { nome: 'São Paulo', cidade: '', uf: '', rotulo: 'São Paulo' })?.valor, 4.09);
  // Cidade só no rótulo (ex.: "São José do Rio Preto — SP" sem o campo cidade).
  igual(precoAutomatico(basesPreco, 'Etanol', { nome: 'São José do Rio Preto', cidade: '', uf: 'SP', rotulo: 'São José do Rio Preto — SP' })?.valor, 3.64);
  // Rua: cidade nas partes do rótulo.
  igual(precoAutomatico(basesPreco, 'Etanol', { nome: 'Avenida Paulista', cidade: '', uf: 'SP', rotulo: 'Avenida Paulista, São Paulo — SP' })?.valor, 4.09);
  // Sigla só no rótulo.
  igual(precoAutomatico(basesPreco, 'Etanol', { nome: 'Rua X', cidade: '', uf: '', rotulo: 'Rua X — SP' })?.ambito, 'estado');
  // Nome que existe em dois estados, sem UF: não chuta.
  igual(precoAutomatico(basesPreco, 'Etanol', { nome: 'Bom Jesus', cidade: 'Bom Jesus', uf: '' }), null);
  igual(ondeFica(basesPreco, { cidade: 'Bom Jesus', uf: 'PI' }).uf, 'PI');
});
teste('Busca: o estado vem com a sigla e rótulo claro; cidade sem "city" vira a cidade', () => {
  igual(ufPorNome('Sao Paulo'), 'SP'); igual(ufPorNome('Estado de São Paulo'), 'SP'); igual(ufPorNome('xyz'), null);
  const estado = dePhoton({ geometry: { coordinates: [-48, -22] }, properties: { name: 'São Paulo', type: 'state', osm_value: 'state', countrycode: 'BR' } });
  igual(estado.uf, 'SP'); verdade(estado.estado); verdade(estado.rotulo.includes('o estado inteiro'));
  const cidade = dePhoton({ geometry: { coordinates: [-46.6, -23.5] }, properties: { name: 'São Paulo', type: 'city', osm_value: 'municipality', state: 'São Paulo', countrycode: 'BR' } });
  igual(cidade.cidade, 'São Paulo'); igual(cidade.uf, 'SP');
});

// ---------- Ordem das telas: carro antes das paradas ----------
teste('Ordem das telas: carro é a 3, paradas a 4, e cada uma valida o seu', () => {
  igual(TELA.CARRO, 3); igual(TELA.PARADAS, 4);
  const v = novaViagem();
  v.veiculo.consumo = 0;
  v.paradas.ida.push(novaParada()); // parada sem lugar
  verdade(validarTela(v, TELA.CARRO).consumo, 'carro valida o consumo');
  verdade(!validarTela(v, TELA.CARRO)['ida.0.lugar'], 'carro não valida paradas');
  verdade(validarTela(v, TELA.PARADAS)['ida.0.lugar'], 'paradas valida o lugar');
});
teste('Migração v1 → v2: quem parou nas paradas (3) vai para a 4 e no carro (4) para a 3', async () => {
  const antiga = (tela) => ({ ...novaViagem(), versao_esquema: 1, tela });
  igual(migrarViagem(antiga(3)).tela, 4); igual(migrarViagem(antiga(4)).tela, 3);
  igual(migrarViagem(antiga(5)).tela, 5); igual(migrarViagem(antiga(3)).versao_esquema, 3);
  igual(migrarViagem({ ...novaViagem(), tela: 3 }).tela, 3, 'viagem nova não muda');
  // Cópia exportada pela versão antiga também chega migrada.
  const txt = await exportar([antiga(3)]);
  igual((await conferirImportacao(txt)).viagens[0].tela, 4);
});

// ---------- Comparação e custos do ano ----------
const resultadoFalso = ({ km = 200, comb = 100, ped = 20, possivel = 0, semValor = 0, simplificada = null } = {}) => () => ({
  sentidos: { ida: { km: km / 2, trechos: [{ duracao_s: 3600 }] }, volta: { km: km / 2, trechos: [{ duracao_s: 5400 }] } },
  combustivel: { simulacao: comb === null ? null : { custoConsumido: comb }, simplificada: simplificada === null ? null : { valor: simplificada } },
  pedagios: { totalConfirmado: ped, totalManual: 0, totalPossivel: possivel, desconhecidas: Array(semValor).fill({}) },
});
const viagemEm = (data, cidade = 'Campinas', uf = 'SP', nome = '') => ({ ...novaViagem(), nome, datas: { ida: { data, hora: '08:00' }, volta: { data, hora: '18:00' } }, destino: { cidade, uf, lat: -22.9, lon: -47.06 } });
teste('Comparação: total = combustível + pedágios; sem preço fica sem valor (nunca zero)', () => {
  const a = custosDaViagem(viagemEm('2026-03-01'), null, resultadoFalso({ possivel: 5, semValor: 1 }));
  igual(a.total, 125); igual(a.km, 200); perto(a.horas, 2.5); perto(a.porKm, 0.625); igual(a.pracasSemValor, 1);
  const b = custosDaViagem(viagemEm('2026-03-01'), null, resultadoFalso({ comb: null }));
  igual(b.total, null); igual(b.combustivel, null);
  igual(custosDaViagem(viagemEm('2026-03-01'), null, resultadoFalso({ comb: null, simplificada: 80 })).total, 100);
  igual(custosDaViagem(viagemEm('2026-03-01'), null, resultadoFalso({ km: 0 })).total, null, 'sem caminho');
});
teste('Comparação: mesmo destino (acento e caixa não importam), mais barata e diferença', () => {
  igual(chaveDestino(viagemEm('2026-01-01', 'São Paulo')), chaveDestino(viagemEm('2026-01-01', 'sao paulo', 'sp')));
  const itens = [
    custosDaViagem(viagemEm('2026-01-10'), null, resultadoFalso({ comb: 150 })),
    custosDaViagem(viagemEm('2026-05-10'), null, resultadoFalso({ comb: 90 })),
    custosDaViagem(viagemEm('2026-06-10', 'Santos'), null, resultadoFalso()),
  ];
  const g = gruposParaComparar(itens);
  igual(g.length, 1, 'Santos tem uma viagem só'); igual(g[0].viagens.length, 2);
  igual(g[0].maisBarataId, itens[1].id); igual(g[0].media, 140);
  // Praça sem valor: fica fora do ranking (senão pareceria mais barata).
  itens.push(custosDaViagem(viagemEm('2026-08-10'), null, resultadoFalso({ comb: 10, semValor: 3 })));
  const g2 = gruposParaComparar(itens)[0];
  igual(g2.maisBarataId, itens[1].id); igual(g2.semValor, 1);
});
teste('Custos do ano: soma só o ano, por mês e destino; sem valor fica à parte', () => {
  const itens = [
    custosDaViagem(viagemEm('2026-01-10'), null, resultadoFalso()),
    custosDaViagem(viagemEm('2026-01-20', 'Santos'), null, resultadoFalso({ comb: 50, ped: 0 })),
    custosDaViagem(viagemEm('2026-07-01'), null, resultadoFalso({ comb: null })),
    custosDaViagem(viagemEm('2025-12-31'), null, resultadoFalso()),
  ];
  igual(anosComViagem(itens).join(','), '2026,2025');
  const c = custosDoAno(itens, '2026');
  igual(c.viagens, 3); igual(c.semValor, 1); igual(c.total, 170); igual(c.combustivel, 150); igual(c.pedagios, 20);
  igual(c.meses[0].total, 170); igual(c.meses[0].viagens, 2); igual(c.meses[6].viagens, 1); igual(c.meses[6].total, 0);
  igual(c.porDestino[0].destino, 'Campinas/SP'); igual(c.porDestino[0].semValor, 1); igual(c.mediaPorViagem, 85);
});
teste('Quem separa: sobrevive à exportação e limpa responsável inexistente', async () => {
  const v = novaViagem();
  v.viajantes = [{ id: 'a', nome: 'Ana', nascimento: '', faixa: '18 anos ou mais', condutor: true }];
  v.separacao = { modo: 'uma_pessoa', responsavelId: 'a' };
  igual((await conferirImportacao(await exportar([v]))).viagens[0].separacao.responsavelId, 'a');
  v.separacao.responsavelId = 'fantasma';
  igual((await conferirImportacao(await exportar([v]))).viagens[0].separacao.responsavelId, null);
});

// ---------- Modo "Só percurso e pedágio" e novidades ----------
teste('Modo: viagem nova é completa; simples só quando pedido; antigas sem campo são completas', () => {
  igual(novaViagem().modo, MODO.COMPLETO);
  verdade(ehSimples(novaViagem(MODO.SIMPLES)));
  const antiga = novaViagem(); delete antiga.modo;
  verdade(!ehSimples(antiga)); igual(telasDoModo(antiga).length, 6);
});
teste('Modo simples: 4 passos e telas de paradas e pessoas puladas', () => {
  const v = novaViagem(MODO.SIMPLES);
  igual(telasDoModo(v).join(','), '1,2,3,6');
  igual(telaPermitida(v, TELA.PARADAS), TELA.RESUMO); igual(telaPermitida(v, TELA.PESSOAS), TELA.RESUMO);
  igual(telaPermitida(novaViagem(), TELA.PARADAS), TELA.PARADAS);
});
teste('Modo simples: veículo só pede o que muda o pedágio', () => {
  const v = novaViagem(MODO.SIMPLES);
  igual(Object.keys(validarTela(v, TELA.CARRO)).length, 0, 'sem consumo e tanque');
  const completo = novaViagem(); completo.veiculo.consumo = null; completo.veiculo.tanque = null;
  verdade(Object.keys(validarTela(completo, TELA.CARRO)).length > 0, 'completo continua pedindo');
  igual(Object.keys(validarTela(novaViagem(), TELA.CARRO)).length, 0, 'viagem nova já vem com consumo e tanque comuns');
  v.veiculo.categoria = 'Automóvel com reboque'; v.veiculo.eixos = 2;
  verdade(validarTela(v, TELA.CARRO).eixos);
});
teste('Modo simples: cálculo sem combustível e sem alerta de rodízio, com distância', () => {
  const v = novaViagem(MODO.SIMPLES); v.origem = lugar(-23.5, -46.6); v.destino = lugar(-22.9, -47.0);
  v.datas = { ida: { data: '2027-03-15', hora: '08:00' }, volta: { data: '2027-03-16', hora: '08:00' } };
  v.veiculo.finalPlaca = '1';
  v.manual = { ida: [{ km: 100, horas: 1.5 }], volta: [{ km: 100, horas: 1.5 }] };
  const r = calcularViagem(v, null, '2027-01-01T00:00:00Z');
  igual(r.combustivel, null); igual(r.modo, 'simples'); igual(r.sentidos.ida.km, 100);
  verdade(!r.alertas.some((a) => a.tipo === 'Rodízio' || a.tipo === 'Combustível'));
});
teste('Modo: exportar e importar mantém o modo simples', async () => {
  const v = novaViagem(MODO.SIMPLES);
  igual((await conferirImportacao(await exportar([v]))).viagens[0].modo, MODO.SIMPLES);
});
teste('Novidades: a mais nova é a versão atual do app e as datas são válidas', () => {
  igual(NOVIDADES[0].versao, VERSAO_APP);
  verdade(NOVIDADES.every((n) => /^\d{4}-\d{2}-\d{2}$/.test(n.data) && n.itens.length));
  verdade(NOVIDADES.every((n, i) => i === 0 || compararVersoes(NOVIDADES[i - 1].versao, n.versao) > 0), 'em ordem, da mais nova para a mais antiga');
});
teste('Novidades: uma nota por dia; reaparece quando a nota do dia ganha itens', () => {
  const atual = NOVIDADES[0];
  igual(novidadesPendentes('13.0.0', undefined, VERSAO_APP)[0].versao, atual.versao, 'a nota mais nova vem primeiro');
  igual(novidadesPendentes(VERSAO_APP, assinaturaNota(atual), VERSAO_APP).length, 0, 'já viu tudo');
  igual(novidadesPendentes(VERSAO_APP, `${atual.versao}|${atual.data}|${atual.itens.length - 1}`, VERSAO_APP).length, 1, 'nota ganhou itens');
  igual(novidadesPendentes(NOVIDADES[1].versao, undefined, VERSAO_APP).length, 1, 'quem viu a versão anterior vê só a nota nova');
  verdade(compararVersoes('13.10.0', '13.9.0') > 0);
  igual(new Set(NOVIDADES.map((n) => n.data)).size, NOVIDADES.length, 'uma nota por dia');
});

// ---------- Pessoas salvas ----------
teste('Pessoas salvas: salvar, atualizar pelo mesmo id e manter ordem alfabética', () => {
  let r = salvarPessoa([], { id: 'v1', nome: 'Zeca', nascimento: '1990-01-01', faixa: '', condutor: true });
  r = salvarPessoa(r.lista, { id: 'v2', nome: 'ana', nascimento: '', faixa: 'adulto', condutor: false });
  igual(r.lista.map((p) => p.nome).join(','), 'ana,Zeca');
  const id = r.lista.find((p) => p.nome === 'Zeca').id;
  r = salvarPessoa(r.lista, { id: 'v9', salvaId: id, nome: 'Zeca Silva', nascimento: '1990-01-01', condutor: true });
  igual(r.lista.length, 2); igual(r.salvaId, id); verdade(r.lista.some((p) => p.nome === 'Zeca Silva'));
  verdade(!('id' in r.lista[0]) || r.lista.every((p) => p.id !== 'v1'), 'não guarda o id do viajante da viagem');
});
teste('Pessoas salvas: incluir na viagem cria viajante novo e some da lista de disponíveis', () => {
  const { lista } = salvarPessoa([], { nome: 'Bia', nascimento: '2015-05-05', condutor: false });
  const v = viajanteDeSalva(lista[0]);
  igual(v.nome, 'Bia'); igual(v.nascimento, '2015-05-05'); igual(v.salvaId, lista[0].id); verdade(v.id !== lista[0].id);
  igual(salvasDisponiveis(lista, []).length, 1); igual(salvasDisponiveis(lista, [v]).length, 0);
  igual(esquecerPessoa(lista, lista[0].id).length, 0);
});
teste('Pessoas salvas: o salvaId do viajante passa pela exportação', async () => {
  const v = novaViagem(); v.viajantes = [{ ...viajanteDeSalva({ id: 's1', nome: 'Caio', nascimento: '', faixa: 'adulto', condutor: false }) }];
  igual((await conferirImportacao(await exportar([v]))).viagens[0].viajantes[0].salvaId, 's1');
});
// ---------- Caminho por trecho ----------
teste('Caminho por trecho: opções só nos trechos com mais de um caminho, com números do sentido inteiro', () => {
  const v = novaViagem(); v.origem = lugar(-23.5, -46.6); v.destino = lugar(-22.0, -47.0);
  v.paradas.ida = [{ ...novaParada(), lugar: lugar(-22.9, -47.0), duracaoMin: 15 }];
  v.datas = { ida: { data: '2027-03-15', hora: '08:00' }, volta: { data: '2027-03-16', hora: '08:00' } };
  const leg = (km) => ({ km, duracao_s: km * 60, amostras: [] });
  v.rotas.ida = { chave: chaveRota(v, 'ida'), legs: [leg(100), leg(50)], alternativas: [], escolhida: 0,
    trechos: [{ alternativas: [leg(100), leg(120)], escolhida: 0 }, null] };
  const r = resumoAlternativasTrechos(v, null, 'ida');
  igual(r.length, 1); igual(r[0].trecho, 0);
  igual(r[0].opcoes.map((o) => o.km).join(','), '150,170'); verdade(r[0].opcoes[0].escolhida);
  v.paradas.ida[0].duracaoMin = 30; // mudar a viagem não muda a chave de rota só com duração; trocar o lugar sim
  v.paradas.ida[0].lugar = lugar(-22.8, -47.1);
  igual(resumoAlternativasTrechos(v, null, 'ida').length, 0, 'rota antiga não oferece opções');
});

// ---------- Aluguel ----------
teste('Aluguel: categorias em ordem alfabética e faixas coerentes', () => {
  const nomes = CATEGORIAS_ALUGUEL.map((c) => c.valor);
  igual(nomes.join(','), [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(','));
  verdade(CATEGORIAS_ALUGUEL.every((c) => c.min <= c.tipica && c.tipica <= c.max));
});
teste('Aluguel: cada 24 h ou fração é uma diária', () => {
  igual(contarDiarias('2027-03-15T11:00:00Z', '2027-03-17T11:00:00Z'), 2);
  igual(contarDiarias('2027-03-15T11:00:00Z', '2027-03-17T12:00:00Z'), 3);
  igual(contarDiarias('2027-03-15T11:00:00Z', '2027-03-15T13:00:00Z'), 1);
  igual(contarDiarias('2027-03-15T11:00:00Z', '2027-03-15T10:00:00Z'), null);
});
teste('Aluguel: usa a diária cotada; sem ela, a típica com faixa', () => {
  const ini = '2027-03-15T11:00:00Z', fim = '2027-03-18T09:00:00Z';
  const ref = calcularAluguel({ aluguel: 'Sim', aluguelCategoria: 'Econômico', aluguelDiaria: null }, ini, fim);
  igual(ref.diarias, 3); igual(ref.origem, 'referencia'); igual(ref.total, 330); igual(ref.faixa.min, 195);
  const cot = calcularAluguel({ aluguel: 'Sim', aluguelCategoria: 'SUV', aluguelDiaria: 199.9 }, ini, fim);
  igual(cot.origem, 'cotada'); igual(cot.total, 599.7);
  igual(calcularAluguel({ aluguel: 'Não' }, ini, fim), null);
  verdade(validarAluguel({ aluguel: 'Sim', aluguelCategoria: 'Jato', aluguelDiaria: null }).aluguelCategoria);
  verdade(validarAluguel({ aluguel: 'Sim', aluguelCategoria: 'SUV', aluguelDiaria: -5 }).aluguelDiaria);
});
// ---------- Compartilhar escolhendo itens ----------
teste('Compartilhar: só vai o que foi escolhido; origem, destino e modo vão sempre', () => {
  const v = novaViagem(MODO.SIMPLES); v.origem = lugar(-23.5, -46.6); v.destino = lugar(-22.9, -47.0);
  v.datas.ida.data = '2027-03-15'; v.paradas.ida = [novaParada()]; v.veiculo.consumo = 12;
  v.viajantes = [{ id: 'a', salvaId: 's', nome: 'Ana', nascimento: '', faixa: 'adulto', condutor: true }];
  v.rodizioIgnorado = 'x'; v.rotas.ida = { legs: [] };
  const so = viagemParaCompartilhar(v, ['datas']);
  igual(so.datas.ida.data, '2027-03-15'); igual(so.paradas.ida.length, 0); igual(so.veiculo.consumo, 10, 'veículo não escolhido: volta ao padrão');
  igual(so.viajantes.length, 0); igual(so.modo, MODO.SIMPLES); verdade(so.origem && so.destino);
  igual(so.rotas.ida, null); verdade(!('rodizioIgnorado' in so));
  const tudo = viagemParaCompartilhar(v, ITENS_COMPARTILHAR.map((x) => x.id));
  igual(tudo.viajantes[0].nome, 'Ana'); verdade(!('salvaId' in tudo.viajantes[0])); igual(tudo.paradas.ida.length, 1);
  igual(v.viajantes[0].salvaId, 's', 'a viagem original não muda');
});
teste('Compartilhar: itens em ordem alfabética', () => {
  const t = ITENS_COMPARTILHAR.map((x) => x.texto);
  igual(t.join('|'), [...t].sort((a, b) => a.localeCompare(b, 'pt-BR')).join('|'));
});
teste('Rodízio: sem a placa cair no rodízio, não há aviso (nem "possível rodízio" genérico)', () => {
  const v = novaViagem(); v.origem = lugar(-23.5, -46.6); v.destino = lugar(-22.9, -47.0);
  v.datas = { ida: { data: '2027-03-15', hora: '08:00' }, volta: { data: '2027-03-16', hora: '08:00' } };
  v.manual = { ida: [{ km: 100, horas: 1.5 }], volta: [{ km: 100, horas: 1.5 }] };
  const r = calcularViagem(v, null, '2027-01-01T00:00:00Z');
  verdade(!r.alertas.some((a) => a.tipo === 'Rodízio')); igual(r.rodizio.alertasPlaca.length, 0); igual(r.rodizio.ignorado, false);
});

teste('Aluguel: o valor total cotado na locadora tem prioridade e é exato', () => {
  const ini = '2027-03-15T11:00:00Z', fim = '2027-03-18T09:00:00Z';
  const a = calcularAluguel({ aluguel: 'Sim', aluguelCategoria: 'Econômico', aluguelDiaria: 90, aluguelTotal: 412.5, aluguelLocadora: 'Localiza' }, ini, fim);
  igual(a.origem, 'total'); igual(a.total, 412.5); igual(a.diaria, 137.5); igual(a.locadora, 'Localiza'); igual(a.faixa, null);
  verdade(validarAluguel({ aluguel: 'Sim', aluguelCategoria: 'SUV', aluguelTotal: -1 }).aluguelTotal);
  verdade(!validarAluguel({ aluguel: 'Sim', aluguelCategoria: 'SUV', aluguelTotal: '' }).aluguelTotal);
});
teste('Sugestões: link do WhatsApp com a versão e o texto; botão escondido sem número', async () => {
  const { linkSugestao, sugestoesAtivas, WHATSAPP_SUGESTOES } = await import('../../site/js/interface/sugestoes.js');
  const u = new URL(linkSugestao('  Mostrar postos 24 h  ', '13.6.0', '5511912345678'));
  igual(u.hostname, 'wa.me'); igual(u.pathname, '/5511912345678');
  verdade(u.searchParams.get('text').includes('versão 13.6.0')); verdade(u.searchParams.get('text').endsWith('Mostrar postos 24 h'));
  verdade(sugestoesAtivas(), 'com o e-mail configurado, o botão aparece');
  const { emailSugestao } = await import('../../site/js/interface/sugestoes.js');
  const m = emailSugestao('Ideia', '13.7.0', 'a@b.com');
  verdade(m.startsWith('mailto:a@b.com?subject=')); verdade(decodeURIComponent(m).includes('versão 13.7.0'));
});

// ---------- Versão 13.8.0: listas novas, nova tela e ajuda no "?" ----------
teste('O que levar: lista de todos com as sugestões novas, em ordem alfabética e sem primeiros socorros', () => {
  const v = novaViagem();
  igual(v.listas[0].titulo, TITULO_LISTA_COLETIVA);
  const textos = v.listas[0].itens.map((i) => i.texto);
  igual(textos.join('|'), SUGESTOES_COLETIVA.join('|'));
  verdade(textos.includes('Água') && textos.includes('Lanches'), 'água e lanches separados');
  verdade(!textos.some((t) => /socorros|estepe|tag|sacola/i.test(t)), 'sem kit de primeiros socorros, estepe, tag ou sacola de lixo');
  igual([...textos].sort((a, b) => a.localeCompare(b, 'pt-BR')).join('|'), textos.join('|'), 'em ordem alfabética');
});
teste('O que levar: lista de cada pessoa conforme a idade, com roupas pelos dias', () => {
  verdade(sugestoesIndividuais(30).includes('Óculos de sol'));
  verdade(!sugestoesIndividuais(30).includes('Fraldas e lenços umedecidos'));
  verdade(sugestoesIndividuais(2).includes('Fraldas e lenços umedecidos'));
  const l = modeloListaIndividual({ id: 'a', nome: 'Ana' }, 30, 3);
  igual(l.itens.find((i) => i.texto === ITENS_POR_DIA[0]).quantidade, '3');
});
teste('O que levar: itens sugeridos que foram excluídos podem voltar', () => {
  const v = novaViagem();
  v.listas[0].itens = v.listas[0].itens.filter((i) => i.texto !== 'Lanterna');
  const faltam = sugeridosDaLista(v, v.listas[0]).filter((t) => !v.listas[0].itens.some((i) => i.texto === t));
  igual(faltam.join(), 'Lanterna');
  v.datas.ida.data = '2027-03-15'; v.datas.volta.data = '2027-03-17';
  v.viajantes = [{ id: 'p1', nome: 'Bia', nascimento: '2016-03-02', faixa: '', condutor: false }];
  criarListasQueFaltam(v); criarListasQueFaltam(v);
  igual(v.listas.filter((l) => l.viajanteId === 'p1').length, 1, 'não duplica a lista da pessoa');
  verdade(v.listas[1].itens.some((i) => i.texto === 'Brinquedo ou livro para a viagem'), 'criança ganha itens a mais');
});
teste('Nova tela: outros gastos entram no custo total e o custo por pessoa divide pelo número de pessoas', () => {
  const v = novaViagem();
  v.outrosGastos = { hospedagem: 450, ingressos: 120.5, estacionamento: null };
  igual(totalOutrosGastos(v), 570.5);
  v.viajantes = [{ id: 'a' }, { id: 'b' }];
  const r = { sentidos: { ida: { km: 72, trechos: [{ duracao_s: 3600 }] }, volta: { km: 72, trechos: [{ duracao_s: 3600 }] } },
    combustivel: { simplificada: { valor: 100 } }, pedagios: { totalConfirmado: 40.6, totalManual: 0, totalPossivel: 0, desconhecidas: [] } };
  const n = numerosDoPainel(v, null, r);
  igual(Math.round(n.total * 100) / 100, 711.1);
  igual(Math.round(n.porPessoa * 100) / 100, 355.55);
  igual(n.km, 144); igual(n.horas, 2);
});
teste('Ajuda no "?": a ajuda escrita embaixo do campo vai para o balão', () => {
  igual(juntarAjuda('Explica.', 'Ajuda.').join(' '), 'Explica. Ajuda.');
  igual(juntarAjuda(null, null), null);
  const c = campo({ id: 'teste-ajuda', rotulo: 'Campo', ajuda: 'Texto de ajuda', aoMudar: () => {} });
  verdade(!c.querySelector('p.ajuda'), 'sem texto de ajuda solto na tela');
  verdade(c.querySelector('.botao-explica') && c.querySelector('.explicacao').textContent.includes('Texto de ajuda'), 'ajuda dentro do "?"');
});

// ---------- Sinal fraco, cancelamento e armazenamento ----------
async function comFetch(falso, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = falso;
  try { return await fn(); } finally { globalThis.fetch = original; }
}
teste('Bases: rede que não responde é abandonada depois da espera máxima', () => comFetch(
  (url, { signal }) => new Promise((ok, erro) => { signal.addEventListener('abort', () => erro(signal.reason)); }),
  async () => {
    let msg = '';
    try { await baixarTexto('dados/x.json', 30); } catch (e) { msg = e.message; }
    igual(msg, 'a internet está lenta demais agora');
  }));
teste('Consulta cancelada na fila não chega ao serviço', () => {
  let chamadas = 0;
  return comFetch(async () => { chamadas++; return new Response('{}'); }, async () => {
    const ctl = new AbortController();
    ctl.abort();
    let codigo = '';
    try { await consultarJSON('teste-cancelado', 'https://exemplo.invalid/', { sinal: ctl.signal }); } catch (e) { codigo = e.codigo; }
    igual(codigo, 'cancelado'); igual(chamadas, 0);
  });
});
teste('Armazenamento permanente: pede uma vez por sessão e guarda a data do pedido', async () => {
  let pedidos = 0;
  const guardado = {};
  const opcoes = {
    armazenamento: { persisted: async () => false, persist: async () => { pedidos++; return false; } },
    lerMeta: async (k, valor) => { if (valor === undefined) return guardado[k]; guardado[k] = valor; },
    agora: 1000,
  };
  await pedirArmazenamentoPermanente(opcoes);
  await pedirArmazenamentoPermanente(opcoes);
  igual(pedidos, 1); igual(guardado.pedidoPersistencia, 1000);
});

// ---------- Mais de um caminho ----------
const caminhoPor = (lonMeio, extra = {}) => [{ km: 50, duracao_s: 3000, amostras: [{ c: [-47, -23], dt: 0 }, { c: [lonMeio, -23.2], dt: 1500 }, { c: [-47, -23.4], dt: 3000 }], ...extra }];
teste('Caminhos: traçado igual é reconhecido e traçado diferente não', () => {
  verdade(mesmoCaminho(caminhoPor(-47), caminhoPor(-47.002)));
  verdade(!mesmoCaminho(caminhoPor(-47), caminhoPor(-47.2)));
});
teste('Caminhos: procurar opções nunca troca o caminho em uso', () => {
  const emUso = caminhoPor(-47.2);
  const a = comCaminhoEmUso([caminhoPor(-47), caminhoPor(-47.2)], emUso);
  igual(a.escolhida, 1); verdade(a.opcoes[1] === emUso);
  const b = comCaminhoEmUso([caminhoPor(-47), caminhoPor(-46.8), caminhoPor(-46.6)], emUso);
  igual(b.escolhida, 0); igual(b.opcoes.length, 3); verdade(b.opcoes[0] === emUso);
  igual(comCaminhoEmUso([caminhoPor(-47.2)], emUso).opcoes.length, 1);
});
const polyline6 = (pontos) => {
  let ant = [0, 0], s = '';
  for (const [lon, lat] of pontos) {
    const at = [Math.round(lat * 1e6), Math.round(lon * 1e6)];
    at.forEach((x, e) => { let n = (x - ant[e]) * 2; if (n < 0) n = -n - 1; while (n >= 32) { s += String.fromCharCode((n % 32) + 32 + 63); n = Math.floor(n / 32); } s += String.fromCharCode(n + 63); });
    ant = at;
  }
  return s;
};
teste('Caminhos: OSRM com um caminho só é completado pelo Valhalla, sem repetir; falha do Valhalla não atrapalha', async () => {
  const trip = (lon) => ({ trip: { legs: [{ shape: polyline6([[-47, -23], [lon, -23.2], [-47, -23.4]]), summary: { length: 50, time: 3000 }, maneuvers: [{ begin_shape_index: 0, end_shape_index: 2, time: 3000 }] }] } });
  let valhallaFora = false;
  await comFetch(async (url) => {
    if (String(url).includes('valhalla')) return valhallaFora ? new Response('', { status: 503 }) : new Response(JSON.stringify({ ...trip(-47), alternates: [trip(-47.2)] }));
    return new Response(JSON.stringify({ code: 'Ok', routes: [{ legs: [{ distance: 50000, duration: 2900, steps: [{ geometry: { coordinates: [[-47, -23], [-47, -23.2], [-47, -23.4]] }, duration: 2900 }] }] }] }));
  }, async () => {
    const pts = [{ lat: -23, lon: -47 }, { lat: -23.4, lon: -47 }];
    const r = await calcularRota(pts);
    igual(r.dados.alternativas.length, 2); verdade(r.dados.alternativas[0][0].servico.startsWith('OSRM')); verdade(r.dados.alternativas[1][0].servico.startsWith('Valhalla'));
    valhallaFora = true;
    const q = await calcularRota(pts);
    igual(q.status, 'ok'); igual(q.dados.alternativas.length, 1); verdade(q.dados.completa === false, 'procura de novo depois');
  });
});

teste('Mudança de endereço: o link leva viagens, pessoas e preferências e volta igual', async () => {
  const v = novaViagem(); v.nome = 'Praia'; v.atualizado_em = '2026-12-01T10:00:00.000Z';
  const link = await linkDaMudanca({ viagens: [v], pessoas: [{ id: 'p1', nome: 'Ana', nascimento: '1990-01-01', faixa: '', condutor: true }], aceite: { versao: '3', aceito_em: 'x' }, modo: 'online', tema: 'novo', telaAnterior: false, depois: '#viagem=abc' });
  verdade(link.startsWith(ENDERECO_NOVO + PREFIXO_MUDANCA));
  const m = await lerMudanca(link.slice(link.indexOf('#')));
  igual(m.viagens.length, 1); igual(m.viagens[0].nome, 'Praia'); igual(m.pessoas[0].nome, 'Ana'); igual(m.modo, 'online'); igual(m.tema, 'novo'); igual(m.depois, '#viagem=abc');
});

teste('Mudança de endereço: link alterado ou estranho é recusado; "depois" só aceita links do app', async () => {
  let erro = false;
  try { await lerMudanca(PREFIXO_MUDANCA + 'abc$%'); } catch { erro = true; }
  verdade(erro);
  const link = await linkDaMudanca({ viagens: [], pessoas: [], depois: 'javascript:alert(1)' });
  igual((await lerMudanca(link.slice(link.indexOf('#')))).depois, '');
});

teste('Mudança de endereço: só entra a viagem nova ou mexida por último; pessoas não repetem', () => {
  const aqui = [{ id: 'a', atualizado_em: '2026-12-02' }, { id: 'b', atualizado_em: '2026-12-01' }];
  const vindas = [{ id: 'a', atualizado_em: '2026-12-01' }, { id: 'b', atualizado_em: '2026-12-03' }, { id: 'c', atualizado_em: '2026-11-01' }];
  igual(viagensParaGravar(vindas, aqui).map((v) => v.id).join(','), 'b,c');
  igual(juntarPessoas([{ id: 'p1' }], [{ id: 'p1' }, { id: 'p2' }]).map((p) => p.id).join(','), 'p1,p2');
});
