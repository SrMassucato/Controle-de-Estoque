/* ==========================================================================
   DADOS INICIAIS DO SISTEMA (SIMULAÇÃO LOCAL NO NAVEGADOR)
   ========================================================================== */

// Lista de matérias-primas no almoxarifado
let materiasPrimas = [
    { id: "Led", codigo: "L-001", nome: "Led", quantidade: 4000, minimo: 2000 },
    { id: "Resistor", codigo: "R-001", nome: "Resistor 270R", quantidade: 5000, minimo: 2000 },
    { id: "Fio Preto", codigo: "LP-005", nome: "Fio Preto Luz de placa", quantidade: 2000, minimo: 600 },
    { id: "Parafuso Furado M6x16", codigo: "LP-002", nome: "Parafuso Furado M6x16", quantidade: 15000, minimo: 2000 },
    { id: "Acabamento Luz de Placa", codigo: "LP-003", nome: "Arruela, Pressão e Porca", quantidade: 2500, minimo: 2000 },
    { id: "Fio Vermelho", codigo: "LP-005", nome: "Fio Vermelho Luz de placa", quantidade: 2000, minimo: 600 }
];

// Receita técnica (quanto cada produto acabado consome de matéria-prima)
const receitasProducao = {
    controlador: {
        nome: "Controlador EcoSense v2",
        consumo: { resistor: 4, capacitor: 2, microcontrolador: 1, pcb: 1, solda: 10 }
    },
    fonte: {
        nome: "Fonte Chaveada 24V EcoPower",
        consumo: { resistor: 6, capacitor: 4, pcb: 1, solda: 15 }
    },
    sensor: {
        nome: "Módulo Sensor Térmico",
        consumo: { resistor: 2, capacitor: 1, pcb: 1, solda: 5 }
    }
};

// Catálogo de produtos acabados para a Loja Virtual Interna
let produtosLoja = [
    {
        id: "PLP-EC001",
        nome: "Luz de Placa",
        descricao: "Luz de led para placas, disponivel um unidades e pares.",
        preco: 185.00,
        estoque: 12,
        imagem: "https://http2.mlstatic.com/D_NQ_NP_2X_898611-MLB92699208821_092025-F-luz-de-placa-led-parafuso-aco-par-12v-carro-ou-moto.webp"
    },
    {
        id: "LANT-EC002",
        nome: "Lanterna de Led",
        descricao: "Lanterna de Led para freios disponivel em 3 cores diferentes.",
        preco: 120.00,
        estoque: 8,
        imagem: "https://http2.mlstatic.com/D_NQ_NP_2X_714607-MLB47089212103_082021-F-lanterna-de-led-para-moto-universal-lente-fume.webp"
    },
    {
        id: "PP10-EC003",
        nome: "Slider de Proteção de carenagem",
        descricao: "Slider para proteção de carenagens anti-quedas.",
        preco: 65.00,
        estoque: 20,
        imagem: "https://http2.mlstatic.com/D_NQ_NP_2X_912039-MLB89074059046_082025-F.webp"
    }
];

let carrinho = [];
let filtroAtual = "todos";

/* ==========================================================================
   FUNCIONALIDADE 1: MENU RESPONSIVO INTERATIVO (MOBILE)
   ========================================================================== */
const menuToggle = document.getElementById("menu-toggle");
const menuNavegacao = document.getElementById("menu-navegacao");

menuToggle.addEventListener("click", () => {
    menuNavegacao.classList.toggle("aberto");
});

/* ==========================================================================
   FUNCIONALIDADE 2: TABELA DE MATÉRIAS-PRIMAS E REPOSIÇÃO
   ========================================================================== */
