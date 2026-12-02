/* ==================== 1. DADOS INICIAIS E ESTADO ==================== */
const CHAVE_STORAGE = "ecoferro_eletronica_dados_v1";
const CHAVE_TEMA = "ecoferro_tema_escuro";
const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

const PROCESSOS_PADRAO = [
    "Separação de componentes (Almoxarifado)",
    "Corte, decapagem e preparação de fios",
    "Montagem mecânica / fixação",
    "Soldagem e conexão elétrica",
    "Inspeção visual e teste de continuidade",
    "Teste funcional / bancada",
    "Acabamento, etiquetagem e embalagem"
];

let materiasPrimas = [
    { id: "led", codigo: "L-001", nome: "Led", quantidade: 4000, minimo: 2000 },
    { id: "resistor_270r", codigo: "LP-001", nome: "Resistor 270R", quantidade: 5000, minimo: 2000 },
    { id: "parafuso_m6x16", codigo: "LP-002", nome: "Parafuso Furado M6x16", quantidade: 15000, minimo: 2000 },
    { id: "acabamento_luz_placa", codigo: "LP-005", nome: "Arruela, Pressão e Porca", quantidade: 2500, minimo: 2000 },
    { id: "fio_vermelho", codigo: "LP-004", nome: "Fio Vermelho Luz de placa", quantidade: 2000, minimo: 600 },
    { id: "fio_preto", codigo: "LP-003", nome: "Fio Preto Luz de placa", quantidade: 2000, minimo: 600 }
];

const receitasProducao = {
    luz_de_placa: {
        nome: "Conjunto Luz de Placa",
        consumo: { led: 1, resistor_270r: 1, fio_preto: 1, fio_vermelho: 1, parafuso_m6x16: 1, acabamento_luz_placa: 1 },
        processos: [
            "Separação de componentes (Almoxarifado)",
            "Corte, decapagem e preparação de fios",
            "Soldagem e conexão elétrica",
            "Montagem mecânica / fixação",
            "Teste funcional / bancada",
            "Acabamento, etiquetagem e embalagem"
        ]
    }
};

// Coleções persistidas e ponteiros de estado dos modais
let filtroAtual = "todos";
let linhasEmProducao = [];
let linhasConcluidas = [];
let itensProntosSemana = [];
let historicoProducaoLista = [];
let saidasEstoqueProduzido = [];
let historicoEntradasMP = [];
let produtoPendenteSaida = null;
let linhaPendenteDestinoId = null;
let receitaPendenteConfirmacao = null;
let chaveReceitaEmEdicao = null;
let mpIdEmEdicao = null;
let mpIdParaAjuste = null;
let subAbaDestinoAtiva = "Estoque";
let toastTimeoutId = null;
const produtosEstoqueExpandidos = new Set();

/* ==================== 2. UTILITÁRIOS E PERSISTÊNCIA ==================== */
const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => root.querySelectorAll(sel);

