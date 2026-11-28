/* ==========================================================================
   DADOS INICIAIS DO SISTEMA (SIMULAÇÃO LOCAL NO NAVEGADOR)
   ========================================================================== */

let filtroAtual = "todos";

// Lista de matérias-primas no almoxarifado
let materiasPrimas = [
    { id: "led", codigo: "L-001", nome: "Led", quantidade: 4000, minimo: 2000 },
    { id: "resistor_270r", codigo: "LP-001", nome: "Resistor 270R", quantidade: 5000, minimo: 2000 },
    { id: "parafuso_m6x16", codigo: "LP-002", nome: "Parafuso Furado M6x16", quantidade: 15000, minimo: 2000 },
    { id: "acabamento_luz_placa", codigo: "LP-005", nome: "Arruela, Pressão e Porca", quantidade: 2500, minimo: 2000 },
    { id: "fio_vermelho", codigo: "LP-004", nome: "Fio Vermelho Luz de placa", quantidade: 2000, minimo: 600 },
    { id: "fio_preto", codigo: "LP-003", nome: "Fio Preto Luz de placa", quantidade: 2000, minimo: 600 }
];

// Receita técnica (quanto cada produto acabado consome de matéria-prima)
const receitasProducao = {
    luz_de_placa: {
        nome: "Conjunto Luz de Placa",
        consumo: {
            led: 1,
            resistor_270r: 1,
            fio_preto: 1,
            fio_vermelho: 1,
            parafuso_m6x16: 1,
            acabamento_luz_placa: 1
        },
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

// [ADICIONADO 1] Processos padrão do setor eletrônico e linhas ativas em produção
const processosSetorDisponiveis = [
    "Separação de componentes (Almoxarifado)",
    "Corte, decapagem e preparação de fios",
    "Montagem mecânica / fixação",
    "Soldagem e conexão elétrica",
    "Inspeção visual e teste de continuidade",
    "Teste funcional / bancada",
    "Acabamento, etiquetagem e embalagem"
];

let linhasEmProducao = [];
let linhasConcluidas = [];
let itensProntosSemana = [];
let linhaPendenteDestinoId = null;
const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

/* ==========================================================================
   PERSISTÊNCIA LOCAL (SALVA AUTOMATICAMENTE NO NAVEGADOR)
   ========================================================================== */
const CHAVE_STORAGE = "ecoferro_eletronica_dados_v1";

function salvarEstado() {
    const historicoItens = historicoProducao
        ? Array.from(historicoProducao.querySelectorAll("li"))
            .map((li) => li.textContent)
            .filter((texto) => texto !== "Nenhuma produção registrada nesta sessão.")
        : [];

    // [ADICIONADO 2A] Salva também as linhas da aba "Em Produção"
    const estado = {
        materiasPrimas,
        receitasProducao,
        linhasEmProducao,
        linhasConcluidas,
        itensProntosSemana,
        historicoItens
    };
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify(estado));
}

function carregarEstado() {
    const salvo = localStorage.getItem(CHAVE_STORAGE);
    if (!salvo) return;

    try {
        const estado = JSON.parse(salvo);

        if (Array.isArray(estado.materiasPrimas) && estado.materiasPrimas.length > 0) {
            materiasPrimas = estado.materiasPrimas;
        }

        if (Array.isArray(estado.linhasConcluidas)) {
            linhasConcluidas = estado.linhasConcluidas;
        }
        if (Array.isArray(estado.itensProntosSemana)) {
            itensProntosSemana = estado.itensProntosSemana;
        }

        if (estado.receitasProducao && typeof estado.receitasProducao === "object") {
            Object.keys(receitasProducao).forEach((chave) => delete receitasProducao[chave]);
            Object.assign(receitasProducao, estado.receitasProducao);
        }

        // [ADICIONADO 2B] Restaura as linhas da aba "Em Produção"
        if (Array.isArray(estado.linhasEmProducao)) {
            linhasEmProducao = estado.linhasEmProducao;
        }

        if (Array.isArray(estado.historicoItens) && estado.historicoItens.length > 0 && historicoProducao) {
            historicoProducao.innerHTML = "";
            primeiroRegistro = false;
            estado.historicoItens.forEach((texto) => {
                const li = document.createElement("li");
                li.textContent = texto;
                historicoProducao.appendChild(li);
            });
        }
    } catch (erro) {
        console.error("Erro ao carregar dados salvos:", erro);
    }
}

/* ==========================================================================
   FUNCIONALIDADE 1: MENU RESPONSIVO INTERATIVO (MOBILE)
   ========================================================================== */
const menuToggle = document.getElementById("menu-toggle");
const sidebarLateral = document.getElementById("sidebar-lateral");
const linksSidebar = document.querySelectorAll(".sidebar-link");

if (menuToggle && sidebarLateral) {
    menuToggle.addEventListener("click", () => {
        sidebarLateral.classList.toggle("menu-aberto");
    });
}

linksSidebar.forEach((link) => {
    link.addEventListener("click", () => {
        linksSidebar.forEach((item) => item.classList.remove("ativo"));
        link.classList.add("ativo");
        if (sidebarLateral) {
            sidebarLateral.classList.remove("menu-aberto");
        }
    });
});

/* ==========================================================================
   FUNCIONALIDADE 2: TABELA DE MATÉRIAS-PRIMAS E FILTROS
   ========================================================================== */
function renderizarTabelaInsumos() {
    const corpoTabela = document.getElementById("tabela-insumos-corpo");
    if (!corpoTabela) return;

    corpoTabela.innerHTML = "";

    const insumosFiltrados = materiasPrimas.filter((item) => {
        if (filtroAtual === "baixo") {
            return item.quantidade <= item.minimo;
        }
        return true;
    });

    if (insumosFiltrados.length === 0) {
        corpoTabela.innerHTML = `<tr><td colspan="5" style="text-align:center;">Nenhum insumo com estoque crítico no momento.</td></tr>`;
        return;
    }

    insumosFiltrados.forEach((item) => {
        const estoqueBaixo = item.quantidade <= item.minimo;
        const statusHtml = estoqueBaixo
            ? `<span class="status-badge status-baixo">⚠️ Repor Estoque</span>`
            : `<span class="status-badge status-ok">✅ Normal</span>`;

        const linha = document.createElement("tr");
        linha.innerHTML = `
            <td><strong>${item.codigo}</strong></td>
            <td>${item.nome}</td>
            <td><strong>${item.quantidade}</strong> un/g</td>
            <td>${item.minimo}</td>
            <td>${statusHtml}</td>
        `;
        corpoTabela.appendChild(linha);
    });
}

// Botões de filtro da tabela
document.querySelectorAll(".btn-filtro").forEach((botao) => {
    botao.addEventListener("click", () => {
        document.querySelectorAll(".btn-filtro").forEach((b) => b.classList.remove("ativo"));
        botao.classList.add("ativo");
        filtroAtual = botao.getAttribute("data-filtro") || "todos";
        renderizarTabelaInsumos();
    });
});

/* ==========================================================================
   FUNCIONALIDADE 3: SIMULADOR E REGISTRO DE PRODUÇÃO (COM DESCONTO DE ESTOQUE)
   ========================================================================== */
const produtoSelect = document.getElementById("produto-select");
const listaReceita = document.getElementById("lista-receita");
const descricaoReceita = document.getElementById("descricao-receita");

function atualizarSelectProdutosProducao() {
    if (!produtoSelect) return;

    const valorAtual = produtoSelect.value;
    produtoSelect.innerHTML = '<option value="">-- Selecione um equipamento --</option>';

    Object.entries(receitasProducao).forEach(([chave, receita]) => {
        const option = document.createElement("option");
        option.value = chave;
        option.textContent = receita.nome;
        produtoSelect.appendChild(option);
    });

    if (valorAtual && receitasProducao[valorAtual]) {
        produtoSelect.value = valorAtual;
    }
}

// Atualiza a receita técnica na tela ao escolher um produto
if (produtoSelect) {
    produtoSelect.addEventListener("change", () => {
        const escolha = produtoSelect.value;
        listaReceita.innerHTML = "";

        if (!escolha || !receitasProducao[escolha]) {
            descricaoReceita.textContent = "Selecione um produto ao lado para visualizar quais matérias-primas serão descontadas do estoque.";
            listaReceita.innerHTML = "<li>Aguardando seleção de produto...</li>";
            return;
        }

        const receita = receitasProducao[escolha];
        descricaoReceita.textContent = `Para cada unidade de ${receita.nome}, o sistema descontará:`;

        for (const [idInsumo, qtdNecessaria] of Object.entries(receita.consumo)) {
            const insumoObj = materiasPrimas.find((m) => m.id === idInsumo);
            const li = document.createElement("li");
            if (insumoObj) {
                li.textContent = `${qtdNecessaria}x ${insumoObj.nome} (Disponível: ${insumoObj.quantidade})`;
            } else {
                li.textContent = `${qtdNecessaria}x Insumo não encontrado (${idInsumo})`;
            }
            listaReceita.appendChild(li);
        }
    });
}

// Validação do formulário e execução do desconto de produção
const formProducao = document.getElementById("form-producao");
const mensagemProducao = document.getElementById("mensagem-producao");
const historicoProducao = document.getElementById("historico-producao");
let primeiroRegistro = true;

function exibirMensagem(texto, tipo) {
    if (!mensagemProducao) return;
    mensagemProducao.textContent = texto;
    mensagemProducao.className = `mensagem-alerta ${tipo}`;
}

if (formProducao) {
    formProducao.addEventListener("submit", (evento) => {
        evento.preventDefault();

        const produtoId = produtoSelect.value;
        const qtdProduzida = parseInt(document.getElementById("quantidade-produzida").value, 10);
        const responsavel = document.getElementById("responsavel").value.trim();

        if (!produtoId || isNaN(qtdProduzida) || qtdProduzida <= 0 || responsavel.length < 3) {
            exibirMensagem("Preencha todos os campos corretamente antes de confirmar.", "erro");
            return;
        }

        const receita = receitasProducao[produtoId];
        if (!receita) {
            exibirMensagem("Receita selecionada não encontrada.", "erro");
            return;
        }

        // 1. Verificar se há matéria-prima suficiente para produzir o lote
        for (const [idInsumo, qtdPorUnidade] of Object.entries(receita.consumo)) {
            const insumo = materiasPrimas.find((m) => m.id === idInsumo);
            const totalNecessario = qtdPorUnidade * qtdProduzida;

            if (!insumo || insumo.quantidade < totalNecessario) {
                const nomeExibicao = insumo ? insumo.nome : idInsumo;
                const disponivelExibicao = insumo ? insumo.quantidade : 0;
                exibirMensagem(
                    `Estoque insuficiente de "${nomeExibicao}". Necessário: ${totalNecessario}, Disponível: ${disponivelExibicao}.`,
                    "erro"
                );
                return;
            }
        }

        // 2. Descontar matérias-primas do almoxarifado
        for (const [idInsumo, qtdPorUnidade] of Object.entries(receita.consumo)) {
            const insumo = materiasPrimas.find((m) => m.id === idInsumo);
            insumo.quantidade -= qtdPorUnidade * qtdProduzida;
        }

        // [ADICIONADO 3] Cria uma nova linha de produção na aba "Em Produção"
        const novaLinhaProducao = {
            id: `linha_${Date.now()}`,
            numeroLinha: linhasEmProducao.length + 1,
            produtoNome: receita.nome,
            quantidade: qtdProduzida,
            responsavel,
            status: "Em Produção",
            indiceProcessoAtual: 0,
            dataHora: new Date().toLocaleString("pt-BR"),
            processos:
                Array.isArray(receita.processos) && receita.processos.length > 0
                    ? receita.processos
                    : [...processosSetorDisponiveis]
        };
        linhasEmProducao.unshift(novaLinhaProducao);

        if (primeiroRegistro && historicoProducao) {
            historicoProducao.innerHTML = "";
            primeiroRegistro = false;
        }

        if (historicoProducao) {
            const itemHistorico = document.createElement("li");
            itemHistorico.textContent = `+${qtdProduzida}x ${receita.nome} — Operador: ${responsavel}`;
            historicoProducao.prepend(itemHistorico);
        }

        salvarEstado();

        // Atualizar telas, linhas em produção e histórico
        renderizarTabelaInsumos();
        atualizarSelectEntradaMP();
        repopularSeletoresReceita();
        renderizarLinhasEmProducao();
        produtoSelect.dispatchEvent(new Event("change"));

        exibirMensagem(
            `Produção de ${qtdProduzida}x ${receita.nome} registrada! Nova linha criada em "Em Produção".`,
            "sucesso"
        );

        formProducao.reset();
        if (listaReceita) {
            listaReceita.innerHTML = "<li>Aguardando seleção de produto...</li>";
        }
    });
}

/* ==========================================================================
   CRIADOR DE RECEITA: ETAPA 1 (MATERIAIS) -> ETAPA 2 (PROCESSOS) -> POP-UP
   ========================================================================== */
const containerSeletores = document.getElementById("container-seletores-receita");
const etapaMateriais = document.getElementById("etapa-materiais-receita");
const etapaProcessos = document.getElementById("etapa-processos-receita");
const containerProcessos = document.getElementById("container-inputs-processos");
const btnAvancarProcessos = document.getElementById("btn-avancar-processos");
const btnVoltarMateriais = document.getElementById("btn-voltar-materiais");
const btnFinalizarReceita = document.getElementById("btn-finalizar-receita");
const inputNomeReceita = document.getElementById("nome-nova-receita");
const mensagemReceita = document.getElementById("mensagem-receita");

// Elementos do Pop-up (Modal) de confirmação
const modalConfirmarReceita = document.getElementById("modal-confirmar-receita");
const resumoNomeReceita = document.getElementById("resumo-nome-receita");
const resumoMateriaisReceita = document.getElementById("resumo-materiais-receita");
const resumoProcessosReceita = document.getElementById("resumo-processos-receita");
const btnCancelarModalReceita = document.getElementById("btn-cancelar-modal-receita");
const btnConfirmarSalvarReceita = document.getElementById("btn-confirmar-salvar-receita");

let receitaPendenteConfirmacao = null;

function exibirMensagemReceita(texto, tipo) {
    if (!mensagemReceita) return;
    mensagemReceita.textContent = texto;
    mensagemReceita.className = `mensagem-alerta ${tipo}`;
}

function preencherSelectInsumos(selectElement, valorSelecionado = "") {
    selectElement.innerHTML = "";

    const opcaoPadrao = document.createElement("option");
    opcaoPadrao.value = "";
    opcaoPadrao.textContent = "-- Selecione um insumo registrado --";
    selectElement.appendChild(opcaoPadrao);

    materiasPrimas.forEach((insumo) => {
        const option = document.createElement("option");
        option.value = insumo.id;
        option.textContent = `${insumo.codigo} - ${insumo.nome} (Estoque: ${insumo.quantidade})`;
        selectElement.appendChild(option);
    });

    if (valorSelecionado) {
        selectElement.value = valorSelecionado;
    }
}

function repopularSeletoresReceita() {
    if (!containerSeletores) return;
    containerSeletores.querySelectorAll("select.select-insumo-receita").forEach((selectEl) => {
        preencherSelectInsumos(selectEl, selectEl.value);
    });
}

function criarLinhaSeletorInsumo(indice) {
    if (!containerSeletores) return;

    const linha = document.createElement("div");
    linha.className = "linha-insumo-receita";
    linha.dataset.indice = indice;

    const select = document.createElement("select");
    select.className = "select-insumo-receita";
    preencherSelectInsumos(select);

    const inputQtd = document.createElement("input");
    inputQtd.type = "number";
    inputQtd.min = "1";
    inputQtd.placeholder = "Qtd / un.";
    inputQtd.value = "1";

    select.addEventListener("change", () => {
        const proximaLinha = containerSeletores.querySelector(
            `.linha-insumo-receita[data-indice="${indice + 1}"]`
        );
        if (select.value !== "" && !proximaLinha) {
            criarLinhaSeletorInsumo(indice + 1);
        }
    });

    linha.appendChild(select);
    linha.appendChild(inputQtd);
    containerSeletores.appendChild(linha);
}

function obterConsumoSelecionado() {
    const consumo = {};
    if (!containerSeletores) return consumo;

    const linhas = containerSeletores.querySelectorAll(".linha-insumo-receita");
    linhas.forEach((linha) => {
        const insumoId = linha.querySelector("select")?.value;
        const qtd = parseInt(linha.querySelector("input")?.value, 10);
        if (insumoId && !isNaN(qtd) && qtd > 0) {
            consumo[insumoId] = (consumo[insumoId] || 0) + qtd;
        }
    });
    return consumo;
}

function criarInputProcesso(indice) {
    if (!containerProcessos) return;

    const input = document.createElement("input");
    input.type = "text";
    input.className = "input-processo-receita";
    input.dataset.indice = indice;
    input.placeholder = `Processo ${indice + 1} (Ex.: Soldagem, Teste em bancada...)`;

    input.addEventListener("input", () => {
        const jaExisteProximo = containerProcessos.querySelector(
            `.input-processo-receita[data-indice="${indice + 1}"]`
        );

        // Sempre que digitar algo na caixa atual, abre outra logo abaixo
        if (input.value.trim() !== "" && !jaExisteProximo) {
            criarInputProcesso(indice + 1);
        }

        // Se apagar tudo de uma caixa vazia extra no final, remove para não deixar sobra
        const todosInputs = Array.from(containerProcessos.querySelectorAll(".input-processo-receita"));
        if (input.value.trim() === "" && todosInputs.length > 1) {
            const ultimo = todosInputs[todosInputs.length - 1];
            const penultimo = todosInputs[todosInputs.length - 2];
            if (ultimo !== input && ultimo.value.trim() === "" && penultimo.value.trim() === "") {
                ultimo.remove();
            }
        }
    });

    containerProcessos.appendChild(input);
}

function obterProcessosDigitados() {
    if (!containerProcessos) return [];
    return Array.from(containerProcessos.querySelectorAll(".input-processo-receita"))
        .map((inp) => inp.value.trim())
        .filter((texto) => texto.length > 0);
}

function resetarFluxoNovaReceita() {
    if (inputNomeReceita) inputNomeReceita.value = "";
    if (containerSeletores) {
        containerSeletores.innerHTML = "";
        criarLinhaSeletorInsumo(0);
    }
    if (containerProcessos) {
        containerProcessos.innerHTML = "";
        criarInputProcesso(0);
    }
    if (etapaProcessos) etapaProcessos.classList.add("oculto");
    if (etapaMateriais) etapaMateriais.classList.remove("oculto");
}

// Avança da Etapa 1 (Materiais) para a Etapa 2 (Processos)
if (btnAvancarProcessos) {
    btnAvancarProcessos.addEventListener("click", () => {
        const nomeReceita = inputNomeReceita ? inputNomeReceita.value.trim() : "";
        if (!nomeReceita) {
            exibirMensagemReceita("Digite o nome da receita antes de definir os processos.", "erro");
            return;
        }

        const consumo = obterConsumoSelecionado();
        if (Object.keys(consumo).length === 0) {
            exibirMensagemReceita("Selecione ao menos um material e uma quantidade válida.", "erro");
            return;
        }

        if (mensagemReceita) mensagemReceita.className = "mensagem-alerta oculto";
        if (etapaMateriais) etapaMateriais.classList.add("oculto");
        if (etapaProcessos) etapaProcessos.classList.remove("oculto");

        if (containerProcessos && containerProcessos.children.length === 0) {
            criarInputProcesso(0);
        }
        const primeiroInput = containerProcessos?.querySelector(".input-processo-receita");
        if (primeiroInput) primeiroInput.focus();
    });
}

// Volta da Etapa 2 (Processos) para a Etapa 1 (Materiais)
if (btnVoltarMateriais) {
    btnVoltarMateriais.addEventListener("click", () => {
        if (etapaProcessos) etapaProcessos.classList.add("oculto");
        if (etapaMateriais) etapaMateriais.classList.remove("oculto");
    });
}

// Abre a janela pop-up com tudo que foi inserido na receita
if (btnFinalizarReceita) {
    btnFinalizarReceita.addEventListener("click", () => {
        const nomeReceita = inputNomeReceita ? inputNomeReceita.value.trim() : "";
        const consumo = obterConsumoSelecionado();
        const processos = obterProcessosDigitados();

        if (!nomeReceita) {
            exibirMensagemReceita("Digite o nome da receita.", "erro");
            return;
        }

        if (Object.keys(consumo).length === 0) {
            exibirMensagemReceita("Selecione ao menos um material e quantidade.", "erro");
            return;
        }

        if (processos.length === 0) {
            exibirMensagemReceita("Digite ao menos um processo na caixa de texto.", "erro");
            return;
        }

        const chaveId = nomeReceita
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "_");

        receitaPendenteConfirmacao = {
            chaveId,
            nome: nomeReceita,
            consumo,
            processos
        };

        // Preenche os dados no pop-up
        if (resumoNomeReceita) resumoNomeReceita.textContent = nomeReceita;

        if (resumoMateriaisReceita) {
            resumoMateriaisReceita.innerHTML = "";
            Object.entries(consumo).forEach(([idInsumo, qtd]) => {
                const mp = materiasPrimas.find((m) => m.id === idInsumo);
                const li = document.createElement("li");
                li.textContent = `${qtd}x ${mp ? `${mp.codigo} - ${mp.nome}` : idInsumo}`;
                resumoMateriaisReceita.appendChild(li);
            });
        }

        if (resumoProcessosReceita) {
            resumoProcessosReceita.innerHTML = "";
            processos.forEach((proc) => {
                const li = document.createElement("li");
                li.textContent = proc;
                resumoProcessosReceita.appendChild(li);
            });
        }

        if (modalConfirmarReceita) {
            modalConfirmarReceita.classList.remove("oculto");
        }
    });
}

