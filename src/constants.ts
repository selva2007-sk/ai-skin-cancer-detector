import { DiseaseInfo } from "./types";

export const DISEASE_CLASSES: Record<string, DiseaseInfo> = {
  nv: {
    name: "Melanocytic Nevi",
    description: "Common moles, which are benign (non-cancerous) growths of melanocytes (pigment-producing cells).",
    precautions: ["Monitor for changes in size, shape, or color", "Protect from excessive sun exposure", "Regular dermatological checkups"]
  },
  mel: {
    name: "Melanoma",
    description: "The most serious type of skin cancer, developing in the cells that produce melanin.",
    precautions: ["Consult a dermatologist immediately", "Surgical excision is usually required", "Avoid sun exposure", "Regular full-body screenings"]
  },
  bkl: {
    name: "Benign Keratosis-like Lesions",
    description: "A category that includes seborrheic keratoses and solar lentigines; generally harmless.",
    precautions: ["Usually requires no treatment", "Can be removed for cosmetic reasons", "Monitor for irritation"]
  },
  bcc: {
    name: "Basal Cell Carcinoma",
    description: "A type of skin cancer that begins in the basal cells; rarely spreads but can be locally invasive.",
    precautions: ["Consult a dermatologist for removal", "Surgical excision or topical treatments", "Strict sun protection"]
  },
  akiec: {
    name: "Actinic Keratoses",
    description: "Precancerous skin growths caused by sun damage; can develop into squamous cell carcinoma.",
    precautions: ["Treat early to prevent cancer", "Cryotherapy or topical creams", "Daily use of broad-spectrum sunscreen"]
  },
  df: {
    name: "Dermatofibroma",
    description: "A common benign fibrous nodule, often found on the legs.",
    precautions: ["Harmless, no treatment needed", "Avoid picking or irritating the area", "Consult if it becomes painful or grows rapidly"]
  },
  vasc: {
    name: "Vascular Lesions",
    description: "A range of lesions involving blood vessels, such as cherry angiomas or port-wine stains.",
    precautions: ["Generally benign", "Laser therapy if removal is desired", "Monitor for bleeding or rapid changes"]
  },
  unknown: {
    name: "Non-Dermatological Image",
    description: "The uploaded image does not appear to be a skin lesion or dermatological photo.",
    precautions: ["Please upload a clear, well-lit photo of the skin concern", "Ensure the area is in focus", "Consult a professional for any persistent skin issues"]
  }
};
