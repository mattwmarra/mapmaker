import { usLayout, type Layout } from "./keys";

// What each layout types without Shift, row by row from Backquote, across the same keys as the US table.
function layout(...rows: string[]): Layout {
  const characters = [...rows.join("")];
  return new Map([...usLayout.keys()].map((code, i) => [code, characters[i]]));
}

export const layouts: Record<string, Layout> = {
  US: usLayout,
  AZERTY: layout("²&é\"'(-è_çà)=", "azertyuiop^$*", "qsdfghjklmù", "wxcvbn,;:!"),
  QWERTZ: layout("^1234567890ß´", "qwertzuiopü+#", "asdfghjklöä", "yxcvbnm,.-"),
  Dvorak: layout("`1234567890[]", "',.pyfgcrl/=\\", "aoeuidhtns-", ";qjkxbmwvz"),
  Colemak: layout("`1234567890-=", "qwfpgjluy;[]\\", "arstdhneio'", "zxcvbkm,./"),
};
