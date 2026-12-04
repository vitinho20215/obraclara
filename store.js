/* =====================================================================
   Camada de dados do ObraClara.
   - Modo "supabase": login real + banco Postgres online (config.js preenchido)
   - Modo "local":    demonstração, tudo salvo no navegador
   As telas usam sempre o mesmo objeto `store`, sem saber qual modo está ativo.
   ===================================================================== */

const CFG = window.OBRACLARA_CONFIG || {};
const MODO = CFG.supabaseUrl && CFG.supabaseAnonKey && !/SEU-PROJETO|SUA-CHAVE/.test(CFG.supabaseUrl + CFG.supabaseAnonKey) ? 'supabase' : 'local';
const LISTAS = ['etapas', 'ambientes', 'gastos', 'pagamentos', 'diario', 'historico', 'boletos'];
let db = { obras: [], empresa: {}, orcamentos: [], asaas: null };
function obra(id) { return db.obras.find(o => o.id === id); }
// Endereços temporários dos arquivos guardados no Supabase Storage (fotos, PDFs)
const urlsArquivos = {};
const urlArquivo = p => (!p ? '' : /^(data:|blob:|https?:)/.test(p) ? p : urlsArquivos[p] || '');
const BUCKET = 'obra-arquivos';

/* ---------------------------------------------------------------------
   Backend local (demonstração)
   --------------------------------------------------------------------- */
