/* =====================================================================
   Camada de dados do ObraClara.
   - Modo "supabase": login real + banco Postgres online (config.js preenchido)
   - Modo "local":    demonstração, tudo salvo no navegador
   Só o dono da obra usa o site: cada conta vê apenas as próprias obras.
   ===================================================================== */

const CFG = window.OBRACLARA_CONFIG || {};
// "?demo" no endereço força o modo demonstração (útil para apresentar sem mexer no banco real)
const MODO = /[?&]demo\b/.test(location.search) ? 'local' : CFG.supabaseUrl && CFG.supabaseAnonKey && !/SEU-PROJETO|SUA-CHAVE/.test(CFG.supabaseUrl + CFG.supabaseAnonKey) ? 'supabase' : 'local';
const LISTAS = ['etapas', 'ambientes', 'gastos', 'pagamentos', 'diario', 'historico', 'contas', 'contratados', 'checklist', 'documentos', 'compras', 'orcamentos', 'avancos'];
let db = { obras: [] };
function obra(id) { return db.obras.find(o => o.id === id); }
// Endereços temporários dos arquivos guardados no Supabase Storage (fotos, PDFs)
const urlsArquivos = {};
const urlArquivo = p => (!p ? '' : /^(data:|blob:|https?:)/.test(p) ? p : urlsArquivos[p] || '');
const BUCKET = 'obra-arquivos';
// Todos os arquivos de uma obra (para gerar endereços e apagar junto)
const arquivosDe = (l, x) => [...(Array.isArray(x.fotos) ? x.fotos : []), ...(x.arquivo ? [x.arquivo] : [])];

/* ---------------------------------------------------------------------
   Backend local (demonstração)
   --------------------------------------------------------------------- */
const Local = {
  KEY: 'obraclara:v4', SESS: 'obraclara:usuario',
  ler() {
    try { const d = JSON.parse(localStorage.getItem(this.KEY)); if (d && d.usuarios) return d; } catch (e) { /* ignora */ }
    return this.semente();
  },
  semente() {
    const ex = exemplo(); ex.donoId = 'u-dono';
    const d = { usuarios: [{ id: 'u-dono', email: 'dono@demo.com', senha: 'demo123', nome: 'Ana Souza' }], obras: [ex] };
    this.gravar(d); return d;
  },
  gravar(d) {
    try { localStorage.setItem(this.KEY, JSON.stringify(d)); }
    catch (e) { throw new Error('Sem espaço no modo demonstração (o navegador guarda pouco). Remova algumas fotos ou ligue o banco online.'); }
  },
  mexer(obraId, fn) {
    const d = this.ler(); const o = d.obras.find(x => x.id === obraId); if (!o) throw new Error('Obra não encontrada.');
    LISTAS.forEach(l => { o[l] = o[l] || []; });
    const r = fn(o, d); this.gravar(d); return r;
  },
  // No modo demonstração, o arquivo vira texto (data URL) guardado no próprio registro
  async enviarArquivo(obraId, blob) {
    return new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = falha; r.readAsDataURL(blob); });
  },
  async removerArquivos() {},

  async usuarioAtual() {
    const u = this.ler().usuarios.find(x => x.id === localStorage.getItem(this.SESS));
    return u ? { id: u.id, email: u.email, nome: u.nome } : null;
  },
  async entrar(email, senha) {
    const u = this.ler().usuarios.find(x => x.email.toLowerCase() === email.trim().toLowerCase() && x.senha === senha);
    if (!u) throw new Error('E-mail ou senha incorretos.');
    localStorage.setItem(this.SESS, u.id);
  },
  async cadastrar({ nome, email, senha }) {
    const d = this.ler();
    if (d.usuarios.some(x => x.email.toLowerCase() === email.trim().toLowerCase())) throw new Error('Já existe uma conta com este e-mail.');
    if ((senha || '').length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
    const u = { id: uid(), nome, email: email.trim(), senha };
    d.usuarios.push(u); this.gravar(d); localStorage.setItem(this.SESS, u.id);
    return { confirmar: false };
  },
  async sair() { localStorage.removeItem(this.SESS); },
  async recuperarSenha() { throw new Error('No modo demonstração não há envio de e-mail.'); },
  async novaSenha() { throw new Error('Indisponível no modo demonstração.'); },

  async carregarObras(u) {
    return this.ler().obras.filter(o => o.donoId === u.id).map(o => { LISTAS.forEach(l => { o[l] = o[l] || []; }); o.plano = o.plano || {}; return o; });
  },
  async criarObra(u, campos, etapas) {
    const d = this.ler();
    const o = { id: uid(), donoId: u.id, memorial: '', projetoPdf: '', plano: {}, ...campos, etapas: etapas.map(e => ({ id: uid(), ...e })),
      historico: [{ data: campos.inicio || hoje(), pct: 0 }] };
    LISTAS.forEach(l => { o[l] = o[l] || []; });
    d.obras.push(o); this.gravar(d); return o.id;
  },
  async importarObra(u, ex) {
    const d = this.ler();
    const o = JSON.parse(JSON.stringify(ex));
    Object.assign(o, { id: uid(), donoId: u.id });
    d.obras.push(o); this.gravar(d); return o.id;
  },
  async salvarObra(id, campos) { this.mexer(id, o => Object.assign(o, campos)); },
  async excluirObra(id) { const d = this.ler(); d.obras = d.obras.filter(o => o.id !== id); this.gravar(d); },
  async inserir(obraId, lista, item) { return this.mexer(obraId, o => { const n = { id: uid(), ...item }; o[lista].push(n); return n.id; }); },
  async inserirVarios(obraId, lista, itens) { this.mexer(obraId, o => { itens.forEach(i => o[lista].push({ id: uid(), ...i })); }); },
  async alterar(obraId, lista, id, campos) { this.mexer(obraId, o => Object.assign(o[lista].find(x => x.id === id) || {}, campos)); },
  async remover(obraId, lista, id) { this.mexer(obraId, o => { o[lista] = o[lista].filter(x => x.id !== id); }); },
  async salvarHistorico(obraId, data, pct) {
    this.mexer(obraId, o => { const h = o.historico.find(x => x.data === data); if (h) h.pct = pct; else o.historico.push({ data, pct }); });
  },
  // IA simulada: nada sai do navegador
  async lerComIA(tipo) { await new Promise(r => setTimeout(r, 700)); return iaSimulada(tipo); },
  async conversarIA(obraId, mensagens) { await new Promise(r => setTimeout(r, 400)); return { resposta: responderIA(obra(obraId), mensagens[mensagens.length - 1].content), simulado: true }; },
  resetar() { localStorage.removeItem(this.KEY); localStorage.removeItem(this.SESS); },
};

