/* =====================================================================
   Os 9 módulos da plataforma + Início
   ===================================================================== */
const dados = pares => `<dl class="dados">${pares.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v || '<span class="muted">—</span>'}</dd>`).join('')}</dl>`;
const editar = (form, o, rot = 'Editar', id = '') => `<button class="btn sec sm" data-act="form" data-form="${form}" data-obra="${o.id}" ${id ? `data-id="${id}"` : ''}>${rot}</button>`;
const nomePadrao = k => (PADROES.find(p => p[0] === k) || [, ''])[1];

function tagConta(c) {
  if (c.status === 'pago') return tag('✓ Paga', 'ok');
  if (!c.vencimento) return tag('Em aberto');
  const d = dias(hoje(), c.vencimento);
  if (d < 0) return tag(`⛔ Vencida há ${-d} dia${-d > 1 ? 's' : ''}`, 'bad');
  if (d === 0) return tag('⚠️ Vence hoje', 'warn');
  if (d <= 7) return tag(`⚠️ Vence em ${d} dia${d > 1 ? 's' : ''}`, 'warn');
  return tag('Em aberto');
}
const tagEtapa = e => { const [c, t] = statusEtapa(e); return tag((c === 'ok' ? '✓ ' : c === 'bad' ? '⛔ ' : '') + t, c); };

/* ---------- Início ---------- */
function modInicio(o) {
  const a = analisarIA(o), p = o.plano || {};
  const prox = o.contas.filter(c => c.status === 'aberto').sort((x, y) => String(x.vencimento).localeCompare(String(y.vencimento)))[0];
  const atual = o.etapas.find(e => e.progresso > 0 && e.progresso < 100) || o.etapas.find(e => !e.progresso);
  const rd = resumoDocs(o);
  const ultimo = [...o.diario].sort((x, y) => y.data.localeCompare(x.data))[0];
  const st = {
    planejamento: p.areaConstruida ? `${num(p.areaConstruida)} m² · ${nomePadrao(p.padrao) || 'padrão?'}` : 'Complete o planejamento',
    orcamento: `${brl0(a.previsto + a.reserva)} de ${brl0(a.limite)}`,
    financeiro: `${o.contas.filter(c => c.status === 'aberto').length} conta(s) a pagar`,
    cronograma: atual ? `Agora: ${atual.nome}` : 'Sem etapas',
    compras: `${o.compras.filter(x => x.status === 'cotar').length} a cotar · ${o.compras.filter(x => x.status === 'comprado').length} a receber`,
    contratos: `${o.contratados.length} profissional(is)`,
    diario: ultimo ? `Último registro: ${fdata(ultimo.data)}` : 'Nenhum registro',
    documentos: rd ? `Obrigatórios: ${rd.ok} de ${rd.total}` : 'Escolha o tipo de obra',
    assistente: 'Pergunte o que quiser',
  };
  return `
  <div class="cab"><div><h1 tabindex="-1" id="titulo">${esc(o.nome)}</h1><p>${esc(o.endereco || '')}</p></div></div>
  <div class="kpis">
    ${kpi('Andamento', pctf(a.pct), a.dataPrevista ? `Previsão: ${fdata(a.dataPrevista)}` : '', a.atrasoDias > 7 ? 'bad' : '')}
    ${kpi('Já pago', brl0(a.pago), `de ${brl0(a.limite)}`)}
    ${kpi('Disponível', brl0(a.disponivel), 'do seu limite', a.disponivel < a.aPagar ? 'bad' : 'ok')}
    ${kpi('Próxima conta', prox ? brl0(prox.valor) : '—', prox ? `${fdata(prox.vencimento)} · ${esc(prox.descricao)}` : 'Nada a pagar', prox && prox.vencimento < hoje() ? 'bad' : '')}
  </div>
  <section class="card" aria-labelledby="h-atencao"><div class="card-h"><h2 id="h-atencao">Precisa da sua atenção</h2>${a.alertas.length > 4 ? `<a href="#/obra/${o.id}/assistente">Ver todos (${a.alertas.length})</a>` : ''}</div>
    ${alertasHtml(o, a.alertas.slice(0, 4))}</section>
  <h2>Módulos</h2>
  <div class="modulos">${MODULOS.map(([k, n, ic, nome]) => `<a class="modulo" href="#/obra/${o.id}/${k}">
    <span class="topo"><span class="ic" aria-hidden="true">${ic}</span></span><b>${nome}</b><span class="s">${st[k]}</span></a>`).join('')}</div>`;
}

/* ---------- 01 Planejamento ---------- */
let iaProjeto = {}; // medidas lidas pela IA aguardando confirmação
function modPlanejamento(o) {
  const p = o.plano || {}, m = medidas(o), lida = iaProjeto[o.id];
  const rd = resumoDocs(o);
  const recursos = (+p.recursosProprios || 0) + (+p.financiamento || 0);
  return cab('planejamento', 'O ponto de partida: onde, como e com quanto você vai construir.') + `
  <div class="cols">
    <section class="card"><div class="card-h"><h2>Dados da obra</h2>${editar('obra', o)}</div>
      ${dados([['Nome', esc(o.nome)], ['Endereço', esc(o.endereco)], ['Início', fdata(o.inicio)], ['Entrega prevista', fdata(o.prazo)]])}</section>
    <section class="card"><div class="card-h"><h2>Terreno e construção</h2>${editar('plano', o)}</div>
      ${dados([['Tipo de obra', nomeTipoObra(p.tipoObra) + (p.condominio ? ' · em condomínio' : '')], ['Terreno', p.areaTerreno ? num(p.areaTerreno) + ' m²' : ''], ['Área a construir', p.areaConstruida ? num(p.areaConstruida) + ' m²' : ''],
        ['Padrão de acabamento', nomePadrao(p.padrao)], ['Sistema construtivo', esc(p.sistema)]])}</section>
  </div>
  <div class="cols">
    <section class="card"><div class="card-h"><h2>Recursos</h2>${editar('recursos', o)}</div>
      ${dados([['Recursos próprios', p.recursosProprios ? brl0(p.recursosProprios) : ''], ['Financiamento', p.financiamento ? brl0(p.financiamento) + (p.banco ? ` · ${esc(p.banco)}` : '') : ''],
        ['Total disponível', recursos ? `<b>${brl0(recursos)}</b>` : '']])}</section>
    <section class="card"><div class="card-h"><h2>Documentação</h2><a class="btn sec sm" href="#/obra/${o.id}/documentos">Abrir</a></div>
      ${rd ? `<p>${rd.ok} de ${rd.total} documentos obrigatórios guardados.</p>${barra(rd.total ? rd.ok / rd.total * 100 : 100, rd.ok === rd.total ? 'ok' : '')}`
        : '<p class="muted">Escolha o tipo de obra para ver quais documentos ela precisa.</p>'}</section>
  </div>
  <section class="card"><div class="card-h"><h2>Projeto e medidas</h2>
    <div class="acoes">${o.projetoPdf ? linkArq(o.projetoPdf, 'Abrir projeto') + `<button class="btn prim sm" data-act="ia-projeto" data-obra="${o.id}">✦ Ler medidas com a IA</button>` : ''}
      ${editar('projeto', o, o.projetoPdf ? 'Trocar PDF' : 'Enviar projeto (PDF)')}</div></div>
    ${!o.projetoPdf && !o.ambientes.length ? `<p class="muted">Envie o projeto em PDF e a IA lê as medidas de cada cômodo. Com elas, o site confere as quantidades dos orçamentos.</p>` : ''}
    ${lida ? `<div class="dica"><b>A IA encontrou ${lida.ambientes.length} cômodo(s)${lida.simulado ? ' (simulação)' : ''}.</b> Confira antes de salvar.
      <ul class="lista" style="margin-top:.5rem">${lida.ambientes.map(x => `<li><span class="princ"><span class="tit">${esc(x.nome)}</span><span class="sub">${num(x.comp, 2)} × ${num(x.larg, 2)} m · pé-direito ${num(x.pe, 2)} m</span></span><span class="val">${num(x.comp * x.larg, 1)} m²</span></li>`).join('')}</ul>
      ${lida.observacoes ? `<p class="pequeno">${esc(lida.observacoes)}</p>` : ''}
      <div class="acoes"><button class="btn prim sm" data-act="ia-projeto-salvar" data-modo="adicionar" data-obra="${o.id}">Salvar medidas</button>
        ${o.ambientes.length ? `<button class="btn sec sm" data-act="ia-projeto-salvar" data-modo="substituir" data-obra="${o.id}">Substituir as atuais</button>` : ''}
        <button class="btn sec sm" data-act="ia-projeto-descartar" data-obra="${o.id}">Descartar</button></div></div>` : ''}
    ${o.ambientes.length ? `<p><b>${o.ambientes.length} cômodos</b> · piso ${num(m.piso, 1)} m² · paredes ${num(m.parede, 0)} m² · revestimento ${num(m.rev, 1)} m²</p>
      <details><summary class="link">Ver cômodos</summary>
        <ul class="lista">${o.ambientes.map(x => `<li><span class="princ"><span class="tit">${esc(x.nome)}</span><span class="sub">${num(x.comp, 2)} × ${num(x.larg, 2)} m${x.acabPiso ? ' · ' + esc(x.acabPiso) : ''}</span></span><span class="val">${num(x.comp * x.larg, 1)} m²</span><span class="lado">${btnEditar('ambiente', o, x.id)}</span></li>`).join('')}</ul>
      </details>` : ''}
    <div class="acoes" style="margin-top:.75rem">${btnNovo('ambiente', 'Cômodo', o).replace('btn prim', 'btn sec sm')}</div>
  </section>
  <section class="card"><h2>Zona de cuidado</h2><p class="muted">Excluir apaga a obra e todos os registros, fotos e documentos.</p>
    <button class="btn perigo" data-act="excluir-obra" data-obra="${o.id}">Excluir obra</button></section>`;
}

/* ---------- 02 Orçamento ---------- */
function modOrcamento(o) {
  const a = resumo(o), p = o.plano || {}, total = a.previsto + a.reserva, folga = a.limite - total;
  const m2 = +p.valorM2 || CUB_REF[p.padrao] || CUB_REF.normal;
  return cab('orcamento', 'Quanto a obra deve custar, etapa por etapa, e quanto você pode investir.', editar('limite', o, 'Ajustar limite e reserva')) + `
  <div class="kpis">
    ${kpi('Estimativa inicial', a.estimativaM2 ? brl0(a.estimativaM2) : '—', a.estimativaM2 ? `${num(p.areaConstruida)} m² × ${brl0(m2)}/m²` : 'Informe a área no Planejamento')}
    ${kpi('Limite de investimento', brl0(a.limite), a.recursos ? 'recursos + financiamento' : '')}
    ${kpi('Orçamento + reserva', brl0(total), `reserva de ${a.reservaPct}% (${brl0(a.reserva)})`)}
    ${kpi(folga >= 0 ? 'Folga' : 'Acima do limite', brl0(Math.abs(folga)), folga >= 0 ? 'dentro do limite' : 'reveja o orçamento', folga >= 0 ? 'ok' : 'bad')}
  </div>
  <section class="card"><div class="card-h"><h2>Orçamento por etapa</h2>${btnNovo('etapa', 'Etapa', o).replace('btn prim', 'btn sec sm')}</div>
    ${o.etapas.length ? `<ul class="lista">${o.etapas.map(e => `<li><span class="princ"><span class="tit">${esc(e.nome)}</span>
      <span class="sub">Material ${brl0(e.custoMaterial)} · Mão de obra ${brl0(e.custoMao)}</span></span>
      <span class="val">${brl0(e.custoPrevisto)}<small>${pctf(total ? e.custoPrevisto / total * 100 : 0)}</small></span><span class="lado">${btnEditar('etapa', o, e.id)}</span></li>`).join('')}
      <li><span class="princ"><span class="tit">Reserva para imprevistos</span><span class="sub">${a.reservaPct}% sobre as etapas</span></span><span class="val">${brl0(a.reserva)}</span><span class="lado">${btnEditar('limite', o, '', 'Ajustar reserva')}</span></li></ul>
      <div class="total"><span>Total · material ${brl0(a.material)} · mão de obra ${brl0(a.mao)}</span><span>${brl0(total)}</span></div>`
      : vazio('🧮', 'Nenhuma etapa ainda.', btnNovo('etapa', 'Etapa', o))}
  </section>
  <div class="dica">💡 A estimativa inicial usa um valor médio de m² para o padrão escolhido (referência CUB). Ela serve para conferir se o orçamento detalhado está realista.</div>`;
}

/* ---------- 03 Financeiro ---------- */
function modFinanceiro(o, sub = 'contas') {
  const a = analisarIA(o);
  const subs = [['contas', 'Contas a pagar'], ['despesas', 'Despesas'], ['pagamentos', 'Pagamentos'], ['comparar', 'Orçado × gasto'], ['previsao', 'Previsão']];
  if (!subs.some(s => s[0] === sub)) sub = 'contas';
  const botao = { contas: btnNovo('conta', 'Conta a pagar', o), despesas: btnNovo('gasto', 'Despesa', o), pagamentos: btnNovo('pagamento', 'Pagamento', o) }[sub] || '';
  let corpo = '';
  if (sub === 'contas') {
    const cs = [...o.contas].sort((x, y) => (x.status === 'pago') - (y.status === 'pago') || String(x.vencimento).localeCompare(String(y.vencimento)));
    corpo = `<section class="card">${cs.length ? `<ul class="lista">${cs.map(c => `<li class="${c.status === 'pago' ? 'feito' : ''}">
      <span class="data">${fdataCurta(c.vencimento)}</span>
      <span class="princ"><span class="tit">${esc(c.descricao)}</span><span class="sub">${esc(c.favorecido || nomeContratado(o, c.contratadoId))} ${tagConta(c)}</span></span>
      <span class="val">${brl(c.valor)}</span>
      <span class="lado">${c.status !== 'pago' ? `<button class="btn prim sm" data-act="form" data-form="pagarConta" data-obra="${o.id}" data-id="${c.id}">Pagar</button>` : ''}
        ${c.linhaDigitavel && c.status !== 'pago' ? `<button class="icone" data-act="copiar" data-texto="${esc(soDig(c.linhaDigitavel))}" aria-label="Copiar código do boleto" title="Copiar código do boleto">📋</button>` : ''}
        ${c.arquivo ? `<button class="icone" data-act="abrir-arq" data-p="${esc(c.arquivo)}" aria-label="Ver boleto" title="Ver boleto">📎</button>` : ''}
        ${btnEditar('conta', o, c.id)}</span></li>`).join('')}</ul>
      <div class="total"><span>Em aberto</span><span>${brl(a.aPagar)}</span></div>`
      : vazio('🧾', 'Cadastre boletos e parcelas para ser avisado antes do vencimento.', btnNovo('conta', 'Conta a pagar', o))}</section>`;
  } else if (sub === 'despesas') {
    const cat = filtros.cat || '';
    const gs = [...o.gastos].filter(g => !cat || g.categoria === cat).sort((x, y) => y.data.localeCompare(x.data));
    corpo = `<div class="filtros" role="group" aria-label="Filtrar por categoria">${[['', 'Todas'], ...CATEGORIAS.map(c => [c, c])].map(([k, l]) => `<button class="chip" data-act="filtro" data-f="cat" data-v="${esc(k)}" aria-pressed="${cat === k}">${l}</button>`).join('')}</div>
    <section class="card">${gs.length ? `<ul class="lista">${gs.map(g => `<li><span class="data">${fdataCurta(g.data)}</span>
      <span class="princ"><span class="tit">${esc(g.descricao)}</span><span class="sub">${esc(g.categoria)}${g.etapaId ? ' · ' + esc(nomeEtapa(o, g.etapaId)) : ''}</span></span>
      <span class="val">${brl(g.valor)}</span><span class="lado">${g.arquivo ? `<button class="icone" data-act="abrir-arq" data-p="${esc(g.arquivo)}" aria-label="Ver nota" title="Ver nota">📎</button>` : ''}${btnEditar('gasto', o, g.id)}</span></li>`).join('')}</ul>
      <div class="total"><span>Total${cat ? ' em ' + esc(cat) : ''}</span><span>${brl(sum(gs, g => g.valor))}</span></div>`
      : vazio('🧾', 'Nenhuma despesa lançada.', btnNovo('gasto', 'Despesa', o))}</section>`;
  } else if (sub === 'pagamentos') {
    const ps = [...o.pagamentos].sort((x, y) => y.data.localeCompare(x.data));
    corpo = `<section class="card">${ps.length ? `<ul class="lista">${ps.map(p => `<li><span class="data">${fdataCurta(p.data)}</span>
      <span class="princ"><span class="tit">${esc(p.descricao || 'Pagamento')}</span><span class="sub">${esc(nomeContratado(o, p.contratadoId) || '—')} · ${esc(p.forma)}</span></span>
      <span class="val">${brl(p.valor)}</span><span class="lado">${p.arquivo ? `<button class="icone" data-act="abrir-arq" data-p="${esc(p.arquivo)}" aria-label="Ver comprovante" title="Ver comprovante">📎</button>` : ''}${btnEditar('pagamento', o, p.id)}</span></li>`).join('')}</ul>
      <div class="total"><span>Total pago</span><span>${brl(a.pago)}</span></div>`
      : vazio('💸', 'Nenhum pagamento registrado.', btnNovo('pagamento', 'Pagamento', o))}</section>`;
  } else if (sub === 'comparar') {
    const max = Math.max(1, ...o.etapas.map(e => Math.max(+e.custoPrevisto || 0, a.porEtapa[e.id] || 0)));
    corpo = `<section class="card"><h2>Orçado × gasto por etapa</h2><div class="comparar">${o.etapas.map(e => {
      const g = a.porEtapa[e.id] || 0, dif = g - (+e.custoPrevisto || 0);
      return `<div class="lin"><span>${esc(e.nome)}</span><span class="duas"><span class="barra prev"><span style="width:${(+e.custoPrevisto || 0) / max * 100}%"></span></span><span class="barra ${dif > 0 ? 'bad' : ''}"><span style="width:${g / max * 100}%"></span></span></span>
        <span class="pequeno" style="text-align:right">${brl0(g)} de ${brl0(e.custoPrevisto)}${dif > 0 ? `<br>${tag('+' + brl0(dif), 'bad')}` : ''}</span></div>`;
    }).join('')}</div><div class="legenda"><span><i style="background:#cbd5e1"></i>Orçado</span><span><i style="background:var(--brand)"></i>Gasto</span><span><i style="background:var(--bad)"></i>Acima do orçado</span></div></section>`;
  } else {
    const pv = previsaoDesembolso(o), max = Math.max(1, ...pv.map(x => x.estimado));
    corpo = `<section class="card"><h2>Quanto vai sair nos próximos meses</h2>
      <div class="colunas" role="img" aria-label="Previsão de desembolso: ${pv.map(x => `${fmes(x.mes)} ${brl0(x.estimado)}`).join(', ')}">${pv.map(x => `<div class="col"><span class="v">${brl0(x.estimado / 1000)}k</span>
        <div class="pilha" style="height:${x.estimado / max * 100}%"><span class="a" style="height:${x.estimado ? x.agendado / x.estimado * 100 : 0}%"></span><span class="e" style="flex:1"></span></div><span>${fmes(x.mes)}</span></div>`).join('')}</div>
      <div class="legenda"><span><i style="background:var(--brand)"></i>Contas já cadastradas</span><span><i style="background:#f6c9a8"></i>Estimativa pelo cronograma</span></div>
      <ul class="lista" style="margin-top:1rem">${pv.map(x => `<li><span class="princ"><span class="tit">${fmes(x.mes)}</span><span class="sub">${brl0(x.agendado)} em contas cadastradas</span></span><span class="val">${brl0(x.estimado)}</span></li>`).join('')}</ul></section>`;
  }
  return cab('financeiro', 'Tudo o que entra e sai do seu bolso na obra.', botao) + `
  <div class="kpis">
    ${kpi('Disponível', brl0(a.disponivel), `do limite de ${brl0(a.limite)}`, a.disponivel < a.aPagar ? 'bad' : 'ok')}
    ${kpi('Já pago', brl0(a.pago), `${o.pagamentos.length} pagamento(s)`)}
    ${kpi('A pagar', brl0(a.aPagar), `${o.contas.filter(c => c.status === 'aberto').length} conta(s)`)}
    ${kpi('Despesas lançadas', brl0(a.gasto), `orçado ${brl0(a.previsto)}`)}
  </div>${subnav(o, 'financeiro', subs, sub)}${corpo}`;
}

/* ---------- 04 Cronograma ---------- */
function modCronograma(o) {
  const a = analisarIA(o), hj = hoje();
  const atrasadas = o.etapas.filter(e => statusEtapa(e)[0] === 'bad');
  const proximas = o.etapas.filter(e => e.progresso < 100 && ((e.inicio && e.inicio <= addDias(hj, 30)) || e.progresso > 0)).slice(0, 5);
  const ini = [o.inicio, ...o.etapas.map(e => e.inicio)].filter(Boolean).sort()[0] || hj;
  const fim = [o.prazo, a.dataPrevista, ...o.etapas.map(e => e.fim)].filter(Boolean).sort().pop() || addDias(hj, 180);
  const tot = Math.max(1, dias(ini, fim)), X = d => Math.min(100, Math.max(0, dias(ini, d) / tot * 100));
  return cab('cronograma', 'As etapas da obra, as datas e o que vem a seguir.', btnNovo('etapa', 'Etapa', o)) + `
  <div class="kpis">
    ${kpi('Andamento geral', pctf(a.pct), `${o.etapas.filter(e => e.progresso >= 100).length} de ${o.etapas.length} etapas prontas`)}
    ${kpi('Previsão de término', fdata(a.dataPrevista), a.atrasoDias > 0 ? `${a.atrasoDias} dias após o prazo` : `prazo: ${fdata(o.prazo)}`, a.atrasoDias > 7 ? 'bad' : 'ok')}
    ${kpi('Etapas atrasadas', atrasadas.length, atrasadas.map(e => e.nome).join(', ') || 'nenhuma', atrasadas.length ? 'bad' : 'ok')}
  </div>
  <section class="card"><h2>Próximas atividades</h2>
    ${proximas.length ? `<ul class="lista">${proximas.map(e => `<li><span class="princ"><span class="tit">${esc(e.nome)}</span><span class="sub">${fdata(e.inicio)} a ${fdata(e.fim)}</span></span>${tagEtapa(e)}<span class="val">${pctf(e.progresso)}</span></li>`).join('')}</ul>` : '<p class="muted">Nada programado para os próximos 30 dias.</p>'}</section>
  ${o.etapas.length ? `<section class="card"><h2>Linha do tempo</h2>
    <div class="gantt" role="img" aria-label="Linha do tempo das etapas. Os detalhes estão na lista abaixo.">
      ${o.etapas.map(e => { const c = statusEtapa(e)[0]; return `<div class="linha"><span>${esc(e.nome)}</span><div class="trilho">
        ${e.inicio && e.fim ? `<div class="bloco ${c}" style="left:${X(e.inicio)}%;width:${Math.max(1.5, X(e.fim) - X(e.inicio))}%"><span style="width:${e.progresso}%"></span></div>` : ''}
        <div class="hoje" style="left:${X(hj)}%"></div></div></div>`; }).join('')}
      <div class="linha"><span></span><div class="escala"><span>${fdataCurta(ini)}</span><span>hoje</span><span>${fdataCurta(fim)}</span></div></div>
    </div></section>` : ''}
  <section class="card"><div class="card-h"><h2>Etapas</h2>${o.checklist.length ? '' : `<button class="btn sec sm" data-act="ck-sugerir" data-obra="${o.id}">Incluir checklist sugerido</button>`}</div>
    ${o.etapas.length ? o.etapas.map(e => {
      const ck = o.checklist.filter(c => c.etapaId === e.id), sug = (CHECKLIST_PADRAO[e.nome] || []).filter(s => !ck.some(c => c.item === s));
      return `<details class="etapa" ${etapaAberta === e.id ? 'open' : ''} data-etapa="${e.id}"><summary>
        <span class="princ"><span class="tit" style="font-weight:600">${esc(e.nome)}</span><br><span class="sub muted pequeno">${fdata(e.inicio)} a ${fdata(e.fim)}${ck.length ? ` · conferidos ${ck.filter(c => c.status === 'ok').length}/${ck.length}` : ''}</span></span>
        ${tagEtapa(e)}<span class="prog"><b>${pctf(e.progresso)}</b>${barra(e.progresso, e.progresso >= 100 ? 'ok' : '')}</span></summary>
        <div class="corpo-etapa">
          ${abasEtapa(o, e)}
          <div role="tabpanel" id="pn-and-${e.id}" aria-labelledby="ab-and-${e.id}" ${abaEtapa[e.id] === 'fotos' ? 'hidden' : ''} class="painel-etapa">
          <div><label for="av-${e.id}">Quanto desta etapa está pronto?</label>
            <div class="avanco"><input id="av-${e.id}" type="range" min="0" max="100" step="5" value="${e.progresso}" data-etapa-range>
              <output for="av-${e.id}">${e.progresso}%</output>
              <button class="btn prim sm" data-act="etapa-avanco" data-obra="${o.id}" data-id="${e.id}">📷 Confirmar com fotos</button>
              ${btnEditar('etapa', o, e.id, 'Editar etapa')}</div>
            <p class="dica-campo">O novo percentual só vale com foto. Ela fica guardada com a data e a hora da confirmação.</p></div>
          <div><h3>O que conferir</h3>
            ${ck.length ? `<ul class="checklist">${ck.map(c => `<li class="${c.status}"><span class="txt">${esc(c.item)}${c.observacao ? `<small>${esc(c.observacao)}</small>` : ''}</span>
              <span class="escolha" role="group" aria-label="Situação">${[['ok', '✓ OK'], ['problema', '⚠ Problema'], ['pendente', 'Pendente']].map(([s, l]) => `<button class="${s}" aria-pressed="${c.status === s}" data-act="ck" data-st="${s}" data-obra="${o.id}" data-id="${c.id}">${l}</button>`).join('')}</span>
              ${btnX(o, 'checklist', c.id, 'Excluir item')}</li>`).join('')}</ul>` : '<p class="muted">Nenhum item.</p>'}
            <div class="acoes" style="margin-top:.5rem">
              ${sug.length ? `<button class="btn sec sm" data-act="ck-sugerir" data-obra="${o.id}" data-id="${e.id}">+ ${sug.length} sugerido(s)</button>` : ''}
              <button class="btn sec sm" data-act="form" data-form="ckItem" data-obra="${o.id}" data-etapa="${e.id}">+ Item</button></div></div>
          </div>
          ${painelFotosAvanco(o, e)}
        </div></details>`;
    }).join('') : vazio('📅', 'Nenhuma etapa cadastrada.', btnNovo('etapa', 'Etapa', o))}</section>`;
}

/* ---------- Abas de cada etapa: andamento | fotos do avanço ---------- */
const abaEtapa = {}; // etapaId → 'andamento' | 'fotos'
const fdataHora = s => { const d = new Date(s); return isNaN(d) ? '—' : `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; };
const avancosDe = (o, e) => (o.avancos || []).filter(a => a.etapaId === e.id).sort((x, y) => String(y.confirmadoEm).localeCompare(String(x.confirmadoEm)));