// Fecha o pop-up sem salvar para o colaborador editar
if (btnCancelarModalReceita) {
    btnCancelarModalReceita.addEventListener("click", () => {
        receitaPendenteConfirmacao = null;
        if (modalConfirmarReceita) modalConfirmarReceita.classList.add("oculto");
    });
}

// Salva definitivamente a receita após confirmação no pop-up
if (btnConfirmarSalvarReceita) {
    btnConfirmarSalvarReceita.addEventListener("click", () => {
        if (!receitaPendenteConfirmacao) return;

        const { chaveId, nome, consumo, processos } = receitaPendenteConfirmacao;

        receitasProducao[chaveId] = {
            nome,
            consumo,
            processos
        };

        salvarEstado();
        atualizarSelectProdutosProducao();

        if (produtoSelect) {
            produtoSelect.value = chaveId;
            produtoSelect.dispatchEvent(new Event("change"));
        }

        if (modalConfirmarReceita) modalConfirmarReceita.classList.add("oculto");
        receitaPendenteConfirmacao = null;

        exibirMensagemReceita(
            `Receita "${nome}" confirmada e salva com ${processos.length} processo(s)!`,
            "sucesso"
        );

        resetarFluxoNovaReceita();
    });
}
/* ==========================================================================
   [ADICIONADO 6] RENDERIZAÇÃO DA ABA "EM PRODUÇÃO"
   ========================================================================== */