// Escapa caracteres especiais para evitar XSS e erros em XML do Excel
const escaparHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const escaparXml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
const normalizarChave = (txt) => String(txt ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
const gerarId = (prefixo) => `${prefixo}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

function obterProximoNumeroLinha() {
    return [...linhasEmProducao, ...linhasConcluidas].reduce((max, i) => Math.max(max, Number(i.numeroLinha) || 0), 0) + 1;
}

function exibirAlerta(el, texto, tipo) {
    if (!el) return;
    el.textContent = texto;
    el.className = `mensagem-alerta ${tipo}`;
}

function exibirToast(texto, tipo = "sucesso") {
    const toast = $("toast-sistema");
    if (!toast) return;
    toast.textContent = texto;
    toast.className = `toast-sistema ${tipo === "erro" ? "erro" : ""}`;
    clearTimeout(toastTimeoutId);
    toastTimeoutId = setTimeout(() => toast.classList.add("oculto"), 4000);
}

function salvarEstado() {
    try {
        localStorage.setItem(CHAVE_STORAGE, JSON.stringify({
            materiasPrimas, receitasProducao, linhasEmProducao, linhasConcluidas,
            itensProntosSemana, saidasEstoqueProduzido, historicoEntradasMP, historicoItens: historicoProducaoLista
        }));
    } catch (e) {
        console.error("Erro ao salvar dados:", e);
    }
}

function carregarEstado() {
    const salvo = localStorage.getItem(CHAVE_STORAGE);
    if (!salvo) return;
    try {
        const estado = JSON.parse(salvo);
        if (Array.isArray(estado.materiasPrimas) && estado.materiasPrimas.length) materiasPrimas = estado.materiasPrimas;
        if (Array.isArray(estado.linhasEmProducao)) linhasEmProducao = estado.linhasEmProducao;
        if (Array.isArray(estado.linhasConcluidas)) linhasConcluidas = estado.linhasConcluidas;
        if (Array.isArray(estado.itensProntosSemana)) itensProntosSemana = estado.itensProntosSemana;
        if (Array.isArray(estado.historicoItens)) historicoProducaoLista = estado.historicoItens;
        if (Array.isArray(estado.saidasEstoqueProduzido)) saidasEstoqueProduzido = estado.saidasEstoqueProduzido;
        if (Array.isArray(estado.historicoEntradasMP)) historicoEntradasMP = estado.historicoEntradasMP;
        if (estado.receitasProducao && typeof estado.receitasProducao === "object") {
            Object.keys(receitasProducao).forEach((k) => delete receitasProducao[k]);
            Object.assign(receitasProducao, estado.receitasProducao);
        }
    } catch (e) {
        console.error("Erro ao carregar dados salvos:", e);
    }
}

// Re-renderiza todos os componentes dependentes do saldo de matérias-primas
function atualizarTelasInsumos() {
    renderizarTabelaInsumos();
    atualizarSelectEntradaMP();
    repopularSeletoresReceita();
    atualizarViabilidadeProducao();
    const selectProd = $("produto-select");
    if (selectProd?.value) selectProd.dispatchEvent(new Event("change"));
}

/* ==================== 3. NAVEGAÇÃO, MODAIS E TEMA ==================== */
function abrirAba(nomeAba) {
    if (!nomeAba) return;
    $$("[data-secao]").forEach((s) => s.classList.toggle("aba-ativa", s.dataset.secao === nomeAba));
    $$(".sidebar-link").forEach((l) => l.classList.toggle("ativo", l.dataset.aba === nomeAba));
    $("sidebar-lateral")?.classList.remove("menu-aberto");
    window.scrollTo({ top: 0, behavior: "instant" });
}

function fecharModais() {
    receitaPendenteConfirmacao = null;
    linhaPendenteDestinoId = null;
    produtoPendenteSaida = null;
    mpIdEmEdicao = null;
    mpIdParaAjuste = null;
    $$(".modal-overlay").forEach((m) => m.classList.add("oculto"));
}

$("menu-toggle")?.addEventListener("click", () => $("sidebar-lateral")?.classList.toggle("menu-aberto"));
$$("[data-aba]").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); abrirAba(el.dataset.aba); }));
$$(".modal-overlay").forEach((modal) => modal.addEventListener("click", (e) => { if (e.target === modal) fecharModais(); }));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharModais(); });

function aplicarTema(escuro) {
    document.body.classList.toggle("tema-escuro", escuro);
    const btnTema = $("btn-alternar-tema");
    if (btnTema) btnTema.textContent = escuro ? "☀️ Modo Claro" : "🌙 Modo Escuro";
}

$("btn-alternar-tema")?.addEventListener("click", () => {
    const ativarEscuro = !document.body.classList.contains("tema-escuro");
    localStorage.setItem(CHAVE_TEMA, ativarEscuro ? "1" : "0");
    aplicarTema(ativarEscuro);
});
aplicarTema(localStorage.getItem(CHAVE_TEMA) === "1");

/* ==================== 4. MATÉRIAS-PRIMAS (ESTOQUE, ZOOM E AJUSTE) ==================== */
function renderizarTabelaInsumos() {
    const corpo = $("tabela-insumos-corpo");
    if (!corpo) return;

    const lista = materiasPrimas.filter((i) => filtroAtual !== "baixo" || i.quantidade <= i.minimo);
    if (!lista.length) {
        corpo.innerHTML = `<tr><td colspan="7" style="text-align:center;">Nenhum insumo com estoque crítico no momento.</td></tr>`;
        return;
    }

    corpo.innerHTML = lista.map((item) => {
        const baixo = item.quantidade <= item.minimo;
        const idEsc = escaparHtml(item.id);
        const celulaImagem = item.imagem
            ? `<img src="${escaparHtml(item.imagem)}" alt="${escaparHtml(item.nome)}" class="miniatura-mp" data-mp-foto-id="${idEsc}" title="Clique para ampliar ou editar">`
            : `<div class="sem-imagem-mp" data-mp-foto-id="${idEsc}" title="Clique para adicionar foto ou editar">📷</div>`;

        return `
            <tr>
                <td>${celulaImagem}</td>
                <td><strong>${escaparHtml(item.codigo)}</strong></td>
                <td>${escaparHtml(item.nome)}</td>
                <td><strong>${Number(item.quantidade)}</strong> un/g</td>
                <td>${Number(item.minimo)}</td>
                <td><span class="status-badge ${baixo ? "status-baixo" : "status-ok"}">${baixo ? "⚠️ Repor Estoque" : "✅ Normal"}</span></td>
                <td><button type="button" class="btn-ajustar-mp" data-mp-ajustar-id="${idEsc}">⚖️ Ajustar</button></td>
            </tr>`;
    }).join("");
}

// Delegação única na tabela de insumos (abre modal de foto/edição ou modal de ajuste físico)
$("tabela-insumos-corpo")?.addEventListener("click", (e) => {
    const btnAjuste = e.target.closest("[data-mp-ajustar-id]");
    if (btnAjuste) {
        const insumo = materiasPrimas.find((m) => m.id === btnAjuste.dataset.mpAjustarId);
        if (!insumo) return;
        mpIdParaAjuste = insumo.id;
        $("descricao-modal-ajuste-mp").textContent = `${insumo.codigo} — ${insumo.nome} | Saldo atual no sistema: ${insumo.quantidade} un/g`;
        $("novo-saldo-ajuste-mp").value = String(insumo.quantidade);
        $("motivo-ajuste-mp").selectedIndex = 0;
        $("responsavel-ajuste-mp").value = "";
        $("modal-ajuste-inventario-mp").classList.remove("oculto");
        return;
    }

    const alvoFoto = e.target.closest("[data-mp-foto-id]");
    if (!alvoFoto) return;
    const insumo = materiasPrimas.find((m) => m.id === alvoFoto.dataset.mpFotoId);
    if (!insumo) return;

    mpIdEmEdicao = insumo.id;
    $("titulo-modal-detalhes-mp").textContent = `${insumo.codigo} — ${insumo.nome}`;
    $("subtitulo-modal-detalhes-mp").textContent = `Saldo atual no almoxarifado: ${insumo.quantidade} un/g`;
    $("editar-mp-nome").value = insumo.nome;
    $("editar-mp-minimo").value = insumo.minimo;
    $("editar-mp-imagem").value = "";

    const temFoto = Boolean(insumo.imagem);
    $("img-ampliada-mp").src = temFoto ? insumo.imagem : "";
    $("img-ampliada-mp").classList.toggle("oculto", !temFoto);
    $("sem-foto-ampliada-mp").classList.toggle("oculto", temFoto);
    $("btn-remover-foto-mp").classList.toggle("oculto", !temFoto);
    $("modal-detalhes-mp").classList.remove("oculto");
});

// Controles do Modal 4 (Zoom / Edição de MP)
$("editar-mp-imagem")?.addEventListener("change", async (e) => {
    const base64 = await processarImagemMP(e.target.files?.[0]);
    if (!base64) return;
    $("img-ampliada-mp").src = base64;
    $("img-ampliada-mp").classList.remove("oculto");
    $("sem-foto-ampliada-mp").classList.add("oculto");
});

$("btn-remover-foto-mp")?.addEventListener("click", () => {
    const insumo = materiasPrimas.find((m) => m.id === mpIdEmEdicao);
    if (!insumo) return;
    insumo.imagem = "";
    salvarEstado();
    renderizarTabelaInsumos();
    fecharModais();
    exibirToast(`Imagem de "${insumo.nome}" removida.`, "sucesso");
});

$("btn-cancelar-detalhes-mp")?.addEventListener("click", fecharModais);

$("form-editar-mp")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const insumo = materiasPrimas.find((m) => m.id === mpIdEmEdicao);
    if (!insumo) return;

    const novoNome = $("editar-mp-nome").value.trim();
    const novoMinimo = parseInt($("editar-mp-minimo").value, 10);
    const arquivoImg = $("editar-mp-imagem")?.files?.[0];
    if (!novoNome || isNaN(novoMinimo) || novoMinimo < 1) {
        return exibirToast("Informe um nome válido e estoque mínimo maior que zero.", "erro");
    }

    insumo.nome = novoNome;
    insumo.minimo = novoMinimo;
    if (arquivoImg) insumo.imagem = await processarImagemMP(arquivoImg);

    salvarEstado();
    atualizarTelasInsumos();
    renderizarGerenciadorReceitas();
    fecharModais();
    exibirToast(`Componente "${insumo.nome}" atualizado!`, "sucesso");
});

// Controles do Modal 5 (Ajuste de Balanço Físico)
$("btn-cancelar-ajuste-mp")?.addEventListener("click", fecharModais);

$("form-ajuste-inventario-mp")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const insumo = materiasPrimas.find((m) => m.id === mpIdParaAjuste);
    if (!insumo) return;

    const novoSaldo = parseInt($("novo-saldo-ajuste-mp").value, 10);
    const motivo = $("motivo-ajuste-mp").value;
    const responsavel = $("responsavel-ajuste-mp").value.trim();
    if (isNaN(novoSaldo) || novoSaldo < 0) return exibirToast("Informe uma quantidade física válida.", "erro");
    if (responsavel.length < 2) return exibirToast("Informe o nome do responsável pela conferência.", "erro");

    const diferenca = novoSaldo - insumo.quantidade;
    if (diferenca === 0) {
        fecharModais();
        return exibirToast("Nenhuma diferença encontrada: o saldo já está igual à contagem.", "sucesso");
    }

    insumo.quantidade = novoSaldo;
    historicoEntradasMP.unshift({
        id: gerarId("ajuste_mp"),
        tipo: "ajuste",
        insumoId: insumo.id,
        codigo: insumo.codigo,
        nome: insumo.nome,
        quantidade: diferenca,
        motivo,
        responsavel,
        dataHora: new Date().toLocaleString("pt-BR"),
        estornado: false
    });

    fecharModais();
    salvarEstado();
    atualizarTelasInsumos();
    renderizarHistoricoEntradasMP();
    exibirToast(`Saldo de "${insumo.nome}" ajustado para ${novoSaldo} (${diferenca > 0 ? "+" : ""}${diferenca}).`, "sucesso");
});

function atualizarSelectEntradaMP() {
    const select = $("entrada-mp-select");
    if (!select) return;
    select.innerHTML = '<option value="">-- Selecione um material --</option>' +
        materiasPrimas.map((i) => `<option value="${escaparHtml(i.id)}">${escaparHtml(i.codigo)} - ${escaparHtml(i.nome)} (Atual: ${i.quantidade})</option>`).join("");
}

$$(".btn-filtro").forEach((btn) => {
    btn.addEventListener("click", () => {
        $$(".btn-filtro").forEach((b) => b.classList.remove("ativo"));
        btn.classList.add("ativo");
        filtroAtual = btn.dataset.filtro || "todos";
        renderizarTabelaInsumos();
    });
});

// Redimensiona imagem para no máximo 480px antes de converter em Base64
function processarImagemMP(arquivo) {
    return new Promise((resolve) => {
        if (!arquivo) return resolve("");
        const leitor = new FileReader();
        leitor.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement("canvas");
                const escala = Math.min(480 / img.width, 480 / img.height, 1);
                canvas.width = img.width * escala;
                canvas.height = img.height * escala;
                canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/jpeg", 0.75));
            };
            img.onerror = () => resolve("");
            img.src = ev.target.result;
        };
        leitor.onerror = () => resolve("");
        leitor.readAsDataURL(arquivo);
    });
}

$("form-nova-materia-prima")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("mensagem-nova-mp");
    const nome = $("mp-nome").value.trim();
    const codigo = $("mp-id").value.trim().toUpperCase();
    const minimo = parseInt($("mp-minimo").value, 10);
    const idInterno = normalizarChave(codigo);

    if (!nome || !codigo || isNaN(minimo) || minimo < 1) return exibirAlerta(msg, "Preencha Nome, ID e Estoque Mínimo válidos.", "erro");
    if (!idInterno) return exibirAlerta(msg, "O ID / Código precisa conter letras ou números.", "erro");
    if (materiasPrimas.some((m) => m.id === idInterno || m.codigo.toUpperCase() === codigo)) {
        return exibirAlerta(msg, "Já existe uma matéria-prima com esse ID/código.", "erro");
    }

    const imagem = await processarImagemMP($("mp-imagem")?.files?.[0]);
    materiasPrimas.push({ id: idInterno, codigo, nome, quantidade: 0, minimo, imagem });
    salvarEstado();
    atualizarTelasInsumos();
    exibirAlerta(msg, `Matéria-prima "${nome}" (${codigo}) cadastrada com estoque inicial 0.`, "sucesso");
    e.target.reset();
});

function renderizarHistoricoEntradasMP() {
    const lista = $("lista-historico-entradas-mp");
    if (!lista) return;
    if (!historicoEntradasMP.length) {
        lista.innerHTML = `<p class="texto-vazio">Nenhuma entrada ou ajuste registrado ainda.</p>`;
        return;
    }

    lista.innerHTML = historicoEntradasMP.map((reg) => {
        const ehAjuste = reg.tipo === "ajuste";
        const sinal = reg.quantidade > 0 ? `+${Number(reg.quantidade)}` : `${Number(reg.quantidade)}`;
        const detalhe = ehAjuste ? ` — <em>${escaparHtml(reg.motivo)} (Resp.: ${escaparHtml(reg.responsavel)})</em>` : "";
        return `
            <div class="item-historico-mp ${reg.estornado ? "estornado" : ""} ${ehAjuste ? "ajuste-inventario" : ""}">
                <span><strong>${sinal}</strong> — ${escaparHtml(reg.codigo)} (${escaparHtml(reg.nome)})${detalhe}</span>
                <span><small>${escaparHtml(reg.dataHora)}${reg.estornado ? " • ESTORNADO" : ""}</small></span>
            </div>`;
    }).join("");
}

$("form-entrada-mp")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const msg = $("mensagem-entrada-mp");
    const insumo = materiasPrimas.find((m) => m.id === $("entrada-mp-select").value);
    const qtd = parseInt($("entrada-mp-qtd").value, 10);
    if (!insumo || isNaN(qtd) || qtd < 1) return exibirAlerta(msg, "Selecione um material e informe uma quantidade válida.", "erro");

    insumo.quantidade += qtd;
    historicoEntradasMP.unshift({
        id: gerarId("ent_mp"),
        tipo: "entrada",
        insumoId: insumo.id,
        codigo: insumo.codigo,
        nome: insumo.nome,
        quantidade: qtd,
        dataHora: new Date().toLocaleString("pt-BR"),
        estornado: false
    });

    salvarEstado();
    atualizarTelasInsumos();
    renderizarHistoricoEntradasMP();
    exibirAlerta(msg, `Entrada de +${qtd} em "${insumo.nome}" registrada! Novo saldo: ${insumo.quantidade}.`, "sucesso");
    e.target.reset();
});

$("btn-estornar-ultima-entrada-mp")?.addEventListener("click", () => {
    const ultima = historicoEntradasMP.find((reg) => !reg.estornado && reg.tipo !== "ajuste");
    if (!ultima) return exibirToast("Não há entrada ativa para estornar.", "erro");

    const insumo = materiasPrimas.find((m) => m.id === ultima.insumoId);
    if (!insumo || insumo.quantidade < ultima.quantidade) {
        return exibirToast(`Saldo atual de "${ultima.nome}" é menor que ${ultima.quantidade}.`, "erro");
    }
    if (!confirm(`Confirmar estorno da entrada de +${ultima.quantidade} em "${ultima.nome}" (${ultima.codigo})?`)) return;

    insumo.quantidade -= ultima.quantidade;
    ultima.estornado = true;
    salvarEstado();
    atualizarTelasInsumos();
    renderizarHistoricoEntradasMP();
    exibirToast(`Entrada de +${ultima.quantidade} em "${ultima.nome}" estornada!`, "sucesso");
});

/* ==================== 5. REGISTRO DE PRODUÇÃO E VIABILIDADE ==================== */
function renderizarHistoricoProducao() {
    const ul = $("historico-producao");
    if (ul) {
        ul.innerHTML = historicoProducaoLista.length
            ? historicoProducaoLista.map((txt) => `<li>${escaparHtml(txt)}</li>`).join("")
            : "<li>Nenhuma produção registrada nesta sessão.</li>";
    }
}

function atualizarSelectProdutosProducao() {
    const select = $("produto-select");
    if (!select) return;
    const atual = select.value;
    select.innerHTML = '<option value="">-- Selecione um equipamento --</option>' +
        Object.entries(receitasProducao).map(([k, r]) => `<option value="${escaparHtml(k)}">${escaparHtml(r.nome)}</option>`).join("");
    if (atual && receitasProducao[atual]) select.value = atual;
}

function atualizarViabilidadeProducao() {
    const painel = $("painel-viabilidade-producao");
    const receita = receitasProducao[$("produto-select")?.value];
    if (!painel) return;

    if (!receita) {
        painel.classList.add("oculto");
        painel.innerHTML = "";
        return;
    }

    const qtdDesejada = parseInt($("quantidade-produzida")?.value || "0", 10);
    let maximoPossivel = Infinity;
    const faltantes = [];

    Object.entries(receita.consumo || {}).forEach(([id, porUnidade]) => {
        const mp = materiasPrimas.find((m) => m.id === id);
        const disponivel = mp ? mp.quantidade : 0;
        const nome = mp ? mp.nome : id;

        maximoPossivel = Math.min(maximoPossivel, porUnidade > 0 ? Math.floor(disponivel / porUnidade) : 0);
        if (!isNaN(qtdDesejada) && qtdDesejada > 0 && disponivel < porUnidade * qtdDesejada) {
            faltantes.push({ nome, necessario: porUnidade * qtdDesejada, disponivel, falta: porUnidade * qtdDesejada - disponivel });
        }
    });

    if (maximoPossivel === Infinity) maximoPossivel = 0;
    const temFalta = faltantes.length > 0;
    painel.className = `painel-viabilidade ${temFalta ? "alerta-insuficiente" : ""}`;

    const detalheHtml = temFalta
        ? `<ul>${faltantes.map((f) => `<li><strong>${escaparHtml(f.nome)}:</strong> faltam <strong>${f.falta}</strong> un. (precisa de ${f.necessario}, tem ${f.disponivel})</li>`).join("")}</ul>`
        : !isNaN(qtdDesejada) && qtdDesejada > 0
          ? `<p>✅ Estoque suficiente para produzir <strong>${qtdDesejada}</strong> unidade(s).</p>`
          : "";

    painel.innerHTML = `<p><strong>📊 Capacidade máxima atual:</strong> até <strong>${maximoPossivel}</strong> unidade(s) de ${escaparHtml(receita.nome)}.</p>${detalheHtml}`;
}

$("produto-select")?.addEventListener("change", () => {
    const receita = receitasProducao[$("produto-select").value];
    const lista = $("lista-receita");
    const desc = $("descricao-receita");

    if (!receita) {
        desc.textContent = "Selecione um produto ao lado para visualizar quais matérias-primas serão descontadas do estoque.";
        lista.innerHTML = "<li>Aguardando seleção de produto...</li>";
    } else {
        desc.textContent = `Para cada unidade de ${receita.nome}, o sistema descontará:`;
        lista.innerHTML = Object.entries(receita.consumo).map(([id, qtd]) => {
            const mp = materiasPrimas.find((m) => m.id === id);
            return `<li>${qtd}x ${mp ? `${escaparHtml(mp.nome)} (Disponível: ${mp.quantidade})` : `Insumo não encontrado (${escaparHtml(id)})`}</li>`;
        }).join("");
    }
    atualizarViabilidadeProducao();
});

$("quantidade-produzida")?.addEventListener("input", atualizarViabilidadeProducao);

$("form-producao")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const msg = $("mensagem-producao");
    const receita = receitasProducao[$("produto-select").value];
    const qtd = parseInt($("quantidade-produzida").value, 10);
    const responsavel = $("responsavel").value.trim();

    if (!receita || isNaN(qtd) || qtd <= 0) return exibirAlerta(msg, "Selecione um produto e informe uma quantidade válida.", "erro");
    if (responsavel.length < 2) return exibirAlerta(msg, "Informe o nome do operador (mínimo 2 caracteres).", "erro");

    for (const [id, porUnidade] of Object.entries(receita.consumo)) {
        const mp = materiasPrimas.find((m) => m.id === id);
        if (!mp || mp.quantidade < porUnidade * qtd) {
            return exibirAlerta(msg, `Estoque insuficiente de "${mp ? mp.nome : id}". Necessário: ${porUnidade * qtd}, Disponível: ${mp ? mp.quantidade : 0}.`, "erro");
        }
    }

    for (const [id, porUnidade] of Object.entries(receita.consumo)) {
        materiasPrimas.find((m) => m.id === id).quantidade -= porUnidade * qtd;
    }

    linhasEmProducao.unshift({
        id: gerarId("linha"),
        numeroLinha: obterProximoNumeroLinha(),
        produtoNome: receita.nome,
        quantidade: qtd,
        responsavel,
        status: "Em Produção",
        indiceProcessoAtual: 0,
        dataHora: new Date().toLocaleString("pt-BR"),
        processos: receita.processos?.length ? [...receita.processos] : [...PROCESSOS_PADRAO]
    });

    historicoProducaoLista.unshift(`+${qtd}x ${receita.nome} — Operador: ${responsavel}`);
    salvarEstado();
    atualizarTelasInsumos();
    renderizarHistoricoProducao();
    renderizarLinhasEmProducao();
    renderizarGerenciadorReceitas();

    exibirAlerta(msg, `Produção de ${qtd}x ${receita.nome} registrada! Nova linha criada em "Em Produção".`, "sucesso");
    e.target.reset();
    $("produto-select").dispatchEvent(new Event("change"));
});

/* ==================== 6. CRIADOR E EDITOR DE RECEITAS ==================== */
function preencherSelectInsumos(select, valor = "") {
    select.innerHTML = '<option value="">-- Selecione um insumo registrado --</option>' +
        materiasPrimas.map((m) => `<option value="${escaparHtml(m.id)}">${escaparHtml(m.codigo)} - ${escaparHtml(m.nome)} (Estoque: ${m.quantidade})</option>`).join("");
    if (valor) select.value = valor;
}

function repopularSeletoresReceita() {
    $$("select.select-insumo-receita", $("container-seletores-receita")).forEach((sel) => preencherSelectInsumos(sel, sel.value));
}

function criarLinhaSeletorInsumo() {
    const container = $("container-seletores-receita");
    if (!container) return;

    const linha = document.createElement("div");
    linha.className = "linha-insumo-receita";
    const select = document.createElement("select");
    select.className = "select-insumo-receita";
    preencherSelectInsumos(select);

    const inputQtd = document.createElement("input");
    inputQtd.type = "number";
    inputQtd.min = "1";
    inputQtd.placeholder = "Qtd / un.";
    inputQtd.value = "1";

    select.addEventListener("change", () => {
        const linhas = Array.from($$(".linha-insumo-receita", container));
        if (select.value && linha === linhas.at(-1)) return criarLinhaSeletorInsumo();
        if (!select.value && linhas.length > 1) {
            const [penultima, ultima] = linhas.slice(-2);
            if (!ultima.querySelector("select").value && !penultima.querySelector("select").value) ultima.remove();
        }
    });

    linha.append(select, inputQtd);
    container.appendChild(linha);
}

function criarInputProcesso() {
    const container = $("container-inputs-processos");
    if (!container) return;

    const input = document.createElement("input");
    input.type = "text";
    input.className = "input-processo-receita";
    input.placeholder = `Processo ${container.children.length + 1} (Ex.: Soldagem, Teste em bancada...)`;

    input.addEventListener("input", () => {
        const inputs = Array.from($$(".input-processo-receita", container));
        if (input.value.trim() && input === inputs.at(-1)) return criarInputProcesso();
        if (!input.value.trim() && inputs.length > 1) {
            const [penultimo, ultimo] = inputs.slice(-2);
            if (ultimo !== input && !ultimo.value.trim() && !penultimo.value.trim()) ultimo.remove();
        }
    });

    container.appendChild(input);
}

function coletarConsumoReceita() {
    const consumo = {};
    for (const linha of $$(".linha-insumo-receita", $("container-seletores-receita"))) {
        const id = linha.querySelector("select")?.value;
        if (!id) continue;
        const qtd = parseInt(linha.querySelector("input")?.value, 10);
        if (isNaN(qtd) || qtd <= 0) return { consumo: {}, erro: "Informe uma quantidade válida (maior que zero) para todos os materiais." };
        consumo[id] = (consumo[id] || 0) + qtd;
    }
    return { consumo, erro: null };
}

function resetarFluxoNovaReceita() {
    chaveReceitaEmEdicao = null;
    if ($("titulo-form-receita")) $("titulo-form-receita").textContent = "Cadastrar Nova Receita";
    if ($("nome-nova-receita")) $("nome-nova-receita").value = "";
    if ($("container-seletores-receita")) { $("container-seletores-receita").innerHTML = ""; criarLinhaSeletorInsumo(); }
    if ($("container-inputs-processos")) { $("container-inputs-processos").innerHTML = ""; criarInputProcesso(); }
    $("etapa-processos-receita")?.classList.add("oculto");
    $("etapa-materiais-receita")?.classList.remove("oculto");
}

function iniciarEdicaoReceita(chaveId) {
    const receita = receitasProducao[chaveId];
    if (!receita) return;

    chaveReceitaEmEdicao = chaveId;
    $("titulo-form-receita").textContent = `✏️ Editando Receita: ${receita.nome}`;
    $("nome-nova-receita").value = receita.nome;

    const containerMat = $("container-seletores-receita");
    containerMat.innerHTML = "";
    Object.entries(receita.consumo || {}).forEach(([idInsumo, qtd]) => {
        criarLinhaSeletorInsumo();
        const ultima = containerMat.lastElementChild;
        ultima.querySelector("select").value = idInsumo;
        ultima.querySelector("input").value = String(qtd);
    });
    criarLinhaSeletorInsumo();

    const containerProc = $("container-inputs-processos");
    containerProc.innerHTML = "";
    (receita.processos || []).forEach((proc) => {
        criarInputProcesso();
        containerProc.lastElementChild.value = proc;
    });
    criarInputProcesso();

    $("etapa-processos-receita")?.classList.add("oculto");
    $("etapa-materiais-receita")?.classList.remove("oculto");
    $("mensagem-receita").className = "mensagem-alerta oculto";
    $("bloco-nova-receita")?.scrollIntoView({ behavior: "smooth" });
}

function renderizarGerenciadorReceitas() {
    const lista = $("lista-receitas-cadastradas");
    if (!lista) return;

    const entradas = Object.entries(receitasProducao);
    if (!entradas.length) {
        lista.innerHTML = `<p class="texto-vazio">Nenhuma receita cadastrada no momento.</p>`;
        return;
    }

    lista.innerHTML = entradas.map(([chaveId, r]) => {
        const resumoInsumos = Object.entries(r.consumo || {}).map(([id, qtd]) => {
            const mp = materiasPrimas.find((m) => m.id === id);
            return `${qtd}x ${mp ? mp.nome : id}`;
        }).join(", ");
        const lotesAtivos = linhasEmProducao.filter(
            (l) => l.status !== "Concluída" && l.produtoNome.trim().toLowerCase() === r.nome.trim().toLowerCase()
        ).length;

        return `
            <div class="card-receita-item">
                <div class="info-receita-item">
                    <strong>${escaparHtml(r.nome)} ${lotesAtivos > 0 ? `<span class="badge-linha-ativa">${lotesAtivos} lote(s) ativo(s)</span>` : ""}</strong>
                    <small><strong>Insumos/un.:</strong> ${escaparHtml(resumoInsumos || "Nenhum")}</small>
                    <small><strong>Etapas:</strong> ${(r.processos || []).length} processo(s)</small>
                </div>
                <div class="acoes-receita-item">
                    <button type="button" class="btn-editar-receita" data-acao-receita="editar" data-chave="${escaparHtml(chaveId)}">✏️ Editar</button>
                    <button type="button" class="btn-excluir-receita" data-acao-receita="excluir" data-chave="${escaparHtml(chaveId)}">🗑️ Excluir</button>
                </div>
            </div>`;
    }).join("");
}

$("lista-receitas-cadastradas")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-acao-receita]");
    if (!btn) return;
    const chaveId = btn.dataset.chave;
    const receita = receitasProducao[chaveId];
    if (!receita) return;

    if (btn.dataset.acaoReceita === "editar") {
        iniciarEdicaoReceita(chaveId);
        return exibirToast(`Editando "${receita.nome}". Ajuste os campos acima e confirme.`, "sucesso");
    }

    const lotesAtivos = linhasEmProducao.filter(
        (l) => l.status !== "Concluída" && l.produtoNome.trim().toLowerCase() === receita.nome.trim().toLowerCase()
    ).length;
    if (lotesAtivos > 0) {
        return exibirToast(`Bloqueado: "${receita.nome}" possui ${lotesAtivos} linha(s) ativa(s) em "Em Produção".`, "erro");
    }
    if (!confirm(`Tem certeza que deseja excluir permanentemente a receita "${receita.nome}"?`)) return;

    delete receitasProducao[chaveId];
    if (chaveReceitaEmEdicao === chaveId) resetarFluxoNovaReceita();
    salvarEstado();
    atualizarSelectProdutosProducao();
    renderizarGerenciadorReceitas();
    $("produto-select")?.dispatchEvent(new Event("change"));
    exibirToast(`Receita "${receita.nome}" excluída com sucesso!`, "sucesso");
});

$("btn-finalizar-receita")?.addEventListener("click", () => {
    const msg = $("mensagem-receita");
    const nome = $("nome-nova-receita").value.trim();
    const { consumo, erro } = coletarConsumoReceita();
    const processos = Array.from($$(".input-processo-receita")).map((i) => i.value.trim()).filter(Boolean);

    if (!nome) return exibirAlerta(msg, "Digite o nome da receita.", "erro");
    if (erro) return exibirAlerta(msg, erro, "erro");
    if (!Object.keys(consumo).length) return exibirAlerta(msg, "Selecione ao menos um material e quantidade.", "erro");
    if (!processos.length) return exibirAlerta(msg, "Digite ao menos um processo na caixa de texto.", "erro");

    if (Object.entries(receitasProducao).some(([k, r]) => k !== chaveReceitaEmEdicao && r.nome.trim().toLowerCase() === nome.toLowerCase())) {
        return exibirAlerta(msg, `Já existe uma receita cadastrada com o nome "${nome}".`, "erro");
    }

    let chaveId = chaveReceitaEmEdicao;
    if (!chaveId) {
        const base = normalizarChave(nome);
        if (!base) return exibirAlerta(msg, "O nome da receita deve conter letras ou números.", "erro");
        chaveId = base;
        for (let i = 2; receitasProducao[chaveId]; i++) chaveId = `${base}_${i}`;
    }

    receitaPendenteConfirmacao = { chaveId, nome, consumo, processos, ehEdicao: Boolean(chaveReceitaEmEdicao) };
    $("resumo-nome-receita").textContent = nome;
    $("resumo-materiais-receita").innerHTML = Object.entries(consumo).map(([id, qtd]) => {
        const mp = materiasPrimas.find((m) => m.id === id);
        return `<li>${qtd}x ${escaparHtml(mp ? `${mp.codigo} - ${mp.nome}` : id)}</li>`;
    }).join("");
    $("resumo-processos-receita").innerHTML = processos.map((p) => `<li>${escaparHtml(p)}</li>`).join("");
    $("modal-confirmar-receita").classList.remove("oculto");
});

$("btn-cancelar-modal-receita")?.addEventListener("click", fecharModais);

$("btn-confirmar-salvar-receita")?.addEventListener("click", () => {
    if (!receitaPendenteConfirmacao) return;
    const { chaveId, nome, consumo, processos, ehEdicao } = receitaPendenteConfirmacao;

    receitasProducao[chaveId] = { nome, consumo, processos };
    salvarEstado();
    atualizarSelectProdutosProducao();
    renderizarGerenciadorReceitas();
    if ($("produto-select")) {
        $("produto-select").value = chaveId;
        $("produto-select").dispatchEvent(new Event("change"));
    }

    fecharModais();
    exibirAlerta($("mensagem-receita"), `Receita "${nome}" ${ehEdicao ? "atualizada" : "confirmada e salva"} com ${processos.length} processo(s)!`, "sucesso");
    resetarFluxoNovaReceita();
});

$("btn-avancar-processos")?.addEventListener("click", () => {
    const msg = $("mensagem-receita");
    const nome = $("nome-nova-receita").value.trim();
    const { consumo, erro } = coletarConsumoReceita();

    if (!nome) return exibirAlerta(msg, "Digite o nome da receita antes de definir os processos.", "erro");
    if (erro) return exibirAlerta(msg, erro, "erro");
    if (!Object.keys(consumo).length) return exibirAlerta(msg, "Selecione ao menos um material e uma quantidade válida.", "erro");

    msg.className = "mensagem-alerta oculto";
    $("etapa-materiais-receita").classList.add("oculto");
    $("etapa-processos-receita").classList.remove("oculto");
    if (!$("container-inputs-processos").children.length) criarInputProcesso();
    $("container-inputs-processos").querySelector("input")?.focus();
});

$("btn-voltar-materiais")?.addEventListener("click", () => {
    $("etapa-processos-receita").classList.add("oculto");
    $("etapa-materiais-receita").classList.remove("oculto");
});

/* ==================== 7. EM PRODUÇÃO (BUSCA E FILTRO POR ETAPA) ==================== */
function atualizarSelectFiltroEtapasProducao() {
    const select = $("filtro-etapa-producao");
    if (!select) return;

    const etapaSelecionada = select.value;
    const etapasAtivas = new Set();
    linhasEmProducao.forEach((item) => {
        const processos = item.processos?.length ? item.processos : PROCESSOS_PADRAO;
        const atual = Math.min(Math.max(Number(item.indiceProcessoAtual) || 0, 0), processos.length);
        if (item.status !== "Concluída" && atual < processos.length) etapasAtivas.add(processos[atual]);
    });

    select.innerHTML = '<option value="todas">Todas as etapas</option>' +
        Array.from(etapasAtivas).map((etapa) => `<option value="${escaparHtml(etapa)}">${escaparHtml(etapa)}</option>`).join("");
    if (etapaSelecionada === "todas" || etapasAtivas.has(etapaSelecionada)) select.value = etapaSelecionada;
}

function renderizarLinhasEmProducao() {
    const lista = $("lista-linhas-producao");
    if (!lista) return;

    atualizarSelectFiltroEtapasProducao();
    if (!linhasEmProducao.length) {
        lista.innerHTML = `<p class="texto-vazio">Nenhuma linha de produção ativa no momento.</p>`;
        return;
    }

    const termoBusca = ($("busca-em-producao")?.value || "").trim().toLowerCase();
    const filtroEtapa = $("filtro-etapa-producao")?.value || "todas";

    const filtradas = linhasEmProducao.filter((item) => {
        const processos = item.processos?.length ? item.processos : PROCESSOS_PADRAO;
        const atual = Math.min(Math.max(Number(item.indiceProcessoAtual) || 0, 0), processos.length);
        const bateTexto = !termoBusca ||
            String(item.produtoNome || "").toLowerCase().includes(termoBusca) ||
            String(item.responsavel || "").toLowerCase().includes(termoBusca) ||
            `#${item.numeroLinha}`.includes(termoBusca);
        return bateTexto && (filtroEtapa === "todas" || processos[atual] === filtroEtapa);
    });

    if (!filtradas.length) {
        lista.innerHTML = `<p class="texto-vazio">Nenhuma linha encontrada para os filtros selecionados.</p>`;
        return;
    }

    lista.innerHTML = filtradas.map((item) => {
        const processos = item.processos?.length ? item.processos : PROCESSOS_PADRAO;
        const atual = Math.min(Math.max(Number(item.indiceProcessoAtual) || 0, 0), processos.length);
        const concluida = item.status === "Concluída" || atual >= processos.length;
        const etapaTexto = concluida ? "Todos os processos concluídos" : `${atual + 1}/${processos.length} — ${processos[atual]}`;
        const idEsc = escaparHtml(item.id);

        return `
            <article class="card-linha-producao ${concluida ? "concluida" : ""}">
                <div class="card-linha-topo">
                    <strong>Linha #${Number(item.numeroLinha)} — ${escaparHtml(item.produtoNome)}</strong>
                    <span class="${concluida ? "badge-linha-concluida" : "badge-linha-ativa"}">${concluida ? "Concluída" : "Em Produção"}</span>
                </div>
                <p><strong>Quantidade:</strong> ${Number(item.quantidade)} un. | <strong>Responsável:</strong> ${escaparHtml(item.responsavel)}</p>
                <p><small>Início: ${escaparHtml(item.dataHora)}</small></p>
                <div class="card-linha-etapa-atual"><strong>Processo atual:</strong> ${escaparHtml(etapaTexto)}</div>
                <ol class="card-linha-processos">
                    ${processos.map((p, i) => `<li class="${i < atual ? "processo-concluido" : i === atual && !concluida ? "processo-ativo" : ""}">${escaparHtml(p)}</li>`).join("")}
                </ol>
                <div class="card-linha-acoes">
                    <button type="button" class="btn btn-voltar-etapa" data-acao="voltar" data-id="${idEsc}" ${atual === 0 ? "disabled" : ""}>← Voltar Processo</button>
                    <button type="button" class="btn btn-primario btn-avancar-etapa" data-acao="avancar" data-id="${idEsc}" ${concluida ? "disabled" : ""}>${atual >= processos.length - 1 ? "Concluir Produção" : "Avançar Processo →"}</button>
                </div>
            </article>`;
    }).join("");
}

