// ==========================================================================
// CONFIGURAÇÃO DO FIREBASE E ESTADO GLOBAL DO CHAT
// ==========================================================================
const firebaseConfig = {
    apiKey: "AIzaSyCLnBjTAEs91oF3POa-BwkrOttAPv_vbDg",
    authDomain: "ecoferroeletronica-2904f.firebaseapp.com",
    projectId: "ecoferroeletronica-2904f",
    storageBucket: "ecoferroeletronica-2904f.firebasestorage.app",
    messagingSenderId: "839169094651",
    appId: "1:839169094651:web:559e42d84f2d39f8e5915e"
};

const chaveRecaptcha = "6LcNh0QuAAAAANVqY8mi2hJsGLwVDVBJ7tWTqy2g";
const FIREBASE_CDN = "https://www.gstatic.com/firebasejs/13.4.0";
const MAX_TAMANHO_IMG = 5 * 1024 * 1024; // Limite de 5 MB para fotos

let conversa;
let appCheck;
let carregado = false;
let imagemSelecionada = null; // Armazena { mimeType, base64, dataUrl }

// Usa o botão #ecoferro-abrir existente ou cria um automaticamente no body
const botao = document.getElementById("ecoferro-abrir") || (() => {
    const btn = document.createElement("button");
    btn.id = "ecoferro-abrir";
    btn.type = "button";
    btn.textContent = "Pergunte ao Mateuzinho";
    document.body.appendChild(btn);
    return btn;
})();

botao.setAttribute("aria-expanded", "false");

// ==========================================================================
// ABERTURA E FECHAMENTO PELO BOTÃO FLUTUANTE
// ==========================================================================
botao.addEventListener("click", async () => {
    if (!carregado) {
        botao.disabled = true;
        try {
            if (!document.getElementById("ecoferro-chat")) {
                // Ajuste para "./chat_2.html" caso o arquivo mantenha esse nome
                const resposta = await fetch(new URL("./chat.html", import.meta.url));
                if (!resposta.ok) throw new Error("Erro ao carregar o chat.");
                document.body.insertAdjacentHTML("beforeend", await resposta.text());
            }
            configurarChat();
            carregado = true;
        } catch (erro) {
            console.error(erro);
            alert("Não foi possível abrir o atendimento.");
            return;
        } finally {
            botao.disabled = false;
        }
    }

    const janela = document.getElementById("ecoferro-chat");
    janela.hidden = !janela.hidden;

    // Ao fechar pelo botão flutuante, restaura o tamanho original
    if (janela.hidden) {
        resetarTamanhoChat(janela);
    }

    botao.setAttribute("aria-expanded", String(!janela.hidden));
    if (!janela.hidden) document.getElementById("ecoferro-pergunta").focus();
});

// Limpa o redimensionamento manual e volta o chat para o estado compacto padrão
function resetarTamanhoChat(janela) {
    janela.style.width = "";
    janela.style.height = "";
    janela.classList.remove("ampliado");

    const ampliar = document.getElementById("ecoferro-ampliar");
    if (ampliar) {
        ampliar.innerHTML = "&#x2922;";
        ampliar.setAttribute("aria-label", "Ampliar chat");
        ampliar.title = "Ampliar";
    }
}

