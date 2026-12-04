/* =========================================================
   Motor de cálculo + "IA" de estimativas da obra.
   Hoje roda 100% no navegador com modelos estatísticos
   (regressão do ritmo da obra, custo projetado por etapa e
   conferência de materiais contra as medidas do projeto).
   Depois pode ser ligado a um modelo de linguagem (ex.: Claude).
   ========================================================= */

function progressoGeral(o) {
  const pesoTot = sum(o.etapas, e => e.peso) || 1;
  return sum(o.etapas, e => e.peso * e.progresso) / pesoTot;
}


function resumo(o) {
  const pct = progressoGeral(o);
  const taxa = (+o.taxaAdm || 0) / 100;
  const gasto = sum(o.gastos, g => g.valor);
  const pago = sum(o.pagamentos, p => p.valor);
  const custoComTaxa = gasto * (1 + taxa);
  const previsto = sum(o.etapas, e => e.custoPrevisto) || +o.orcamento || 0;
  const porEtapa = {};
  o.gastos.forEach(g => { porEtapa[g.etapaId || '_'] = (porEtapa[g.etapaId || '_'] || 0) + (+g.valor || 0); });
  const porCategoria = {};
  o.gastos.forEach(g => { porCategoria[g.categoria] = (porCategoria[g.categoria] || 0) + (+g.valor || 0); });
  return {
    pct, taxa, gasto, pago, custoComTaxa, previsto, orcamentoCliente: previsto * (1 + taxa),
    saldo: pago - custoComTaxa, porEtapa, porCategoria,
  };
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

function conferenciaMateriais(o) {
  const m = medidas(o);
  const nec = {
    piso: m.piso * 1.10,                 // +10% de perda
    revestimento: m.rev * 1.10,          // +10% de perda
    tinta: m.pintura * 2 / 10,           // 2 demãos, ~10 m²/L por demão
    argamassa: (m.piso + m.rev) * 5 / 20, // ~5 kg/m², saco de 20 kg
    rejunte: (m.piso + m.rev) * 0.3,     // ~0,3 kg/m²
  };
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

/* ---------- Estimativas principais ---------- */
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
  if (ritmo <= 0.01) ritmo = r.pct / decorridos; // fallback: média desde o início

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
    const esperado = prev * p / 100;
    return { ...e, gasto, proj, esperado, desvio: gasto - esperado };
  });
  eac += r.porEtapa['_'] || 0;
  const eacCliente = eac * (1 + r.taxa);
  const difOrcamento = eacCliente - r.orcamentoCliente;

  // Confiança: quanto mais histórico e avanço, mais confiável
  const conf = Math.min(95, Math.round(30 + hist.length * 5 + r.pct * 0.4));

  // Alertas
  const alertas = [];
  if (atrasoDias != null && atrasoDias > 7)
    alertas.push({ nivel: 'alto', titulo: `Previsão de atraso de ${atrasoDias} dias`, texto: `No ritmo atual (${num(ritmo * 7)}% por semana) a obra termina em ${fdata(dataPrevista)}, depois do prazo de ${fdata(o.prazo)}. Para cumprir o prazo seria preciso avançar ${num((ritmoNecessario || 0) * 7)}% por semana.` });
  if (difOrcamento > r.orcamentoCliente * 0.03)
    alertas.push({ nivel: 'alto', titulo: `Custo final pode passar do orçamento em ${brl(difOrcamento)}`, texto: `Projeção de custo total (com taxa de administração): ${brl(eacCliente)} contra orçamento de ${brl(r.orcamentoCliente)}.` });
  etapas.forEach(e => {
    if (e.progresso < 100 && e.gasto > e.esperado * 1.15 + 1000 && e.gasto > 0)
      alertas.push({ nivel: 'medio', titulo: `${e.nome}: gasto acima do andamento`, texto: `Já foram gastos ${brl(e.gasto)} (${pctf(e.custoPrevisto ? e.gasto / e.custoPrevisto * 100 : 0)} do previsto), mas a etapa está em ${pctf(e.progresso)}. Pode ser compra antecipada de material — vale pedir as notas ao construtor.` });
    if (e.progresso >= 100 && e.gasto > e.custoPrevisto * 1.05)
      alertas.push({ nivel: 'medio', titulo: `${e.nome}: concluída acima do previsto`, texto: `Custou ${brl(e.gasto)} contra ${brl(e.custoPrevisto)} previstos (+${brl(e.gasto - e.custoPrevisto)}).` });
  });
  const mats = conferenciaMateriais(o);
  mats.filter(m => m.status === 'excesso').forEach(m =>
    alertas.push({ nivel: 'alto', titulo: `${m.nome}: compra acima do necessário`, texto: `Pelo projeto são necessários ~${num(m.necessario)} ${m.un} (já com perdas), mas foram comprados ${num(m.comprado)} ${m.un}. Excedente de ${num(m.excedente)} ${m.un} ≈ ${brl(m.valorExcedente)}.` }));
  if (r.saldo < -1000)
    alertas.push({ nivel: 'info', titulo: 'Custos acima do que foi pago', texto: `Os gastos lançados (com taxa) somam ${brl(r.custoComTaxa)} e você pagou ${brl(r.pago)}. Diferença: ${brl(-r.saldo)}.` });
  if (r.saldo > 1000)
    alertas.push({ nivel: 'info', titulo: 'Você tem saldo adiantado', texto: `Você pagou ${brl(r.saldo)} a mais do que os gastos lançados até agora (com taxa). Esse valor deve ser abatido nas próximas parcelas.` });
  if (!alertas.length) alertas.push({ nivel: 'ok', titulo: 'Tudo dentro do esperado', texto: 'Ritmo, custos e materiais estão coerentes com o projeto.' });

  return { ...r, ritmo, diasRestantes, dataPrevista, atrasoDias, ritmoNecessario, eac, eacCliente, difOrcamento, conf, etapas, alertas, mats, hist };
}