$("busca-em-producao")?.addEventListener("input", renderizarLinhasEmProducao);
$("filtro-etapa-producao")?.addEventListener("change", renderizarLinhasEmProducao);

$("lista-linhas-producao")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-acao]");
    if (!btn) return;
    const alvo = linhasEmProducao.find((l) => l.id === btn.dataset.id);
    if (!alvo) return;

    const processos = alvo.processos?.length ? alvo.processos : PROCESSOS_PADRAO;
    const atual = Number(alvo.indiceProcessoAtual) || 0;

    if (btn.dataset.acao === "voltar" && atual > 0) {
        alvo.indiceProcessoAtual = atual - 1;
        alvo.status = "Em Produção";
        salvarEstado();
        return renderizarLinhasEmProducao();
    }

    if (btn.dataset.acao === "avancar" && atual < processos.length) {
        if (atual === processos.length - 1) {
            if (!confirm(`Confirmar a conclusão do último processo ("${processos[atual]}") da Linha #${alvo.numeroLinha} (${alvo.produtoNome})?`)) return;
            linhaPendenteDestinoId = alvo.id;
            $("descricao-modal-destino").textContent = `Linha #${alvo.numeroLinha} — ${alvo.produtoNome} (${alvo.quantidade} un.). Escolha o destino do item produzido:`;
            $("modal-destino-conclusao").classList.remove("oculto");
            return;
        }
        if (!confirm(`Confirmar a conclusão de "${processos[atual]}" e avançar para "${processos[atual + 1]}" na Linha #${alvo.numeroLinha}?`)) return;
        alvo.indiceProcessoAtual = atual + 1;
        alvo.status = "Em Produção";
        salvarEstado();
        renderizarLinhasEmProducao();
    }
});

