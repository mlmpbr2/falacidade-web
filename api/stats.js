export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Método não permitido." });
  }

  const { periodo = "30d", municipio = "navegantes" } = req.query;
  const dias = periodo === "7d" ? 7 : periodo === "90d" ? 90 : 30;
  const dataInicio = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();

  const supabaseUrl = (process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
  const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!supabaseUrl || !supabaseKey) {
    return res.status(200).json({ empty: true, reason: "missing_env" });
  }

  try {
    const url = `${supabaseUrl}/rest/v1/atendimentos_telemetria?municipio_slug=eq.${encodeURIComponent(municipio)}&created_at=gte.${encodeURIComponent(dataInicio)}&order=created_at.desc&limit=5000`;

    const headers = {
      "apikey": supabaseKey
    };
    if (supabaseKey.startsWith("eyJ")) {
      headers["Authorization"] = `Bearer ${supabaseKey}`;
    }

    const response = await fetch(url, { headers });
    const rows = await response.json();

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(200).json({ empty: true, status: response.status });
    }

    const total = rows.length;
    const resolvidos = rows.filter((r) => r.resolvido).length;
    const taxaResolucao = ((resolvidos / total) * 100).toFixed(1).replace(".", ",") + "%";

    const sentCounts = { positivo: 0, neutro: 0, negativo: 0, critico: 0 };
    const deptCounts = {};
    const tagCounts = {};
    const gapCounts = {};

    for (const r of rows) {
      const s = sentCounts[r.sentimento] !== undefined ? r.sentimento : "neutro";
      sentCounts[s]++;

      const sec = r.secretaria || "Outros";
      deptCounts[sec] = (deptCounts[sec] || 0) + 1;

      if (r.tema) {
        tagCounts[r.tema] = (tagCounts[r.tema] || 0) + 1;
        if (!r.resolvido) {
          gapCounts[r.tema] = (gapCounts[r.tema] || 0) + 1;
        }
      }
    }

    const pct = (n) => Math.round((n / total) * 100);
    const humorScore = Math.max(
      0,
      Math.min(
        100,
        Math.round((sentCounts.positivo * 100 + sentCounts.neutro * 70 + sentCounts.negativo * 25) / total)
      )
    );

    const whatsappCount = rows.filter((r) => (r.canal || "").includes("whatsapp")).length;
    const pctWhatsapp = Math.round((whatsappCount / total) * 100);

    return res.status(200).json({
      empty: false,
      total: total.toLocaleString("pt-BR"),
      pctWhatsapp,
      resolution: taxaResolucao,
      sentimentScore: `${humorScore} / 100`,
      sentimentDist: [
        pct(sentCounts.positivo),
        pct(sentCounts.neutro),
        pct(sentCounts.negativo),
        pct(sentCounts.critico)
      ],
      departments: Object.entries(deptCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
      topTags: Object.entries(tagCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10),
      gaps: Object.entries(gapCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5),
      recent: rows.slice(0, 20)
    });
  } catch (err) {
    console.error("Erro em /api/stats:", err);
    return res.status(500).json({ error: "Erro ao consultar métricas." });
  }
}