const listaLinhasProducao = document.getElementById("lista-linhas-producao");

function renderizarLinhasEmProducao() {
    if (!listaLinhasProducao) return;

    if (!Array.isArray(linhasEmProducao) || linhasEmProducao.length === 0) {
        listaLinhasProducao.innerHTML = `<p class="texto-vazio">Nenhuma linha de produção ativa no momento.</p>`;
        return;
    }

    listaLinhasProducao.innerHTML = "";

    linhasEmProducao.forEach((linhaItem) => {
        const processos =
            Array.isArray(linhaItem.processos) && linhaItem.processos.length > 0
                ? linhaItem.processos
                : [...processosSetorDisponiveis];

        let indiceAtual =
            typeof linhaItem.indiceProcessoAtual === "number" ? linhaItem.indiceProcessoAtual : 0;
        if (indiceAtual < 0) indiceAtual = 0;
        if (indiceAtual > processos.length) indiceAtual = processos.length;

        const concluida = linhaItem.status === "Concluída" || indiceAtual >= processos.length;
        const nomeEtapaAtual = concluida
            ? "Todos os processos concluídos"
            : `${indiceAtual + 1}/${processos.length} — ${processos[indiceAtual]}`;

        const card = document.createElement("article");
        card.className = `card-linha-producao ${concluida ? "concluida" : ""}`;

        const processosHtml = `<ol class="card-linha-processos">${processos
            .map((proc, idx) => {
                let classeItem = "";
                if (idx < indiceAtual) classeItem = "processo-concluido";
                else if (idx === indiceAtual && !concluida) classeItem = "processo-ativo";
                return `<li class="${classeItem}">${proc}</li>`;
            })
            .join("")}</ol>`;

        const textoBotaoAvancar =
            indiceAtual >= processos.length - 1 ? "Concluir Produção" : "Avançar Processo →";

        card.innerHTML = `
            <div class="card-linha-topo">
                <strong>Linha #${linhaItem.numeroLinha} — ${linhaItem.produtoNome}</strong>
                <span class="${concluida ? "badge-linha-concluida" : "badge-linha-ativa"}">${
                    concluida ? "Concluída" : "Em Produção"
                }</span>
            </div>
            <p><strong>Quantidade:</strong> ${linhaItem.quantidade} un. | <strong>Responsável:</strong> ${linhaItem.responsavel}</p>
            <p><small>Início: ${linhaItem.dataHora}</small></p>
            <div class="card-linha-etapa-atual">
                <strong>Processo atual:</strong> ${nomeEtapaAtual}
            </div>
            ${processosHtml}
            <div class="card-linha-acoes">
                <button type="button" class="btn btn-voltar-etapa" data-id-linha="${linhaItem.id}" ${
                    indiceAtual === 0 ? "disabled" : ""
                }>
                    ← Voltar Processo
                </button>
                <button type="button" class="btn btn-primario btn-avancar-etapa" data-id-linha="${linhaItem.id}" ${
                    concluida ? "disabled" : ""
                }>
                    ${textoBotaoAvancar}
                </button>
            </div>
        `;

        listaLinhasProducao.appendChild(card);
    });

    // Botão AVANÇAR PROCESSO com confirmação obrigatória
    listaLinhasProducao.querySelectorAll(".btn-avancar-etapa").forEach((btn) => {
        btn.addEventListener("click", () => {
            const idLinha = btn.getAttribute("data-id-linha");
            const alvo = linhasEmProducao.find((l) => l.id === idLinha);
            if (!alvo) return;

            const processos =
                Array.isArray(alvo.processos) && alvo.processos.length > 0
                    ? alvo.processos
                    : [...processosSetorDisponiveis];
            const atual =
                typeof alvo.indiceProcessoAtual === "number" ? alvo.indiceProcessoAtual : 0;

            if (atual >= processos.length) return;

            const ehUltimo = atual === processos.length - 1;
            const mensagemConfirmacao = ehUltimo
                ? `Confirmar a conclusão do último processo ("${processos[atual]}") e finalizar a Linha #${alvo.numeroLinha} (${alvo.produtoNome})?`
                : `Confirmar a conclusão do processo "${processos[atual]}" e avançar para "${processos[atual + 1]}" na Linha #${alvo.numeroLinha} (${alvo.produtoNome})?`;

            if (!window.confirm(mensagemConfirmacao)) return;

            alvo.indiceProcessoAtual = atual + 1;
            if (alvo.indiceProcessoAtual >= processos.length) {
                alvo.status = "Concluída";
            } else {
                alvo.status = "Em Produção";
            }

            salvarEstado();
            renderizarLinhasEmProducao();
        });
    });

    // Botão VOLTAR PROCESSO
    listaLinhasProducao.querySelectorAll(".btn-voltar-etapa").forEach((btn) => {
        btn.addEventListener("click", () => {
            const idLinha = btn.getAttribute("data-id-linha");
            const alvo = linhasEmProducao.find((l) => l.id === idLinha);
            if (!alvo) return;

            const atual =
                typeof alvo.indiceProcessoAtual === "number" ? alvo.indiceProcessoAtual : 0;
            if (atual <= 0) return;

            alvo.indiceProcessoAtual = atual - 1;
            alvo.status = "Em Produção";

            salvarEstado();
            renderizarLinhasEmProducao();
        });
    });
}

