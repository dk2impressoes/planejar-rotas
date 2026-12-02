// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// Carro de aluguel: estimativa do custo das diárias com valores de referência pesquisados em sites de locadoras
// e comparadores. Não é cotação: o preço real depende da cidade, da data, da antecedência e da locadora.
// Atualize CONSULTADO_EM e as faixas ao refazer a pesquisa (ver LEIA-ME).

export const CONSULTADO_EM = '2026-12-01';

// Faixas de diária (R$, com quilometragem livre, sem proteções extras), em ordem alfabética.
export const CATEGORIAS_ALUGUEL = Object.freeze([
  { valor: 'Econômico', texto: 'Econômico (Mobi, Kwid ou similar)', min: 65, tipica: 110, max: 150 },
  { valor: 'Intermediário', texto: 'Intermediário (HB20, Polo, Onix automático ou similar)', min: 115, tipica: 140, max: 200 },
  { valor: 'Minivan', texto: 'Minivan (Spin ou similar, 7 lugares)', min: 170, tipica: 300, max: 430 },
  { valor: 'SUV', texto: 'SUV (Creta, Compass ou similar)', min: 120, tipica: 220, max: 330 },
]);

export const FONTES_ALUGUEL = Object.freeze([
  { nome: 'KAYAK — aluguel de vans no Brasil', url: 'https://www.kayak.com.br/Aluguel-de-Van.cva-fd.ksp' },
  { nome: 'Mundi — aluguel de carros no Brasil', url: 'https://www.mundi.com.br/carros/brasil.33.crc.ksp' },
  { nome: 'Plusdin — quanto custa alugar carro em 2026', url: 'https://plusdin.com.br/quanto-custa-aluguel-de-carros/' },
]);

// Onde cotar o preço real (ordem alfabética).
export const LOCADORAS = Object.freeze([
  { nome: 'KAYAK (compara locadoras)', url: 'https://www.kayak.com.br/carros' },
  { nome: 'Localiza', url: 'https://www.localiza.com/brasil/pt-br' },
  { nome: 'Movida', url: 'https://www.movida.com.br/' },
  { nome: 'Unidas', url: 'https://www.unidas.com.br/' },
]);

export const categoriaAluguel = (valor) => CATEGORIAS_ALUGUEL.find((c) => c.valor === valor) || null;

/** Diárias entre a retirada (saída da ida) e a devolução (chegada da volta). Cada 24 h ou fração = 1 diária. */
export function contarDiarias(inicioISO, fimISO) {
  const ini = Date.parse(inicioISO), fim = Date.parse(fimISO);
  if (!Number.isFinite(ini) || !Number.isFinite(fim) || fim <= ini) return null;
  return Math.max(1, Math.ceil((fim - ini) / 86400000));
}

/**
 * Custo do aluguel. Ordem de preferência:
 * 1) valor total que a pessoa cotou na locadora, na própria conta dela (exato, com taxas e proteções);
 * 2) diária que ela cotou × diárias; 3) diária típica da categoria × diárias (referência).
 * Devolve null se o carro não for alugado ou faltarem as datas.
 */
export function calcularAluguel(veiculo, inicioISO, fimISO) {
  if (veiculo?.aluguel !== 'Sim') return null;
  const cat = categoriaAluguel(veiculo.aluguelCategoria);
  const diarias = contarDiarias(inicioISO, fimISO);
  if (!cat || !diarias) return null;
  const arred = (x) => Math.round(x * 100) / 100;
  const totalCotado = Number(veiculo.aluguelTotal);
  if (Number.isFinite(totalCotado) && totalCotado > 0) {
    return {
      categoria: cat.valor, diarias, diaria: arred(totalCotado / diarias), origem: 'total', locadora: veiculo.aluguelLocadora || '',
      total: arred(totalCotado), faixa: null, consultado_em: CONSULTADO_EM,
    };
  }
  const cotada = Number(veiculo.aluguelDiaria);
  const temCotacao = Number.isFinite(cotada) && cotada > 0;
  const diaria = temCotacao ? cotada : cat.tipica;
  return {
    categoria: cat.valor, diarias, diaria, origem: temCotacao ? 'cotada' : 'referencia',
    total: arred(diarias * diaria), faixa: { min: arred(diarias * cat.min), max: arred(diarias * cat.max) },
    consultado_em: CONSULTADO_EM,
  };
}

/** Erros dos campos de aluguel. */
export function validarAluguel(veiculo) {
  const e = {};
  if (veiculo?.aluguel !== 'Sim') return e;
  if (!categoriaAluguel(veiculo.aluguelCategoria)) e.aluguelCategoria = 'Escolha a categoria do carro alugado.';
  const d = veiculo.aluguelDiaria;
  if (d !== null && d !== undefined && d !== '' && !(Number(d) > 0 && Number(d) < 5000)) e.aluguelDiaria = 'Informe a diária em reais, entre R$ 1 e R$ 5.000, ou deixe em branco.';
  const t = veiculo.aluguelTotal;
  if (t !== null && t !== undefined && t !== '' && !(Number(t) > 0 && Number(t) < 200000)) e.aluguelTotal = 'Informe o valor total em reais ou deixe em branco.';
  return e;
}
