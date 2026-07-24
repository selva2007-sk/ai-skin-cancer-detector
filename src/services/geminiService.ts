import { DISEASE_CLASSES } from "../constants";
import { apiUrl, assertApiBaseForNative } from "./apiClient";

export async function classifySkinLesion(
  base64Image: string,
  metadata?: { age?: number; sex?: string; localization?: string },
  model?: string 
) {
  assertApiBaseForNative();
  const response = await fetch(apiUrl("/api/classify"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      image: base64Image,
      metadata,
      model: model || "groq/compound-mini",
    })
  });

  let payload: any = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    payload = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => "");
    payload = text ? { error: text } : null;
  }
  if (!response.ok) {
    const message = payload?.error || payload?.message || `Analysis failed (status ${response.status}). Please try again.`;
    throw new Error(message);
  }

  const result = payload;
  const diseaseInfo = DISEASE_CLASSES[result.class_id] || DISEASE_CLASSES["unknown"];

  return {
    ...result,
    disease_name: diseaseInfo.name,
    description: diseaseInfo.description,
    precautions: diseaseInfo.precautions.join(", "),
    model_used: result.model_used || "Groq Model"
  };
}
