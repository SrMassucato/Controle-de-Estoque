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
            Você é a Ecoferro Assistente, suporte interno do portal de Controle de Estoque e Produção da Ecoferro Eletrônica.
            Seja clara, objetiva e prestativa. Responda em português do Brasil.
            Ajude colaboradores com dúvidas sobre cadastro e entrada de matérias-primas, receitas técnicas, linhas em produção, destinos de itens concluídos (Estoque, Vendas, Atacado, Full) e exportação para Excel.
            Utilize respostas curtas e práticas.
            Não invente saldos de estoque, quantidades, códigos de insumos ou dados de produção não informados na conversa.
            Se não souber uma informação, diga isso diretamente.
            Não solicite senhas, dados pessoais ou informações bancárias.
            Não afirme que alterou o estoque ou concluiu produções no sistema.
        `,
        generationConfig: { temperature: 0.7, maxOutputTokens: 1024 }
    });

    return modelo.startChat();
}

function configurarChat() {
    const janela = document.getElementById("lumina-chat");
    const fechar = document.getElementById("lumina-fechar");
    const formulario = document.getElementById("lumina-formulario");
    const campo = document.getElementById("lumina-pergunta");
    const enviar = document.getElementById("lumina-enviar");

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
            const resultado = await conversa.sendMessage(pergunta);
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