function renderizarTabelaInsumos() {
    const corpoTabela = document.getElementById("tabela-insumos-corpo");
    corpoTabela.innerHTML = "";

    const insumosFiltrados = materiasPrimas.filter(item => {
        if (filtroAtual === "baixo") {
            return item.quantidade <= item.minimo;
        }
        return true;
    });

    if (insumosFiltrados.length === 0) {
        corpoTabela.innerHTML = `<tr><td colspan="6" style="text-align:center;">Nenhum insumo com estoque crítico no momento.</td></tr>`;
        return;
    }

    insumosFiltrados.forEach(item => {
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
            <td>
                <button class="btn-pequeno" onclick="reporInsumo('${item.id}')">+ Repor 20</button>
            </td>
        `;
        corpoTabela.appendChild(linha);
    });
}

// Função para repor estoque rapidamente
function reporInsumo(id) {
    const insumo = materiasPrimas.find(m => m.id === id);
    if (insumo) {
        insumo.quantidade += 20;
        renderizarTabelaInsumos();
    }
}

// Botões de filtro da tabela
document.querySelectorAll(".btn-filtro").forEach(botao => {
    botao.addEventListener("click", () => {
        document.querySelectorAll(".btn-filtro").forEach(b => b.classList.remove("ativo"));
        botao.classList.add("ativo");
        filtroAtual = botao.getAttribute("data-filtro");
        renderizarTabelaInsumos();
    });
});

/* ==========================================================================
   FUNCIONALIDADE 3: SIMULADOR E REGISTRO DE PRODUÇÃO (COM DESCONTO DE ESTOQUE)
   ========================================================================== */
const produtoSelect = document.getElementById("produto-select");
const listaReceita = document.getElementById("lista-receita");
const descricaoReceita = document.getElementById("descricao-receita");

// Atualiza a receita técnica na tela ao escolher um produto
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
        const insumoObj = materiasPrimas.find(m => m.id === idInsumo);
        const li = document.createElement("li");
        li.textContent = `${qtdNecessaria}x ${insumoObj.nome} (Disponível: ${insumoObj.quantidade})`;
        listaReceita.appendChild(li);
    }
});

// Validação do formulário e execução do desconto de produção
const formProducao = document.getElementById("form-producao");
const mensagemProducao = document.getElementById("mensagem-producao");
const historicoProducao = document.getElementById("historico-producao");
let primeiroRegistro = true;

formProducao.addEventListener("submit", (evento) => {
    evento.preventDefault();

    const produtoId = produtoSelect.value;
    const qtdProduzida = parseInt(document.getElementById("quantidade-produzida").value);
    const responsavel = document.getElementById("responsavel").value.trim();

    if (!produtoId || isNaN(qtdProduzida) || qtdProduzida <= 0 || responsavel.length < 3) {
        exibirMensagem("Preencha todos os campos corretamente antes de confirmar.", "erro");
        return;
    }

    const receita = receitasProducao[produtoId];

    // 1. Verificar se há matéria-prima suficiente para produzir o lote
    for (const [idInsumo, qtdPorUnidade] of Object.entries(receita.consumo)) {
        const insumo = materiasPrimas.find(m => m.id === idInsumo);
        const totalNecessario = qtdPorUnidade * qtdProduzida;

        if (insumo.quantidade < totalNecessario) {
            exibirMensagem(
                `Estoque insuficiente de "${insumo.nome}". Necessário: ${totalNecessario}, Disponível: ${insumo.quantidade}.`,
                "erro"
            );
            return;
        }
    }

    // 2. Descontar matérias-primas do almoxarifado
    for (const [idInsumo, qtdPorUnidade] of Object.entries(receita.consumo)) {
        const insumo = materiasPrimas.find(m => m.id === idInsumo);
        insumo.quantidade -= qtdPorUnidade * qtdProduzida;
    }

    // 3. Aumentar o estoque do produto acabado na Loja Interna
    const produtoAcabado = produtosLoja.find(p => p.id === produtoId);
    if (produtoAcabado) {
        produtoAcabado.estoque += qtdProduzida;
    }

    // Atualizar telas e histórico
    renderizarTabelaInsumos();
    renderizarLoja();
    produtoSelect.dispatchEvent(new Event("change"));

    if (primeiroRegistro) {
        historicoProducao.innerHTML = "";
        primeiroRegistro = false;
    }

    const itemHistorico = document.createElement("li");
    itemHistorico.textContent = `+${qtdProduzida}x ${receita.nome} — Operador: ${responsavel}`;
    historicoProducao.prepend(itemHistorico);

    exibirMensagem(
        `Produção de ${qtdProduzida}x ${receita.nome} registrada! Matérias-primas descontadas com sucesso.`,
        "sucesso"
    );

    formProducao.reset();
    listaReceita.innerHTML = "<li>Aguardando seleção de produto...</li>";
});

function exibirMensagem(texto, tipo) {
    mensagemProducao.textContent = texto;
    mensagemProducao.className = `mensagem-alerta ${tipo}`;
}

/* ==========================================================================
   FUNCIONALIDADE 4: LOJA VIRTUAL INTERNA E CARRINHO DE REQUISIÇÃO
   ========================================================================== */
function renderizarLoja() {
    const vitrine = document.getElementById("vitrine-produtos");
    vitrine.innerHTML = "";

    produtosLoja.forEach(produto => {
        const card = document.createElement("div");
        card.className = "card-produto";

        card.innerHTML = `
            <img src="${produto.imagem}" alt="${produto.nome}">
            <div class="card-produto-corpo">
                <div>
                    <h3>${produto.nome}</h3>
                    <p>${produto.descricao}</p>
                </div>
                <div>
                    <p class="produto-estoque">Disponível em estoque: <strong>${produto.estoque} un.</strong></p>
                    <p class="produto-preco">R$ ${produto.preco.toFixed(2).replace(".", ",")}</p>
                    <button class="btn btn-primario btn-largura-total" onclick="adicionarAoCarrinho('${produto.id}')">
                        Requisitar Item
                    </button>
                </div>
            </div>
        `;
        vitrine.appendChild(card);
    });
}

function adicionarAoCarrinho(produtoId) {
    const produto = produtosLoja.find(p => p.id === produtoId);

    if (!produto || produto.estoque <= 0) {
        alert("Produto sem estoque disponível! Produza mais unidades na seção acima.");
        return;
    }

    const itemNoCarrinho = carrinho.find(c => c.id === produtoId);
    const qtdAtualNoCarrinho = itemNoCarrinho ? itemNoCarrinho.quantidade : 0;

    if (qtdAtualNoCarrinho >= produto.estoque) {
        alert("Você já atingiu o limite disponível em estoque para este produto.");
        return;
    }

    if (itemNoCarrinho) {
        itemNoCarrinho.quantidade += 1;
    } else {
        carrinho.push({
            id: produto.id,
            nome: produto.nome,
            preco: produto.preco,
            quantidade: 1
        });
    }

    atualizarCarrinhoUI();
}

function atualizarCarrinhoUI() {
    const listaCarrinho = document.getElementById("lista-carrinho");
    const contadorMenu = document.getElementById("contador-carrinho");
    const totalItensEl = document.getElementById("total-itens-carrinho");
    const valorTotalEl = document.getElementById("valor-total-carrinho");

    listaCarrinho.innerHTML = "";
    let totalItens = 0;
    let valorTotal = 0;

    if (carrinho.length === 0) {
        listaCarrinho.innerHTML = "<li>Seu carrinho de requisição está vazio.</li>";
    } else {
        carrinho.forEach(item => {
            totalItens += item.quantidade;
            valorTotal += item.preco * item.quantidade;

            const li = document.createElement("li");
            li.textContent = `${item.quantidade}x ${item.nome} — R$ ${(item.preco * item.quantidade).toFixed(2).replace(".", ",")}`;
            listaCarrinho.appendChild(li);
        });
    }

    contadorMenu.textContent = totalItens;
    totalItensEl.textContent = totalItens;
    valorTotalEl.textContent = `R$ ${valorTotal.toFixed(2).replace(".", ",")}`;
}

document.getElementById("btn-finalizar-pedido").addEventListener("click", () => {
    if (carrinho.length === 0) {
        alert("Adicione pelo menos um produto ao carrinho antes de finalizar a requisição.");
        return;
    }

    // Desconta os produtos acabados do estoque da loja
    carrinho.forEach(itemCarrinho => {
        const produto = produtosLoja.find(p => p.id === itemCarrinho.id);
        if (produto) {
            produto.estoque -= itemCarrinho.quantidade;
        }
    });

    alert("Requisição interna confirmada com sucesso! Os produtos foram reservados para seu setor.");
    carrinho = [];
    atualizarCarrinhoUI();
    renderizarLoja();
});
const containerSeletores = document.getElementById("container-seletores-receita");
const btnFinalizarReceita = document.getElementById("btn-finalizar-receita");
const inputNomeReceita = document.getElementById("nome-nova-receita");
const mensagemReceita = document.getElementById("mensagem-receita");

function criarLinhaSeletorInsumo(indice) {
    const linha = document.createElement("div");
    linha.className = "linha-insumo-receita";
    linha.dataset.indice = indice;

    // Caixa de seleção com todos os insumos registrados
    const select = document.createElement("select");
    select.className = "select-insumo-receita";

    const opcaoPadrao = document.createElement("option");
    opcaoPadrao.value = "";
    opcaoPadrao.textContent = "-- Selecione um insumo registrado --";
    select.appendChild(opcaoPadrao);

    materiasPrimas.forEach((insumo) => {
        const option = document.createElement("option");
        option.value = insumo.id;
        option.textContent = `${insumo.codigo} - ${insumo.nome} (Estoque: ${insumo.quantidade})`;
        select.appendChild(option);
    });

    // Quantidade consumida por unidade produzida
    const inputQtd = document.createElement("input");
    inputQtd.type = "number";
    inputQtd.min = "1";
    inputQtd.placeholder = "Qtd / un.";
    inputQtd.value = "1";

    // Ao selecionar um insumo, abre automaticamente uma nova caixa de seleção abaixo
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

// Inicia com a primeira caixa de seleção disponível
criarLinhaSeletorInsumo(0);

// Salva a receita ao clicar em "finalizar receita"
btnFinalizarReceita.addEventListener("click", () => {
    const nomeReceita = inputNomeReceita.value.trim();
    if (!nomeReceita) {
        mensagemReceita.textContent = "Digite o nome da receita em 'Inserir receita'.";
        mensagemReceita.className = "mensagem-alerta erro";
        return;
    }

    const linhas = containerSeletores.querySelectorAll(".linha-insumo-receita");
    const consumo = {};

    linhas.forEach((linha) => {
        const insumoId = linha.querySelector("select").value;
        const qtd = parseInt(linha.querySelector("input").value, 10);
        if (insumoId && !isNaN(qtd) && qtd > 0) {
            consumo[insumoId] = (consumo[insumoId] || 0) + qtd;
        }
    });

    if (Object.keys(consumo).length === 0) {
        mensagemReceita.textContent = "Selecione ao menos um insumo e uma quantidade válida.";
        mensagemReceita.className = "mensagem-alerta erro";
        return;
    }

    // Gera um ID simples e adiciona a receita ao sistema e ao seletor de produção
    const chaveId = nomeReceita
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "_");

    receitasProducao[chaveId] = {
        nome: nomeReceita,
        consumo
    };

    const novaOpcao = document.createElement("option");
    novaOpcao.value = chaveId;
    novaOpcao.textContent = nomeReceita;
    produtoSelect.appendChild(novaOpcao);
    produtoSelect.value = chaveId;
    produtoSelect.dispatchEvent(new Event("change"));

    mensagemReceita.textContent = `Receita "${nomeReceita}" salva e liberada na linha de produção!`;
    mensagemReceita.className = "mensagem-alerta sucesso";

    // Reseta os campos para criar outra receita se precisar
    inputNomeReceita.value = "";
    containerSeletores.innerHTML = "";
    criarLinhaSeletorInsumo(0);
});
/* ==========================================================================
   NOVA MATÉRIA-PRIMA E ENTRADA DE ESTOQUE
   ========================================================================== */
const formNovaMP = document.getElementById("form-nova-materia-prima");
const mensagemNovaMP = document.getElementById("mensagem-nova-mp");

const formEntradaMP = document.getElementById("form-entrada-mp");
const selectEntradaMP = document.getElementById("entrada-mp-select");
const mensagemEntradaMP = document.getElementById("mensagem-entrada-mp");

// Preenche o <select> com as matérias-primas já registradas
function atualizarSelectEntradaMP() {
    selectEntradaMP.innerHTML = '<option value="">-- Selecione um material --</option>';

    materiasPrimas.forEach((item) => {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent = `${item.codigo} - ${item.nome} (Atual: ${item.quantidade})`;
        selectEntradaMP.appendChild(option);
    });
}

// 1ª Caixa: Adicionar nova matéria-prima (Nome, ID, Estoque Mínimo)
formNovaMP.addEventListener("submit", (evento) => {
    evento.preventDefault();

    const nome = document.getElementById("mp-nome").value.trim();
    const codigo = document.getElementById("mp-id").value.trim().toUpperCase();
    const minimo = parseInt(document.getElementById("mp-minimo").value, 10);

    if (!nome || !codigo || isNaN(minimo) || minimo < 1) {
        mensagemNovaMP.textContent = "Preencha Nome, ID e Estoque Mínimo válidos.";
        mensagemNovaMP.className = "mensagem-alerta erro";
        return;
    }

    const idInterno = codigo.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const jaExiste = materiasPrimas.some(
        (m) => m.id === idInterno || m.codigo.toUpperCase() === codigo
    );

    if (jaExiste) {
        mensagemNovaMP.textContent = "Já existe uma matéria-prima com esse ID/código.";
        mensagemNovaMP.className = "mensagem-alerta erro";
        return;
    }

    materiasPrimas.push({
        id: idInterno,
        codigo,
        nome,
        quantidade: 0,
        minimo
    });

    renderizarTabelaInsumos();
    atualizarSelectEntradaMP();

    mensagemNovaMP.textContent = `Matéria-prima "${nome}" (${codigo}) cadastrada com estoque inicial 0.`;
    mensagemNovaMP.className = "mensagem-alerta sucesso";
    formNovaMP.reset();
});

// 2ª Caixa: Registrar entrada de matéria-prima existente
formEntradaMP.addEventListener("submit", (evento) => {
    evento.preventDefault();

    const idSelecionado = selectEntradaMP.value;
    const qtdChegou = parseInt(document.getElementById("entrada-mp-qtd").value, 10);

    if (!idSelecionado || isNaN(qtdChegou) || qtdChegou < 1) {
        mensagemEntradaMP.textContent = "Selecione um material e informe a quantidade que chegou.";
        mensagemEntradaMP.className = "mensagem-alerta erro";
        return;
    }

    const insumo = materiasPrimas.find((m) => m.id === idSelecionado);
    if (!insumo) {
        mensagemEntradaMP.textContent = "Material não encontrado.";
        mensagemEntradaMP.className = "mensagem-alerta erro";
        return;
    }

    insumo.quantidade += qtdChegou;

    renderizarTabelaInsumos();
    atualizarSelectEntradaMP();

    mensagemEntradaMP.textContent = `Entrada de +${qtdChegou} em "${insumo.nome}" registrada! Novo saldo: ${insumo.quantidade}.`;
    mensagemEntradaMP.className = "mensagem-alerta sucesso";
    formEntradaMP.reset();
});
/* ==========================================================================
   INICIALIZAÇÃO DA PÁGINA
   ========================================================================== */
renderizarTabelaInsumos();
renderizarLoja();