import type { PlanetTipo, SuperTipo } from "./types";

export const BIOME_COLORS: Record<PlanetTipo, [string, string, string, string, string]> = {
  Oceanico: ["#08244f", "#1a6cb8", "#d7c089", "#1f8a4c", "#eaf4ff"],
  Desertico: ["#3a2412", "#c4843a", "#e8c878", "#8a5a28", "#f4e0b0"],
  Helado: ["#7f9bb8", "#d5e6f6", "#f6fbff", "#5f7f9c", "#ffffff"],
  Volcanico: ["#140806", "#3a1208", "#c43a10", "#ffb030", "#2a0c08"],
  Selvatico: ["#04180c", "#0d4a22", "#1f8a3a", "#6bc45a", "#143018"],
  Gaseoso: ["#c47a38", "#e8c090", "#a85820", "#f4dcb0", "#6a3a18"],
  Cristalino: ["#140c38", "#5a2ad0", "#70e0ff", "#d0a0ff", "#f8f0ff"],
};

export const SUPER_GLOW: Record<Exclude<SuperTipo, "">, string> = {
  fortaleza: "#ff4a3a",
  mente: "#b46cff",
  fabrica: "#ff9a3a",
  sagrado: "#ffe08a",
  antiguo: "#6cf0d0",
  nexo: "#4ecdc4",
  tumba: "#9a8ab8",
};