/* ==================== 8. CONCLUÍDOS E DESTINOS ==================== */
function obterProntosSemana() {
    const agora = Date.now();
    const validos = itensProntosSemana.filter((i) => agora - (Number(i.entregueEmTimestamp) || 0) <= SETE_DIAS_MS);
    if (validos.length !== itensProntosSemana.length) {
        itensProntosSemana = validos;
        salvarEstado();
    }
    return validos;
}

const cardItemProntoHtml = (i) => `
    <div class="card-item-pronto">
        <div><strong>${escaparHtml(i.produtoNome)}</strong> (${Number(i.quantidade)} un.) <span class="badge-destino">${escaparHtml(i.destino)}</span></div>
        <p><strong>Onde está:</strong> ${escaparHtml(i.destino)}</p>
        <p><small>Entregue em: ${escaparHtml(i.dataHoraEntrega)}</small></p>
        <p><small>Operador: ${escaparHtml(i.responsavel)}</small></p>
    </div>`;

function renderizarProntosEConcluidos() {
    const painel = $("painel-sub-aba-concluidos");
    if (!painel) return;

    const destino = subAbaDestinoAtiva || "Estoque";
    const destEsc = escaparHtml(destino);
    const prontos = obterProntosSemana().filter((i) => i.destino === destino);
    const concluidas = linhasConcluidas.filter((l) => l.destino === destino);

    painel.innerHTML = `
        <div class="sub-secao-destino">
            <h3>📦 Prontos — ${destEsc} (Últimos 7 dias)</h3>
            <p class="dica-etapa">Mostra data, horário da entrega e onde o item está durante 1 semana após a conclusão.</p>
            ${prontos.length ? `<div class="lista-itens-prontos">${prontos.map(cardItemProntoHtml).join("")}</div>` : `<p class="texto-vazio">Nenhum item entregue em <strong>${destEsc}</strong> nos últimos 7 dias.</p>`}
        </div>
        <div class="sub-secao-destino">
            <h3>✅ Processos Concluídos — ${destEsc}</h3>
            ${concluidas.length ? `<div class="lista-linhas-producao">${concluidas.map((l) => `
                <article class="card-linha-producao concluida">
                    <div class="card-linha-topo">
                        <strong>Linha #${Number(l.numeroLinha)} — ${escaparHtml(l.produtoNome)}</strong>
                        <span class="badge-linha-concluida">${escaparHtml(l.destino)}</span>
                    </div>
                    <p><strong>Quantidade:</strong> ${Number(l.quantidade)} un. | <strong>Responsável:</strong> ${escaparHtml(l.responsavel)}</p>
                    <p><strong>Onde está:</strong> ${escaparHtml(l.destino)}</p>
                    <p><small>Encerrado em: ${escaparHtml(l.dataHoraConclusao)}</small></p>
                </article>`).join("")}</div>` : `<p class="texto-vazio">Nenhuma linha concluída enviada para <strong>${destEsc}</strong>.</p>`}
        </div>`;
}

