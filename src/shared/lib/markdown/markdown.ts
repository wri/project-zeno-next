export const paragraphs = (items: string[]) => items.join("\n\n");
export const numbered = (items: string[]) =>
  items.map((item, i) => `${i + 1}. ${item}`).join("\n");
export const bullets = (items: string[]) =>
  items.map((item) => `- ${item}`).join("\n");
export const link = (url: string) => `[${url}](${url})`;
