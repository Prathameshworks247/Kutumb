import {
  Anek_Bangla, Anek_Devanagari, Anek_Gujarati, Anek_Gurmukhi, Anek_Kannada,
  Anek_Latin, Anek_Malayalam, Anek_Odia, Anek_Tamil, Anek_Telugu,
} from "next/font/google";

// One type family drawn for every script we show. Browsers only download the scripts on screen.
// Next.js requires a constant for each.
const latin = Anek_Latin({ subsets: ["latin"], variable: "--anek-latin" });
const devanagari = Anek_Devanagari({ subsets: ["devanagari"], variable: "--anek-devanagari", preload: false });
const bangla = Anek_Bangla({ subsets: ["bengali"], variable: "--anek-bangla", preload: false }); // and Assamese
const tamil = Anek_Tamil({ subsets: ["tamil"], variable: "--anek-tamil", preload: false });
const telugu = Anek_Telugu({ subsets: ["telugu"], variable: "--anek-telugu", preload: false });
const kannada = Anek_Kannada({ subsets: ["kannada"], variable: "--anek-kannada", preload: false });
const malayalam = Anek_Malayalam({ subsets: ["malayalam"], variable: "--anek-malayalam", preload: false });
const gujarati = Anek_Gujarati({ subsets: ["gujarati"], variable: "--anek-gujarati", preload: false });
const gurmukhi = Anek_Gurmukhi({ subsets: ["gurmukhi"], variable: "--anek-gurmukhi", preload: false });
const odia = Anek_Odia({ subsets: ["oriya"], variable: "--anek-odia", preload: false });

export const fontVariables = [
  latin, devanagari, bangla, tamil, telugu,
  kannada, malayalam, gujarati, gurmukhi, odia,
].map((font) => font.variable).join(" ");