/* ---------------------------------------------------------------------
   Backend Supabase (login real + banco online)
   --------------------------------------------------------------------- */
let sb = null;
const MAPAS = {
  obras: { taxaAdm: 'taxa_adm', projetoPdf: 'projeto_pdf', donoId: 'dono_id' },
  etapas: { custoPrevisto: 'custo_previsto', custoMaterial: 'custo_material', custoMao: 'custo_mao' },
  ambientes: { acabPiso: 'acab_piso', acabParede: 'acab_parede' },
  gastos: { etapaId: 'etapa_id' },
  pagamentos: { contratadoId: 'contratado_id' },
  diario: { contratadoId: 'contratado_id' }, historico: {},
  contas: { linhaDigitavel: 'linha_digitavel', pagoEm: 'pago_em', contratadoId: 'contratado_id' },
  contratados: { valorCombinado: 'valor_combinado' },
  checklist: { etapaId: 'etapa_id' },
  documentos: {},
  compras: { etapaId: 'etapa_id', entregueEm: 'entregue_em' },
  orcamentos: { prazoDias: 'prazo_dias' },
  avancos: { etapaId: 'etapa_id', confirmadoEm: 'confirmado_em' },
};
const COLUNAS = {
  obras: ['nome', 'endereco', 'construtor', 'inicio', 'prazo', 'orcamento', 'taxaAdm', 'memorial', 'projetoPdf', 'plano'],
  etapas: ['nome', 'peso', 'progresso', 'custoPrevisto', 'custoMaterial', 'custoMao', 'ordem', 'inicio', 'fim'],
  ambientes: ['nome', 'comp', 'larg', 'pe', 'aberturas', 'revest', 'acabPiso', 'acabParede'],
  gastos: ['data', 'descricao', 'categoria', 'etapaId', 'valor', 'material', 'quantidade', 'arquivo'],
  pagamentos: ['data', 'valor', 'forma', 'descricao', 'contratadoId', 'arquivo'],
  diario: ['data', 'tipo', 'texto', 'fotos', 'status', 'contratadoId', 'prazo'],
  historico: ['data', 'pct'],
  contas: ['descricao', 'favorecido', 'contratadoId', 'valor', 'vencimento', 'linhaDigitavel', 'arquivo', 'status', 'pagoEm'],
  contratados: ['tipo', 'nome', 'servico', 'telefone', 'valorCombinado', 'aditivos', 'observacao', 'arquivo'],
  checklist: ['etapaId', 'item', 'status', 'observacao', 'fotos', 'data'],
  documentos: ['tipo', 'nome', 'data', 'arquivo', 'observacao'],
  compras: ['item', 'quantidade', 'un', 'etapaId', 'status', 'fornecedor', 'valor', 'frete', 'condicoes', 'previsao', 'entregueEm', 'arquivo'],
  orcamentos: ['fornecedor', 'servico', 'data', 'prazoDias', 'valor', 'frete', 'condicoes', 'itens', 'arquivo', 'observacao', 'status'],
  // a data e hora da confirmação (confirmado_em) é preenchida pelo próprio banco, não pelo navegador
  avancos: ['etapaId', 'pct', 'fotos', 'observacao'],
};
function paraDb(t, obj) {
  const m = MAPAS[t], out = {};
  for (const k of COLUNAS[t]) if (k in obj) out[m[k] || k] = obj[k] === '' ? null : obj[k];
  return out;
}
function doDb(t, row) {
  const inv = Object.fromEntries(Object.entries(MAPAS[t]).map(([a, b]) => [b, a])), out = {};
  for (const [k, v] of Object.entries(row)) out[inv[k] || k] = v === null ? '' : v;
  return out;
}
function traduzir(err) {
  const m = (err && err.message) || String(err);
  const t = [
    [/Invalid login credentials/i, 'E-mail ou senha incorretos.'],
    [/already registered|already been registered/i, 'Já existe uma conta com este e-mail.'],
    [/Email not confirmed/i, 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada e o spam).'],
    [/Password should be at least/i, 'A senha precisa ter pelo menos 6 caracteres.'],
    [/rate limit|too many/i, 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.'],
    [/row-level security|permission denied/i, 'Você não tem permissão para fazer isso. Se acabou de atualizar o site, rode de novo o arquivo supabase/schema.sql.'],
    [/Failed to fetch|NetworkError/i, 'Sem conexão com o servidor. Verifique sua internet.'],
    [/relation .* does not exist|column .* does not exist|Could not find/i, 'O banco ainda está na versão antiga. Rode de novo o arquivo supabase/schema.sql no Supabase.'],
  ].find(([re]) => re.test(m));
  return new Error(t ? t[1] : m);
}
const ok = ({ data, error }) => { if (error) throw traduzir(error); return data; };
const urlBase = () => location.origin + location.pathname;

const Supa = {
  async iniciar() {
    if (!window.supabase) throw new Error('Não foi possível carregar a biblioteca do Supabase. Verifique sua conexão com a internet.');
    sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') store.recuperando = true; });
    await sb.auth.getSession(); // processa links de confirmação / recuperação de senha
  },
  async usuarioAtual() {
    const { data: { session } } = await sb.auth.getSession();
    const user = session && session.user;
    if (!user) return null;
    const p = ok(await sb.from('perfis').select('nome').eq('id', user.id).maybeSingle()) || {};
    return { id: user.id, email: user.email, nome: p.nome || (user.user_metadata || {}).nome || '' };
  },
  async entrar(email, senha) { ok(await sb.auth.signInWithPassword({ email: email.trim(), password: senha })); },
  async cadastrar({ nome, email, senha }) {
    const data = ok(await sb.auth.signUp({ email: email.trim(), password: senha, options: { data: { nome }, emailRedirectTo: urlBase() } }));
    return { confirmar: !data.session };
  },
  async sair() { await sb.auth.signOut(); },
  async recuperarSenha(email) { ok(await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: urlBase() })); },
  async novaSenha(senha) { ok(await sb.auth.updateUser({ password: senha })); },

  async carregarObras() {
    const rows = ok(await sb.from('obras').select(`*, ${LISTAS.map(l => l + '(*)').join(', ')}`).order('criado_em'));
    // gera endereços temporários (válidos por 6 h) para fotos e PDFs privados
    const caminhos = rows.flatMap(r => [r.projeto_pdf, ...LISTAS.flatMap(l => (r[l] || []).flatMap(x => arquivosDe(l, x)))])
      .filter(p => p && !urlsArquivos[p] && !/^(data:|blob:|https?:)/.test(p));
    if (caminhos.length) {
      const assinados = ok(await sb.storage.from(BUCKET).createSignedUrls(caminhos, 6 * 3600));
      assinados.forEach(a => { if (a.signedUrl) urlsArquivos[a.path] = a.signedUrl; });
    }
    return rows.map(r => {
      const o = doDb('obras', r);
      o.plano = o.plano || {};
      LISTAS.forEach(l => { o[l] = (r[l] || []).map(x => doDb(l, x)); });
      o.etapas.sort((a, b) => a.ordem - b.ordem);
      o.historico.sort((a, b) => a.data.localeCompare(b.data));
      return o;
    });
  },
  async enviarArquivo(obraId, blob, pasta) {
    const ext = { 'application/pdf': 'pdf', 'image/png': 'png', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' }[blob.type] || 'jpg';
    const caminho = `${obraId}/${pasta}/${Date.now()}-${uid()}.${ext}`;
    ok(await sb.storage.from(BUCKET).upload(caminho, blob, { contentType: blob.type, upsert: false }));
    return caminho;
  },
  async removerArquivos(caminhos) {
    const meus = caminhos.filter(p => p && !/^(data:|blob:|https?:)/.test(p));
    if (meus.length) await sb.storage.from(BUCKET).remove(meus);
  },
  async criarObra(u, campos, etapas) {
    const { id } = ok(await sb.from('obras').insert(paraDb('obras', campos)).select('id').single());
    if (etapas.length) ok(await sb.from('etapas').insert(etapas.map(e => ({ ...paraDb('etapas', e), obra_id: id }))));
    ok(await sb.from('historico').upsert({ obra_id: id, data: campos.inicio || hoje(), pct: 0 }));
    return id;
  },
  async importarObra(u, ex) {
    const id = await this.criarObra(u, ex, []);
    const ins = async (l, arr) => arr.length ? ok(await sb.from(l).insert(arr.map(x => ({ ...paraDb(l, x), obra_id: id }))).select('id')) : [];
    const novas = await ins('etapas', ex.etapas);
    const mapaE = {}; ex.etapas.forEach((e, i) => { mapaE[e.id] = novas[i].id; });
    const novosC = await ins('contratados', ex.contratados);
    const mapaC = {}; ex.contratados.forEach((c, i) => { mapaC[c.id] = novosC[i].id; });
    const comE = x => ({ ...x, etapaId: mapaE[x.etapaId] || '' }), comC = x => ({ ...x, contratadoId: mapaC[x.contratadoId] || '' });
    await ins('ambientes', ex.ambientes);
    await ins('gastos', ex.gastos.map(comE));
    await ins('pagamentos', ex.pagamentos.map(comC));
    await ins('contas', ex.contas.map(comC));
    await ins('checklist', ex.checklist.map(comE));
    await ins('compras', ex.compras.map(comE));
    await ins('documentos', ex.documentos);
    await ins('orcamentos', ex.orcamentos);
    await ins('diario', ex.diario.map(comC));
    ok(await sb.from('historico').upsert(ex.historico.map(h => ({ ...h, obra_id: id }))));
    return id;
  },
  async salvarObra(id, campos) { ok(await sb.from('obras').update(paraDb('obras', campos)).eq('id', id)); },
  async excluirObra(id) { ok(await sb.from('obras').delete().eq('id', id)); },
  async inserir(obraId, lista, item) { return ok(await sb.from(lista).insert({ ...paraDb(lista, item), obra_id: obraId }).select('id').single()).id; },
  async inserirVarios(obraId, lista, itens) { if (itens.length) ok(await sb.from(lista).insert(itens.map(i => ({ ...paraDb(lista, i), obra_id: obraId })))); },
  async alterar(obraId, lista, id, campos) { ok(await sb.from(lista).update(paraDb(lista, campos)).eq('id', id)); },
  async remover(obraId, lista, id) { ok(await sb.from(lista).delete().eq('id', id)); },
  async salvarHistorico(obraId, data, pct) { ok(await sb.from('historico').upsert({ obra_id: obraId, data, pct })); },

  // IA: tudo passa pela função do servidor (supabase/functions/ia), que guarda a chave da Anthropic
  async chamarIA(body) {
    const { data, error } = await sb.functions.invoke('ia', { body });
    if (error) {
      let msg = '';
      const resp = error.context;
      try { if (resp && resp.status !== 404) msg = (await resp.json()).erro; } catch { /* sem corpo */ }
      if (!msg && ((resp && resp.status === 404) || /Failed to send/i.test(error.message || ''))) msg = 'A função "ia" ainda não foi publicada no Supabase. Veja o passo a passo em COMO-CONFIGURAR.md.';
      throw new Error(msg || error.message || 'Erro ao falar com a IA.');
    }
    if (data && data.erro) throw new Error(data.erro);
    return data;
  },
  lerComIA(tipo, obraId, caminho) { return this.chamarIA({ tipo, obraId, caminho }); },
  conversarIA(obraId, mensagens, contexto) { return this.chamarIA({ tipo: 'chat', obraId, mensagens, contexto }); },
};

