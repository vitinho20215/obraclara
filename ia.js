/* =========================================================
   Cálculos da obra + análise automática (alertas e previsões).
   Roda no navegador. O Assistente (módulo 09) usa estes números
   e, com o banco online, conversa pelo Claude (função "ia").
   ========================================================= */

function progressoGeral(o) {
  const pesoTot = sum(o.etapas, e => e.peso) || 1;
  return sum(o.etapas, e => e.peso * e.progresso) / pesoTot;
}

const totalAditivos = c => sum(c.aditivos, a => a.valor);
const totalContratado = c => (+c.valorCombinado || 0) + totalAditivos(c);
const pagoA = (o, c) => sum(o.pagamentos.filter(p => p.contratadoId === c.id), p => p.valor);
const ocorrenciasAbertas = o => o.diario.filter(d => d.tipo === 'ocorrencia' && d.status === 'aberta');

function resumo(o) {
  const p = o.plano || {};
  const pct = progressoGeral(o);
  const taxa = (+o.taxaAdm || 0) / 100;
  const gasto = sum(o.gastos, g => g.valor);
  const pago = sum(o.pagamentos, x => x.valor);
  const custoComTaxa = gasto * (1 + taxa);
  const previsto = sum(o.etapas, e => e.custoPrevisto) || +o.orcamento || 0;
  const reservaPct = p.reservaPct === '' || p.reservaPct == null ? 10 : +p.reservaPct;
  const reserva = previsto * reservaPct / 100;
  const recursos = (+p.recursosProprios || 0) + (+p.financiamento || 0);
  const limite = +o.orcamento || recursos || previsto + reserva;
  const aPagar = sum(o.contas.filter(c => c.status === 'aberto'), c => c.valor);
  const porEtapa = {};
  o.gastos.forEach(g => { porEtapa[g.etapaId || '_'] = (porEtapa[g.etapaId || '_'] || 0) + (+g.valor || 0); });
  const porCategoria = {};
  o.gastos.forEach(g => { porCategoria[g.categoria] = (porCategoria[g.categoria] || 0) + (+g.valor || 0); });
  return {
    pct, taxa, gasto, pago, custoComTaxa, previsto, orcamentoCliente: previsto * (1 + taxa), reservaPct, reserva, recursos, limite, aPagar,
    disponivel: limite - pago, saldo: pago - custoComTaxa, porEtapa, porCategoria,
    material: sum(o.etapas, e => e.custoMaterial), mao: sum(o.etapas, e => e.custoMao),
    estimativaM2: (+p.areaConstruida || 0) * (+p.valorM2 || CUB_REF[p.padrao] || CUB_REF.normal),
  };
}

function statusEtapa(e) {
  const hj = hoje();
  if (e.progresso >= 100) return ['ok', 'Concluída'];
  if (e.fim && e.fim < hj) return ['bad', 'Atrasada'];
  if (e.progresso > 0 || (e.inicio && e.inicio <= hj)) return ['andamento', 'Em andamento'];
  return ['muted', 'Não iniciada'];
}

/* ---------- Necessidade de materiais a partir das medidas ---------- */
function medidas(o) {
  let piso = 0, parede = 0, rev = 0, pintura = 0;
  o.ambientes.forEach(a => {
    const area = (+a.comp || 0) * (+a.larg || 0);
    const par = Math.max(0, 2 * ((+a.comp || 0) + (+a.larg || 0)) * (+a.pe || 0) - (+a.aberturas || 0));
    const r = Math.min(+a.revest || 0, par);
    piso += area; parede += par; rev += r; pintura += (par - r) + area; // paredes sem revestimento + teto
  });
  return { piso, parede, rev, pintura };
}

function necessidadeMateriais(o) {
  const m = medidas(o);
  return {
    piso: m.piso * 1.10,                  // +10% de perda
    revestimento: m.rev * 1.10,
    tinta: m.pintura * 2 / 10,            // 2 demãos, ~10 m²/L por demão
    argamassa: (m.piso + m.rev) * 5 / 20, // ~5 kg/m², saco de 20 kg
    rejunte: (m.piso + m.rev) * 0.3,      // ~0,3 kg/m²
  };
}