/* ---------- Assistente (perguntas em linguagem natural) ---------- */
function responderIA(o, pergunta) {
  const a = analisarIA(o);
  const q = pergunta.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const tem = (...p) => p.some(w => q.includes(w));

  if (tem('termin', 'quando', 'prazo', 'atras', 'tempo', 'demor', 'falta quanto tempo', 'entrega')) {
    if (a.pct >= 100) return 'A obra já está 100% concluída. 🎉';
    let t = `A obra está em ${pctf(a.pct)}. No ritmo atual de ${num(a.ritmo * 7)}% por semana, faltam cerca de ${a.diasRestantes} dias — previsão de término em ${fdata(a.dataPrevista)}.`;
    if (a.atrasoDias > 0) t += ` Isso é ${a.atrasoDias} dias depois do prazo combinado (${fdata(o.prazo)}). Para cumprir o prazo, o ritmo precisaria subir para ${num(a.ritmoNecessario * 7)}% por semana.`;
    else if (a.atrasoDias != null) t += ` Está dentro do prazo combinado (${fdata(o.prazo)}).`;
    return t + ` (confiança da estimativa: ${a.conf}%)`;
  }
  if (tem('material', 'piso', 'porcelanato', 'tinta', 'revest', 'argamassa', 'rejunte', 'sobr', 'excesso', 'comprou')) {
    return a.mats.map(m => {
      if (m.status === 'sem-compra') return `• ${m.nome}: necessário ~${num(m.necessario)} ${m.un}; ainda não comprado.`;
      const s = { excesso: '⚠️ acima do necessário', ok: '✅ dentro do esperado', parcial: 'compra parcial', 'sem-medida': 'sem medidas no projeto para comparar' }[m.status];
      return `• ${m.nome}: necessário ~${num(m.necessario)} ${m.un}, comprado ${num(m.comprado)} ${m.un} — ${s}${m.status === 'excesso' ? ` (≈ ${brl(m.valorExcedente)} a mais)` : ''}.`;
    }).join('\n');
  }
  if (tem('pag', 'saldo', 'devo', 'deve', 'paguei', 'parcela')) {
    return `Você pagou ${brl(a.pago)} em ${o.pagamentos.length} pagamentos. Os gastos lançados somam ${brl(a.gasto)} + taxa de administração de ${pctf(a.taxa * 100)} = ${brl(a.custoComTaxa)}. ` +
      (a.saldo >= 0 ? `Você tem ${brl(a.saldo)} adiantados.` : `Há ${brl(-a.saldo)} de custos ainda não cobertos pelos pagamentos.`);
  }
  if (tem('custo', 'quanto', 'valor', 'gast', 'orcamento', 'preco', 'final', 'total')) {
    return `Até agora a obra custou ${brl(a.custoComTaxa)} (com taxa). A IA projeta custo final de ${brl(a.eacCliente)} contra orçamento de ${brl(a.orcamentoCliente)} — ` +
      (a.difOrcamento > 0 ? `${brl(a.difOrcamento)} acima do orçado.` : `${brl(-a.difOrcamento)} abaixo do orçado.`) +
      ` Ainda devem ser gastos cerca de ${brl(Math.max(0, a.eacCliente - a.custoComTaxa))}.`;
  }
  if (tem('etapa', 'fase', 'feito', 'falta', 'andamento', 'progresso')) {
    const feitas = a.etapas.filter(e => e.progresso >= 100).map(e => e.nome);
    const andam = a.etapas.filter(e => e.progresso > 0 && e.progresso < 100).map(e => `${e.nome} (${pctf(e.progresso)})`);
    const nao = a.etapas.filter(e => !e.progresso).map(e => e.nome);
    return `Concluídas: ${feitas.join(', ') || 'nenhuma'}.\nEm andamento: ${andam.join(', ') || 'nenhuma'}.\nNão iniciadas: ${nao.join(', ') || 'nenhuma'}.`;
  }
  if (tem('alerta', 'problema', 'risco', 'atencao', 'cuidado')) {
    return a.alertas.map(x => `• ${x.titulo}`).join('\n');
  }
  return `Resumo: obra em ${pctf(a.pct)}, custo até agora ${brl(a.custoComTaxa)}, previsão de término ${a.dataPrevista ? fdata(a.dataPrevista) : '—'} e custo final estimado ${brl(a.eacCliente)}.\n` +
    'Você pode perguntar, por exemplo: "quando termina?", "quanto ainda vou gastar?", "comprou material demais?", "qual meu saldo?", "o que falta fazer?".';
}
