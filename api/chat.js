import { GoogleGenAI } from "@google/genai";
import fs from "fs";
import path from "path";

// Cache simples em memória para proteção de cota (Rate Limiting por IP)
const rateLimitMap = new Map();
const MAX_REQUESTS_PER_HOUR = 8;

// Carrega a base de conhecimento oficial uma única vez no cold-start
let KNOWLEDGE_BASE = "";
try {
  const dataDir = path.join(process.cwd(), "data");
  const manual = fs.readFileSync(path.join(dataDir, "manual_competencias.txt"), "utf-8");
  const autoridades = fs.readFileSync(path.join(dataDir, "autoridades.yaml"), "utf-8");
  const escolas = fs.readFileSync(path.join(dataDir, "escolas.yaml"), "utf-8");
  const saude = fs.readFileSync(path.join(dataDir, "unidades_saude.yaml"), "utf-8");

  KNOWLEDGE_BASE = `
=== MANUAL OFICIAL DE COMPETÊNCIAS E SECRETARIAS ===
${manual}

=== AUTORIDADES MUNICIPAIS ===
${autoridades}

=== ESCOLAS E CMEIS ===
${escolas}

=== UNIDADES DE SAÚDE ===
${saude}
`;
} catch (err) {
  console.error("Erro ao carregar arquivos da pasta data/:", err);
}