$$(".btn-sub-aba").forEach((btn) => {
    btn.addEventListener("click", () => {
        subAbaDestinoAtiva = btn.dataset.subAba;
        $$(".btn-sub-aba").forEach((b) => b.classList.toggle("ativa", b === btn));
        renderizarProntosEConcluidos();
    });
});

$("btn-cancelar-destino")?.addEventListener("click", fecharModais);

$$(".btn-opcao-destino").forEach((btn) => {
    btn.addEventListener("click", () => {
        const idx = linhasEmProducao.findIndex((l) => l.id === linhaPendenteDestinoId);
        if (idx === -1) return;

        const destino = btn.dataset.destino;
        const [encerrada] = linhasEmProducao.splice(idx, 1);
        const agora = Date.now();
        const dataHora = new Date(agora).toLocaleString("pt-BR");

        linhasConcluidas.unshift({
            ...encerrada,
            status: "Concluída",
            indiceProcessoAtual: (encerrada.processos || PROCESSOS_PADRAO).length,
            destino,
            dataHoraConclusao: dataHora
        });

        itensProntosSemana.unshift({
            id: gerarId("pronto"),
            produtoNome: encerrada.produtoNome,
            quantidade: encerrada.quantidade,
            responsavel: encerrada.responsavel,
            destino,
            dataHoraEntrega: dataHora,
            entregueEmTimestamp: agora
        });

        fecharModais();
        subAbaDestinoAtiva = destino;
        $$(".btn-sub-aba").forEach((b) => b.classList.toggle("ativa", b.dataset.subAba === destino));
        salvarEstado();
        renderizarLinhasEmProducao();
        renderizarProntosEConcluidos();
        renderizarEstoqueItensProduzidos();
        renderizarGerenciadorReceitas();
    });
});