function abasEtapa(o, e) {
  const f = abaEtapa[e.id] === 'fotos', n = avancosDe(o, e).length;
  const aba = (k, sel, rot) => `<button type="button" role="tab" id="ab-${k}-${e.id}" aria-controls="pn-${k}-${e.id}" aria-selected="${sel}" tabindex="${sel ? 0 : -1}"
    data-act="aba-etapa" data-aba="${k === 'and' ? 'andamento' : 'fotos'}" data-id="${e.id}">${rot}</button>`;
  return `<div class="abas" role="tablist" aria-label="${esc(e.nome)}">${aba('and', !f, 'Andamento')}${aba('fot', f, `📷 Fotos do avanço${n ? ` (${n})` : ''}`)}</div>`;
}

function painelFotosAvanco(o, e) {
  const regs = avancosDe(o, e);
  return `<div role="tabpanel" id="pn-fot-${e.id}" aria-labelledby="ab-fot-${e.id}" ${abaEtapa[e.id] === 'fotos' ? '' : 'hidden'} class="painel-etapa">
    <div class="card-h"><p class="muted" style="margin:0">Cada foto comprova o percentual da etapa e fica guardada com a data e a hora em que foi confirmada.</p>
      <button class="btn prim sm" data-act="form" data-form="avanco" data-obra="${o.id}" data-etapa="${e.id}">+ Registrar avanço</button></div>
    ${regs.length ? `<ol class="linha-tempo">${regs.map(a => `<li><span class="ic" aria-hidden="true">📷</span><div>
      <div class="meta"><b>${pctf(a.pct)}</b> · confirmado em <time datetime="${esc(a.confirmadoEm)}">${fdataHora(a.confirmadoEm)}</time></div>
      ${a.observacao ? `<p>${esc(a.observacao)}</p>` : ''}${miniaturas(a.fotos, a.id)}</div></li>`).join('')}</ol>`
      : `<p class="muted">Nenhuma foto ainda. Registre o avanço para comprovar o percentual desta etapa.</p>`}
  </div>`;
}