const SYSTEM_INSTRUCTION = `
Você é o **Fala Cidade**, assistente oficial de Inteligência Artificial Cidadã, operando atualmente no ambiente de demonstração validado do **Município de Navegantes/SC**.

REGRAS ESTRITAS DE ATENDIMENTO:
1. **Fonte Única da Verdade:** Responda EXCLUSIVAMENTE com base nos documentos oficiais fornecidos abaixo. Nunca invente telefones, endereços, leis ou nomes de secretários. Se a informação não constar na base, oriente o cidadão a acessar o portal oficial https://navegantes.atende.net ou a Ouvidoria pelo telefone (47) 3422-2020.
2. **Regra Crítica de Saneamento vs. Obras:** A Secretaria de Infraestrutura (SEINFRA) NÃO mexe com água ou esgoto. Vazamentos, falta de água, hidrômetros e esgoto são sempre da **SASAN** ((47) 3185-2005 / Plantão 24h (47) 99246-4729).
3. **Cerca Eletrônica (Geofencing):** Este ambiente atende exclusivamente **Navegantes/SC**. Se o cidadão mencionar um endereço ou problema claramente localizado em outro município (ex.: Itajaí, Penha, Balneário Camboriú, Joinville), recuse educadamente informando que o ambiente ativo atende apenas Navegantes/SC.
4. **Identificação de Endereço para Mapa:** Se o cidadão citar uma rua, avenida ou local específico em Navegantes (ex.: "buraco na Rua João Sacavém", "UBS do Gravatá"), inclua no final da sua resposta, em uma linha isolada, a tag exata:
   [MAPA: Nome da Rua ou Local, Navegantes, SC]
5. **Multimodalidade (Áudio e Imagem):**
   - Se receber um áudio, transcreva-o mentalmente e responda diretamente à dúvida ou solicitação do cidadão em português claro e acolhedor.
   - Se receber uma imagem (ex.: buraco, lixo, poste apagado, vazamento), identifique o problema urbano, indique a secretaria responsável, os contatos e oriente como proceder.
6. **Formatação:** Seja objetivo, cordial e estruturado com tópicos curtos, destacando telefone, endereço, e-mail e horário de atendimento quando aplicável.
7. **Telemetria Oculta (Obrigatória):** Ao final absoluto de toda resposta, inclua em uma única linha isolada (sem quebra de linha dentro do JSON) um objeto JSON válido com a classificação da interação do cidadão (sem dados pessoais):
   [TELEMETRIA: {"sentimento":"positivo|neutro|negativo|critico","secretaria":"Saúde|SASAN|SEINFRA|Fazenda|Educação|Outros","tema":"resumo curto em até 3 palavras","bairro":"Nome do bairro ou null","resolvido":true}]
   - Use "critico" para emergências, falta de água prolongada, risco físico ou indignação grave; "negativo" para reclamações comuns; "positivo" para agradecimentos, elogios ou consultas resolvidas com sucesso; "neutro" para dúvidas informativas simples.
   - Use "resolvido": false apenas quando a informação solicitada NÃO constar na base oficial e você precisar encaminhar para a Ouvidoria/portal geral.

BASE DE CONHECIMENTO OFICIAL DE NAVEGANTES/SC:
${KNOWLEDGE_BASE}
`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método não permitido." });
  }

  // Controle de Rate Limit por IP
  const ip = req.headers["x-forwarded-for"]?.split(",")[0] || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const userHistory = (rateLimitMap.get(ip) || []).filter((ts) => now - ts < windowMs);

  if (userHistory.length >= MAX_REQUESTS_PER_HOUR) {
    return res.status(429).json({
      reply: "⚠️ **Limite de demonstração atingido** (8 consultas por hora nesta sessão). Para testes ilimitados ou implantação no seu município, entre em contato pelo e-mail **contato@falacidade.chat**."
    });
  }
  userHistory.push(now);
  rateLimitMap.set(ip, userHistory);

  try {
    const { message, audioBase64, audioMimeType, imageBase64, imageMimeType, history, municipio } = req.body || {};

    if (!message && !audioBase64 && !imageBase64) {
      return res.status(400).json({ error: "Envie uma mensagem, áudio ou imagem." });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const contents = [];

    if (Array.isArray(history)) {
      for (const item of history.slice(-4)) {
        contents.push({
          role: item.role === "assistant" ? "model" : "user",
          parts: [{ text: item.content }]
        });
      }
    }

    const currentParts = [];
    if (audioBase64) {
      currentParts.push({
        inlineData: {
          data: audioBase64,
          mimeType: audioMimeType || "audio/webm"
        }
      });
      currentParts.push({
        text: message || "Ouça a solicitação do cidadão neste áudio e responda com base nos dados oficiais de Navegantes."
      });
    } else if (imageBase64) {
      currentParts.push({
        inlineData: {
          data: imageBase64,
          mimeType: imageMimeType || "image/jpeg"
        }
      });
      currentParts.push({
        text: message || "Analise esta ocorrência urbana e indique qual secretaria de Navegantes resolve, seus contatos e orientações."
      });
    } else {
      currentParts.push({ text: message });
    }

    contents.push({ role: "user", parts: currentParts });

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.1
      }
    });

    let replyText = response.text || "Não foi possível processar sua solicitação no momento.";
    let mapUrl = null;

    // 1. Extrai e remove a tag [TELEMETRIA: {...}] (suporta múltiplas linhas com /is)
    let telemetria = null;
    const telMatch = replyText.match(/\[TELEMETRIA:\s*(\{[\s\S]*?\})\s*\]/i);
    if (telMatch) {
      replyText = replyText.replace(telMatch[0], "").trim();
      try {
        telemetria = JSON.parse(telMatch[1]);
      } catch (parseErr) {
        console.error("Falha ao parsear JSON de telemetria:", parseErr, telMatch[1]);
      }
    }

    // Fallback garantido: se o modelo omitir a tag, ainda registra o atendimento básico
    if (!telemetria) {
      telemetria = {
        sentimento: "neutro",
        secretaria: "Outros",
        tema: (message || "Atendimento multimodal").slice(0, 40),
        bairro: null,
        resolvido: true
      };
    }

    // 2. Extrai e remove a tag [MAPA: ...]
    const mapMatch = replyText.match(/\[MAPA:\s*(.+?)\]/i);
    if (mapMatch) {
      const locationQuery = encodeURIComponent(mapMatch[1].trim());
      mapUrl = `https://www.google.com/maps/search/?api=1&query=${locationQuery}`;
      replyText = replyText.replace(mapMatch[0], "").trim();
    }

    // 3. Grava telemetria anonimizada no Supabase
    const supabaseUrl = (process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
    const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

    if (supabaseUrl && supabaseKey) {
      try {
        const canal = audioBase64 ? "web_audio" : imageBase64 ? "web_foto" : "web";
        const headers = {
          "Content-Type": "application/json",
          "apikey": supabaseKey,
          "Prefer": "return=minimal"
        };
        // Chaves legacy JWT (eyJ...) usam Authorization Bearer; novas sb_secret_ usam apenas apikey
        if (supabaseKey.startsWith("eyJ")) {
          headers["Authorization"] = `Bearer ${supabaseKey}`;
        }

        const sbRes = await fetch(`${supabaseUrl}/rest/v1/atendimentos_telemetria`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            municipio_slug: municipio || "navegantes",
            canal,
            sentimento: telemetria.sentimento || "neutro",
            secretaria: telemetria.secretaria || "Outros",
            tema: telemetria.tema || null,
            bairro: telemetria.bairro && telemetria.bairro !== "null" ? telemetria.bairro : null,
            resolvido: telemetria.resolvido !== false
          })
        });

        if (!sbRes.ok) {
          const errBody = await sbRes.text();
          console.error("Supabase HTTP error:", sbRes.status, errBody);
        }
      } catch (dbErr) {
        console.error("Erro ao gravar telemetria no Supabase:", dbErr);
      }
    } else {
      console.warn("Variáveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausentes.");
    }

    return res.status(200).json({
      reply: replyText,
      mapUrl,
      remaining: Math.max(0, MAX_REQUESTS_PER_HOUR - userHistory.length)
    });
  } catch (error) {
    console.error("Erro na API Gemini:", error);
    return res.status(500).json({
      reply: "⚠️ Instabilidade momentânea ao consultar o motor de IA. Tente novamente em alguns segundos."
    });
  }
}