/* ==================== 9. ESTOQUE E ITENS PRODUZIDOS ==================== */
function obterItensConsolidadosEstoque() {
    const mapa = new Map();

    linhasConcluidas.filter((l) => l.destino === "Estoque").forEach((l) => {
        const nome = (l.produtoNome || "Item").trim();
        const qtd = Number(l.quantidade) || 0;
        const dataHora = l.dataHoraConclusao || l.dataHora || "-";
        if (!mapa.has(nome)) {
            mapa.set(nome, { produtoNome: nome, totalEntradas: 0, totalSaidas: 0, saldoAtual: 0, ultimaMovimentacao: dataHora, movimentacoes: [] });
        }
        const grupo = mapa.get(nome);
        grupo.totalEntradas += qtd;
        grupo.movimentacoes.push({ tipo: "entrada", referencia: `Linha #${l.numeroLinha}`, quantidade: qtd, responsavel: l.responsavel || "-", dataHora });
    });

    saidasEstoqueProduzido.forEach((s) => {
        const grupo = mapa.get((s.produtoNome || "Item").trim());
        if (!grupo) return;
        const qtd = Number(s.quantidade) || 0;
        grupo.totalSaidas += qtd;
        grupo.ultimaMovimentacao = s.dataHora || grupo.ultimaMovimentacao;
        grupo.movimentacoes.unshift({ tipo: "saida", referencia: `Saída (${s.destino || "Expedição"})`, quantidade: qtd, responsavel: s.responsavel || "-", dataHora: s.dataHora || "-" });
    });

    mapa.forEach((grupo) => { grupo.saldoAtual = Math.max(0, grupo.totalEntradas - grupo.totalSaidas); });
    return Array.from(mapa.values());
}

