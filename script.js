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
        }
    }
};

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

    const estado = {
        materiasPrimas,
        receitasProducao,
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

        if (estado.receitasProducao && typeof estado.receitasProducao === "object") {
            // Limpa as receitas padrão e carrega as salvas
            Object.keys(receitasProducao).forEach((chave) => delete receitasProducao[chave]);
            Object.assign(receitasProducao, estado.receitasProducao);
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
const menuNavegacao = document.getElementById("menu-navegacao");

if (menuToggle && menuNavegacao) {
    menuToggle.addEventListener("click", () => {
        menuNavegacao.classList.toggle("aberto");
    });
}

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

        salvarEstado();

        // Atualizar telas e histórico
        renderizarTabelaInsumos();
        atualizarSelectEntradaMP();
        repopularSeletoresReceita();
        produtoSelect.dispatchEvent(new Event("change"));

        if (primeiroRegistro && historicoProducao) {
            historicoProducao.innerHTML = "";
            primeiroRegistro = false;
        }

        if (historicoProducao) {
            const itemHistorico = document.createElement("li");
            itemHistorico.textContent = `+${qtdProduzida}x ${receita.nome} — Operador: ${responsavel}`;
            historicoProducao.prepend(itemHistorico);
        }

        exibirMensagem(
            `Produção de ${qtdProduzida}x ${receita.nome} registrada! Matérias-primas descontadas com sucesso.`,
            "sucesso"
        );

        formProducao.reset();
        if (listaReceita) {
            listaReceita.innerHTML = "<li>Aguardando seleção de produto...</li>";
        }
    });
}

/* ==========================================================================
   CRIADOR DE RECEITA COM SELETORES EM CASCATA
   ========================================================================== */
const containerSeletores = document.getElementById("container-seletores-receita");
const btnFinalizarReceita = document.getElementById("btn-finalizar-receita");
const inputNomeReceita = document.getElementById("nome-nova-receita");
const mensagemReceita = document.getElementById("mensagem-receita");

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

    // Ao alterar/selecionar um insumo, cria a próxima caixa caso ainda não exista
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

if (btnFinalizarReceita) {
    btnFinalizarReceita.addEventListener("click", () => {
        const nomeReceita = inputNomeReceita ? inputNomeReceita.value.trim() : "";

        if (!nomeReceita) {
            if (mensagemReceita) {
                mensagemReceita.textContent = "Digite o nome da receita em 'Inserir receita'.";
                mensagemReceita.className = "mensagem-alerta erro";
            }
            return;
        }

        const linhas = containerSeletores ? containerSeletores.querySelectorAll(".linha-insumo-receita") : [];
        const consumo = {};

        linhas.forEach((linha) => {
            const insumoId = linha.querySelector("select").value;
            const qtd = parseInt(linha.querySelector("input").value, 10);
            if (insumoId && !isNaN(qtd) && qtd > 0) {
                consumo[insumoId] = (consumo[insumoId] || 0) + qtd;
            }
        });

        if (Object.keys(consumo).length === 0) {
            if (mensagemReceita) {
                mensagemReceita.textContent = "Selecione ao menos um insumo e uma quantidade válida.";
                mensagemReceita.className = "mensagem-alerta erro";
            }
            return;
        }

        const chaveId = nomeReceita
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "_");

        receitasProducao[chaveId] = {
            nome: nomeReceita,
            consumo
        };

        salvarEstado();

        atualizarSelectProdutosProducao();
        if (produtoSelect) {
            produtoSelect.value = chaveId;
            produtoSelect.dispatchEvent(new Event("change"));
        }

        if (mensagemReceita) {
            mensagemReceita.textContent = `Receita "${nomeReceita}" salva e liberada na linha de produção!`;
            mensagemReceita.className = "mensagem-alerta sucesso";
        }

        if (inputNomeReceita) inputNomeReceita.value = "";
        if (containerSeletores) {
            containerSeletores.innerHTML = "";
            criarLinhaSeletorInsumo(0);
        }
    });
}

/* ==========================================================================
   EXPORTAR DADOS PARA ARQUIVO EXCEL (.XLS MULTI-ABAS) SEM BIBLIOTECAS
   ========================================================================== */
const botoesExportarExcel = document.querySelectorAll(".btn-exportar-excel");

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

    // ABA 2: Pronto (Produtos/Receitas cadastradas e consumo por unidade)
    const linhasPronto = [
        criarLinhaXml(["Chave", "Produto / Receita", "Insumo (ID / Nome)", "Consumo por Unidade"], true)
    ];

    Object.entries(receitasProducao).forEach(([chave, receita]) => {
        const entradas = Object.entries(receita.consumo || {});
        if (entradas.length === 0) {
            linhasPronto.push(criarLinhaXml([chave, receita.nome, "Sem insumos", 0]));
        } else {
            entradas.forEach(([idInsumo, qtdPorUnidade]) => {
                const mp = materiasPrimas.find((m) => m.id === idInsumo);
                const nomeInsumo = mp ? `${mp.codigo} - ${mp.nome}` : idInsumo;
                linhasPronto.push(
                    criarLinhaXml([chave, receita.nome, nomeInsumo, qtdPorUnidade])
                );
            });
        }
    });

    // ABA 3: Histórico de Produção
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
   INICIALIZAÇÃO DA PÁGINA
   ========================================================================== */
carregarEstado();
renderizarTabelaInsumos();
atualizarSelectEntradaMP();
atualizarSelectProdutosProducao();
criarLinhaSeletorInsumo(0);