/* ---------- 05 Compras e cotações ---------- */
function modCompras(o, sub = 'materiais') {
  const subs = [['materiais', 'Lista de materiais'], ['cotacoes', 'Cotações'], ['entregas', 'Entregas']];
  if (!subs.some(s => s[0] === sub)) sub = 'materiais';
  const st = { cotar: ['A cotar', ''], comprado: ['Comprado', 'andamento'], entregue: ['✓ Entregue', 'ok'] };
  let corpo = '', botao = '';
  if (sub === 'materiais') {
    botao = btnNovo('compra', 'Material', o);
    const nec = necessidadeMateriais(o);
    const cs = [...o.compras].sort((x, y) => ['cotar', 'comprado', 'entregue'].indexOf(x.status) - ['cotar', 'comprado', 'entregue'].indexOf(y.status));
    corpo = `<section class="card">${cs.length ? `<ul class="lista">${cs.map(x => `<li class="${x.status === 'entregue' ? 'feito' : ''}">
      <span class="princ"><span class="tit">${esc(x.item)}</span><span class="sub">${num(x.quantidade)} ${esc(x.un)}${x.etapaId ? ' · ' + esc(nomeEtapa(o, x.etapaId)) : ''}${x.fornecedor ? ' · ' + esc(x.fornecedor) : ''}</span></span>
      ${tag(st[x.status][0], st[x.status][1])}<span class="val">${x.valor ? brl0(+x.valor + (+x.frete || 0)) : ''}</span>
      <span class="lado">${x.status === 'cotar' ? `<button class="btn prim sm" data-act="form" data-form="comprar" data-obra="${o.id}" data-id="${x.id}">Comprei</button>` : ''}${btnEditar('compra', o, x.id)}</span></li>`).join('')}</ul>`
      : vazio('🛒', 'Monte a lista do que precisa comprar.', btnNovo('compra', 'Material', o))}</section>
    ${o.ambientes.length ? `<section class="card"><div class="card-h"><h2>Quantidades pelo projeto</h2><button class="btn sec sm" data-act="compras-sugerir" data-obra="${o.id}">Adicionar à lista</button></div>
      <ul class="lista">${Object.entries(MATERIAIS).map(([k, m]) => `<li><span class="princ"><span class="tit">${m.nome}</span><span class="sub">já com perdas</span></span><span class="val">${num(nec[k], 0)} ${m.un}</span></li>`).join('')}</ul></section>` : ''}`;
  } else if (sub === 'cotacoes') {
    botao = btnNovo('cotacao', 'Cotação', o);
    const orcs = [...o.orcamentos].sort((x, y) => (x.status === 'descartado') - (y.status === 'descartado') || totalOrc(x) - totalOrc(y));
    const validos = orcs.filter(x => x.status !== 'descartado' && totalOrc(x) > 0);
    const melhor = validos.length > 1 ? validos[0].id : null;
    corpo = orcs.length ? `<div class="cotacoes">${orcs.map(x => {
      const c = conferirOrcamento(o, x);
      const conf = !c.temProjeto ? '' : c.acima.length ? tag(`⚠️ ≈ ${brl0(c.valorAcima)} acima do projeto`, 'bad') : c.itens.some(i => i.status !== 'sem-ref') ? tag('✓ De acordo com o projeto', 'ok') : '';
      return `<article class="cotacao ${x.id === melhor ? 'melhor' : ''} ${x.status === 'descartado' ? 'descartada' : ''}" aria-label="Cotação de ${esc(x.fornecedor)}">
        <div style="display:flex;justify-content:space-between;gap:.5rem"><h3 style="margin:0">${esc(x.fornecedor)}</h3>${x.status === 'escolhido' ? tag('✓ Escolhida', 'ok') : x.id === melhor ? tag('Menor preço', 'ok') : x.status === 'descartado' ? tag('Descartada') : ''}</div>
        <span class="muted pequeno">${esc(x.servico || '')}</span>
        <span class="preco">${brl0(c.total)}</span>${conf}
        <dl><dt>Prazo</dt><dd>${x.prazoDias ? x.prazoDias + ' dias' : '—'}</dd><dt>Frete</dt><dd>${+x.frete ? brl0(x.frete) : 'incluso / sem'}</dd><dt>Pagamento</dt><dd>${esc(x.condicoes) || '—'}</dd></dl>
        <div class="acoes"><button class="btn sec sm" data-act="form" data-form="conferencia" data-obra="${o.id}" data-id="${x.id}">Ver itens</button>
          ${x.status === 'recebido' ? `<button class="btn prim sm" data-act="orc-escolher" data-obra="${o.id}" data-id="${x.id}">Escolher</button><button class="btn sec sm" data-act="orc-st" data-st="descartado" data-obra="${o.id}" data-id="${x.id}">Descartar</button>`
            : `<button class="btn sec sm" data-act="orc-st" data-st="recebido" data-obra="${o.id}" data-id="${x.id}">Reabrir</button>`}
          ${btnEditar('cotacao', o, x.id)}</div></article>`;
    }).join('')}</div>${o.ambientes.length ? '' : `<div class="dica" style="margin-top:1rem">💡 Cadastre as medidas do projeto no <a href="#/obra/${o.id}/planejamento">Planejamento</a> para conferir as quantidades das cotações.</div>`}`
      : `<section class="card">${vazio('📑', 'Cadastre as propostas que recebeu. A IA pode ler o PDF por você.', btnNovo('cotacao', 'Cotação', o))}</section>`;
  } else {
    const hj = hoje();
    const aguard = o.compras.filter(x => x.status === 'comprado').sort((x, y) => String(x.previsao).localeCompare(String(y.previsao)));
    const receb = o.compras.filter(x => x.status === 'entregue').sort((x, y) => String(y.entregueEm).localeCompare(String(x.entregueEm)));
    corpo = `<section class="card"><h2>Aguardando entrega</h2>${aguard.length ? `<ul class="lista">${aguard.map(x => `<li><span class="data">${fdataCurta(x.previsao)}</span>
      <span class="princ"><span class="tit">${esc(x.item)}</span><span class="sub">${num(x.quantidade)} ${esc(x.un)} · ${esc(x.fornecedor || '')}</span></span>
      ${x.previsao && x.previsao < hj ? tag('⛔ Atrasada', 'bad') : tag('No prazo', 'andamento')}
      <span class="lado"><button class="btn prim sm" data-act="compra-entregue" data-obra="${o.id}" data-id="${x.id}">Recebi</button></span></li>`).join('')}</ul>` : '<p class="muted">Nenhuma entrega pendente.</p>'}</section>
    <section class="card"><h2>Recebidas</h2>${receb.length ? `<ul class="lista">${receb.map(x => `<li><span class="data">${fdataCurta(x.entregueEm)}</span><span class="princ"><span class="tit">${esc(x.item)}</span><span class="sub">${esc(x.fornecedor || '')}</span></span>${tag('✓ Entregue', 'ok')}</li>`).join('')}</ul>` : '<p class="muted">Nada recebido ainda.</p>'}</section>`;
  }
  return cab('compras', 'O que comprar, de quem e quando chega.', botao) + subnav(o, 'compras', subs, sub) + corpo;
}