/* ==========================================================================
   EXPORTAR DADOS PARA ARQUIVO EXCEL (.XLS MULTI-ABAS) SEM BIBLIOTECAS
   ========================================================================== */
const botoesExportarExcel = document.querySelectorAll(".btn-exportar-excel");

function escaparXml(valor) {
    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function criarLinhaXml(colunas, ehCabecalho = false) {
    const estiloAttr = ehCabecalho ? ' ss:StyleID="Cabecalho"' : "";
    const celulas = colunas
        .map((valor) => {
            const ehNumero = typeof valor === "number" && !Number.isNaN(valor);
            const tipo = ehNumero ? "Number" : "String";
            return `<Cell${estiloAttr}><Data ss:Type="${tipo}">${escaparXml(valor)}</Data></Cell>`;
        })
        .join("");
    return `<Row>${celulas}</Row>`;
}

function criarAbaXml(nomeAba, linhas) {
    const nomeLimpo = nomeAba.slice(0, 31).replace(/[\\/?*[\]:]/g, "-");
    return `
        <Worksheet ss:Name="${escaparXml(nomeLimpo)}">
            <Table>
                ${linhas.join("\n                ")}
            </Table>
        </Worksheet>
    `;
}

function exportarExcelEcoferro() {
    // ABA 1: Matérias-Primas
    const linhasMP = [
        criarLinhaXml(["ID", "Código", "Matéria-Prima", "Quantidade Atual", "Estoque Mínimo", "Status"], true)
    ];

    materiasPrimas.forEach((item) => {
        const status = item.quantidade <= item.minimo ? "Repor Estoque" : "Normal";
        linhasMP.push(
            criarLinhaXml([item.id, item.codigo, item.nome, item.quantidade, item.minimo, status])
        );
    });

    // ABA 2: Pronto (Produtos/Receitas cadastradas, consumo e processos)
    const linhasPronto = [
        criarLinhaXml(["Chave", "Produto / Receita", "Insumo (ID / Nome)", "Consumo por Unidade", "Processos do Setor"], true)
    ];

    Object.entries(receitasProducao).forEach(([chave, receita]) => {
        const entradas = Object.entries(receita.consumo || {});
        const textoProcessos = Array.isArray(receita.processos) ? receita.processos.join(" -> ") : "";

        if (entradas.length === 0) {
            linhasPronto.push(criarLinhaXml([chave, receita.nome, "Sem insumos", 0, textoProcessos]));
        } else {
            entradas.forEach(([idInsumo, qtdPorUnidade]) => {
                const mp = materiasPrimas.find((m) => m.id === idInsumo);
                const nomeInsumo = mp ? `${mp.codigo} - ${mp.nome}` : idInsumo;
                linhasPronto.push(
                    criarLinhaXml([chave, receita.nome, nomeInsumo, qtdPorUnidade, textoProcessos])
                );
            });
        }
    });

    // ABA 3: Histórico e Linhas de Produção
    const registrosHistorico = historicoProducao
        ? Array.from(historicoProducao.querySelectorAll("li"))
            .map((li) => li.textContent.trim())
            .filter((txt) => txt && txt !== "Nenhuma produção registrada nesta sessão.")
        : [];

    const linhasHistorico = [
        criarLinhaXml(["Registro de Produção"], true)
    ];

    if (registrosHistorico.length === 0) {
        linhasHistorico.push(criarLinhaXml(["Nenhuma produção registrada nesta sessão."]));
    } else {
        registrosHistorico.forEach((registro) => {
            linhasHistorico.push(criarLinhaXml([registro]));
        });
    }

    const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
          xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
    <Styles>
        <Style ss:ID="Cabecalho">
            <Font ss:Bold="1" ss:Color="#FFFFFF"/>
            <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
        </Style>
    </Styles>
    ${criarAbaXml("Materias Primas", linhasMP)}
    ${criarAbaXml("Pronto", linhasPronto)}
    ${criarAbaXml("Historico Producao", linhasHistorico)}
</Workbook>`;

    const blob = new Blob([workbookXml], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const linkDownload = document.createElement("a");
    const dataHoje = new Date().toISOString().slice(0, 10);

    linkDownload.href = url;
    linkDownload.download = `ecoferro-eletronica-${dataHoje}.xls`;
    document.body.appendChild(linkDownload);
    linkDownload.click();
    document.body.removeChild(linkDownload);
    URL.revokeObjectURL(url);

    if (mensagemReceita) {
        mensagemReceita.textContent = "Arquivo Excel gerado com as abas 'Materias Primas', 'Pronto' e 'Historico Producao'!";
        mensagemReceita.className = "mensagem-alerta sucesso";
    }
}

botoesExportarExcel.forEach((botao) => {
    botao.addEventListener("click", exportarExcelEcoferro);
});

/* ==========================================================================
   NOVA MATÉRIA-PRIMA E ENTRADA DE ESTOQUE
   ========================================================================== */
const formNovaMP = document.getElementById("form-nova-materia-prima");
const mensagemNovaMP = document.getElementById("mensagem-nova-mp");

const formEntradaMP = document.getElementById("form-entrada-mp");
const selectEntradaMP = document.getElementById("entrada-mp-select");
const mensagemEntradaMP = document.getElementById("mensagem-entrada-mp");

function atualizarSelectEntradaMP() {
    if (!selectEntradaMP) return;

    selectEntradaMP.innerHTML = '<option value="">-- Selecione um material --</option>';

    materiasPrimas.forEach((item) => {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent = `${item.codigo} - ${item.nome} (Atual: ${item.quantidade})`;
        selectEntradaMP.appendChild(option);
    });
}

if (formNovaMP) {
    formNovaMP.addEventListener("submit", (evento) => {
        evento.preventDefault();

        const nome = document.getElementById("mp-nome").value.trim();
        const codigo = document.getElementById("mp-id").value.trim().toUpperCase();
        const minimo = parseInt(document.getElementById("mp-minimo").value, 10);

        if (!nome || !codigo || isNaN(minimo) || minimo < 1) {
            if (mensagemNovaMP) {
                mensagemNovaMP.textContent = "Preencha Nome, ID e Estoque Mínimo válidos.";
                mensagemNovaMP.className = "mensagem-alerta erro";
            }
            return;
        }

        const idInterno = codigo.toLowerCase().replace(/[^a-z0-9]+/g, "_");
        const jaExiste = materiasPrimas.some(
            (m) => m.id === idInterno || m.codigo.toUpperCase() === codigo
        );

        if (jaExiste) {
            if (mensagemNovaMP) {
                mensagemNovaMP.textContent = "Já existe uma matéria-prima com esse ID/código.";
                mensagemNovaMP.className = "mensagem-alerta erro";
            }
            return;
        }

        materiasPrimas.push({
            id: idInterno,
            codigo,
            nome,
            quantidade: 0,
            minimo
        });

        salvarEstado();

        renderizarTabelaInsumos();
        atualizarSelectEntradaMP();
        repopularSeletoresReceita();

        if (mensagemNovaMP) {
            mensagemNovaMP.textContent = `Matéria-prima "${nome}" (${codigo}) cadastrada com estoque inicial 0.`;
            mensagemNovaMP.className = "mensagem-alerta sucesso";
        }
        formNovaMP.reset();
    });
}

if (formEntradaMP) {
    formEntradaMP.addEventListener("submit", (evento) => {
        evento.preventDefault();

        const idSelecionado = selectEntradaMP.value;
        const qtdChegou = parseInt(document.getElementById("entrada-mp-qtd").value, 10);

        if (!idSelecionado || isNaN(qtdChegou) || qtdChegou < 1) {
            if (mensagemEntradaMP) {
                mensagemEntradaMP.textContent = "Selecione um material e informe a quantidade que chegou.";
                mensagemEntradaMP.className = "mensagem-alerta erro";
            }
            return;
        }

        const insumo = materiasPrimas.find((m) => m.id === idSelecionado);
        if (!insumo) {
            if (mensagemEntradaMP) {
                mensagemEntradaMP.textContent = "Material não encontrado.";
                mensagemEntradaMP.className = "mensagem-alerta erro";
            }
            return;
        }

        insumo.quantidade += qtdChegou;

        salvarEstado();

        renderizarTabelaInsumos();
        atualizarSelectEntradaMP();
        repopularSeletoresReceita();

        if (mensagemEntradaMP) {
            mensagemEntradaMP.textContent = `Entrada de +${qtdChegou} em "${insumo.nome}" registrada! Novo saldo: ${insumo.quantidade}.`;
            mensagemEntradaMP.className = "mensagem-alerta sucesso";
        }
        formEntradaMP.reset();
    });
}

/* ==========================================================================
   NAVEGAÇÃO POR ABAS (SEM ROLAGEM ENTRE SETORES)
   ========================================================================== */
const botoesOuLinksAba = document.querySelectorAll("[data-aba]");
const secoesAbas = document.querySelectorAll("[data-secao]");

function abrirAba(nomeAba) {
    if (!nomeAba) return;

    secoesAbas.forEach((secao) => {
        const ehAlvo = secao.getAttribute("data-secao") === nomeAba;
        secao.classList.toggle("aba-ativa", ehAlvo);
    });

    linksSidebar.forEach((link) => {
        const ehLinkAtivo = link.getAttribute("data-aba") === nomeAba;
        link.classList.toggle("ativo", ehLinkAtivo);
    });

    if (sidebarLateral) {
        sidebarLateral.classList.remove("menu-aberto");
    }

    window.scrollTo({ top: 0, behavior: "instant" });
}

botoesOuLinksAba.forEach((elemento) => {
    elemento.addEventListener("click", (evento) => {
        const destinoAba = elemento.getAttribute("data-aba");
        if (destinoAba) {
            evento.preventDefault();
            abrirAba(destinoAba);
        }
    });
});

/* ==========================================================================
   INICIALIZAÇÃO DA PÁGINA
   ========================================================================== */
carregarEstado();
renderizarTabelaInsumos();
atualizarSelectEntradaMP();
atualizarSelectProdutosProducao();
criarLinhaSeletorInsumo(0);
criarInputProcesso(0);
renderizarLinhasEmProducao();
abrirAba("inicio");