// ==========================================================================
// INICIALIZAÇÃO DO FIREBASE AI (GEMINI) E APP CHECK
// ==========================================================================
async function iniciarIA() {
    const [
        { initializeApp, getApps, getApp },
        { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken },
        { getAI, getGenerativeModel, GoogleAIBackend }
    ] = await Promise.all([
        import(`${FIREBASE_CDN}/firebase-app.js`),
        import(`${FIREBASE_CDN}/firebase-app-check.js`),
        import(`${FIREBASE_CDN}/firebase-ai.js`)
    ]);

    const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

    if (!appCheck) {
        appCheck = initializeAppCheck(app, {
            provider: new ReCaptchaEnterpriseProvider(chaveRecaptcha),
            isTokenAutoRefreshEnabled: true
        });
    }

    await getToken(appCheck, true);

    const ai = getAI(app, { backend: new GoogleAIBackend() });
    const modelo = getGenerativeModel(ai, {
        model: "gemini-3.5-flash-lite",
        systemInstruction: `
            Você é o Mateuzinho (Ecoferro Assistente), suporte interno do portal de Controle de Estoque e Produção da Ecoferro Eletrônica.
            Responda em português do Brasil, de forma clara, objetiva e prática.

            A cada mensagem do usuário, você receberá um bloco [CONTEXTO ATUAL DO SITE] com os dados reais do estoque, receitas, linhas em produção e itens concluídos.
            - Use esses dados para informar quantidades exatas, saldos, itens em produção e alertas de estoque mínimo.
            - Quando o usuário enviar uma imagem (nota fiscal, etiqueta, lista ou peça), leia os dados visíveis, liste os itens, códigos e quantidades encontradas e compare com o estoque atual quando fizer sentido.
            - Se algo na imagem estiver ilegível ou borrado, avise diretamente sem inventar números.
            - Não solicite senhas, dados pessoais ou informações bancárias, e não afirme que alterou o estoque ou concluiu produções.
        `,
        generationConfig: { temperature: 0.7, maxOutputTokens: 1500 }
    });

    return modelo.startChat();
}