function conferenciaMateriais(o) {
  const nec = necessidadeMateriais(o);
  return Object.keys(MATERIAIS).map(k => {
    const comprado = sum(o.gastos.filter(g => g.material === k), g => g.quantidade);
    const valor = sum(o.gastos.filter(g => g.material === k), g => g.valor);
    const necessario = nec[k];
    let status = 'sem-compra';
    if (comprado > 0 && necessario > 0) {
      const r = comprado / necessario;
      status = r > 1.15 ? 'excesso' : r >= 0.95 ? 'ok' : 'parcial';
    } else if (comprado > 0) status = 'sem-medida';
    const excedente = Math.max(0, comprado - necessario);
    const precoUn = comprado ? valor / comprado : 0;
    return { chave: k, ...MATERIAIS[k], necessario, comprado, valor, status, excedente, valorExcedente: excedente * precoUn };
  });
}

/* ---------- Conferência de cotações contra o projeto ---------- */
const totalOrc = orc => (+orc.valor || sum(orc.itens, i => (+i.qtd || 0) * (+i.unit || 0))) + (+orc.frete || 0);

const REGRAS_ITENS = [
  { re: /rodap/, un: /^m$|metro linear|^ml$/, medida: 'perimetro', nome: 'perímetro dos ambientes' },
  { re: /contrapiso|regulariza/, un: /m2|m²/, medida: 'piso', nome: 'área de piso' },
  { re: /revestimento|azulejo|pastilha|parede.*(cer[aâ]mica|porcelanato)/, un: /m2|m²/, medida: 'rev', nome: 'área de revestimento' },
  { re: /piso|porcelanato|laminado|vin[ií]lico|cer[aâ]mica/, un: /m2|m²/, medida: 'piso', nome: 'área de piso' },
  { re: /pintura|tinta|massa corrida|textura|selador/, un: /m2|m²/, medida: 'pintura', nome: 'área de pintura' },
  { re: /forro|gesso|teto/, un: /m2|m²/, medida: 'piso', nome: 'área de teto' },
  { re: /alvenaria|reboco|chapisco|embo[cç]o/, un: /m2|m²/, medida: 'parede', nome: 'área de paredes' },
];

function conferirOrcamento(o, orc) {
  const m = medidas(o);
  m.perimetro = sum(o.ambientes, a => 2 * ((+a.comp || 0) + (+a.larg || 0)));
  const temProjeto = o.ambientes.length > 0;
  const itens = (orc.itens || []).map(i => {
    const desc = String(i.descricao || '').toLowerCase(), un = String(i.un || '').toLowerCase();
    const regra = REGRAS_ITENS.find(r => r.re.test(desc));
    const base = { ...i, total: (+i.qtd || 0) * (+i.unit || 0) };
    if (!regra || !temProjeto || !regra.un.test(un)) return { ...base, status: 'sem-ref' };
    const necessario = m[regra.medida];
    if (!necessario) return { ...base, status: 'sem-ref' };
    const limite = necessario * 1.10; // até 10% de perda é aceitável
    const qtd = +i.qtd || 0;
    const excedente = Math.max(0, qtd - limite);
    const status = qtd > limite ? 'acima' : qtd < necessario * 0.9 ? 'abaixo' : 'ok';
    return { ...base, status, necessario, limite, excedente, valorExcedente: excedente * (+i.unit || 0), referencia: regra.nome };
  });
  const acima = itens.filter(i => i.status === 'acima');
  return { itens, acima, valorAcima: sum(acima, i => i.valorExcedente), total: totalOrc(orc), temProjeto };
}

/* ---------- Previsão de desembolso (próximos 6 meses) ---------- */
function previsaoDesembolso(o) {
  const hj = hoje(), meses = [];
  for (let i = 0; i < 6; i++) { const d = D(hj.slice(0, 7) + '-15'); d.setMonth(d.getMonth() + i); meses.push(iso(d).slice(0, 7)); }
  const r = resumo(o);
  const agendado = Object.fromEntries(meses.map(m => [m, 0])), estimado = Object.fromEntries(meses.map(m => [m, 0]));
  o.contas.filter(c => c.status === 'aberto').forEach(c => {
    const m = (c.vencimento && c.vencimento > hj ? c.vencimento : hj).slice(0, 7);
    if (m in agendado) agendado[m] += +c.valor || 0;
  });
  // o que falta gastar em cada etapa, espalhado pelos meses restantes dela
  o.etapas.forEach(e => {
    const falta = Math.max(0, (+e.custoPrevisto || 0) - (r.porEtapa[e.id] || 0));
    if (!falta || e.progresso >= 100) return;
    const ini = (e.inicio && e.inicio > hj ? e.inicio : hj).slice(0, 7), fim = ((e.fim && e.fim > hj) ? e.fim : hj).slice(0, 7);
    const alvo = meses.filter(m => m >= ini && m <= fim);
    (alvo.length ? alvo : [meses[0]]).forEach(m => { estimado[m] += falta / (alvo.length || 1); });
  });
  return meses.map(m => ({ mes: m, agendado: agendado[m], estimado: Math.max(estimado[m], agendado[m]) }));
}