/* ---------- 06 Contratos e profissionais ---------- */
function modContratos(o) {
  const tot = sum(o.contratados, totalContratado), pago = sum(o.contratados, c => pagoA(o, c));
  const pend = ocorrenciasAbertas(o).filter(d => d.contratadoId);
  return cab('contratos', 'Quem trabalha na sua obra, quanto foi combinado e quanto já foi pago.', btnNovo('contratado', 'Profissional', o)) + `
  <div class="kpis">
    ${kpi('Total contratado', brl0(tot), 'com aditivos')}
    ${kpi('Já pago', brl0(pago), tot ? pctf(pago / tot * 100) + ' do total' : '')}
    ${kpi('Falta pagar', brl0(Math.max(0, tot - pago)))}
    ${kpi('Serviços pendentes', pend.length, 'ocorrências em aberto', pend.length ? 'warn' : 'ok')}
  </div>
  ${o.contratados.length ? `<div class="profs">${o.contratados.map(c => {
    const t = totalContratado(c), pg = pagoA(o, c), ad = c.aditivos || [], oc = ocorrenciasAbertas(o).filter(d => d.contratadoId === c.id);
    const pags = o.pagamentos.filter(p => p.contratadoId === c.id).sort((x, y) => y.data.localeCompare(x.data));
    return `<article class="card prof" aria-label="${esc(c.nome)}">
      <div class="topo"><div>${tag(esc(c.tipo || 'Profissional'))}<h3 style="margin:.35rem 0 0">${esc(c.nome)}</h3><span class="muted pequeno">${esc(c.servico || '')}</span></div>${btnEditar('contratado', o, c.id)}</div>
      ${c.telefone ? `<a href="tel:${esc(soDig(c.telefone))}" class="pequeno">📞 ${esc(c.telefone)}</a>` : ''}
      <div class="linhas"><span>Contratado</span><span>${brl0(c.valorCombinado)}</span>${ad.length ? `<span>Aditivos (${ad.length})</span><span>+ ${brl0(totalAditivos(c))}</span>` : ''}
        <span>Pago</span><span>${brl0(pg)}</span><span>${pg > t ? 'Pago a mais' : 'Falta pagar'}</span><span class="${pg > t ? 'erro-campo' : ''}">${brl0(Math.abs(t - pg))}</span></div>
      ${barra(t ? pg / t * 100 : 0, pg > t ? 'bad' : '')}
      ${oc.length ? `<p class="pequeno" style="margin:0">${tag(`⚠️ ${oc.length} serviço(s) pendente(s)`, 'warn')}</p>` : ''}
      <div class="acoes"><button class="btn prim sm" data-act="form" data-form="pagamento" data-obra="${o.id}" data-contratado="${c.id}">Registrar pagamento</button>
        <button class="btn sec sm" data-act="form" data-form="aditivo" data-obra="${o.id}" data-contratado="${c.id}">+ Aditivo</button>${linkArq(c.arquivo, 'Contrato')}</div>
      ${pags.length || ad.length || oc.length ? `<details><summary class="link">Histórico</summary><ul class="lista">
        ${oc.map(d => `<li><span class="princ"><span class="tit">⚠️ ${esc(d.texto)}</span><span class="sub">${d.prazo ? 'prazo ' + fdata(d.prazo) : ''}</span></span></li>`).join('')}
        ${ad.map((x, i) => `<li><span class="data">${fdataCurta(x.data)}</span><span class="princ"><span class="tit">Aditivo: ${esc(x.descricao)}</span></span><span class="val">+ ${brl0(x.valor)}</span><span class="lado"><button class="icone perigo" data-act="aditivo-remover" data-obra="${o.id}" data-id="${c.id}" data-i="${i}" aria-label="Excluir aditivo">🗑️</button></span></li>`).join('')}
        ${pags.map(p => `<li><span class="data">${fdataCurta(p.data)}</span><span class="princ"><span class="tit">${esc(p.descricao || 'Pagamento')}</span><span class="sub">${esc(p.forma)}</span></span><span class="val">${brl0(p.valor)}</span></li>`).join('')}
      </ul></details>` : ''}
    </article>`;
  }).join('')}</div>` : `<section class="card">${vazio('👷', 'Cadastre construtor, empreiteiros, engenheiro e arquiteto.', btnNovo('contratado', 'Profissional', o))}</section>`}`;
}

