/* ===== Tela do cliente final (com abas no topo) ===== */
const ABAS_CLIENTE = [
  ['inicio', 'Visão geral'], ['ia', '✦ Assistente IA'], ['etapas', 'Etapas'], ['gastos', 'Gastos'],
  ['pagamentos', 'Pagamentos'], ['projeto', 'Projeto'], ['diario', 'Diário de obra'],
];

function viewCliente(o, aba) {
  if (!ABAS_CLIENTE.some(([k]) => k === aba)) aba = 'inicio';
  const a = analisarIA(o);
  const ehConstrutor = store.usuario.papel === 'construtor';
  const corpo = {
    inicio: () => abaInicio(o, a),
    ia: () => abaIA(o, a),
    etapas: () => `<section class="card"><h2>Etapas da obra</h2>${listaEtapasLeitura(a)}</section>`,
    gastos: () => abaGastos(o, a),
    pagamentos: () => abaPagamentos(o, a),
    projeto: () => `${o.memorial ? `<section class="card"><h2>Memorial descritivo</h2><p class="texto">${esc(o.memorial)}</p></section>` : ''}
      <section class="card"><h2>Ambientes e medidas</h2>${tabelaAmbientes(o, false)}</section>
      <section class="card"><h2>Materiais: projeto × comprado</h2>${tabelaMateriais(a)}</section>`,
    diario: () => `<section class="card"><h2>Diário de obra</h2>${listaDiario(o, false)}</section>`,
  }[aba]();

  $app.innerHTML = `
  ${ehConstrutor ? `<div class="aviso">Você está vendo a tela do cliente. <a href="#/construtor/obra/${o.id}/resumo">← Voltar ao painel do construtor</a></div>`
    : db.obras.length > 1 ? '<a href="#/vincular" class="voltar">← Minhas obras</a>' : ''}
  <section class="cli-hero">
    <div class="cli-tit"><h1>${esc(o.nome)}</h1><p class="muted">${esc(o.endereco || '')}${o.construtor ? ' · ' + esc(o.construtor) : ''}</p></div>
    <div class="cli-prog"><div class="cli-prog-l"><b>${pctf(a.pct)}</b> concluído</div>${barra(a.pct)}</div>
  </section>
  <nav class="tabs cli-tabs">${ABAS_CLIENTE.map(([k, l]) => `<a href="#/cliente/${o.id}/${k}" class="${k === aba ? 'on' : ''}">${l}</a>`).join('')}</nav>
  ${corpo}`;
  const box = document.querySelector('.chat-msgs'); if (box) box.scrollTop = box.scrollHeight;
}

function kpisFinanceiros(o, a) {
  return `<div class="kpis">
    ${kpi('Você já pagou', brl(a.pago), `${o.pagamentos.length} pagamentos`)}
    ${kpi('Custo da obra até agora', brl(a.custoComTaxa), `gastos + taxa ${pctf(a.taxa * 100)}`)}
    ${kpi(a.saldo >= 0 ? 'Saldo a seu favor' : 'Custos a cobrir', brl(Math.abs(a.saldo)), a.saldo >= 0 ? 'pago além dos gastos' : 'gastos ainda não pagos', a.saldo >= 0 ? 'ok' : 'warn')}
    ${kpi('Orçamento total', brl(a.orcamentoCliente), `prazo ${fdata(o.prazo)}`)}
  </div>`;
}

function kpisIA(a) {
  return `<div class="kpis">
    ${kpi('Previsão de término', fdata(a.dataPrevista), a.diasRestantes != null ? `faltam ~${a.diasRestantes} dias` : '', a.atrasoDias > 7 ? 'bad' : 'ok')}
    ${kpi('Em relação ao prazo', a.atrasoDias == null ? '—' : a.atrasoDias > 0 ? `+${a.atrasoDias} dias` : `${-a.atrasoDias} dias antes`, a.atrasoDias > 0 ? 'atraso previsto' : 'no prazo', a.atrasoDias > 7 ? 'bad' : 'ok')}
    ${kpi('Ritmo da obra', `${num(a.ritmo * 7)}%/sem`, a.ritmoNecessario ? `necessário ${num(a.ritmoNecessario * 7)}%/sem` : '')}
    ${kpi('Custo final estimado', brl(a.eacCliente), a.difOrcamento > 0 ? `${brl(a.difOrcamento)} acima do orçado` : `${brl(-a.difOrcamento)} abaixo do orçado`, a.difOrcamento > a.orcamentoCliente * 0.03 ? 'bad' : 'ok')}
  </div>`;
}