/* ---------------------------------------------------------------------
   Fachada usada pelas telas
   --------------------------------------------------------------------- */
const backend = MODO === 'supabase' ? Supa : Local;
const store = {
  modo: MODO, usuario: null, recuperando: false,
  async iniciar() {
    if (backend.iniciar) await backend.iniciar();
    this.usuario = await backend.usuarioAtual();
    if (this.usuario) await this.recarregar();
  },
  async recarregar() { db.obras = this.usuario ? await backend.carregarObras(this.usuario) : []; },
  async entrar(email, senha) { await backend.entrar(email, senha); this.usuario = await backend.usuarioAtual(); await this.recarregar(); },
  async cadastrar(dados) {
    const r = await backend.cadastrar(dados);
    if (!r.confirmar) { this.usuario = await backend.usuarioAtual(); await this.recarregar(); }
    return r;
  },
  async sair() { await backend.sair(); this.usuario = null; db.obras = []; },
  recuperarSenha: email => backend.recuperarSenha(email),
  async novaSenha(s) { await backend.novaSenha(s); this.recuperando = false; },
  criarObra(campos, usarPadrao) { return backend.criarObra(this.usuario, campos, usarPadrao ? etapasPadrao(campos.orcamento, campos.inicio, campos.prazo) : []); },
  importarObra(ex) { return backend.importarObra(this.usuario, ex); },
  salvarObra: (id, c) => backend.salvarObra(id, c),
  async excluirObra(id) {
    const o = obra(id);
    await backend.excluirObra(id);
    if (o) await backend.removerArquivos([o.projetoPdf, ...LISTAS.flatMap(l => (o[l] || []).flatMap(x => arquivosDe(l, x)))]).catch(() => {});
  },
  inserir: (o, l, item) => backend.inserir(o, l, item),
  inserirVarios: (o, l, itens) => backend.inserirVarios(o, l, itens),
  alterar: (o, l, id, c) => backend.alterar(o, l, id, c),
  async remover(obraId, lista, id) {
    const o = obra(obraId) || {};
    const it = (o[lista] || []).find(x => x.id === id) || {};
    // apagar uma etapa apaga também as fotos de avanço dela
    const extras = lista === 'etapas' ? (o.avancos || []).filter(a => a.etapaId === id) : [];
    for (const a of extras) await backend.remover(obraId, 'avancos', a.id);
    await backend.remover(obraId, lista, id);
    const arquivos = [...arquivosDe(lista, it), ...extras.flatMap(a => arquivosDe('avancos', a))];
    if (arquivos.length) await backend.removerArquivos(arquivos).catch(() => {});
  },
  enviarArquivo: (obraId, blob, pasta) => backend.enviarArquivo(obraId, blob, pasta),
  removerArquivos: c => backend.removerArquivos(c).catch(() => {}),
  salvarHistorico: (o, d, p) => backend.salvarHistorico(o, d, p),
  lerComIA: (tipo, obraId, caminho) => backend.lerComIA(tipo, obraId, caminho),
  conversarIA: (obraId, mensagens, contexto) => backend.conversarIA(obraId, mensagens, contexto),
  resetarDemo() { if (MODO === 'local') Local.resetar(); },
};
