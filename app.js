/* ===== Componentes ===== */
const barra = (p, cls = '') => `<div class="bar ${cls}"><span style="width:${Math.min(100, Math.max(0, p))}%"></span></div>`;
const kpi = (rot, val, sub = '', cls = '') => `<div class="kpi ${cls}"><div class="kpi-l">${rot}</div><div class="kpi-v">${val}</div>${sub ? `<div class="kpi-s">${sub}</div>` : ''}</div>`;
const opts = (arr, sel) => arr.map(x => { const [v, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
const nomeEtapa = (o, id) => (o.etapas.find(e => e.id === id) || {}).nome || '—';
const vazio = t => `<p class="vazio">${t}</p>`;

function graficoProgresso(o, a) {
  const W = 640, H = 230, P = { l: 38, r: 16, t: 14, b: 28 };
  const ini = o.inicio, fim = [o.prazo, a.dataPrevista, hoje()].filter(Boolean).sort().pop();
  const tot = Math.max(1, dias(ini, fim));
  const X = d => P.l + (dias(ini, d) / tot) * (W - P.l - P.r);
  const Y = p => P.t + (1 - p / 100) * (H - P.t - P.b);
  const real = a.hist.map(h => `${X(h.data).toFixed(1)},${Y(h.pct).toFixed(1)}`).join(' ');
  const ult = a.hist[a.hist.length - 1];
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Evolução do andamento da obra">`;
  [0, 25, 50, 75, 100].forEach(p => { svg += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(p)}" y2="${Y(p)}" class="grid"/><text x="${P.l - 6}" y="${Y(p) + 4}" class="axis" text-anchor="end">${p}%</text>`; });
  svg += `<text x="${P.l}" y="${H - 8}" class="axis">${fdata(ini)}</text><text x="${W - P.r}" y="${H - 8}" class="axis" text-anchor="end">${fdata(fim)}</text>`;
  if (o.prazo) svg += `<line x1="${X(o.prazo)}" x2="${X(o.prazo)}" y1="${P.t}" y2="${H - P.b}" class="prazo"/><text x="${X(o.prazo) - 4}" y="${P.t + 10}" class="axis" text-anchor="end">Prazo</text>`;
  if (a.dataPrevista && ult && a.pct < 100) svg += `<line x1="${X(ult.data)}" y1="${Y(ult.pct)}" x2="${X(a.dataPrevista)}" y2="${Y(100)}" class="proj"/><circle cx="${X(a.dataPrevista)}" cy="${Y(100)}" r="4" class="proj-dot"/><text x="${X(a.dataPrevista) - 6}" y="${Y(100) + 16}" class="axis proj-lbl" text-anchor="end">Previsão IA</text>`;
  svg += `<polyline points="${real}" class="real"/>`;
  if (ult) svg += `<circle cx="${X(ult.data)}" cy="${Y(ult.pct)}" r="4.5" class="real-dot"/>`;
  svg += '</svg>';
  return svg + `<div class="legenda"><span><i class="lg-real"></i>Andamento real</span><span><i class="lg-proj"></i>Projeção da IA</span><span><i class="lg-prazo"></i>Prazo contratual</span></div>`;
}

function barrasCategoria(a) {
  const it = Object.entries(a.porCategoria).sort((x, y) => y[1] - x[1]);
  if (!it.length) return vazio('Nenhum gasto lançado.');
  const max = it[0][1];
  return `<div class="hbars">${it.map(([k, v]) => `<div class="hb"><span class="hb-l">${esc(k)}</span><div class="hb-t"><span style="width:${v / max * 100}%"></span></div><span class="hb-v">${brl(v)} <small>${pctf(v / a.gasto * 100)}</small></span></div>`).join('')}</div>`;
}

function painelAlertas(a) {
  return `<div class="alertas">${a.alertas.map(x => `<div class="alerta ${x.nivel}"><strong>${esc(x.titulo)}</strong><p>${esc(x.texto)}</p></div>`).join('')}</div>`;
}

function tabelaMateriais(a) {
  const st = { excesso: ['Acima do necessário', 'bad'], ok: ['Dentro do esperado', 'ok'], parcial: ['Compra parcial', 'warn'], 'sem-compra': ['Ainda não comprado', 'muted'], 'sem-medida': ['Sem medida no projeto', 'muted'] };
  return `<table class="tbl"><thead><tr><th>Material</th><th class="r">Necessário (projeto)</th><th class="r">Comprado</th><th>Situação</th></tr></thead><tbody>
  ${a.mats.map(m => `<tr><td>${m.nome}</td><td class="r">${num(m.necessario)} ${m.un}</td><td class="r">${m.comprado ? num(m.comprado) + ' ' + m.un : '—'}</td><td><span class="tag ${st[m.status][1]}">${st[m.status][0]}</span>${m.status === 'excesso' ? ` <small>≈ ${brl(m.valorExcedente)} a mais</small>` : ''}</td></tr>`).join('')}
  </tbody></table><p class="nota">Cálculo com base nas medidas dos ambientes: piso e revestimento +10% de perda; tinta com 2 demãos (~10 m²/L por demão); argamassa ~5 kg/m²; rejunte ~0,3 kg/m².</p>`;
}

function tabelaAmbientes(o, editavel) {
  if (!o.ambientes.length) return vazio('Nenhum ambiente cadastrado no projeto.');
  const m = medidas(o);
  return `<div class="scroll"><table class="tbl"><thead><tr><th>Ambiente</th><th class="r">Dimensões</th><th class="r">Piso</th><th class="r">Paredes</th><th class="r">Revest.</th><th>Acabamentos</th>${editavel ? '<th></th>' : ''}</tr></thead><tbody>
  ${o.ambientes.map(a => {
    const area = a.comp * a.larg, par = Math.max(0, 2 * (a.comp + a.larg) * a.pe - (a.aberturas || 0));
    return `<tr><td>${esc(a.nome)}</td><td class="r">${num(a.comp, 2)} × ${num(a.larg, 2)} × ${num(a.pe, 2)} m</td><td class="r">${num(area, 2)} m²</td><td class="r">${num(par, 2)} m²</td><td class="r">${num(a.revest, 2)} m²</td><td><small>Piso: ${esc(a.acabPiso || '—')}<br>Parede: ${esc(a.acabParede || '—')}</small></td>${editavel ? `<td><button class="x" data-act="remover" data-lista="ambientes" data-obra="${o.id}" data-id="${a.id}" title="Remover">✕</button></td>` : ''}</tr>`;
  }).join('')}
  </tbody><tfoot><tr><td>Total</td><td></td><td class="r">${num(m.piso, 2)} m²</td><td class="r">${num(m.parede, 2)} m²</td><td class="r">${num(m.rev, 2)} m²</td><td colspan="${editavel ? 2 : 1}"></td></tr></tfoot></table></div>`;
}

function listaPagamentos(o, editavel) {
  const ps = [...o.pagamentos].sort((a, b) => b.data.localeCompare(a.data));
  if (!ps.length) return vazio('Nenhum pagamento registrado.');
  return `<table class="tbl"><thead><tr><th>Data</th><th>Descrição</th><th>Forma</th><th class="r">Valor</th>${editavel ? '<th></th>' : ''}</tr></thead><tbody>
  ${ps.map(p => `<tr><td>${fdata(p.data)}</td><td>${esc(p.descricao)}</td><td>${esc(p.forma)}</td><td class="r">${brl(p.valor)}</td>${editavel ? `<td><button class="x" data-act="remover" data-lista="pagamentos" data-obra="${o.id}" data-id="${p.id}">✕</button></td>` : ''}</tr>`).join('')}
  </tbody><tfoot><tr><td colspan="3">Total pago</td><td class="r">${brl(sum(ps, p => p.valor))}</td>${editavel ? '<td></td>' : ''}</tr></tfoot></table>`;
}

function listaGastos(o, editavel, filtro = {}) {
  let gs = [...o.gastos].sort((a, b) => b.data.localeCompare(a.data));
  if (filtro.cat) gs = gs.filter(g => g.categoria === filtro.cat);
  if (filtro.etapa) gs = gs.filter(g => g.etapaId === filtro.etapa);
  if (filtro.q) gs = gs.filter(g => g.descricao.toLowerCase().includes(filtro.q.toLowerCase()));
  if (!gs.length) return vazio('Nenhum gasto encontrado.');
  return `<div class="scroll"><table class="tbl"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Etapa</th><th class="r">Qtd.</th><th class="r">Valor</th>${editavel ? '<th></th>' : ''}</tr></thead><tbody>
  ${gs.map(g => `<tr><td>${fdata(g.data)}</td><td>${esc(g.descricao)}</td><td><span class="tag muted">${esc(g.categoria)}</span></td><td>${esc(nomeEtapa(o, g.etapaId))}</td><td class="r">${g.quantidade ? num(g.quantidade) + ' ' + (MATERIAIS[g.material] || {}).un : ''}</td><td class="r">${brl(g.valor)}</td>${editavel ? `<td><button class="x" data-act="remover" data-lista="gastos" data-obra="${o.id}" data-id="${g.id}">✕</button></td>` : ''}</tr>`).join('')}
  </tbody><tfoot><tr><td colspan="5">Total (${gs.length} lançamentos)</td><td class="r">${brl(sum(gs, g => g.valor))}</td>${editavel ? '<td></td>' : ''}</tr></tfoot></table></div>`;
}

function listaDiario(o, editavel) {
  if (!o.diario.length) return vazio('Nenhuma anotação no diário de obra.');
  return `<ul class="diario">${[...o.diario].sort((a, b) => b.data.localeCompare(a.data)).map(d => `<li><time>${fdata(d.data)}</time><p>${esc(d.texto)}</p>
    ${miniaturas(d.fotos, d.id)}
    ${editavel ? `<button class="x" data-act="remover" data-lista="diario" data-obra="${o.id}" data-id="${d.id}" title="Remover anotação e fotos">✕</button>` : ''}</li>`).join('')}</ul>`;
}

function listaEtapasLeitura(a) {
  return `<div class="etapas">${a.etapas.map(e => {
    const st = e.progresso >= 100 ? ['Concluída', 'ok'] : e.progresso > 0 ? ['Em andamento', 'warn'] : ['Não iniciada', 'muted'];
    return `<div class="etapa"><div class="etapa-h"><strong>${esc(e.nome)}</strong><span class="tag ${st[1]}">${st[0]}</span></div>
    ${barra(e.progresso, st[1])}<div class="etapa-f"><span>${pctf(e.progresso)} concluído</span><span>Gasto ${brl(e.gasto)} de ${brl(e.custoPrevisto)} previstos</span></div></div>`;
  }).join('')}</div>`;
}

/* ===== Telas ===== */
function viewLogin() {
  const demo = store.modo === 'local';
  const aba = (k, l) => `<button type="button" data-act="tela" data-tela="${k}" class="${telaLogin === k ? 'on' : ''}">${l}</button>`;
  let form;
  if (telaLogin === 'cadastro') form = `
    <form data-form="cadastro" class="stack">
      <div class="papeis">
        <label class="papel"><input type="radio" name="papel" value="cliente" checked><span>🏠 Sou cliente<small>Quero acompanhar minha obra</small></span></label>
        <label class="papel"><input type="radio" name="papel" value="construtor"><span>👷 Sou construtor<small>Quero gerenciar obras</small></span></label>
      </div>
      <label>Nome<input name="nome" required autocomplete="name"></label>
      <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
      <label>Senha (mínimo 6 caracteres)<input name="senha" type="password" minlength="6" required autocomplete="new-password"></label>
      <label class="so-cliente">Código da obra (opcional)<input name="codigo" placeholder="Enviado pelo seu construtor" autocomplete="off"></label>
      <button class="btn amber">Criar conta</button>
    </form>`;
  else if (telaLogin === 'recuperar') form = `
    <form data-form="recuperar" class="stack">
      <h2>Recuperar senha</h2>
      <p class="muted">Informe seu e-mail e enviaremos um link para você criar uma nova senha.</p>
      <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
      <button class="btn amber">Enviar link</button>
      <button type="button" class="link" data-act="tela" data-tela="entrar">← Voltar para o login</button>
    </form>`;
  else form = `
    <form data-form="entrar" class="stack">
      <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
      <label>Senha<input name="senha" type="password" required autocomplete="current-password"></label>
      <button class="btn amber">Entrar</button>
      ${demo ? '' : '<button type="button" class="link" data-act="tela" data-tela="recuperar">Esqueci minha senha</button>'}
    </form>`;
  $app.innerHTML = `
  <div class="login">
    <section class="login-hero">
      <h1>Sua obra, com transparência total.</h1>
      <p>O construtor registra projeto, gastos e andamento. O cliente acompanha cada real investido, e a IA estima prazo e custo final — e avisa quando algo foge do projeto.</p>
      <ul class="beneficios">
        <li>📊 Todos os gastos e pagamentos, com comprovação</li>
        <li>🏗️ Andamento de cada etapa da obra</li>
        <li>✦ IA que prevê atraso, custo final e compras em excesso</li>
      </ul>
    </section>
    <section class="card login-card">
      ${telaLogin !== 'recuperar' ? `<div class="seg">${aba('entrar', 'Entrar')}${aba('cadastro', 'Criar conta')}</div>` : ''}
      ${form}
      ${demo ? `<div class="aviso-modo"><b>Modo demonstração</b> — o banco online (Supabase) ainda não foi configurado, então os dados ficam só neste navegador.
        <div class="row"><button type="button" class="btn sm ghost" data-act="demo-login" data-email="construtor@demo.com">Entrar como construtor de teste</button>
        <button type="button" class="btn sm ghost" data-act="demo-login" data-email="cliente@demo.com">Entrar como cliente de teste</button></div></div>` : ''}
    </section>
  </div>`;
}

function viewNovaSenha() {
  $app.innerHTML = `
  <form data-form="nova-senha" class="card stack estreito">
    <h2>Criar nova senha</h2>
    <label>Nova senha (mínimo 6 caracteres)<input name="senha" type="password" minlength="6" required autocomplete="new-password"></label>
    <button class="btn amber">Salvar nova senha</button>
  </form>`;
}

function cardObra(o, href, extra = '') {
  const r = resumo(o);
  return `<a class="card obra-card" href="${href}">
    <div class="obra-card-h"><h3>${esc(o.nome)}</h3>${extra}</div>
    <p class="muted">${esc(o.cliente)} · ${esc(o.endereco || '')}</p>
    ${barra(r.pct)}<div class="etapa-f"><span>${pctf(r.pct)} concluído</span><span>Prazo ${fdata(o.prazo)}</span></div>
    <div class="etapa-f"><span>Gasto ${brl(r.gasto)}</span><span>Previsto ${brl(r.previsto)}</span></div></a>`;
}

function viewObras() {
  $app.innerHTML = `
  <div class="page-h"><div><h1>Minhas obras</h1><p class="muted">${db.obras.length} obra(s) cadastrada(s)</p></div>
  <div class="row">
    ${store.modo === 'local' ? '<button class="btn ghost sm" data-act="reset-demo">Restaurar demonstração</button>' : ''}
    <button class="btn ghost sm" data-act="exemplo">Criar obra de exemplo</button>
    <a class="btn amber" href="#/construtor/nova">+ Nova obra</a></div></div>
  <div class="grid-obras">${db.obras.map(o => cardObra(o, `#/construtor/obra/${o.id}/resumo`,
    o.clienteConta ? `<span class="tag ok" title="Cliente vinculado">✓ ${esc(o.clienteConta.nome)}</span>` : `<span class="tag muted" title="Código de acesso do cliente">${esc(o.codigo)}</span>`)).join('')
    || `<div class="card vazio-card"><h2>Nenhuma obra ainda</h2><p class="muted">Cadastre sua primeira obra ou crie uma obra de exemplo para conhecer o sistema.</p></div>`}</div>`;
}

function viewObrasCliente() {
  $app.innerHTML = `
  <div class="page-h"><div><h1>Minhas obras</h1><p class="muted">Olá, ${esc((store.usuario.nome || '').split(' ')[0] || store.usuario.email)}!</p></div></div>
  ${db.obras.length ? `<div class="grid-obras">${db.obras.map(o => cardObra(o, `#/cliente/${o.id}`)).join('')}</div>`
    : `<div class="card vazio-card"><h2>Vincule sua obra</h2><p class="muted">Peça ao seu construtor o <b>código de acesso</b> da obra e informe abaixo. Depois disso, você acompanha tudo por aqui.</p></div>`}
  <form data-form="vincular" class="card">
    <h3>${db.obras.length ? 'Vincular outra obra' : 'Código de acesso da obra'}</h3>
    <div class="row"><input name="codigo" required placeholder="Ex.: CASA-7K2M9Q" autocomplete="off"><button class="btn amber">Vincular obra</button></div>
  </form>`;
}

function viewNova() {
  $app.innerHTML = `
  <div class="page-h"><div><a href="#/construtor" class="voltar">← Obras</a><h1>Nova obra</h1></div></div>
  <form data-form="nova-obra" class="card form">
    <div class="fgrid">
      <label>Nome da obra<input name="nome" required placeholder="Ex.: Casa Jardim América"></label>
      <label>Cliente<input name="cliente" required></label>
      <label class="span2">Endereço<input name="endereco"></label>
      <label>Construtor / empresa<input name="construtor"></label>
      <label>Taxa de administração (%)<input name="taxaAdm" type="number" step="0.1" value="10"></label>
      <label>Início<input name="inicio" type="date" value="${hoje()}" required></label>
      <label>Prazo de entrega<input name="prazo" type="date" required></label>
      <label>Orçamento de custo (R$)<input name="orcamento" type="number" step="0.01" required></label>
      <label class="check"><input type="checkbox" name="padrao" checked> Criar etapas padrão e dividir o orçamento entre elas</label>
    </div>
    <div class="row end"><button class="btn amber">Criar obra</button></div>
  </form>`;
}

const ABAS = [['resumo', 'Resumo'], ['projeto', 'Projeto e medidas'], ['etapas', 'Etapas e andamento'], ['gastos', 'Gastos'], ['pagamentos', 'Pagamentos'], ['diario', 'Diário de obra'], ['boletos', 'Boletos'], ['config', 'Configurações']];

function viewObra(o, aba) {
  const a = analisarIA(o);
  let corpo = '';
  const etapaOpts = o.etapas.map(e => [e.id, e.nome]);

  if (aba === 'resumo') corpo = `
    <div class="kpis">
      ${kpi('Andamento', pctf(a.pct), `${o.etapas.filter(e => e.progresso >= 100).length}/${o.etapas.length} etapas concluídas`)}
      ${kpi('Gasto na obra', brl(a.gasto), `de ${brl(a.previsto)} previstos`)}
      ${kpi('Recebido do cliente', brl(a.pago), a.saldo >= 0 ? `saldo de ${brl(a.saldo)}` : `a receber ${brl(-a.saldo)}`)}
      ${kpi('Previsão de término (IA)', fdata(a.dataPrevista), a.atrasoDias > 0 ? `${a.atrasoDias} dias após o prazo` : 'dentro do prazo', a.atrasoDias > 7 ? 'bad' : 'ok')}
    </div>
    <div class="cols"><div class="card"><h3>Andamento × prazo</h3>${graficoProgresso(o, a)}</div>
    <div class="card"><h3>O que o cliente está vendo (alertas da IA)</h3>${painelAlertas(a)}</div></div>`;

  if (aba === 'projeto') corpo = `
    <div class="card"><h3>Ambientes e medidas</h3>${tabelaAmbientes(o, true)}
      <form data-form="ambiente" data-obra="${o.id}" class="fgrid sub">
        <label>Ambiente<input name="nome" required placeholder="Ex.: Sala"></label>
        <label>Comprimento (m)<input name="comp" type="number" step="0.01" required></label>
        <label>Largura (m)<input name="larg" type="number" step="0.01" required></label>
        <label>Pé-direito (m)<input name="pe" type="number" step="0.01" value="2.8" required></label>
        <label>Portas/janelas (m²)<input name="aberturas" type="number" step="0.01" value="0"></label>
        <label>Revestimento parede (m²)<input name="revest" type="number" step="0.01" value="0"></label>
        <label>Acabamento do piso<input name="acabPiso" placeholder="Ex.: Porcelanato 60x60"></label>
        <label>Acabamento da parede<input name="acabParede" placeholder="Ex.: Pintura acrílica"></label>
        <div class="row end span-all"><button class="btn">+ Adicionar ambiente</button></div>
      </form></div>
    <div class="card"><h3>Materiais necessários pelo projeto</h3>${tabelaMateriais(a)}</div>
    <div class="card"><h3>Memorial descritivo</h3>
      <form data-form="memorial" data-obra="${o.id}"><textarea name="memorial" rows="4" placeholder="Descreva o padrão da obra, materiais, especificações...">${esc(o.memorial)}</textarea>
      <div class="row end"><button class="btn">Salvar memorial</button></div></form></div>`;

  if (aba === 'etapas') corpo = `
    <div class="card"><h3>Etapas — arraste para atualizar o % de cada uma</h3>
    <p class="nota">O andamento geral é a média ponderada pelos pesos (soma atual dos pesos: ${num(sum(o.etapas, e => e.peso))}). Cada alteração fica registrada no histórico que a IA usa para medir o ritmo da obra.</p>
    <div class="scroll"><table class="tbl etapas-ed"><thead><tr><th>Etapa</th><th class="r">Peso</th><th class="r">Custo previsto</th><th class="r">Gasto</th><th>Andamento</th><th></th></tr></thead><tbody>
    ${o.etapas.map(e => `<tr>
      <td><input data-chg="etapa" data-obra="${o.id}" data-id="${e.id}" data-campo="nome" type="text" value="${esc(e.nome)}"></td>
      <td class="r"><input class="n" data-chg="etapa" data-obra="${o.id}" data-id="${e.id}" data-campo="peso" type="number" step="0.1" value="${e.peso}"></td>
      <td class="r"><input class="n w" data-chg="etapa" data-obra="${o.id}" data-id="${e.id}" data-campo="custoPrevisto" type="number" step="0.01" value="${e.custoPrevisto}"></td>
      <td class="r">${brl(a.porEtapa[e.id] || 0)}</td>
      <td class="slider"><input data-chg="etapa" data-obra="${o.id}" data-id="${e.id}" data-campo="progresso" type="range" min="0" max="100" step="5" value="${e.progresso}"><output>${e.progresso}%</output></td>
      <td><button class="x" data-act="remover" data-lista="etapas" data-obra="${o.id}" data-id="${e.id}">✕</button></td></tr>`).join('')}
    </tbody><tfoot><tr><td>Geral</td><td class="r">${num(sum(o.etapas, e => e.peso))}</td><td class="r">${brl(a.previsto)}</td><td class="r">${brl(a.gasto)}</td><td><b>${pctf(a.pct)}</b></td><td></td></tr></tfoot></table></div>
    <form data-form="etapa" data-obra="${o.id}" class="fgrid sub">
      <label>Nova etapa<input name="nome" required></label>
      <label>Peso<input name="peso" type="number" step="0.1" value="5"></label>
      <label>Custo previsto (R$)<input name="custoPrevisto" type="number" step="0.01"></label>
      <div class="row end"><button class="btn">+ Adicionar etapa</button></div>
    </form></div>`;

  if (aba === 'gastos') corpo = `
    <div class="card"><h3>Lançar gasto</h3>
    <form data-form="gasto" data-obra="${o.id}" class="fgrid">
      <label>Data<input name="data" type="date" value="${hoje()}" required></label>
      <label class="span2">Descrição<input name="descricao" required placeholder="Ex.: 50 sacos de cimento"></label>
      <label>Valor (R$)<input name="valor" type="number" step="0.01" required></label>
      <label>Categoria<select name="categoria">${opts(CATEGORIAS)}</select></label>
      <label>Etapa<select name="etapaId">${opts(etapaOpts)}</select></label>
      <label>Material (conferência da IA)<select name="material"><option value="">— outro —</option>${opts(Object.entries(MATERIAIS).map(([k, m]) => [k, `${m.nome} (${m.un})`]))}</select></label>
      <label>Quantidade<input name="quantidade" type="number" step="0.01"></label>
      <div class="row end span-all"><button class="btn amber">Lançar gasto</button></div>
    </form></div>
    <div class="card"><h3>Gastos lançados</h3>${listaGastos(o, true)}</div>`;

  if (aba === 'pagamentos') corpo = `
    <div class="atalho-bol"><span>Quer cobrar por boleto?</span><a class="btn sm amber" href="#/construtor/obra/${o.id}/boletos">+ Novo boleto</a></div>
    <div class="card"><h3>Registrar pagamento recebido do cliente</h3>
    <form data-form="pagamento" data-obra="${o.id}" class="fgrid">
      <label>Data<input name="data" type="date" value="${hoje()}" required></label>
      <label>Valor (R$)<input name="valor" type="number" step="0.01" required></label>
      <label>Forma<select name="forma">${opts(FORMAS_PGTO)}</select></label>
      <label>Descrição<input name="descricao" placeholder="Ex.: Parcela 6"></label>
      <div class="row end span-all"><button class="btn amber">Registrar pagamento</button></div>
    </form></div>
    <div class="card"><h3>Pagamentos</h3>${listaPagamentos(o, true)}</div>`;

  if (aba === 'diario') corpo = `
    <div class="card"><h3>Nova anotação</h3>
    <form data-form="diario-fotos" data-obra="${o.id}" class="stack">
      <div class="fgrid"><label>Data<input name="data" type="date" value="${hoje()}" required></label></div>
      <textarea name="texto" rows="3" required placeholder="O que foi feito hoje, ocorrências, clima, entregas..."></textarea>
      <div class="fotos-campo">
        <label class="btn ghost sm escolher-fotos">📷 Adicionar fotos<input type="file" name="fotos" accept="image/*" multiple hidden></label>
        <span class="muted pequeno" id="fotos-info">Até 10 fotos por anotação. Elas são reduzidas automaticamente antes do envio.</span>
      </div>
      <div class="fotos-previa" id="fotos-previa"></div>
      <div class="row end"><button class="btn amber">Publicar no diário</button></div>
    </form></div>
    <div class="card"><h3>Diário de obra</h3>${listaDiario(o, true)}</div>`;

  if (aba === 'config') corpo = `
    <form data-form="config" data-obra="${o.id}" class="card form"><h3>Dados da obra</h3>
    <div class="fgrid">
      <label>Nome<input name="nome" value="${esc(o.nome)}" required></label>
      <label>Cliente<input name="cliente" value="${esc(o.cliente)}"></label>
      <label>CPF / CNPJ do cliente<input name="clienteDoc" value="${esc(o.clienteDoc || '')}" inputmode="numeric" placeholder="Usado nos boletos"></label>
      <label class="span2">Endereço<input name="endereco" value="${esc(o.endereco)}"></label>
      <label>Construtor<input name="construtor" value="${esc(o.construtor)}"></label>
      <label>Código de acesso do cliente<input name="codigo" value="${esc(o.codigo)}"></label>
      <label>Início<input name="inicio" type="date" value="${o.inicio}"></label>
      <label>Prazo<input name="prazo" type="date" value="${o.prazo}"></label>
      <label>Orçamento de custo (R$)<input name="orcamento" type="number" step="0.01" value="${o.orcamento}"></label>
      <label>Taxa de administração (%)<input name="taxaAdm" type="number" step="0.1" value="${o.taxaAdm}"></label>
    </div>
    <div class="row between"><button type="button" class="btn danger" data-act="excluir-obra" data-obra="${o.id}">Excluir obra</button><button class="btn amber">Salvar</button></div>
    </form>
    <div class="card"><h3>Acesso do cliente</h3>
    ${o.clienteConta
      ? `<p>✓ Cliente vinculado: <b>${esc(o.clienteConta.nome)}</b> ${o.clienteConta.email ? `(${esc(o.clienteConta.email)})` : ''}</p>
         <button type="button" class="btn danger sm" data-act="desvincular" data-obra="${o.id}">Remover acesso deste cliente</button>`
      : `<p>Nenhum cliente vinculado ainda. Envie ao cliente o link do site e o código abaixo — ele cria a conta e informa o código.</p>
         <div class="codigo-box"><code>${esc(o.codigo)}</code><button type="button" class="btn sm" data-act="copiar" data-texto="${esc(o.codigo)}">Copiar código</button></div>`}
    </div>`;

  if (aba === 'boletos') corpo = abaBoletosConstrutor(o);
  const pedidos = (o.boletos || []).filter(b => b.status === 'solicitado').length;
  $app.innerHTML = `
  <div class="page-h"><div><a href="#/construtor" class="voltar">← Obras</a><h1>${esc(o.nome)}</h1>
    <p class="muted">${esc(o.cliente)} · ${o.clienteConta ? '<span class="tag ok">cliente vinculado</span>' : `código do cliente: <b>${esc(o.codigo)}</b>`}</p></div>
    <a class="btn ghost" href="#/cliente/${o.id}">👁 Ver como o cliente vê</a></div>
  <nav class="tabs">${ABAS.map(([k, l]) => `<a href="#/construtor/obra/${o.id}/${k}" class="${k === aba ? 'on' : ''}">${l}${k === 'boletos' && pedidos ? ` <span class="badge">${pedidos}</span>` : ''}</a>`).join('')}</nav>
  ${corpo}`;
}