/* ---------- Análise geral: previsões e alertas ---------- */
function analisarIA(o) {
  const r = resumo(o);
  const hj = hoje();
  const hist = [...o.historico].sort((a, b) => a.data.localeCompare(b.data));
  const pts = hist.slice(-6).map(h => ({ x: dias(o.inicio, h.data), y: +h.pct }));

  // Ritmo: regressão linear dos últimos registros (%/dia)
  let ritmo = 0;
  if (pts.length >= 2) {
    const mx = sum(pts, p => p.x) / pts.length, my = sum(pts, p => p.y) / pts.length;
    const cov = sum(pts, p => (p.x - mx) * (p.y - my)), v = sum(pts, p => (p.x - mx) ** 2);
    ritmo = v ? cov / v : 0;
  }
  const decorridos = Math.max(1, dias(o.inicio, hj));
  if (ritmo <= 0.01) ritmo = r.pct / decorridos;

  const restante = Math.max(0, 100 - r.pct);
  const diasRestantes = r.pct >= 100 ? 0 : ritmo > 0 ? Math.ceil(restante / ritmo) : null;
  const dataPrevista = diasRestantes == null ? null : addDias(hj, diasRestantes);
  const atrasoDias = dataPrevista && o.prazo ? dias(o.prazo, dataPrevista) : null;
  const ritmoNecessario = o.prazo && dias(hj, o.prazo) > 0 ? restante / dias(hj, o.prazo) : null;

  // Custo final projetado, etapa por etapa
  let eac = 0;
  const etapas = o.etapas.map(e => {
    const gasto = r.porEtapa[e.id] || 0, prev = +e.custoPrevisto || 0, p = +e.progresso || 0;
    let proj;
    if (p >= 100) proj = gasto;
    else if (p >= 40 && gasto > 0) proj = (gasto / (p / 100) + Math.max(prev, gasto)) / 2;
    else proj = Math.max(prev, gasto);
    eac += proj;
    return { ...e, gasto, proj, esperado: prev * p / 100 };
  });
  eac += r.porEtapa['_'] || 0;
  const eacCliente = eac * (1 + r.taxa);
  const difOrcamento = eacCliente - r.orcamentoCliente;
  const conf = Math.min(95, Math.round(30 + hist.length * 5 + r.pct * 0.4));

  // Alertas (curtos, com o módulo onde resolver)
  const alertas = [];
  const add = (nivel, mod, titulo, texto) => alertas.push({ nivel, mod, titulo, texto });
  const abertas = o.contas.filter(c => c.status === 'aberto');
  const vencidas = abertas.filter(c => c.vencimento && c.vencimento < hj);
  const vencendo = abertas.filter(c => c.vencimento && c.vencimento >= hj && c.vencimento <= addDias(hj, 7));
  if (vencidas.length) add('alto', 'financeiro', `${vencidas.length} conta(s) vencida(s)`, `${brl(sum(vencidas, c => c.valor))} em atraso. Se já pagou, marque como paga.`);
  if (vencendo.length) add('medio', 'financeiro', `${vencendo.length} conta(s) vencem esta semana`, `${brl(sum(vencendo, c => c.valor))} até ${fdata(addDias(hj, 7))}.`);
  if (atrasoDias != null && atrasoDias > 7) add('alto', 'cronograma', `Obra pode atrasar ${atrasoDias} dias`, `No ritmo atual termina em ${fdata(dataPrevista)}. O prazo é ${fdata(o.prazo)}.`);
  const atrasadas = o.etapas.filter(e => statusEtapa(e)[0] === 'bad');
  if (atrasadas.length) add('medio', 'cronograma', `${atrasadas.length} etapa(s) passaram da data`, atrasadas.map(e => e.nome).join(', ') + '.');
  if (r.previsto + r.reserva > r.limite * 1.001) add('alto', 'orcamento', 'Orçamento maior que o limite', `Orçamento + reserva: ${brl0(r.previsto + r.reserva)}. Seu limite: ${brl0(r.limite)}.`);
  if (difOrcamento > r.orcamentoCliente * 0.03) add('alto', 'financeiro', `Custo final pode passar ${brl0(difOrcamento)} do orçado`, `Projeção: ${brl0(eacCliente)} contra ${brl0(r.orcamentoCliente)} orçados.`);
  etapas.forEach(e => {
    if (e.progresso < 100 && e.gasto > e.esperado * 1.15 + 1000 && e.gasto > 0)
      add('medio', 'financeiro', `${e.nome}: gasto acima do andamento`, `Gasto ${pctf(e.custoPrevisto ? e.gasto / e.custoPrevisto * 100 : 0)} do previsto, com a etapa em ${pctf(e.progresso)}.`);
    if (e.progresso >= 100 && e.gasto > e.custoPrevisto * 1.05)
      add('medio', 'financeiro', `${e.nome}: terminou acima do previsto`, `+${brl0(e.gasto - e.custoPrevisto)}.`);
  });
  const ocor = ocorrenciasAbertas(o);
  const ocorAtras = ocor.filter(d => d.prazo && d.prazo < hj);
  if (ocorAtras.length) add('alto', 'diario', `${ocorAtras.length} ocorrência(s) com prazo vencido`, ocorAtras.map(d => d.texto.split('.')[0]).join('; ') + '.');
  else if (ocor.length) add('medio', 'diario', `${ocor.length} ocorrência(s) em aberto`, ocor.map(d => d.texto.split('.')[0]).join('; ') + '.');
  o.contratados.forEach(c => {
    const pg = pagoA(o, c), tot = totalContratado(c);
    if (tot > 0 && pg > tot * 1.001) add('alto', 'contratos', `${c.nome}: pago acima do contratado`, `Pago ${brl0(pg)} de ${brl0(tot)} contratados.`);
  });
  const entregasAtras = o.compras.filter(x => x.status === 'comprado' && x.previsao && x.previsao < hj);
  if (entregasAtras.length) add('medio', 'compras', `${entregasAtras.length} entrega(s) atrasada(s)`, entregasAtras.map(x => x.item).join(', ') + '.');
  o.orcamentos.filter(x => x.status !== 'descartado').forEach(x => {
    const c = conferirOrcamento(o, x);
    if (c.acima.length) add('medio', 'compras', `Cotação de ${x.fornecedor} acima do projeto`, `${c.acima.length} item(ns) com quantidade maior que o projeto (≈ ${brl0(c.valorAcima)} a mais).`);
  });
  const mats = conferenciaMateriais(o);
  mats.filter(m => m.status === 'excesso').forEach(m =>
    add('medio', 'compras', `${m.nome}: comprado acima do necessário`, `Projeto pede ~${num(m.necessario, 0)} ${m.un}; comprados ${num(m.comprado, 0)} ${m.un}.`));

  return { ...r, ritmo, diasRestantes, dataPrevista, atrasoDias, ritmoNecessario, eac, eacCliente, difOrcamento, conf, etapas, alertas, mats, hist };
}

