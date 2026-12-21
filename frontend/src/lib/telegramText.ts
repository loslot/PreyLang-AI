/** Alert texts are stored as Telegram HTML (<b>, <i>, <code>). Show them as plain text in admin previews. */
export function plainTelegram(text: string): string {
  return text
    .replace(/<\/?(b|i|u|s|code|pre|a)( [^>]*)?>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&");
}

/** Telegram HTML -> the text shown in the admin editor: <b> as **bold**, <i> as __italic__, <code> as `code`. */
export function editableTelegram(text: string): string {
  return plainTelegram(
    text.replace(/<\/?b>/g, "**").replace(/<\/?i>/g, "__").replace(/<\/?code>/g, "`"),
  );
}