function renderizarEstoqueItensProduzidos() {
    const prontos = obterProntosSemana().filter((i) => i.destino === "Estoque");
    const todosConsolidados = obterItensConsolidadosEstoque();

    if ($("resumo-estoque-produzidos")) {
        $("resumo-estoque-produzidos").innerHTML = `
            <div class="card-resumo-estoque"><span>Produtos Distintos</span><strong>${todosConsolidados.length}</strong></div>
            <div class="card-resumo-estoque"><span>Saldo Atual em Estoque</span><strong>${todosConsolidados.reduce((s, g) => s + g.saldoAtual, 0)} un.</strong></div>
            <div class="card-resumo-estoque"><span>Total Retirado / Expedido</span><strong>${todosConsolidados.reduce((s, g) => s + g.totalSaidas, 0)} un.</strong></div>
            <div class="card-resumo-estoque"><span>Prontos na Última Semana (7d)</span><strong>${prontos.length}</strong></div>`;
    }

    if ($("lista-prontos-estoque-ampliada")) {
        $("lista-prontos-estoque-ampliada").innerHTML = prontos.length
            ? prontos.map(cardItemProntoHtml).join("")
            : `<p class="texto-vazio">Nenhum item entregue em <strong>Estoque</strong> nos últimos 7 dias.</p>`;
    }

    const corpo = $("tabela-estoque-produzidos-corpo");
    if (!corpo) return;

    const termo = ($("busca-estoque-produzidos")?.value || "").trim().toLowerCase();
    const filtroSaldo = $("filtro-saldo-produzidos")?.value || "todos";
    const filtrados = todosConsolidados.filter((g) => {
        if (!g.produtoNome.toLowerCase().includes(termo)) return false;
        if (filtroSaldo === "com_saldo") return g.saldoAtual > 0;
        if (filtroSaldo === "zerados") return g.saldoAtual === 0;
        return true;
    });

    if (!filtrados.length) {
        corpo.innerHTML = `<tr><td colspan="5" style="text-align:center;">Nenhum item encontrado para os filtros atuais.</td></tr>`;
        return;
    }

    corpo.innerHTML = filtrados.map((g) => {
        const aberto = produtosEstoqueExpandidos.has(g.produtoNome);
        const nomeEsc = escaparHtml(g.produtoNome);
        return `
            <tr>
                <td><strong>${nomeEsc}</strong></td>
                <td><strong>${g.saldoAtual}</strong> un.</td>
                <td>+${g.totalEntradas} / -${g.totalSaidas} un.</td>
                <td>${escaparHtml(g.ultimaMovimentacao)}</td>
                <td>
                    <div class="acoes-linha-consolidada">
                        <button type="button" class="btn-registrar-saida" data-produto-saida="${nomeEsc}" data-saldo-max="${g.saldoAtual}" ${g.saldoAtual <= 0 ? "disabled" : ""}>📤 Saída</button>
                        <button type="button" class="btn-detalhes-entrega ${aberto ? "aberto" : ""}" data-produto="${nomeEsc}">${aberto ? "▲ Ocultar" : "▼ Histórico"}</button>
                    </div>
                </td>
            </tr>
            <tr class="linha-detalhes-entregas ${aberto ? "" : "oculto"}">
                <td colspan="5">
                    <div class="sub-painel-entregas">
                        <h4>🕒 Entradas e Saídas — ${nomeEsc}</h4>
                        <ul class="lista-sub-entregas">
                            ${g.movimentacoes.map((m) => `
                                <li class="${m.tipo === "saida" ? "item-sub-saida" : "item-sub-entrada"}">
                                    <span><strong>${escaparHtml(m.referencia)}</strong> — ${m.tipo === "saida" ? "-" : "+"}${m.quantidade} un. (Resp.: ${escaparHtml(m.responsavel)})</span>
                                    <span><strong>Data/Hora:</strong> ${escaparHtml(m.dataHora)}</span>
                                </li>`).join("")}
                        </ul>
                    </div>
                </td>
            </tr>`;
    }).join("");
}