function abaInicio(o, a) {
  const importantes = a.alertas.slice(0, 3);
  const ultimos = [...o.gastos].sort((x, y) => y.data.localeCompare(x.data)).slice(0, 5);
  const fotos = [...o.diario].sort((x, y) => y.data.localeCompare(x.data)).flatMap(d => d.fotos || []).slice(0, 8);
  const abertos = (o.boletos || []).filter(b => b.status === 'emitido');
  return `
  ${abertos.length ? `<a class="aviso-bol" href="#/cliente/${o.id}/pagamentos">📄 Você tem ${abertos.length} boleto(s) em aberto — ${brl(sum(abertos, b => b.valor))}. Ver boletos →</a>` : ''}
  ${kpisFinanceiros(o, a)}
  ${fotos.length ? `<section class="card"><div class="card-h"><h2>Fotos recentes da obra</h2><a href="#/cliente/${o.id}/diario" class="mais">ver diário</a></div>${miniaturas(fotos, 'recentes')}</section>` : ''}
  <div class="cols">
    <section class="card"><div class="card-h"><h2>Andamento × prazo</h2><span class="ia-badge">✦ IA</span></div>
      ${graficoProgresso(o, a)}
      <p class="resumo-ia">Previsão de término: <b>${fdata(a.dataPrevista)}</b>${a.atrasoDias > 0 ? ` <span class="tag bad">+${a.atrasoDias} dias</span>` : ' <span class="tag ok">no prazo</span>'} · Custo final estimado: <b>${brl(a.eacCliente)}</b></p>
    </section>
    <section class="card"><div class="card-h"><h2>Pontos de atenção</h2>${a.alertas.length > 3 ? `<a href="#/cliente/${o.id}/ia" class="mais">ver todos (${a.alertas.length})</a>` : ''}</div>
      ${painelAlertas({ alertas: importantes })}</section>
  </div>
  <section class="card"><div class="card-h"><h2>Últimos gastos</h2><a href="#/cliente/${o.id}/gastos" class="mais">ver todos</a></div>
    ${ultimos.length ? `<table class="tbl"><tbody>${ultimos.map(g => `<tr><td class="w-data">${fdata(g.data)}</td><td>${esc(g.descricao)}</td><td class="r">${brl(g.valor)}</td></tr>`).join('')}</tbody></table>` : vazio('Nenhum gasto lançado ainda.')}
  </section>`;
}

function abaIA(o, a) {
  const chat = chats[o.id] || [];
  return `
  ${kpisIA(a)}
  <div class="cols">
    <section class="card chat">
      <div class="card-h"><h2>Pergunte sobre sua obra</h2><span class="muted pequeno">confiança ${a.conf}%</span></div>
      <div class="chat-msgs">${chat.length ? chat.map(m => `<div class="msg ${m.de}">${esc(m.txt).replace(/\n/g, '<br>')}</div>`).join('') : '<div class="msg ia">Olá! Posso dizer quando sua obra termina, quanto ainda vai custar, se algum material foi comprado em excesso e qual o seu saldo.</div>'}</div>
      <div class="sugs">${['Quando a obra termina?', 'Quanto ainda vou gastar?', 'Compraram material demais?', 'Qual é o meu saldo?', 'O que falta fazer?'].map(s => `<button class="chip" data-act="sugestao" data-obra="${o.id}">${s}</button>`).join('')}</div>
      <form data-form="chat" data-obra="${o.id}" class="row"><input name="q" placeholder="Digite sua pergunta..." autocomplete="off"><button class="btn amber">Enviar</button></form>
    </section>
    <section class="card"><h2>Pontos de atenção</h2>${painelAlertas(a)}</section>
  </div>`;
}

function abaGastos(o, a) {
  const f = {
    cat: (document.getElementById('f-cat') || {}).value || '',
    etapa: (document.getElementById('f-etapa') || {}).value || '',
    q: (document.getElementById('f-q') || {}).value || '',
  };
  return `
  <section class="card"><h2>Para onde foi o dinheiro</h2>${barrasCategoria(a)}</section>
  <section class="card"><h2>Todos os gastos</h2>
    <div class="row filtros">
      <select id="f-cat" data-chg="filtro"><option value="">Todas as categorias</option>${opts(CATEGORIAS, f.cat)}</select>
      <select id="f-etapa" data-chg="filtro"><option value="">Todas as etapas</option>${opts(o.etapas.map(e => [e.id, e.nome]), f.etapa)}</select>
      <input id="f-q" data-chg="filtro" placeholder="Buscar descrição..." value="${esc(f.q)}">
    </div>
    ${listaGastos(o, false, f)}
  </section>`;
}

function abaPagamentos(o, a) {
  return `
  <div class="kpis k3">
    ${kpi('Você já pagou', brl(a.pago), `${o.pagamentos.length} pagamentos`)}
    ${kpi('Custo da obra até agora', brl(a.custoComTaxa), `gastos ${brl(a.gasto)} + taxa ${pctf(a.taxa * 100)}`)}
    ${kpi(a.saldo >= 0 ? 'Saldo a seu favor' : 'Custos a cobrir', brl(Math.abs(a.saldo)), '', a.saldo >= 0 ? 'ok' : 'warn')}
  </div>
  ${o.empresa && (o.empresa.pixChave || o.empresa.banco) ? `<section class="card"><h2>Dados para pagamento</h2>${blocoPagamento(o.empresa, 0, '', true)}</section>` : ''}
  ${secaoBoletosCliente(o)}
  <section class="card"><h2>Registro de pagamentos</h2>${listaPagamentos(o, false)}</section>`;
}
