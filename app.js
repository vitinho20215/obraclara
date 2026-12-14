/* =====================================================================
   Estrutura das telas: menu dos módulos, componentes e janelas de formulário
   ===================================================================== */

const MODULOS = [
  ['planejamento', '01', '📐', 'Planejamento', 'Terreno, padrão, projeto e recursos'],
  ['orcamento', '02', '🧮', 'Orçamento', 'Quanto a obra deve custar'],
  ['financeiro', '03', '💰', 'Financeiro', 'Contas, despesas e saldo'],
  ['cronograma', '04', '📅', 'Cronograma', 'Etapas, datas e andamento'],
  ['compras', '05', '🛒', 'Compras e cotações', 'Materiais, fornecedores e entregas'],
  ['contratos', '06', '👷', 'Contratos e profissionais', 'Quem você contratou e quanto pagou'],
  ['diario', '07', '📷', 'Diário da obra', 'Fotos, visitas e ocorrências'],
  ['documentos', '08', '📁', 'Documentação', 'Projetos, alvarás e regularização'],
  ['assistente', '09', '✦', 'Assistente', 'Tire dúvidas com a IA'],
];
const modInfo = k => MODULOS.find(m => m[0] === k);

/* ---------- Componentes ---------- */
const barra = (p, cls = '') => `<div class="barra ${cls}" role="img" aria-label="${pctf(p)}"><span style="width:${Math.min(100, Math.max(0, p))}%"></span></div>`;
const kpi = (rot, val, sub = '', cls = '') => `<div class="kpi ${cls}"><div class="kpi-l">${rot}</div><div class="kpi-v">${val}</div>${sub ? `<div class="kpi-s">${sub}</div>` : ''}</div>`;
const tag = (txt, cls = '') => `<span class="tag ${cls}">${txt}</span>`;
const opts = (arr, sel) => arr.map(x => { const [v, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
const nomeEtapa = (o, id) => (o.etapas.find(e => e.id === id) || {}).nome || '';
const nomeContratado = (o, id) => (o.contratados.find(c => c.id === id) || {}).nome || '';
const vazio = (ic, txt, botao = '') => `<div class="vazio"><span class="ic" aria-hidden="true">${ic}</span><p>${txt}</p>${botao}</div>`;
const btnNovo = (form, rot, o, extra = '') => `<button class="btn prim" data-act="form" data-form="${form}" data-obra="${o.id}" ${extra}>+ ${rot}</button>`;
const btnEditar = (form, o, id, rot = 'Editar') => `<button class="icone" data-act="form" data-form="${form}" data-obra="${o.id}" data-id="${id}" aria-label="${rot}" title="${rot}">✏️</button>`;
const btnX = (o, lista, id, rot = 'Excluir') => `<button class="icone perigo" data-act="remover" data-lista="${lista}" data-obra="${o.id}" data-id="${id}" aria-label="${rot}" title="${rot}">🗑️</button>`;
const linkArq = (p, rot = 'Ver arquivo') => p && urlArquivo(p) ? `<button type="button" class="link" data-act="abrir-arq" data-p="${esc(p)}">📎 ${esc(rot)}</button>` : '';
const icAlerta = { alto: '⛔', medio: '⚠️', info: 'ℹ️', ok: '✅' };
const alertasHtml = (o, lista) => lista.length ? `<div class="alertas">${lista.map(x => `<a class="alerta ${x.nivel}" href="#/obra/${o.id}/${x.mod}"><span class="ic" aria-hidden="true">${icAlerta[x.nivel]}</span><span><strong>${esc(x.titulo)}</strong><span class="t">${esc(x.texto)}</span></span></a>`).join('')}</div>`
  : `<div class="alertas"><div class="alerta ok"><span class="ic" aria-hidden="true">✅</span><span><strong>Tudo em dia</strong><span class="t">Nenhum ponto de atenção agora.</span></span></div></div>`;

function cab(mod, desc, acoes = '') {
  const m = modInfo(mod);
  return `<div class="cab"><div><h1 tabindex="-1" id="titulo">${m ? m[3] : desc}</h1>${m && desc ? `<p>${desc}</p>` : ''}</div>${acoes ? `<div class="acoes">${acoes}</div>` : ''}</div>`;
}
function subnav(o, mod, itens, atual) {
  return `<nav class="subnav" aria-label="Seções">${itens.map(([k, l]) => `<a href="#/obra/${o.id}/${mod}/${k}" ${k === atual ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
}

/* ---------- Acessibilidade: tamanho da letra e contraste ---------- */
const PREF = 'obraclara:acess';
const prefs = () => { try { return JSON.parse(localStorage.getItem(PREF) || '{}'); } catch { return {}; } };
function aplicarAcess() {
  const p = prefs();
  document.documentElement.dataset.fonte = p.fonte || '';
  document.documentElement.dataset.contraste = p.contraste || '';
}
function mudarAcess(campo) {
  const p = prefs();
  if (campo === 'fonte') p.fonte = { '': 'g', g: 'gg', gg: '' }[p.fonte || ''];
  if (campo === 'contraste') p.contraste = p.contraste ? '' : 'alto';
  localStorage.setItem(PREF, JSON.stringify(p));
  aplicarAcess(); renderTopo();
  toast(campo === 'fonte' ? { '': 'Letra normal', g: 'Letra grande', gg: 'Letra muito grande' }[p.fonte] : p.contraste ? 'Alto contraste ligado' : 'Alto contraste desligado');
}
aplicarAcess();

/* ---------- Topo e menu lateral ---------- */
function renderTopo() {
  const u = store.usuario, p = prefs();
  document.getElementById('session').innerHTML = `
    <div class="acess" role="group" aria-label="Acessibilidade">
      <button class="btn sec sm" data-act="acess" data-campo="fonte" aria-label="Aumentar a letra" title="Aumentar a letra">A+</button>
      <button class="btn sec sm" data-act="acess" data-campo="contraste" aria-pressed="${!!p.contraste}" aria-label="Alto contraste" title="Alto contraste">◐</button>
    </div>
    ${u ? `<span class="quem">${esc(u.nome || u.email)}</span><button class="btn sec sm" data-act="sair">Sair</button>` : store.modo === 'local' ? tag('demonstração') : ''}`;
  document.querySelector('.btn-menu').hidden = !(u && location.hash.startsWith('#/obra/'));
}

function telaObra(o, mod, corpo) {
  const pend = { financeiro: o.contas.filter(c => c.status === 'aberto' && c.vencimento && c.vencimento <= addDias(hoje(), 7)).length, diario: ocorrenciasAbertas(o).length };
  const item = (k, n, ic, nome) => `<li><a href="#/obra/${o.id}/${k}" ${k === mod ? 'aria-current="page"' : ''}><span class="ic" aria-hidden="true">${ic}</span>${nome}${pend[k] ? `<span class="badge" aria-label="${pend[k]} pendente(s)">${pend[k]}</span>` : ''}</a></li>`;
  $app.className = '';
  $app.innerHTML = `<div class="layout">
    <nav class="lateral" id="menu" aria-label="Módulos da obra">
      <div class="obra-nome">${esc(o.nome)}<small>${pctf(progressoGeral(o))} concluído</small></div>
      <ul class="menu">
        ${item('inicio', '', '🏠', 'Início')}
        ${MODULOS.map(([k, n, ic, nome]) => item(k, n, ic, nome)).join('')}
        <li><hr></li>
        <li><a href="#/obras"><span class="ic" aria-hidden="true">🏘️</span>Minhas obras</a></li>
      </ul>
    </nav>
    <div class="conteudo">${corpo}</div>
  </div>`;
}

/* ---------- Login ---------- */
function viewLogin() {
  const demo = store.modo === 'local';
  const aba = (k, l) => `<button type="button" data-act="tela" data-tela="${k}" aria-pressed="${telaLogin === k}">${l}</button>`;
  let form;
  if (telaLogin === 'cadastro') form = `
    <form data-form="cadastro" class="pilha-form">
      <label>Seu nome<input name="nome" required autocomplete="name"></label>
      <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
      <label>Senha <span class="dica-campo">mínimo 6 caracteres</span><input name="senha" type="password" minlength="6" required autocomplete="new-password"></label>
      <button class="btn prim">Criar conta</button>
    </form>`;
  else if (telaLogin === 'recuperar') form = `
    <form data-form="recuperar" class="pilha-form">
      <h2>Recuperar senha</h2>
      <p class="muted">Enviaremos um link para você criar uma nova senha.</p>
      <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
      <button class="btn prim">Enviar link</button>
      <button type="button" class="link" data-act="tela" data-tela="entrar">Voltar</button>
    </form>`;
  else form = `
    <form data-form="entrar" class="pilha-form">
      <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
      <label>Senha<input name="senha" type="password" required autocomplete="current-password"></label>
      <button class="btn prim">Entrar</button>
      ${demo ? '' : '<button type="button" class="link" data-act="tela" data-tela="recuperar">Esqueci minha senha</button>'}
    </form>`;
  $app.className = 'simples';
  $app.innerHTML = `
  <div class="login">
    <section class="login-hero">
      <h1 tabindex="-1" id="titulo">Sua obra sob controle, do terreno à chave.</h1>
      <p>Planeje, acompanhe gastos e prazos e tire dúvidas com um assistente que fala a sua língua.</p>
      <ul class="beneficios">
        <li>📐 Planejamento e orçamento claros</li>
        <li>💰 Contas, pagamentos e saldo num lugar só</li>
        <li>📅 Cronograma com aviso de atraso</li>
        <li>✦ Assistente que explica termos e confere orçamentos</li>
      </ul>
    </section>
    <section class="card">
      ${telaLogin !== 'recuperar' ? `<div class="seg" role="group" aria-label="Entrar ou criar conta">${aba('entrar', 'Entrar')}${aba('cadastro', 'Criar conta')}</div>` : ''}
      ${form}
      ${demo ? `<div class="aviso-modo"><b>Modo demonstração</b>: os dados ficam só neste navegador.<br>
        <button type="button" class="btn sec sm" style="margin-top:.6rem" data-act="demo-login" data-email="dono@demo.com">Entrar com a conta de teste</button></div>` : ''}
    </section>
  </div>`;
}

function viewNovaSenha() {
  $app.className = 'simples';
  $app.innerHTML = `
  <form data-form="nova-senha" class="card pilha-form estreito">
    <h1 tabindex="-1" id="titulo">Criar nova senha</h1>
    <label>Nova senha <span class="dica-campo">mínimo 6 caracteres</span><input name="senha" type="password" minlength="6" required autocomplete="new-password"></label>
    <button class="btn prim">Salvar</button>
  </form>`;
}

/* ---------- Minhas obras ---------- */
function viewObras() {
  $app.className = 'simples';
  $app.innerHTML = `
  <div class="cab"><div><h1 tabindex="-1" id="titulo">Minhas obras</h1><p>Olá, ${esc((store.usuario.nome || '').split(' ')[0] || 'tudo bem')}!</p></div>
    <div class="acoes">
      ${store.modo === 'local' ? '<button class="btn sec" data-act="reset-demo">Restaurar demonstração</button>' : ''}
      <button class="btn sec" data-act="exemplo">Criar obra de exemplo</button>
      <button class="btn prim" data-act="form" data-form="obra">+ Nova obra</button></div></div>
  ${db.obras.length ? `<div class="obras">${db.obras.map(o => {
    const a = analisarIA(o), at = a.alertas.filter(x => x.nivel === 'alto').length;
    return `<a class="card obra-card" href="#/obra/${o.id}/inicio">
      <div style="display:flex;justify-content:space-between;gap:.5rem"><h2 style="margin:0">${esc(o.nome)}</h2>${at ? tag(`⛔ ${at} alerta(s)`, 'bad') : tag('✓ em dia', 'ok')}</div>
      <span class="muted pequeno">${esc(o.endereco || '')}</span>
      ${barra(a.pct)}<span class="pequeno">${pctf(a.pct)} concluído · previsão ${fdata(a.dataPrevista)}</span></a>`;
  }).join('')}</div>`
    : `<div class="card">${vazio('🏗️', 'Cadastre sua obra para começar. Leva menos de um minuto.', '<button class="btn prim" data-act="form" data-form="obra">+ Nova obra</button>')}</div>`}`;
}

/* =====================================================================
   Janelas de formulário (dialog)
   Cada formulário é descrito em FORMS (modulos.js) com a lista de campos.
   Tipos de campo: text, tel, moeda, num, data, select, area, arquivo, fotos, check, html
   ===================================================================== */
let dlg = null; // { chave, obraId, item, def, extra, volta }

function campoHtml(c, v) {
  const id = 'f-' + c.n, req = c.req ? 'required' : '', dica = c.dica ? `<span class="dica-campo" id="${id}-d">${c.dica}</span>` : '';
  const desc = c.dica ? `aria-describedby="${id}-d"` : '', cls = c.cheio || ['area', 'fotos', 'arquivo', 'html'].includes(c.t) ? 'cheio' : '';
  const val = v ?? c.val ?? '';
  const lbl = `${c.l}${c.req || c.t === 'check' || c.t === 'html' || (c.t === 'select' && c.vazio === false) ? '' : ' <span class="dica-campo">(opcional)</span>'}`;
  switch (c.t) {
    case 'html': return `<div class="cheio">${c.html}</div>`;
    case 'select': return `<label class="${cls}" for="${id}">${lbl}${dica}<select id="${id}" name="${c.n}" ${req} ${desc}>${c.vazio !== false ? `<option value="">${c.vazio || 'Selecione'}</option>` : ''}${opts(c.opts, val)}</select></label>`;
    case 'area': return `<label class="${cls}" for="${id}">${lbl}${dica}<textarea id="${id}" name="${c.n}" ${req} ${desc} placeholder="${esc(c.ph || '')}">${esc(val)}</textarea></label>`;
    case 'check': return `<label class="chk ${c.cheio ? 'cheio' : ''}"><input type="checkbox" name="${c.n}" ${val ? 'checked' : ''}> ${c.l}</label>`;
    case 'arquivo': return `<label class="cheio" for="${id}">${lbl}${dica}<input id="${id}" type="file" name="arquivo" accept="${c.accept || 'application/pdf,image/*'}" ${desc}>${v ? '<span class="dica-campo">Já tem arquivo. Escolha outro só se quiser trocar.</span>' : ''}</label>`;
    case 'fotos': return `<div class="cheio"><span class="rotulo">${c.l}${c.obrig ? '' : ' <span class="dica-campo">(opcional)</span>'}</span>${campoFotos()}</div>`;
    default: {
      const tipo = { moeda: 'number', num: 'number', data: 'date', tel: 'tel' }[c.t] || 'text';
      const extra = c.t === 'moeda' ? 'step="0.01" min="0" inputmode="decimal"' : c.t === 'num' ? `step="${c.step || 'any'}" min="${c.min ?? 0}" inputmode="decimal"` : '';
      return `<label class="${cls}" for="${id}">${lbl}${dica}<input id="${id}" type="${tipo}" name="${c.n}" value="${esc(val)}" ${req} ${extra} ${desc} placeholder="${esc(c.ph || '')}" ${c.attrs || ''}></label>`;
    }
  }
}

function abrirForm(chave, obraId, itemId, extra = {}) {
  const F = FORMS[chave];
  const o = obraId ? obra(obraId) : null;
  const item = F.lista && itemId ? (o[F.lista] || []).find(x => x.id === itemId) : null;
  const def = { ...F, ...F.montar(o, item, extra) };
  dlg = { chave, obraId, item, def, extra, volta: document.activeElement };
  fotosEscolhidas = [];
  const el = document.getElementById('dlg');
  el.className = def.largo ? 'largo' : '';
  el.innerHTML = `<form id="dlg-form" ${def.campos.some(c => c.t === 'fotos') ? 'data-fotos' : ''} novalidate>
    <header><h2 id="dlg-t">${def.titulo}</h2><button type="button" class="icone" data-act="dlg-fechar" aria-label="Fechar">✕</button></header>
    <div class="corpo">${def.intro ? `<p class="muted">${def.intro}</p>` : ''}<div class="campos">${def.campos.map(c => campoHtml(c, item ? (c.v ? c.v(item) : item[c.n]) : c.val)).join('')}</div>
      <p class="erro-campo" id="dlg-erro" role="alert"></p></div>
    <footer>${def.somenteLer ? '<button type="button" class="btn prim" data-act="dlg-fechar">Fechar</button>' : `${item && F.lista && def.excluir !== false ? `<button type="button" class="btn perigo" style="margin-right:auto" data-act="remover" data-lista="${F.lista}" data-obra="${o.id}" data-id="${item.id}">Excluir</button>` : ''}
      <button type="button" class="btn sec" data-act="dlg-fechar">Cancelar</button><button class="btn prim">${def.botao || 'Salvar'}</button>`}</footer>
  </form>`;
  el.setAttribute('aria-labelledby', 'dlg-t');
  el.showModal();
  const prim = el.querySelector('.corpo input:not([type=file]):not([type=checkbox]), .corpo select, .corpo textarea');
  if (prim) prim.focus();
  if (def.aoAbrir) def.aoAbrir(el);
}

function fecharForm() {
  const el = document.getElementById('dlg');
  if (el.open) el.close();
  fotosEscolhidas = [];
  const volta = dlg && dlg.volta;
  // PDF enviado para a IA ler, mas a cotação não foi salva: apaga
  if (dlg && dlg.extra && dlg.extra.arquivoIA && !dlg.extra.salvo) store.removerArquivos([dlg.extra.arquivoIA]);
  dlg = null;
  if (volta && document.contains(volta)) volta.focus();
}

function lerDados(form, campos) {
  const d = {};
  campos.forEach(c => {
    if (['arquivo', 'fotos', 'html'].includes(c.t) || !c.n) return;
    const el = form.elements[c.n];
    if (!el) return;
    if (c.t === 'check') d[c.n] = el.checked;
    else if (c.t === 'moeda' || c.t === 'num') d[c.n] = el.value === '' ? '' : +el.value;
    else d[c.n] = el.value.trim();
  });
  return d;
}

// Salvar padrão: envia arquivo/fotos, grava o registro e, se der erro, apaga o que já subiu
async function salvarPadrao(o, dados, item, form, def, F) {
  const lista = F.lista, pasta = def.pasta || lista, enviados = [];
  const campos = { ...dados };
  if (def.campos.some(c => c.t === 'arquivo')) {
    const arq = await enviarArquivoDoForm(form, o.id, pasta);
    if (arq) { campos.arquivo = arq; enviados.push(arq); }
  }
  if (def.campos.some(c => c.t === 'fotos') && fotosEscolhidas.length) {
    const fs = await enviarFotos(o.id, pasta);
    enviados.push(...fs);
    campos.fotos = [...((item && item.fotos) || []), ...fs];
  }
  try {
    if (!item) return await store.inserir(o.id, lista, { ...(def.padrao || {}), ...campos });
    await store.alterar(o.id, lista, item.id, campos);
  } catch (err) { if (enviados.length) await store.removerArquivos(enviados); throw err; }
  if (campos.arquivo && item.arquivo) await store.removerArquivos([item.arquivo]);
  return item.id;
}

async function enviarForm(form) {
  if (!dlg) return;
  const { def, item } = dlg, F = FORMS[dlg.chave];
  const erro = document.getElementById('dlg-erro');
  // validação clara, em texto (o balão do navegador nem sempre é lido pelos leitores de tela)
  const falta = def.campos.find(c => c.req && form.elements[c.n] && !String(form.elements[c.n].value).trim());
  if (falta) { erro.textContent = `Preencha: ${falta.l}.`; form.elements[falta.n].focus(); return; }
  let dados = lerDados(form, def.campos);
  if (def.validar) { const m = def.validar(dados, form, item); if (m) { erro.textContent = m; return; } }
  if (def.transformar) dados = def.transformar(dados, item) || dados;
  const o = dlg.obraId ? obra(dlg.obraId) : null, extra = dlg.extra;
  let id;
  const ok = await acao(async () => {
    id = def.salvar ? await def.salvar(o, dados, item, form, extra) : await salvarPadrao(o, dados, item, form, def, F);
    if (def.depois) await def.depois(o, dados, item, id, extra);
    fecharForm();
  }, def.msg || (item || !F.lista ? 'Alterações salvas' : 'Adicionado'));
  const destino = ok && def.irPara && def.irPara(id, o);
  if (destino) go(destino);
}