$("busca-estoque-produzidos")?.addEventListener("input", renderizarEstoqueItensProduzidos);
$("filtro-saldo-produzidos")?.addEventListener("change", renderizarEstoqueItensProduzidos);

$("tabela-estoque-produzidos-corpo")?.addEventListener("click", (e) => {
    const btnDetalhe = e.target.closest(".btn-detalhes-entrega");
    if (btnDetalhe) {
        const prod = btnDetalhe.dataset.produto;
        produtosEstoqueExpandidos.has(prod) ? produtosEstoqueExpandidos.delete(prod) : produtosEstoqueExpandidos.add(prod);
        return renderizarEstoqueItensProduzidos();
    }

    const btnSaida = e.target.closest(".btn-registrar-saida");
    if (btnSaida) {
        const produtoNome = btnSaida.dataset.produtoSaida;
        const saldoMax = parseInt(btnSaida.dataset.saldoMax || "0", 10);
        if (!produtoNome || saldoMax <= 0) return;

        produtoPendenteSaida = { produtoNome, saldoMax };
        $("descricao-modal-saida-estoque").textContent = `Produto: ${produtoNome} — Saldo disponível: ${saldoMax} un.`;
        $("qtd-saida-estoque-produzido").max = String(saldoMax);
        $("qtd-saida-estoque-produzido").value = "";
        $("modal-saida-estoque-produzido").classList.remove("oculto");
    }
});

$("btn-cancelar-saida-estoque")?.addEventListener("click", fecharModais);

$("form-saida-estoque-produzido")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!produtoPendenteSaida) return;

    const qtd = parseInt($("qtd-saida-estoque-produzido").value, 10);
    const destino = $("destino-saida-estoque-produzido").value;
    const responsavel = $("operador-saida-estoque-produzido").value.trim();

    if (isNaN(qtd) || qtd <= 0 || qtd > produtoPendenteSaida.saldoMax) {
        return exibirToast(`Informe uma quantidade entre 1 e ${produtoPendenteSaida.saldoMax}.`, "erro");
    }
    if (responsavel.length < 2) return exibirToast("Informe o nome do responsável pela retirada.", "erro");

    const nomeProduto = produtoPendenteSaida.produtoNome;
    saidasEstoqueProduzido.unshift({
        id: gerarId("saida"),
        produtoNome,
        quantidade: qtd,
        destino,
        responsavel,
        dataHora: new Date().toLocaleString("pt-BR")
    });

    fecharModais();
    e.target.reset();
    salvarEstado();
    renderizarEstoqueItensProduzidos();
    exibirToast(`Saída de ${qtd}x "${nomeProduto}" (${destino}) registrada!`, "sucesso");
});

/* ==================== 10. EXPORTAÇÃO EXCEL (.XLS) ==================== */
function criarLinhaXml(colunas, cabecalho = false) {
    const attr = cabecalho ? ' ss:StyleID="Cabecalho"' : "";
    return `<Row>${colunas.map((v) => `<Cell${attr}><Data ss:Type="${typeof v === "number" && !Number.isNaN(v) ? "Number" : "String"}">${escaparXml(v)}</Data></Cell>`).join("")}</Row>`;
}

function criarAbaXml(nome, linhas) {
    return `<Worksheet ss:Name="${escaparXml(nome.slice(0, 31).replace(/[\\/?*[\]:]/g, "-"))}"><Table>${linhas.join("")}</Table></Worksheet>`;
}

function exportarExcelEcoferro() {
    const linhasMP = [
        criarLinhaXml(["ID", "Código", "Matéria-Prima", "Quantidade Atual", "Estoque Mínimo", "Status"], true),
        ...materiasPrimas.map((i) => criarLinhaXml([i.id, i.codigo, i.nome, i.quantidade, i.minimo, i.quantidade <= i.minimo ? "Repor Estoque" : "Normal"]))
    ];

    const linhasReceitas = [criarLinhaXml(["Chave", "Produto / Receita", "Insumo (ID / Nome)", "Consumo por Unidade", "Processos do Setor"], true)];
    Object.entries(receitasProducao).forEach(([chave, r]) => {
        const processos = Array.isArray(r.processos) ? r.processos.join(" -> ") : "";
        const entradas = Object.entries(r.consumo || {});
        if (!entradas.length) return linhasReceitas.push(criarLinhaXml([chave, r.nome, "Sem insumos", 0, processos]));
        entradas.forEach(([id, qtd]) => {
            const mp = materiasPrimas.find((m) => m.id === id);
            linhasReceitas.push(criarLinhaXml([chave, r.nome, mp ? `${mp.codigo} - ${mp.nome}` : id, qtd, processos]));
        });
    });

    const linhasConcl = [
        criarLinhaXml(["Linha", "Produto", "Quantidade", "Operador", "Destino", "Data e Hora Conclusão"], true),
        ...(linhasConcluidas.length
            ? linhasConcluidas.map((i) => criarLinhaXml([`Linha #${i.numeroLinha}`, i.produtoNome, i.quantidade, i.responsavel, i.destino, i.dataHoraConclusao]))
            : [criarLinhaXml(["-", "Nenhuma produção concluída registrada.", 0, "-", "-", "-"])])
    ];

    const consolidados = obterItensConsolidadosEstoque();
    const linhasConsolidado = [
        criarLinhaXml(["Produto", "Total Produzido", "Total Saídas", "Saldo Atual", "Última Movimentação"], true),
        ...(consolidados.length
            ? consolidados.map((g) => criarLinhaXml([g.produtoNome, g.totalEntradas, g.totalSaidas, g.saldoAtual, g.ultimaMovimentacao]))
            : [criarLinhaXml(["Nenhum item em Estoque", 0, 0, 0, "-"])])
    ];

    const prontos = obterProntosSemana();
    const linhasProntos = [
        criarLinhaXml(["Produto", "Quantidade", "Destino / Onde Está", "Operador", "Data e Hora Entrega"], true),
        ...(prontos.length
            ? prontos.map((i) => criarLinhaXml([i.produtoNome, i.quantidade, i.destino, i.responsavel, i.dataHoraEntrega]))
            : [criarLinhaXml(["Nenhum item pronto nos últimos 7 dias", 0, "-", "-", "-"])])
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
    <Styles><Style ss:ID="Cabecalho"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F172A" ss:Pattern="Solid"/></Style></Styles>
    ${criarAbaXml("Materias Primas", linhasMP)}
    ${criarAbaXml("Receitas", linhasReceitas)}
    ${criarAbaXml("Concluidos", linhasConcl)}
    ${criarAbaXml("Estoque Consolidado", linhasConsolidado)}
    ${criarAbaXml("Prontos 7 Dias", linhasProntos)}
</Workbook>`;

    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ecoferro-eletronica-${new Date().toISOString().slice(0, 10)}.xls`;
    a.click();
    URL.revokeObjectURL(url);

    const msg = "Arquivo Excel gerado com as abas 'Materias Primas', 'Receitas', 'Concluidos', 'Estoque Consolidado' e 'Prontos 7 Dias'!";
    exibirToast(msg, "sucesso");
    exibirAlerta($("mensagem-receita"), msg, "sucesso");
}

$$(".btn-exportar-excel").forEach((b) => b.addEventListener("click", exportarExcelEcoferro));

/* ==================== 11. INICIALIZAÇÃO ==================== */
carregarEstado();
renderizarTabelaInsumos();
atualizarSelectEntradaMP();
atualizarSelectProdutosProducao();
renderizarGerenciadorReceitas();
renderizarHistoricoProducao();
criarLinhaSeletorInsumo();
criarInputProcesso();
renderizarLinhasEmProducao();
renderizarProntosEConcluidos();
renderizarEstoqueItensProduzidos();
renderizarHistoricoEntradasMP();
atualizarViabilidadeProducao();
abrirAba("inicio");