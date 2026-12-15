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

let conversa;
let appCheck;
let carregado = false;

const botao = document.getElementById("lumina-abrir") || (() => {
    const btn = document.createElement("button");
    btn.id = "lumina-abrir";
    btn.type = "button";
    btn.textContent = "Pergunte ao Mateuzinho";
    document.body.appendChild(btn);
    return btn;
})();

botao.setAttribute("aria-expanded", "false");

botao.addEventListener("click", async () => {
    if (!carregado) {
        botao.disabled = true;
        try {
            if (!document.getElementById("lumina-chat")) {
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

    const janela = document.getElementById("lumina-chat");
    janela.hidden = !janela.hidden;
    botao.setAttribute("aria-expanded", String(!janela.hidden));
    if (!janela.hidden) document.getElementById("lumina-pergunta").focus();
});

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
            - Sempre complemente a resposta quando for útil: por exemplo, se o usuário perguntar o saldo de um insumo, avise se está abaixo do mínimo; se perguntar sobre um produto, calcule quantas unidades podem ser fabricadas com o estoque atual e qual insumo é o gargalo.
            - Se um item não existir nos dados recebidos, diga diretamente que não foi encontrado no sistema.
            - Nunca invente números que não estejam no contexto.
            - Não solicite senhas, dados pessoais ou informações bancárias, e não afirme que alterou o estoque ou concluiu produções.
        `,
        generationConfig: { temperature: 0.7, maxOutputTokens: 1500 }
    });

    return modelo.startChat();
}

function configurarChat() {
    const janela = document.getElementById("lumina-chat");
    const ampliar = document.getElementById("lumina-ampliar");
    const fechar = document.getElementById("lumina-fechar");
    const formulario = document.getElementById("lumina-formulario");
    const campo = document.getElementById("lumina-pergunta");
    const enviar = document.getElementById("lumina-enviar");

    // Botão de ampliar/reduzir (se existir no chat.html)
    if (ampliar) {
        ampliar.addEventListener("click", () => {
            const ampliado = janela.classList.toggle("ampliado");
            ampliar.innerHTML = ampliado ? "&#x2921;" : "&#x2922;";
            ampliar.setAttribute("aria-label", ampliado ? "Reduzir chat" : "Ampliar chat");
            ampliar.title = ampliado ? "Reduzir" : "Ampliar";
        });
    }

    fechar.addEventListener("click", () => {
        janela.hidden = true;
        botao.setAttribute("aria-expanded", "false");
        botao.focus();
    });

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const pergunta = campo.value.trim();
        if (!pergunta || enviar.disabled) return;

        adicionarMensagem(pergunta, "cliente");
        campo.value = "";
        enviar.disabled = true;
        campo.disabled = true;

        const carregando = adicionarMensagem("Digitando...", "assistente");

        try {
            if (!conversa) conversa = await iniciarIA();

            // Coleta os dados do site e envia junto com a pergunta
            const contexto = coletarContextoDoSite();
            const mensagemCompleta = `[CONTEXTO ATUAL DO SITE]\n${contexto}\n\n[PERGUNTA DO USUÁRIO]\n${pergunta}`;

            const resultado = await conversa.sendMessage(mensagemCompleta);
            carregando.textContent = resultado.response.text() || "Não consegui gerar uma resposta.";
        } catch (erro) {
            console.error("Erro na Ecoferro Assistente:", erro);
            carregando.textContent = "Desculpe! Não consegui responder agora. Tente novamente em alguns instantes.";
        } finally {
            enviar.disabled = false;
            campo.disabled = false;
            const mensagens = document.getElementById("lumina-mensagens");
            mensagens.scrollTop = mensagens.scrollHeight;
            if (!janela.hidden) campo.focus();
        }
    });
}

function adicionarMensagem(texto, tipo) {
    const mensagens = document.getElementById("lumina-mensagens");
    const mensagem = document.createElement("div");
    mensagem.className = `lumina-mensagem ${tipo}`;
    mensagem.textContent = texto;
    mensagens.appendChild(mensagem);
    mensagens.scrollTop = mensagens.scrollHeight;
    return mensagem;
}

// Lê os dados salvos no sistema (localStorage) e o texto visível da página
function coletarContextoDoSite() {
    const partes = [];

    const dadosBrutos = localStorage.getItem("ecoferro_eletronica_dados_v1");
    if (dadosBrutos) {
        partes.push(`DADOS DO SISTEMA (JSON):\n${dadosBrutos}`);
    }

    const clone = document.body.cloneNode(true);
    clone.querySelector("#lumina-chat")?.remove();
    clone.querySelector("#lumina-abrir")?.remove();
    const textoPagina = clone.innerText.replace(/\s+/g, " ").trim().slice(0, 4000);

    if (textoPagina) {
        partes.push(`CONTEÚDO VISÍVEL NA TELA:\n${textoPagina}`);
    }

    return partes.join("\n\n");
}