const Local = {
  KEY: 'obraclara:v2', SESS: 'obraclara:usuario',
  ler() {
    try {
      const d = JSON.parse(localStorage.getItem(this.KEY));
      if (d && d.usuarios) {
        if (!d.empresas) { d.empresas = { 'u-construtor': empresaExemplo() }; d.orcamentos = orcamentosExemplo('u-construtor'); this.gravar(d); }
        return d;
      }
    } catch (e) { /* ignora */ }
    return this.semente();
  },
  semente() {
    const ex = exemplo();
    ex.construtorId = 'u-construtor'; ex.clienteId = 'u-cliente';
    const d = {
      usuarios: [
        { id: 'u-construtor', email: 'construtor@demo.com', senha: 'demo123', nome: 'Construtora Exemplo', papel: 'construtor' },
        { id: 'u-cliente', email: 'cliente@demo.com', senha: 'demo123', nome: 'Ana Souza', papel: 'cliente' },
      ],
      obras: [ex],
      empresas: { 'u-construtor': empresaExemplo() },
      orcamentos: orcamentosExemplo('u-construtor'),
    };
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
    return u ? { id: u.id, email: u.email, nome: u.nome, papel: u.papel } : null;
  },
  async entrar(email, senha) {
    const u = this.ler().usuarios.find(x => x.email.toLowerCase() === email.trim().toLowerCase() && x.senha === senha);
    if (!u) throw new Error('E-mail ou senha incorretos.');
    localStorage.setItem(this.SESS, u.id);
  },
  async cadastrar({ nome, email, senha, papel }) {
    const d = this.ler();
    if (d.usuarios.some(x => x.email.toLowerCase() === email.trim().toLowerCase())) throw new Error('Já existe uma conta com este e-mail.');
    if ((senha || '').length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
    const u = { id: uid(), nome, email: email.trim(), senha, papel: papel === 'construtor' ? 'construtor' : 'cliente' };
    d.usuarios.push(u); this.gravar(d); localStorage.setItem(this.SESS, u.id);
    return { confirmar: false };
  },
  async sair() { localStorage.removeItem(this.SESS); },
  async recuperarSenha() { throw new Error('No modo demonstração não há envio de e-mail.'); },
  async novaSenha() { throw new Error('Indisponível no modo demonstração.'); },

  async carregarObras(u) {
    const d = this.ler();
    return d.obras.filter(o => o.construtorId === u.id || o.clienteId === u.id).map(o => {
      const c = d.usuarios.find(x => x.id === o.clienteId);
      return { ...o, boletos: o.boletos || [], clienteConta: c ? { nome: c.nome, email: c.email } : null, empresa: d.empresas[o.construtorId] || {} };
    });
  },
  async carregarEmpresa(u) { return this.ler().empresas[u.id] || {}; },
  async salvarEmpresa(u, dados) { const d = this.ler(); d.empresas[u.id] = dados; this.gravar(d); },
  async listarOrcamentos(u) { return this.ler().orcamentos.filter(x => x.construtorId === u.id); },
  async salvarOrcamento(u, orc) {
    const d = this.ler();
    const i = d.orcamentos.findIndex(x => x.id === orc.id);
    const reg = { ...orc, construtorId: u.id, atualizadoEm: new Date().toISOString() };
    if (i >= 0) d.orcamentos[i] = reg; else { reg.id = uid(); reg.criadoEm = reg.atualizadoEm; d.orcamentos.unshift(reg); }
    this.gravar(d); return reg.id;
  },
  async excluirOrcamento(id) { const d = this.ler(); d.orcamentos = d.orcamentos.filter(x => x.id !== id); this.gravar(d); },
  async criarObra(u, campos, etapas) {
    const d = this.ler();
    const o = { id: uid(), construtorId: u.id, clienteId: null, codigo: gerarCodigo(campos.nome), memorial: '', ...campos,
      etapas: etapas.map(e => ({ id: uid(), ...e })), ambientes: [], gastos: [], pagamentos: [], diario: [],
      historico: [{ data: campos.inicio || hoje(), pct: 0 }] };
    d.obras.push(o); this.gravar(d); return o.id;
  },
  async importarObra(u, ex) {
    const d = this.ler();
    const o = JSON.parse(JSON.stringify(ex));
    Object.assign(o, { id: uid(), construtorId: u.id, clienteId: null, codigo: gerarCodigo(ex.nome) });
    d.obras.push(o); this.gravar(d); return o.id;
  },
  async salvarObra(id, campos) { this.mexer(id, o => Object.assign(o, campos)); },
  async excluirObra(id) { const d = this.ler(); d.obras = d.obras.filter(o => o.id !== id); this.gravar(d); },
  async inserir(obraId, lista, item) { this.mexer(obraId, o => { o[lista].push({ id: uid(), ...item }); }); },
  async alterar(obraId, lista, id, campos) { this.mexer(obraId, o => Object.assign(o[lista].find(x => x.id === id) || {}, campos)); },
  async remover(obraId, lista, id) { this.mexer(obraId, o => { o[lista] = o[lista].filter(x => x.id !== id); }); },
  async salvarHistorico(obraId, data, pct) {
    this.mexer(obraId, o => { const h = o.historico.find(x => x.data === data); if (h) h.pct = pct; else o.historico.push({ data, pct }); });
  },
  async vincularObra(u, codigo) {
    const d = this.ler();
    const o = d.obras.find(x => x.codigo.toUpperCase() === codigo.trim().toUpperCase() && (!x.clienteId || x.clienteId === u.id));
    if (!o) throw new Error('Código inválido ou já vinculado a outro cliente. Confira com o seu construtor.');
    o.clienteId = u.id; this.gravar(d); return o.id;
  },
  async desvincularCliente(obraId) { this.mexer(obraId, o => { o.clienteId = null; }); },
  // Asaas SIMULADO (modo demonstração): nada sai do navegador; gera boletos de teste com linha válida
  async asaas(acao, p = {}) {
    const d = this.ler(), u = store.usuario;
    const e = d.empresas[u.id] = d.empresas[u.id] || {};
    const st = () => e.asaasSim ? { conectado: true, ambiente: 'sandbox', webhookOk: true, simulado: true } : { conectado: false, simulado: true };
    if (acao === 'status') return st();
    if (acao === 'conectar') { e.asaasSim = true; this.gravar(d); return st(); }
    if (acao === 'desconectar') { delete e.asaasSim; this.gravar(d); return st(); }
    if (!e.asaasSim) throw new Error('Conecte sua conta Asaas em "Meus dados e PIX" primeiro.');
    const acharBol = id => {
      for (const o of d.obras) { const b = (o.boletos || []).find(x => x.id === id); if (b) return { o, b }; }
      throw new Error('Boleto não encontrado.');
    };
    if (acao === 'criar') {
      const valor = Math.round(+p.valor * 100) / 100, doc = soDig(p.pagador && p.pagador.cpfCnpj);
      if (!(valor >= 5)) throw new Error('O valor mínimo de um boleto no Asaas é R$ 5,00.');
      if (!p.vencimento || p.vencimento < hoje()) throw new Error('Escolha um vencimento de hoje em diante.');
      if (!(p.pagador && String(p.pagador.nome || '').trim())) throw new Error('Informe o nome de quem vai pagar.');
      if (doc.length !== 11 && doc.length !== 14) throw new Error('Informe o CPF (11 números) ou CNPJ (14 números) de quem vai pagar.');
      const res = { asaasId: 'pay_sim_' + uid(), linha: linhaSimulada(valor, p.vencimento), link: '', valor, vencimento: p.vencimento };
      if (p.obraId) {
        const o = d.obras.find(x => x.id === p.obraId); if (!o) throw new Error('Obra não encontrada.');
        o.boletos = o.boletos || [];
        const campos = { status: 'emitido', valor, vencimento: p.vencimento, linhaDigitavel: res.linha, descricao: p.descricao || 'Boleto', asaasId: res.asaasId, link: '' };
        const b = p.boletoId && o.boletos.find(x => x.id === p.boletoId);
        if (b) Object.assign(b, campos); else o.boletos.push({ id: uid(), ...campos, pedidoCliente: false, arquivo: '' });
        if (p.salvarDoc) o.clienteDoc = doc;
      }
      this.gravar(d);
      return res;
    }
    if (acao === 'atualizar') return { status: acharBol(p.boletoId).b.status };
    if (acao === 'simular-pago') {
      const { o, b } = acharBol(p.boletoId);
      if (b.status !== 'pago') {
        Object.assign(b, { status: 'pago', pagoEm: hoje() });
        o.pagamentos.push({ id: uid(), data: hoje(), valor: +b.valor, forma: 'Boleto', descricao: (b.descricao || 'Boleto') + ' (Asaas)' });
        this.gravar(d);
      }
      return { status: 'pago' };
    }
    if (acao === 'cancelar' && !p.boletoId) return { status: 'cancelado' };
    if (acao === 'cancelar') { acharBol(p.boletoId).b.status = 'cancelado'; this.gravar(d); return { status: 'cancelado' }; }
    throw new Error('Ação desconhecida.');
  },
  resetar() { localStorage.removeItem(this.KEY); localStorage.removeItem(this.SESS); },
};

/* ---------------------------------------------------------------------
   Backend Supabase (login real + banco online)
   --------------------------------------------------------------------- */
let sb = null;
const MAPAS = {
  obras: { construtorId: 'construtor_id', clienteId: 'cliente_id', cliente: 'cliente_nome', clienteDoc: 'cliente_doc', taxaAdm: 'taxa_adm', construtor: 'construtora' },
  etapas: { custoPrevisto: 'custo_previsto' },
  ambientes: { acabPiso: 'acab_piso', acabParede: 'acab_parede' },
  gastos: { etapaId: 'etapa_id' }, pagamentos: {}, diario: {}, historico: {},
  boletos: { linhaDigitavel: 'linha_digitavel', pedidoCliente: 'pedido_cliente', pagoEm: 'pago_em', asaasId: 'asaas_id' },
};
const COLUNAS = {
  obras: ['nome', 'codigo', 'cliente', 'clienteDoc', 'endereco', 'construtor', 'inicio', 'prazo', 'orcamento', 'taxaAdm', 'memorial'],
  etapas: ['nome', 'peso', 'progresso', 'custoPrevisto', 'ordem'],
  ambientes: ['nome', 'comp', 'larg', 'pe', 'aberturas', 'revest', 'acabPiso', 'acabParede'],
  gastos: ['data', 'descricao', 'categoria', 'etapaId', 'valor', 'material', 'quantidade'],
  pagamentos: ['data', 'valor', 'forma', 'descricao'],
  diario: ['data', 'texto', 'fotos'],
  historico: ['data', 'pct'],
  boletos: ['status', 'valor', 'vencimento', 'linhaDigitavel', 'descricao', 'observacao', 'arquivo', 'pedidoCliente', 'pagoEm', 'asaasId', 'link'],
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
    [/row-level security|permission denied/i, 'Você não tem permissão para fazer isso.'],
    [/Failed to fetch|NetworkError/i, 'Sem conexão com o servidor. Verifique sua internet.'],
    [/duplicate key.*codigo/i, 'Este código de acesso já está em uso. Escolha outro.'],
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
    const p = ok(await sb.from('perfis').select('nome, papel').eq('id', user.id).maybeSingle()) || {};
    const meta = user.user_metadata || {};
    return { id: user.id, email: user.email, nome: p.nome || meta.nome || '', papel: p.papel || meta.papel || 'cliente' };
  },
  async entrar(email, senha) { ok(await sb.auth.signInWithPassword({ email: email.trim(), password: senha })); },
  async cadastrar({ nome, email, senha, papel }) {
    const data = ok(await sb.auth.signUp({ email: email.trim(), password: senha, options: { data: { nome, papel }, emailRedirectTo: urlBase() } }));
    return { confirmar: !data.session };
  },
  async sair() { await sb.auth.signOut(); },
  async recuperarSenha(email) { ok(await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: urlBase() })); },
  async novaSenha(senha) { ok(await sb.auth.updateUser({ password: senha })); },

  async carregarObras() {
    const rows = ok(await sb.from('obras').select('*, etapas(*), ambientes(*), gastos(*), pagamentos(*), diario(*), historico(*), boletos(*)').order('criado_em'));
    // gera endereços temporários (válidos por 6 h) para fotos e PDFs privados
    const caminhos = rows.flatMap(r => [...(r.diario || []).flatMap(x => x.fotos || []), ...(r.boletos || []).map(b => b.arquivo).filter(Boolean)])
      .filter(p => !urlsArquivos[p]);
    if (caminhos.length) {
      const assinados = ok(await sb.storage.from(BUCKET).createSignedUrls(caminhos, 6 * 3600));
      assinados.forEach(a => { if (a.signedUrl) urlsArquivos[a.path] = a.signedUrl; });
    }
    const ids = [...new Set(rows.map(r => r.cliente_id).filter(Boolean))];
    const perfis = ids.length ? ok(await sb.from('perfis').select('id, nome, email').in('id', ids)) : [];
    const cids = [...new Set(rows.map(r => r.construtor_id))];
    const emps = cids.length ? ok(await sb.from('empresas').select('construtor_id, dados').in('construtor_id', cids)) : [];
    return rows.map(r => {
      const o = doDb('obras', r);
      LISTAS.forEach(l => { o[l] = (r[l] || []).map(x => doDb(l, x)); });
      o.etapas.sort((a, b) => a.ordem - b.ordem);
      o.historico.sort((a, b) => a.data.localeCompare(b.data));
      const c = perfis.find(p => p.id === r.cliente_id);
      o.clienteConta = r.cliente_id ? { nome: (c && c.nome) || 'Cliente', email: (c && c.email) || '' } : null;
      o.empresa = (emps.find(e => e.construtor_id === r.construtor_id) || {}).dados || {};
      return o;
    });
  },
  async enviarArquivo(obraId, blob, pasta) {
    const ext = blob.type === 'application/pdf' ? 'pdf' : blob.type === 'image/png' ? 'png' : 'jpg';
    const caminho = `${obraId}/${pasta}/${Date.now()}-${uid()}.${ext}`;
    ok(await sb.storage.from(BUCKET).upload(caminho, blob, { contentType: blob.type, upsert: false }));
    return caminho;
  },
  async removerArquivos(caminhos) {
    const meus = caminhos.filter(p => !/^(data:|blob:|https?:)/.test(p));
    if (meus.length) await sb.storage.from(BUCKET).remove(meus);
  },
  async carregarEmpresa(u) {
    const r = ok(await sb.from('empresas').select('dados').eq('construtor_id', u.id).maybeSingle());
    return (r && r.dados) || {};
  },
  async salvarEmpresa(u, dados) {
    ok(await sb.from('empresas').upsert({ construtor_id: u.id, dados, atualizado_em: new Date().toISOString() }));
  },
  async listarOrcamentos() {
    const rows = ok(await sb.from('orcamentos').select('*').order('criado_em', { ascending: false }));
    return rows.map(r => ({ ...r.dados, id: r.id, numero: r.numero, status: r.status, obraId: r.obra_id || '', criadoEm: r.criado_em, atualizadoEm: r.atualizado_em }));
  },
  async salvarOrcamento(u, orc) {
    const { id, numero, status, obraId, criadoEm, atualizadoEm, construtorId, ...dados } = orc;
    const reg = { numero, status, obra_id: obraId || null, dados, atualizado_em: new Date().toISOString() };
    if (id) { ok(await sb.from('orcamentos').update(reg).eq('id', id)); return id; }
    return ok(await sb.from('orcamentos').insert(reg).select('id').single()).id;
  },
  async excluirOrcamento(id) { ok(await sb.from('orcamentos').delete().eq('id', id)); },
  async criarObra(u, campos, etapas) {
    const { id } = ok(await sb.from('obras').insert({ ...paraDb('obras', campos), codigo: gerarCodigo(campos.nome) }).select('id').single());
    if (etapas.length) ok(await sb.from('etapas').insert(etapas.map(e => ({ ...paraDb('etapas', e), obra_id: id }))));
    ok(await sb.from('historico').upsert({ obra_id: id, data: campos.inicio || hoje(), pct: 0 }));
    return id;
  },
  async importarObra(u, ex) {
    const id = await this.criarObra(u, ex, []);
    const novas = ok(await sb.from('etapas').insert(ex.etapas.map((e, i) => ({ ...paraDb('etapas', e), ordem: i, obra_id: id }))).select('id, ordem'));
    const mapa = {}; novas.forEach(n => { mapa[ex.etapas[n.ordem].id] = n.id; });
    const com = (l, arr) => arr.map(x => ({ ...paraDb(l, x), obra_id: id }));
    ok(await sb.from('ambientes').insert(com('ambientes', ex.ambientes)));
    ok(await sb.from('gastos').insert(com('gastos', ex.gastos.map(g => ({ ...g, etapaId: mapa[g.etapaId] || null })))));
    ok(await sb.from('pagamentos').insert(com('pagamentos', ex.pagamentos)));
    ok(await sb.from('diario').insert(com('diario', ex.diario)));
    ok(await sb.from('historico').upsert(com('historico', ex.historico)));
    return id;
  },
  async salvarObra(id, campos) { ok(await sb.from('obras').update(paraDb('obras', campos)).eq('id', id)); },
  async excluirObra(id) { ok(await sb.from('obras').delete().eq('id', id)); },
  async inserir(obraId, lista, item) { ok(await sb.from(lista).insert({ ...paraDb(lista, item), obra_id: obraId })); },
  async alterar(obraId, lista, id, campos) { ok(await sb.from(lista).update(paraDb(lista, campos)).eq('id', id)); },
  async remover(obraId, lista, id) { ok(await sb.from(lista).delete().eq('id', id)); },
  async salvarHistorico(obraId, data, pct) { ok(await sb.from('historico').upsert({ obra_id: obraId, data, pct })); },
  async vincularObra(u, codigo) { return ok(await sb.rpc('vincular_obra', { p_codigo: codigo.trim() })); },
  async desvincularCliente(obraId) { ok(await sb.rpc('desvincular_cliente', { p_obra: obraId })); },

  // Asaas: tudo passa pela função do servidor (supabase/functions/asaas), que guarda a chave
  async asaas(acao, dados = {}) {
    const { data, error } = await sb.functions.invoke('asaas', { body: { acao, ...dados } });
    if (error) {
      let msg = '';
      const resp = error.context;
      try { if (resp && resp.status !== 404) msg = (await resp.json()).erro; } catch { /* sem corpo */ }
      if (!msg && ((resp && resp.status === 404) || /Failed to send/i.test(error.message || ''))) msg = 'A função "asaas" ainda não foi publicada no Supabase. Veja o passo a passo em COMO-CONFIGURAR.md.';
      throw new Error(msg || error.message || 'Erro ao falar com o Asaas.');
    }
    if (data && data.erro) throw new Error(data.erro);
    return data;
  },

  // Atualização em tempo real (ex.: painel do cliente muda quando o construtor lança um gasto)
  ouvirMudancas(cb) {
    if (this.canal) sb.removeChannel(this.canal);
    let t;
    this.canal = sb.channel('obraclara').on('postgres_changes', { event: '*', schema: 'public' }, () => { clearTimeout(t); t = setTimeout(cb, 400); }).subscribe();
  },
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
  async recarregar() {
    const u = this.usuario;
    db.obras = u ? await backend.carregarObras(u) : [];
    const construtor = u && u.papel === 'construtor';
    db.empresa = construtor ? await backend.carregarEmpresa(u) : {};
    db.orcamentos = construtor ? await backend.listarOrcamentos(u) : [];
    // situação da conexão com o Asaas: consulta uma vez por sessão (e depois de conectar/desconectar)
    if (!construtor) db.asaas = null;
    else if (!db.asaas) db.asaas = await backend.asaas('status').catch(err => ({ conectado: false, erro: err.message }));
  },
  async asaas(acao, dados) {
    const r = await backend.asaas(acao, dados);
    if (['status', 'conectar', 'desconectar'].includes(acao)) db.asaas = r;
    return r;
  },
  salvarEmpresa(dados) { return backend.salvarEmpresa(this.usuario, dados); },
  salvarOrcamento(orc) { return backend.salvarOrcamento(this.usuario, orc); },
  excluirOrcamento: id => backend.excluirOrcamento(id),
  async entrar(email, senha) { await backend.entrar(email, senha); this.usuario = await backend.usuarioAtual(); await this.recarregar(); },
  async cadastrar(dados) {
    const r = await backend.cadastrar(dados);
    if (!r.confirmar) { this.usuario = await backend.usuarioAtual(); await this.recarregar(); }
    return r;
  },
  async sair() { await backend.sair(); this.usuario = null; db.obras = []; db.empresa = {}; db.orcamentos = []; db.asaas = null; },
  recuperarSenha: email => backend.recuperarSenha(email),
  async novaSenha(s) { await backend.novaSenha(s); this.recuperando = false; },
  criarObra(campos, usarPadrao) { return backend.criarObra(this.usuario, campos, usarPadrao ? etapasPadrao(campos.orcamento) : []); },
  importarObra(ex) { return backend.importarObra(this.usuario, ex); },
  salvarObra: (id, c) => backend.salvarObra(id, c),
  excluirObra: id => backend.excluirObra(id),
  inserir: (o, l, item) => backend.inserir(o, l, item),
  alterar: (o, l, id, c) => backend.alterar(o, l, id, c),
  async remover(obraId, lista, id) {
    const it = ((obra(obraId) || {})[lista] || []).find(x => x.id === id) || {};
    await backend.remover(obraId, lista, id);
    const arquivos = [...(it.fotos || []), ...(it.arquivo ? [it.arquivo] : [])];
    if (arquivos.length) await backend.removerArquivos(arquivos).catch(() => {});
  },
  enviarArquivo: (obraId, blob, pasta) => backend.enviarArquivo(obraId, blob, pasta),
  salvarHistorico: (o, d, p) => backend.salvarHistorico(o, d, p),
  vincularObra(codigo) { return backend.vincularObra(this.usuario, codigo); },
  desvincularCliente: id => backend.desvincularCliente(id),
  ouvirMudancas(cb) { if (backend.ouvirMudancas) backend.ouvirMudancas(cb); },
  resetarDemo() { if (MODO === 'local') Local.resetar(); },
};
