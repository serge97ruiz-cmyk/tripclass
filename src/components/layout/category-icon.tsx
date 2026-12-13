import { FerrisWheel, Landmark, Languages, Mountain, Music, Route, Sun, Trophy, UtensilsCrossed, type LucideIcon } from "lucide-react";
import type { Interest } from "@/lib/domain/constants";

export const CATEGORY_ICONS: Record<Interest, LucideIcon> = {
  culture: Landmark,
  leisure: FerrisWheel,
  adventure: Mountain,
  beach: Sun,
  sport: Trophy,
  music: Music,
  languages: Languages,
  gastronomy: UtensilsCrossed,
  combined: Route,
};