// ==========================================================================
// EVENTOS E CONTROLES DA JANELA DO CHAT
// ==========================================================================
function configurarChat() {
    const janela = document.getElementById("ecoferro-chat");
    const ampliar = document.getElementById("ecoferro-ampliar");
    const fechar = document.getElementById("ecoferro-fechar");
    const formulario = document.getElementById("ecoferro-formulario");
    const campo = document.getElementById("ecoferro-pergunta");
    const enviar = document.getElementById("ecoferro-enviar");
    const btnAnexar = document.getElementById("ecoferro-anexar");
    const inputArquivo = document.getElementById("ecoferro-arquivo");
    const preview = document.getElementById("ecoferro-preview");
    const previewImg = document.getElementById("ecoferro-preview-img");
    const btnRemoverImg = document.getElementById("ecoferro-remover-img");

    // Alterna entre tamanho compacto e ampliado padrão (limpando ajustes manuais)
    ampliar?.addEventListener("click", () => {
        const ampliado = janela.classList.toggle("ampliado");
        janela.style.width = "";
        janela.style.height = "";
        ampliar.innerHTML = ampliado ? "&#x2921;" : "&#x2922;";
        ampliar.setAttribute("aria-label", ampliado ? "Reduzir chat" : "Ampliar chat");
        ampliar.title = ampliado ? "Reduzir" : "Ampliar";
    });

    // Redimensionamento livre arrastando topo, esquerda ou canto superior esquerdo
    janela.querySelectorAll(".ecoferro-resize").forEach((alca) => {
        alca.addEventListener("pointerdown", (e) => {
            if (!janela.classList.contains("ampliado")) return;
            e.preventDefault();

            const tipo = alca.dataset.resize;
            const inicioX = e.clientX;
            const inicioY = e.clientY;
            const larguraInicial = janela.offsetWidth;
            const alturaInicial = janela.offsetHeight;

            janela.classList.add("redimensionando");

            const aoMover = (ev) => {
                const maxLargura = window.innerWidth - 40;
                const maxAltura = window.innerHeight - 110;

                if (tipo === "left" || tipo === "corner") {
                    const novaLargura = larguraInicial + (inicioX - ev.clientX);
                    janela.style.width = `${Math.min(Math.max(novaLargura, 360), maxLargura)}px`;
                }

                if (tipo === "top" || tipo === "corner") {
                    const novaAltura = alturaInicial + (inicioY - ev.clientY);
                    janela.style.height = `${Math.min(Math.max(novaAltura, 360), maxAltura)}px`;
                }
            };

            const aoSoltar = () => {
                janela.classList.remove("redimensionando");
                window.removeEventListener("pointermove", aoMover);
                window.removeEventListener("pointerup", aoSoltar);
            };

            window.addEventListener("pointermove", aoMover);
            window.addEventListener("pointerup", aoSoltar);
        });
    });

    // Fecha o chat, restaura o tamanho original e devolve o foco ao botão flutuante
    fechar.addEventListener("click", () => {
        resetarTamanhoChat(janela);
        janela.hidden = true;
        botao.setAttribute("aria-expanded", "false");
        botao.focus();
    });

    // Limpa o anexo selecionado
    const limparImagem = () => {
        imagemSelecionada = null;
        inputArquivo.value = "";
        previewImg.removeAttribute("src");
        preview.hidden = true;
    };

    btnAnexar.addEventListener("click", () => inputArquivo.click());
    btnRemoverImg.addEventListener("click", limparImagem);

    // Valida e lê a imagem escolhida para exibição e envio em Base64
    inputArquivo.addEventListener("change", () => {
        const arquivo = inputArquivo.files[0];
        if (!arquivo) return;

        if (!arquivo.type.startsWith("image/")) {
            alert("Selecione apenas arquivos de imagem.");
            return limparImagem();
        }

        if (arquivo.size > MAX_TAMANHO_IMG) {
            alert("A imagem deve ter no máximo 5 MB.");
            return limparImagem();
        }

        const leitor = new FileReader();
        leitor.onload = () => {
            const dataUrl = leitor.result;
            imagemSelecionada = {
                mimeType: arquivo.type,
                base64: dataUrl.split(",")[1],
                dataUrl
            };
            previewImg.src = dataUrl;
            preview.hidden = false;
            campo.focus();
        };
        leitor.readAsDataURL(arquivo);
    });

    // Envio da mensagem (texto + imagem opcional + contexto do site)
    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const pergunta = campo.value.trim();
        if ((!pergunta && !imagemSelecionada) || enviar.disabled) return;

        const imagemEnvio = imagemSelecionada;
        const textoExibicao = pergunta || "Analise esta imagem para conferência.";

        adicionarMensagem(textoExibicao, "cliente", imagemEnvio?.dataUrl);
        campo.value = "";
        limparImagem();

        enviar.disabled = campo.disabled = btnAnexar.disabled = true;
        const carregando = adicionarMensagem("Analisando...", "assistente");

        try {
            if (!conversa) conversa = await iniciarIA();

            const contexto = coletarContextoDoSite();
            const textoPrompt = `[CONTEXTO ATUAL DO SITE]\n${contexto}\n\n[PERGUNTA DO USUÁRIO]\n${textoExibicao}`;

            const partes = [];
            if (imagemEnvio) {
                partes.push({
                    inlineData: { mimeType: imagemEnvio.mimeType, data: imagemEnvio.base64 }
                });
            }
            partes.push(textoPrompt);

            const resultado = await conversa.sendMessage(partes);
            const textoResposta = resultado.response.text() || "Não consegui gerar uma resposta.";
            carregando.innerHTML = markdownParaHtml(textoResposta);
        } catch (erro) {
            console.error("Erro na Ecoferro Assistente:", erro);
            carregando.textContent = "Desculpe! Não consegui responder agora. Tente novamente em alguns instantes.";
        } finally {
            enviar.disabled = campo.disabled = btnAnexar.disabled = false;
            const mensagens = document.getElementById("ecoferro-mensagens");
            mensagens.scrollTop = mensagens.scrollHeight;
            if (!janela.hidden) campo.focus();
        }
    });
}