/* ---------- Glossário: termos técnicos explicados em linguagem simples ---------- */
const GLOSSARIO = {
  'art': 'ART (Anotação de Responsabilidade Técnica) é o documento do CREA que diz qual engenheiro é responsável pela obra ou pelo projeto. É obrigatória para o alvará e protege você: se algo der errado, há um responsável técnico.',
  'rrt': 'RRT (Registro de Responsabilidade Técnica) é como a ART, mas emitida por arquitetos (CAU). Mostra quem responde tecnicamente pelo projeto ou pela execução.',
  'alvara': 'Alvará de construção é a autorização da prefeitura para começar a obra. Sem ele a obra pode ser embargada e multada.',
  'habite-se': 'Habite-se é o documento da prefeitura que atesta que a casa foi construída conforme o projeto aprovado e pode ser ocupada. É necessário para averbar a construção e para financiamentos.',
  'averbacao': 'Averbação é registrar a construção na matrícula do imóvel, no cartório. Sem ela, no papel o terreno continua "sem casa", o que atrapalha venda e financiamento.',
  'cno': 'CNO é o Cadastro Nacional de Obras na Receita Federal. Serve para calcular o INSS da obra; a certidão (CND) é exigida para averbar a construção.',
  'cub': 'CUB (Custo Unitário Básico) é um valor de referência do custo por m² de construção, publicado todo mês pelos sindicatos da construção de cada estado. Ajuda a saber se um orçamento está fora da realidade.',
  'bdi': 'BDI (Benefícios e Despesas Indiretas) é o percentual que a empresa soma ao custo para cobrir administração, impostos e lucro. Costuma ficar entre 20% e 30%.',
  'aditivo': 'Aditivo é um acréscimo (ou mudança) no contrato: serviço novo, troca de material ou mais prazo. Peça sempre por escrito, com valor e prazo, antes de autorizar.',
  'medicao': 'Medição é a conferência do que foi realmente executado num período, para pagar só o que está pronto. É a forma mais segura de pagar empreiteiros.',
  'baldrame': 'Viga baldrame é a viga de concreto no nível do chão, sobre a fundação, onde as paredes se apoiam. Precisa ser bem impermeabilizada para evitar umidade subindo nas paredes.',
  'sapata': 'Sapata é um tipo de fundação: uma "base" de concreto armado enterrada que espalha o peso da casa no solo.',
  'estaca': 'Estaca é um tipo de fundação: peças longas de concreto cravadas ou escavadas no solo, usadas quando o terreno firme está mais fundo.',
  'laje': 'Laje é a placa de concreto que forma o teto (e às vezes o piso do andar de cima).',
  'verga': 'Verga e contraverga são pequenas vigas acima e abaixo de portas e janelas. Evitam as trincas diagonais que saem dos cantos das aberturas.',
  'chapisco': 'Chapisco é a primeira camada de argamassa bem rala jogada na parede, para o reboco grudar melhor.',
  'emboco': 'Emboço é a camada de argamassa que regulariza a parede antes do acabamento (pintura ou revestimento).',
  'reboco': 'Reboco é a camada fina de argamassa que deixa a parede lisa para receber a pintura.',
  'contrapiso': 'Contrapiso é a camada de argamassa que nivela o chão antes do piso final. Nas áreas molhadas deve ter caimento para o ralo.',
  'impermeabiliza': 'Impermeabilização é a proteção contra água em banheiros, lajes, baldrames e áreas externas. É barata perto do estrago de uma infiltração: teste com água por 48 h antes de cobrir.',
  'prumo': 'Prumo é a verificação se a parede ou pilar está perfeitamente na vertical.',
  'fck': 'fck é a resistência do concreto (em MPa) pedida no projeto estrutural. Confira na nota fiscal do concreto se é a mesma do projeto.',
  'empreitada': 'Empreitada é quando você contrata o serviço por um preço fechado. Na "empreitada global" o preço inclui material e mão de obra; na "por administração" você paga os custos mais uma taxa.',
  'administracao': 'Obra por administração: você paga os custos reais (material e mão de obra) mais uma taxa ao construtor, geralmente 10% a 20%. Exige acompanhar notas e gastos de perto.',
};

