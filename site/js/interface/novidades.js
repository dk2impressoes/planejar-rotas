// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// Novidades de cada versão do app. A mais nova fica em primeiro lugar e deve ter a mesma versão de VERSAO_APP
// (offline/preparacao.js): é ela que aparece como primeira tela depois de uma atualização.
export const NOVIDADES = [
  {
    versao: '13.7.0',
    data: '2026-12-01',
    itens: [
      '💡 Enviar sugestão de melhoria: no Menu (e na tela "Sobre"), escreva sua ideia e envie para a DK² Impressões 3D. Sua sugestão ajuda a melhorar o app.',
    ],
  },
  {
    versao: '13.6.0',
    data: '2026-12-01',
    itens: [
      '🔀 Escolher o caminho ao editar: no passo "De onde sai e para onde vai", o app busca os caminhos sozinho e mostra as opções da ida e da volta com distância, tempo e pedágios. Toque no que quiser fazer.',
      '🔄 O antigo botão "Recalcular o caminho" agora se chama "Buscar os caminhos de novo", explica para que serve e avisa o que encontrou (quantas opções de caminho na ida e na volta).',
    ],
  },
  {
    versao: '13.5.0',
    data: '2026-12-01',
    itens: [
      '🚘 Aluguel com valor exato: no passo do veículo, toque em "Cotar na Localiza", "Cotar na Movida", "Cotar na Unidas" ou "Cotar na KAYAK". O site abre em outra aba para você entrar com a sua conta e cotar; depois, informe o valor total aqui e o resumo usa esse valor.',
    ],
  },
  {
    versao: '13.4.0',
    data: '2026-12-01',
    itens: [
      '🚦 Rodízio de São Paulo: o aviso só aparece quando o final da sua placa cai no rodízio no dia e horário em que você passa pela área. E dá para tocar em "Ignorar aviso"; se a viagem mudar, o aviso volta.',
      '🚘 Carro de aluguel: no passo do veículo, responda se ele é alugado e escolha a categoria. O resumo mostra o custo estimado das diárias, com valores de referência pesquisados, ou exato, se você informar a diária que cotou.',
      '📤 Compartilhar: escolha o que enviar (datas, paradas, veículo, pessoas, o que levar). Quem recebe abre a viagem direto no app e decide se quer salvar ou só ver.',
    ],
  },
  {
    versao: '13.3.0',
    data: '2026-12-01',
    itens: [
      '👥 Pessoas salvas: na tela "Quem vai", marque "Salvar esta pessoa para as próximas viagens". Na próxima viagem, é só tocar no nome para incluir, sem digitar de novo.',
      '🔀 Escolha do caminho: quando houver mais de um caminho, o resumo avisa e mostra as opções com distância, tempo e pedágios. Agora também nas viagens com paradas, trecho por trecho.',
      '✏️ Editar pelo resumo: ao tocar em "Editar" no resumo, depois de mudar o que precisa é só tocar em "Concluir edição e voltar ao resumo", sem passar por todas as telas de novo.',
    ],
  },
  {
    versao: '13.2.0',
    data: '2026-12-01',
    itens: [
      '🛣️ Dois jeitos de planejar: ao começar uma viagem nova, escolha "Só percurso e pedágio" (4 passos: quando, para onde, tipo de veículo e resumo com distância, tempo e pedágios) ou "Completo, com sugestões" (tudo o que o app já fazia).',
      '📋 Em "Minhas viagens", cada viagem mostra o jeito escolhido. As viagens que você já tinha continuam completas.',
      '🔔 A tela de novidades agora mostra tudo o que mudou desde a última versão que você abriu.',
    ],
  },
  {
    versao: '13.1.0',
    data: '2026-12-01',
    itens: [
      '🆕 Tela de novidades: depois de cada atualização, o app mostra primeiro o que mudou.',
      '🚐 Novo tipo de veículo: Utilitário (caminhonete, van ou furgão). Com rodas traseiras simples, o pedágio é o mesmo do carro; com rodas duplas, o app avisa que a tarifa é de veículo comercial.',
      '🏍️ Pedágio de moto: onde a base não tem a tarifa da moto, o app estima metade do valor do carro e mostra o aviso "estimado", porque algumas concessões não cobram moto.',
      '⛽ Preços dos combustíveis: a busca automática na ANP ficou mais resistente a quedas de conexão do site do governo.',
      '✏️ A tela "Sobre o carro" agora se chama "Sobre o veículo".',
    ],
  },
];

/** Compara versões "13.2.0": negativo se a < b, zero se iguais, positivo se a > b. */
export function compararVersoes(a, b) {
  const pa = String(a || '0').split('.').map(Number), pb = String(b || '0').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Novidades das versões depois da última que a pessoa viu (sem registro: todas). */
export function novidadesDesde(versaoVista, versaoAtual) {
  return NOVIDADES.filter((n) => compararVersoes(n.versao, versaoAtual) <= 0
    && (!versaoVista || compararVersoes(n.versao, versaoVista) > 0));
}
