# 🏛️ Fala Cidade — Inteligência Artificial Cidadã & Gestão Pública (GovTech)

[![Website](https://img.shields.io/badge/Live_Demo-falacidade.chat-005b96?style=for-the-badge&logo=vercel)](https://falacidade.chat)
[![AI Engine](https://img.shields.io/badge/Powered_by-Google_Gemini_3.8_Flash-4285F4?style=for-the-badge&logo=google)](https://ai.google.dev/)
[![License](https://img.shields.io/badge/Operado_por-Betelgeuse_Serviços_de_TI-10b981?style=for-the-badge)](https://falacidade.chat)

**Fala Cidade** é uma plataforma SaaS GovTech de atendimento cidadão omnichannel e inteligência institucional desenvolvida para prefeituras, câmaras municipais e autarquias. O sistema conecta o cidadão aos serviços públicos via **Web** e **WhatsApp Business Cloud API**, realizando triagem multimodal (texto, voz e imagem) ancorada exclusivamente nas normas e cadastros oficiais do município.

---

## 🚀 Diferenciais Tecnológicos

- **Zero Alucinação (Official Grounding):** Respostas fundamentadas estritamente em manuais de competências, legislação municipal, cadastros de unidades de saúde, escolas e autoridades homologadas.
- **Multimodalidade Nativa (Google Gemini 3.8 Flash):**
  - **Áudio:** Compreensão nativa de mensagens de voz enviadas pelo cidadão, eliminando pipelines externos de transcrição.
  - **Visão Computacional:** Análise automática de fotos de ocorrências urbanas (buracos na via, iluminação pública, descarte irregular de resíduos, vazamentos) com encaminhamento imediato à secretaria competente.
- **Cerca Eletrônica & Geolocalização (Geofencing):** Validação territorial automática que filtra demandas fora da jurisdição municipal e gera links georreferenciados no Google Maps para despacho de equipes de campo.
- **Proteção de Cota & Baixa Latência:** Arquitetura serverless distribuída na Edge com controle inteligente de taxa de requisições (*rate limiting*).

---

## 📍 Caso de Uso Validado em Produção (Anchor Tenant)

O ambiente de demonstração público está conectado à base oficial do **Município de Navegantes/SC**, cobrindo:
- **23 Secretarias, Fundações e Autarquias** (competências legais, telefones, plantões 24h, e-mails e endereços);
- **Rede Municipal de Saúde** (Hospital Municipal, Policlínica, SAMU, CAPS, CIS, Vigilâncias e 17 UBS);
- **Rede Municipal de Ensino** (46 unidades entre Escolas Municipais e CMEIs);
- **Canal Oficial WhatsApp Cloud API** em operação.

---

## 🏗️ Arquitetura do Projeto

```text
falacidade-web/
├── index.html          # Interface institucional B2G + Chat Web multimodal interativo
├── api/
│   └── chat.js         # Vercel Serverless Function integrada ao SDK @google/genai
├── data/               # Base estruturada homologada (Manual de Competências e YAMLs)
├── package.json        # Dependências Node.js (@google/genai)
└── vercel.json         # Configuração de runtime e timeout serverless