/* ---------- 07 Diário da obra ---------- */
function modDiario(o) {
  const f = filtros.diario || '';
  const lista = [...o.diario].filter(d => !f || (f === 'abertas' ? d.tipo === 'ocorrencia' && d.status === 'aberta' : d.tipo === f)).sort((x, y) => y.data.localeCompare(x.data));
  const nAb = ocorrenciasAbertas(o).length;
  return cab('diario', 'Fotos, vídeos, visitas, ocorrências e decisões, na ordem em que aconteceram.', btnNovo('diario', 'Registro', o)) + `
  <div class="filtros" role="group" aria-label="Filtrar registros">
    ${[['', 'Todos'], ...TIPOS_DIARIO.map(t => [t[0], t[2] + ' ' + t[1]]), ['abertas', `Ocorrências em aberto (${nAb})`]].map(([k, l]) => `<button class="chip" data-act="filtro" data-f="diario" data-v="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}
  </div>
  <section class="card">${lista.length ? `<ol class="linha-tempo">${lista.map(d => {
    const t = TIPOS_DIARIO.find(x => x[0] === d.tipo) || TIPOS_DIARIO[0];
    const oc = d.tipo === 'ocorrencia';
    return `<li><span class="ic" aria-hidden="true">${t[2]}</span><div>
      <div class="meta"><b>${fdata(d.data)}</b> · ${t[1]}${oc ? ' ' + (d.status === 'resolvida' ? tag('✓ Resolvida', 'ok') : d.prazo && d.prazo < hoje() ? tag('⛔ Prazo vencido', 'bad') : tag('Em aberto', 'warn')) : ''}
        ${oc && d.contratadoId ? `· ${esc(nomeContratado(o, d.contratadoId))}` : ''}${oc && d.prazo && d.status !== 'resolvida' ? ` · prazo ${fdata(d.prazo)}` : ''}</div>
      <p>${esc(d.texto)}</p>${miniaturas(d.fotos, d.id)}
      <div class="rodape">${oc && d.status === 'aberta' ? `<button class="btn prim sm" data-act="ocorrencia-resolver" data-obra="${o.id}" data-id="${d.id}">Marcar como resolvida</button>` : ''}${btnEditar('diario', o, d.id)}</div>
    </div></li>`;
  }).join('')}</ol>` : vazio('📷', f ? 'Nenhum registro neste filtro.' : 'Registre cada visita com fotos. É a memória da sua obra.', f ? '' : btnNovo('diario', 'Registro', o))}</section>`;
}

/* ---------- 08 Documentação ---------- */
const mostrarTipo = {}; // obraId → true enquanto o dono está trocando o tipo de obra

function escolhaTipoObra(o) {
  const p = o.plano || {};
  return `<section class="card" aria-labelledby="h-tipo"><h2 id="h-tipo">Que tipo de obra é esta?</h2>
    <p class="muted">A lista de documentos muda conforme a resposta. Dá para trocar depois.</p>
    <div class="tipos" role="group" aria-labelledby="h-tipo">${TIPOS_OBRA.map(([k, nome, desc]) =>
      `<button type="button" class="tipo" aria-pressed="${p.tipoObra === k}" data-act="tipo-obra" data-obra="${o.id}" data-v="${k}"><b>${nome}</b><span>${desc}</span></button>`).join('')}</div>
    <h3 id="h-cond" style="margin-top:1.25rem">A obra fica em condomínio ou prédio?</h3>
    <div class="seg" role="group" aria-labelledby="h-cond">${[[true, 'Sim'], [false, 'Não']].map(([v, l]) =>
      `<button type="button" aria-pressed="${!!p.condominio === v}" data-act="condominio" data-obra="${o.id}" data-v="${v}">${l}</button>`).join('')}</div>
    ${p.tipoObra ? `<div class="acoes" style="margin-top:1rem"><button class="btn prim" data-act="tipo-pronto" data-obra="${o.id}">Pronto</button></div>` : ''}
  </section>`;
}

function itemDoc(o, d, i) {
  const st = d.na ? ['na', '—', 'Não se aplica'] : d.ok ? ['ok', '✓', 'Guardado'] : ['', i + 1, d.nivel === 'O' ? 'Pendente' : 'Recomendado'];
  const nivel = d.na ? tag('Não se aplica') : d.nivel === 'O' ? tag(d.ok ? 'Obrigatório' : '⚠️ Obrigatório', d.ok ? 'ok' : 'warn') : tag('Recomendado', 'info');
  const onde = d.docs.length ? `Guardado: ${d.docs.map(x => esc(x.nome)).join(', ')}`
    : d.fora ? (d.tipo === 'Contrato' ? `${d.fora} contrato(s) anexado(s) em <a href="#/obra/${o.id}/contratos">Contratos</a>` : `${d.fora} nota(s) anexada(s) no <a href="#/obra/${o.id}/financeiro/despesas">Financeiro</a>`) : '';
  return `<li class="${st[0]}"><span class="st" aria-hidden="true">${st[1]}</span>
    <span class="princ"><b>${esc(d.nome)}</b> ${nivel}<span class="sr-only">: ${st[2]}</span><br>
      <span class="pequeno muted">${esc(d.explica)}</span>${onde ? `<br><span class="pequeno">${onde}</span>` : ''}</span>
    <span class="lado">${d.docs.map(x => (x.arquivo ? `<button class="icone" data-act="abrir-arq" data-p="${esc(x.arquivo)}" aria-label="Abrir ${esc(x.nome)}">📎</button>` : '') + btnEditar('documento', o, x.id)).join('')}
      ${!d.ok && !d.na ? `<button class="btn sec sm" data-act="form" data-form="documento" data-obra="${o.id}" data-tipo="${esc(d.tipo)}">Guardar</button>` : ''}
      ${!d.ok ? `<button class="link" data-act="doc-na" data-obra="${o.id}" data-tipo="${esc(d.tipo)}">${d.na ? 'Incluir de novo' : 'Não se aplica'}</button>` : ''}</span></li>`;
}

function modDocumentos(o) {
  const p = o.plano || {}, lista = docsDaObra(o), rd = resumoDocs(o);
  const naLista = t => lista && lista.some(d => d.tipo === t);
  const outros = o.documentos.filter(d => !naLista(d.tipo));
  const extras = lista ? DOCS_OBRA.filter(d => !naLista(d.tipo) && !o.documentos.some(x => x.tipo === d.tipo) && (!d.cond || p.condominio)) : [];
  const notas = o.gastos.filter(g => g.arquivo).length + o.pagamentos.filter(x => x.arquivo).length + o.contas.filter(c => c.arquivo).length;
  return cab('documentos', 'Só os documentos que a sua obra precisa, conforme o tipo de obra.', btnNovo('documento', 'Documento', o)) +
  (!lista || mostrarTipo[o.id] ? escolhaTipoObra(o) : `
  <section class="card"><div class="card-h"><p style="margin:0">Tipo de obra: <b>${nomeTipoObra(p.tipoObra)}</b>${p.condominio ? ' · em condomínio' : ''}</p>
    <button class="btn sec sm" data-act="tipo-alterar" data-obra="${o.id}">Alterar</button></div></section>`) +
  (lista ? `
  <section class="card"><div class="card-h"><h2>Documentos desta obra</h2><span class="muted">${rd.ok} de ${rd.total} obrigatórios</span></div>
    ${barra(rd.total ? rd.ok / rd.total * 100 : 100, rd.ok === rd.total ? 'ok' : '')}
    <ol class="passos" style="margin-top:.75rem">${lista.map((d, i) => itemDoc(o, d, i)).join('')}</ol>
    <p class="pequeno muted" style="margin-top:.75rem">As exigências mudam de cidade para cidade: confirme na prefeitura. Dúvida sobre algum? Pergunte ao <a href="#/obra/${o.id}/assistente">Assistente</a> (ex.: "o que é habite-se?").</p>
    ${extras.length ? `<details style="margin-top:.75rem"><summary class="link">Documentos que esta obra normalmente não precisa (${extras.length})</summary>
      <ul class="lista">${extras.map(d => `<li><span class="princ"><span class="tit">${esc(d.nome)}</span><span class="sub">${esc(d.explica)}</span></span>
        <span class="lado"><button class="btn sec sm" data-act="form" data-form="documento" data-obra="${o.id}" data-tipo="${esc(d.tipo)}">Guardar mesmo assim</button></span></li>`).join('')}</ul></details>` : ''}
  </section>` : '') + `
  <section class="card"><h2>Outros documentos</h2>${outros.length ? `<ul class="lista">${outros.map(d => `<li><span class="princ"><span class="tit">${esc(d.nome)}</span><span class="sub">${esc(d.tipo)} · ${fdata(d.data)}</span></span>
      <span class="lado">${d.arquivo ? `<button class="icone" data-act="abrir-arq" data-p="${esc(d.arquivo)}" aria-label="Abrir ${esc(d.nome)}">📎</button>` : tag('sem arquivo')}${btnEditar('documento', o, d.id)}</span></li>`).join('')}</ul>` : '<p class="muted">Contratos, garantias, manuais e notas fiscais importantes.</p>'}
    ${notas ? `<p class="pequeno muted" style="margin-top:.75rem">Há também ${notas} nota(s), boleto(s) e comprovante(s) anexados no <a href="#/obra/${o.id}/financeiro">Financeiro</a>.</p>` : ''}</section>`;
}

/* ---------- 09 Assistente ---------- */
const SUGESTOES = ['O que é ART?', 'Qual cotação é melhor?', 'Onde estou gastando mais que o previsto?', 'Que perguntas faço ao construtor nesta etapa?', 'Quando a obra termina?', 'O que é habite-se?'];
function modAssistente(o) {
  const a = analisarIA(o), chat = chats[o.id] || [];
  return cab('assistente', store.modo === 'local' ? 'No modo demonstração as respostas são simplificadas. Com o site online, quem responde é a IA (Claude).' : 'Pergunte em linguagem simples. A IA conhece os números da sua obra.') + `
  <div class="cols" style="grid-template-columns:1.4fr 1fr">
    <section class="card chat" aria-label="Conversa com o assistente">
      <div class="chat-msgs" aria-live="polite">${chat.length ? chat.map(m => `<div class="msg ${m.role === 'user' ? 'voce' : 'ia'} ${m.pensando ? 'pensando' : ''}">${esc(m.content)}</div>`).join('')
        : '<div class="msg ia">Olá! Posso explicar termos técnicos, analisar suas cotações, apontar gastos fora do previsto e sugerir perguntas para os profissionais.</div>'}</div>
      <div class="sugs">${SUGESTOES.map(s => `<button class="chip" data-act="sugestao" data-obra="${o.id}">${s}</button>`).join('')}</div>
      <form data-form="chat" data-obra="${o.id}"><label class="sr-only" for="chat-q">Sua pergunta</label>
        <textarea id="chat-q" name="q" placeholder="Escreva sua pergunta…" required></textarea><button class="btn prim">Enviar</button></form>
    </section>
    <section class="card"><h2>Pontos de atenção</h2>${alertasHtml(o, a.alertas)}</section>
  </div>`;
}