function explicarTermo(q) {
  const k = Object.keys(GLOSSARIO).find(t => new RegExp('\\b' + t).test(q));
  return k ? GLOSSARIO[k] : null;
}

/* ---------- Assistente no modo demonstração (respostas montadas a partir dos números) ---------- */
function responderIA(o, pergunta) {
  const a = analisarIA(o);
  const q = pergunta.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const tem = (...p) => p.some(w => q.includes(w));

  if (tem('o que e', 'o que significa', 'explica', 'significado', 'para que serve')) {
    const t = explicarTermo(q);
    if (t) return t;
  }
  if (tem('pergunt', 'perguntar', 'cobrar do', 'falar com')) {
    const e = o.etapas.find(x => x.progresso > 0 && x.progresso < 100) || o.etapas.find(x => !x.progresso);
    const its = e ? (CHECKLIST_PADRAO[e.nome] || []) : [];
    return `Perguntas para fazer agora${e ? ` (etapa: ${e.nome})` : ''}:\n` +
      [...its.slice(0, 3).map(i => `• ${i}: isso já foi feito/conferido?`),
        '• Qual a próxima etapa e quando começa?',
        '• Há algum serviço fora do contrato que vai virar aditivo?',
        '• Quais materiais preciso comprar nas próximas 2 semanas?'].join('\n');
  }
  if (tem('termin', 'quando', 'prazo', 'atras', 'demor', 'entrega')) {
    if (a.pct >= 100) return 'A obra já está concluída. 🎉';
    return `A obra está em ${pctf(a.pct)}. No ritmo atual, deve terminar em ${fdata(a.dataPrevista)}` +
      (a.atrasoDias > 0 ? `, ${a.atrasoDias} dias depois do prazo (${fdata(o.prazo)}).` : `, dentro do prazo (${fdata(o.prazo)}).`);
  }
  if (tem('orcament', 'cotac', 'proposta', 'caro', 'barato', 'compar')) {
    const orcs = o.orcamentos.filter(x => x.status !== 'descartado');
    if (!orcs.length) return 'Nenhuma cotação cadastrada ainda. Cadastre em "Compras e cotações" e eu comparo com as medidas do projeto.';
    const ord = [...orcs].sort((x, y) => totalOrc(x) - totalOrc(y));
    return ord.map(x => {
      const c = conferirOrcamento(o, x);
      return `• ${x.fornecedor}: ${brl0(c.total)}` + (c.acima.length ? ` — cobra ≈ ${brl0(c.valorAcima)} a mais que o projeto pede` : c.temProjeto ? ' — quantidades de acordo com o projeto' : '');
    }).join('\n') + `\nO mais barato é ${ord[0].fornecedor}. Antes de fechar, confira prazo, forma de pagamento e o que não está incluso.`;
  }
  if (tem('conta', 'boleto', 'vence', 'pagar')) {
    const ab = o.contas.filter(c => c.status === 'aberto').sort((x, y) => String(x.vencimento).localeCompare(String(y.vencimento)));
    if (!ab.length) return 'Você não tem contas em aberto.';
    return `Contas em aberto: ${brl(sum(ab, c => c.valor))}\n` + ab.map(c => `• ${c.descricao}: ${brl(c.valor)}, vence ${fdata(c.vencimento)}${c.vencimento < hoje() ? ' (vencida)' : ''}`).join('\n');
  }
  if (tem('ocorrencia', 'problema', 'defeito', 'fissura', 'trinca', 'vazamento')) {
    const oc = ocorrenciasAbertas(o);
    return oc.length ? oc.map(d => `• ${d.texto}${d.prazo ? ` (prazo ${fdata(d.prazo)})` : ''}`).join('\n') : 'Nenhuma ocorrência em aberto. 👍';
  }
  if (tem('desvio', 'gastando mais', 'acima', 'estour', 'passando')) {
    const d = a.etapas.filter(e => e.gasto > e.esperado * 1.15 + 1000).map(e => `• ${e.nome}: gasto ${brl0(e.gasto)}, esperado ${brl0(e.esperado)} para ${pctf(e.progresso)} pronto`);
    return d.length ? 'Etapas gastando mais que o andamento:\n' + d.join('\n') : 'Nenhuma etapa com gasto fora do esperado. 👍';
  }
  if (tem('custo', 'quanto', 'gast', 'saldo', 'sobra', 'dinheiro', 'final')) {
    return `Você já pagou ${brl0(a.pago)} e ainda tem ${brl0(a.disponivel)} disponíveis do seu limite de ${brl0(a.limite)}. ` +
      `A previsão de custo final é ${brl0(a.eacCliente)} (${a.difOrcamento > 0 ? brl0(a.difOrcamento) + ' acima' : brl0(-a.difOrcamento) + ' abaixo'} do orçamento).`;
  }
  if (tem('etapa', 'falta', 'andamento', 'proxim')) {
    const andam = o.etapas.filter(e => e.progresso > 0 && e.progresso < 100).map(e => `${e.nome} (${pctf(e.progresso)})`);
    const prox = o.etapas.filter(e => !e.progresso).slice(0, 3).map(e => `${e.nome}${e.inicio ? ' em ' + fdataCurta(e.inicio) : ''}`);
    return `Em andamento: ${andam.join(', ') || 'nenhuma'}.\nPróximas: ${prox.join(', ') || 'nenhuma'}.`;
  }
  const t = explicarTermo(q);
  if (t) return t;
  return `A obra está em ${pctf(a.pct)}, com ${brl0(a.pago)} pagos. ` +
    'Pergunte, por exemplo: "o que é ART?", "qual cotação é melhor?", "onde estou gastando mais?", "que perguntas faço ao engenheiro?".';
}

