import { fire, newClay, TURNS } from "@/lib/voice-shape";

/** Portraits for a family that has never spoken. */
const pretend = (seed: number, low: number, high: number) =>
  fire(newClay().map((_, i) => {
    const [turn, pitch] = [((i % TURNS) / TURNS) * Math.PI * 2, Math.floor(i / TURNS)];
    const bump = Math.sin(turn * (2 + (seed % 3)) + pitch * 1.3 + seed) + Math.sin(turn * (5 + (seed % 2)) - pitch * 0.8 + seed * 2.1);
    return Math.max(0, 40 + 55 * bump + 105 * Math.exp(-(((pitch - low) / 1.6) ** 2)) + 60 * Math.exp(-(((pitch - high) / 1.2) ** 2)));
  }))!;

export const VOICES: Record<string, string> = { rohan: pretend(1, 1, 4), aai: pretend(4, 3, 6), thatha: pretend(3, 0, 3), meera: pretend(11, 4, 7) };