// ==========================================================================
// FUNÇÕES AUXILIARES (MENSAGENS, CONTEXTO DO SITE E MARKDOWN SEGURO)
// ==========================================================================
function adicionarMensagem(texto, tipo, imagemUrl = null) {
    const mensagens = document.getElementById("ecoferro-mensagens");
    const mensagem = document.createElement("div");
    mensagem.className = `ecoferro-mensagem ${tipo}`;

    if (imagemUrl) {
        const img = document.createElement("img");
        img.src = imagemUrl;
        img.alt = "Imagem enviada";
        img.className = "ecoferro-img-msg";
        mensagem.appendChild(img);
    }

    mensagem.appendChild(document.createTextNode(texto));
    mensagens.appendChild(mensagem);
    mensagens.scrollTop = mensagens.scrollHeight;
    return mensagem;
}

// Coleta o JSON do estoque no localStorage e o texto visível da página
function coletarContextoDoSite() {
    const partes = [];

    const dadosBrutos = localStorage.getItem("ecoferro_eletronica_dados_v1");
    if (dadosBrutos) partes.push(`DADOS DO SISTEMA (JSON):\n${dadosBrutos}`);

    const clone = document.body.cloneNode(true);
    clone.querySelector("#ecoferro-chat")?.remove();
    clone.querySelector("#ecoferro-abrir")?.remove();
    const textoPagina = clone.innerText.replace(/\s+/g, " ").trim().slice(0, 4000);

    if (textoPagina) partes.push(`CONTEÚDO VISÍVEL NA TELA:\n${textoPagina}`);

    return partes.join("\n\n");
}

// Converte Markdown básico da IA para HTML seguro (escapa tags contra XSS)
function markdownParaHtml(texto) {
    const seguro = texto
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    const formatarLinha = (str) => str
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>");

    const linhas = seguro.split(/\r?\n/);
    const saida = [];
    let i = 0;

    while (i < linhas.length) {
        const linha = linhas[i].trim();
        if (!linha) { i++; continue; }

        // Tabelas Markdown
        if (linha.includes("|") && i + 1 < linhas.length && /^\|?[\s:-]+\|[\s|:-]*$/.test(linhas[i + 1].trim())) {
            const parseCelulas = (l) => l.replace(/^\||\|$/g, "").split("|").map((c) => formatarLinha(c.trim()));
            const cabecalho = parseCelulas(linha);
            i += 2;

            let corpo = "";
            while (i < linhas.length && linhas[i].trim().includes("|")) {
                corpo += `<tr>${parseCelulas(linhas[i].trim()).map((c) => `<td>${c}</td>`).join("")}</tr>`;
                i++;
            }

            saida.push(`<div class="ecoferro-tabela-wrap"><table><thead><tr>${cabecalho.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${corpo}</tbody></table></div>`);
            continue;
        }

        // Títulos (##, ###)
        const titulo = linha.match(/^#{1,4}\s+(.+)$/);
        if (titulo) {
            saida.push(`<h4>${formatarLinha(titulo[1])}</h4>`);
            i++;
            continue;
        }

        // Listas não ordenadas (- ou *)
        if (/^[-*]\s+/.test(linha)) {
            let itens = "";
            while (i < linhas.length && /^[-*]\s+/.test(linhas[i].trim())) {
                itens += `<li>${formatarLinha(linhas[i].trim().replace(/^[-*]\s+/, ""))}</li>`;
                i++;
            }
            saida.push(`<ul>${itens}</ul>`);
            continue;
        }

        // Listas numeradas (1. 2. ...)
        if (/^\d+\.\s+/.test(linha)) {
            let itens = "";
            while (i < linhas.length && /^\d+\.\s+/.test(linhas[i].trim())) {
                itens += `<li>${formatarLinha(linhas[i].trim().replace(/^\d+\.\s+/, ""))}</li>`;
                i++;
            }
            saida.push(`<ol>${itens}</ol>`);
            continue;
        }

        // Parágrafos comuns
        saida.push(`<p>${formatarLinha(linha)}</p>`);
        i++;
    }

    return saida.join("");
}