// Resumo da obra em texto, enviado ao Assistente (Claude) junto com a pergunta
function contextoIA(o) {
  const a = analisarIA(o), p = o.plano || {};
  const L = [];
  L.push(`Obra: ${o.nome}. Endereço: ${o.endereco || '—'}. Início ${fdata(o.inicio)}, prazo ${fdata(o.prazo)}. Hoje: ${fdata(hoje())}.`);
  L.push(`Planejamento: terreno ${p.areaTerreno || '?'} m², área construída ${p.areaConstruida || '?'} m², padrão ${(PADROES.find(x => x[0] === p.padrao) || [, '?'])[1]}, sistema ${p.sistema || '?'}. Recursos próprios ${brl0(p.recursosProprios)}, financiamento ${brl0(p.financiamento)}${p.banco ? ' (' + p.banco + ')' : ''}.`);
  L.push(`Orçamento: limite ${brl0(a.limite)}; orçamento por etapas ${brl0(a.previsto)} + reserva ${a.reservaPct}% (${brl0(a.reserva)}). Estimativa pelo m² ${brl0(a.estimativaM2)}.`);
  L.push(`Financeiro: gasto lançado ${brl0(a.gasto)}, pago ${brl0(a.pago)}, contas em aberto ${brl0(a.aPagar)}, disponível ${brl0(a.disponivel)}. Custo final projetado ${brl0(a.eacCliente)}.`);
  L.push(`Andamento: ${pctf(a.pct)}; previsão de término ${fdata(a.dataPrevista)}${a.atrasoDias > 0 ? ` (${a.atrasoDias} dias de atraso)` : ''}.`);
  L.push('Etapas (nome | datas | % | previsto | gasto):');
  a.etapas.forEach(e => L.push(`- ${e.nome} | ${fdata(e.inicio)}–${fdata(e.fim)} | ${pctf(e.progresso)} | ${brl0(e.custoPrevisto)} | ${brl0(e.gasto)}`));
  if (o.contratados.length) { L.push('Profissionais (tipo | nome | contratado c/ aditivos | pago):'); o.contratados.forEach(c => L.push(`- ${c.tipo || ''} | ${c.nome} | ${brl0(totalContratado(c))} | ${brl0(pagoA(o, c))} | ${c.servico || ''}`)); }
  const ab = o.contas.filter(c => c.status === 'aberto');
  if (ab.length) { L.push('Contas a pagar:'); ab.forEach(c => L.push(`- ${c.descricao}: ${brl0(c.valor)} vence ${fdata(c.vencimento)}`)); }
  o.orcamentos.filter(x => x.status !== 'descartado').forEach(x => {
    const c = conferirOrcamento(o, x);
    L.push(`Cotação ${x.fornecedor} (${x.servico || ''}): total ${brl0(c.total)}, prazo ${x.prazoDias || '?'} dias, pagamento: ${x.condicoes || '?'}. Itens: ` +
      c.itens.map(i => `${i.descricao} ${num(i.qtd)} ${i.un} x ${brl(i.unit)}${i.necessario ? ` (projeto pede ~${num(i.necessario, 0)} ${i.un})` : ''}`).join('; '));
  });
  const docs = docsDaObra(o);
  L.push(docs ? `Tipo de obra: ${nomeTipoObra(p.tipoObra)}${p.condominio ? ', em condomínio' : ''}. Documentos obrigatórios que faltam: ${docs.filter(d => d.nivel === 'O' && !d.ok && !d.na).map(d => d.nome).join('; ') || 'nenhum'}.`
    : 'Tipo de obra ainda não informado.');
  const pend = o.compras.filter(x => x.status !== 'entregue');
  if (pend.length) L.push('Compras pendentes: ' + pend.map(x => `${x.item} (${x.status === 'cotar' ? 'a cotar' : 'aguardando entrega ' + fdata(x.previsao)})`).join('; '));
  const oc = ocorrenciasAbertas(o);
  if (oc.length) L.push('Ocorrências em aberto: ' + oc.map(d => d.texto).join(' | '));
  const m = medidas(o);
  if (o.ambientes.length) L.push(`Medidas do projeto: piso ${num(m.piso, 0)} m², paredes ${num(m.parede, 0)} m², revestimento ${num(m.rev, 0)} m², pintura ${num(m.pintura, 0)} m².`);
  if (a.alertas.length) L.push('Alertas automáticos: ' + a.alertas.map(x => x.titulo).join('; '));
  return L.join('\n').slice(0, 18000);
}
