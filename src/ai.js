import { emergencyCoachReply } from "../public/coach-safety.js";
import { localCoachReply } from "../public/coach-local.js";
const OPENAI_URL = "https://api.openai.com/v1/responses";

function extractOutputText(response) {
  if (typeof response?.output_text === "string") return response.output_text.trim();
  const parts = [];
  for (const item of response?.output || []) {
    for (const content of item?.content || []) {
      if (typeof content?.text === "string") parts.push(content.text);
    }
  }
  return parts.join("\n").trim();
}

export async function coachReply({ message, context = {} }) {
  const urgent=emergencyCoachReply(message);
  if(urgent) return urgent;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return localCoachReply(message, context);

  const model = process.env.OPENAI_MODEL || "gpt-5-mini";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18_000);

  try {
    const response = await fetch(OPENAI_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        store: false,
        instructions: [
          "Ты осторожный русскоязычный фитнес-тренер внутри мобильного приложения.",
          "Давай конкретные, краткие и применимые рекомендации по тренировке.",
          "Не ставь диагнозы и не обещай медицинский результат.",
          "При острой боли, онемении, головокружении, проблемах с дыханием или иных тревожных симптомах рекомендуй прекратить нагрузку и обратиться за медицинской оценкой.",
          "Учитывай профиль и последнюю тренировку, но не придумывай отсутствующие данные."
        ].join(" "),
        input: JSON.stringify({ message, context })
      })
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error("OpenAI response error", response.status, detail.slice(0, 500));
      return localCoachReply(message, context);
    }

    const data = await response.json();
    const text = extractOutputText(data);
    return text ? { provider: "openai", model, text } : localCoachReply(message, context);
  } catch (error) {
    console.error("OpenAI request failed", error?.message || error);
    return localCoachReply(message, context);
  } finally {
    clearTimeout(timeout);
  }
}
