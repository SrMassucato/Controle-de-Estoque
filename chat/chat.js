  const firebaseConfig = {
    apiKey: "AIzaSyCLnBjTAEs91oF3POa-BwkrOttAPv_vbDg",
    authDomain: "ecoferroeletronica-2904f.firebaseapp.com",
    projectId: "ecoferroeletronica-2904f",
    storageBucket: "ecoferroeletronica-2904f.firebasestorage.app",
    messagingSenderId: "839169094651",
    appId: "1:839169094651:web:559e42d84f2d39f8e5915e"
  };

const chaveRecaptcha = "SUA_CHAVE_DE_SITE_RECAPTCHA";
let conversa;
let carregado = false;
let appCheck;
const botao = document.createElement("button");
botao.id = "lumina-abrir";
botao.type = "button";
botao.textContent = "Fale com a gente";
botao.setAttribute("aria-expanded", "false");
document.body.appendChild(botao);
botao.addEventListener("click", async () => {
 if (!carregado) {
 botao.disabled = true;
 try {
 const resposta = await fetch(
 new URL("./chat.html", import.meta.url));
 if (!resposta.ok) throw new Error("Erro ao carregar o chat.");
 const html = await resposta.text();
 document.body.insertAdjacentHTML("beforeend", html);
 configurarChat();
 carregado = true;
 } catch (erro) {
 console.error(erro);
 alert("Não foi possível abrir o atendimento.");
 return;
 } finally { botao.disabled = false; }
 }
 const janela = document.getElementById("lumina-chat");
 janela.hidden = !janela.hidden;
 botao.setAttribute("aria-expanded", String(!janela.hidden));
 if (!janela.hidden) document.getElementById("lumina-pergunta").focus();
});

async function iniciarIA() {
 const { initializeApp } = await import(
 "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js");
 const { initializeAppCheck, ReCaptchaEnterpriseProvider,
 getToken } = await import(
 "https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js");
 const { getAI, getGenerativeModel, GoogleAIBackend } = await import(
 "https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js");
 const app = initializeApp(firebaseConfig);
 if (!appCheck) {
 appCheck = initializeAppCheck(app, {
 provider: new ReCaptchaEnterpriseProvider(chaveRecaptcha),
 isTokenAutoRefreshEnabled: true
 });
 }
 try {
 await getToken(appCheck, true);
 console.log("App Check validado com sucesso!");
 } catch (erro) {
 console.error("Falha na validação do App Check:", erro);
 throw erro;
 }
 const ai = getAI(app, { backend: new GoogleAIBackend() });
 const modelo = getGenerativeModel(ai, {
 model: "gemini-3.8-flash",
 systemInstruction: `
 Você é a Lumina Assistente, da loja Lumina Presentes.
 Seja simpática, educada e acolhedora.
 Responda em português do Brasil.
 Ajude a escolher perfumes, cosméticos e presentes.
 Pergunte sobre preferências e orçamento.
 Utilize respostas curtas e claras.
 Não invente preços, produtos, promoções ou estoque.
 Se não souber uma informação, diga isso.
 Não solicite dados pessoais, senhas ou dados bancários.
 Não afirme que realizou pedidos ou pagamentos.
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
 const resposta = resultado.response.text();
 carregando.textContent = resposta ||
 "Não consegui gerar uma resposta.";
 } catch (erro) {
 console.error("Erro na Lumina Assistente:", erro);
 carregando.textContent = "Desculpe! Não consegui responder agora. " +
 "Tente novamente em alguns instantes.";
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
