import sanitizeHtml from "sanitize-html";

export const EMBED_HOSTS = ["www.youtube.com", "www.youtube-nocookie.com", "player.vimeo.com"];

const isAllowedImageSrc = (src = "") =>
  src.startsWith("https://res.cloudinary.com/") || /^\/images\/[\w/.-]+$/.test(src);

const RICH_TEXT_OPTIONS = {
  allowedTags: [
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "a",
    "ul",
    "ol",
    "li",
    "blockquote",
    "h2",
    "h3",
    "h4",
    "hr",
    "code",
    "pre",
    "figure",
    "figcaption",
    "img",
    "iframe",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "width", "height"],
    iframe: ["src", "title", "allow", "allowfullscreen"],
    "*": ["dir", "lang"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: { img: ["https"], iframe: ["https"] },
  allowedIframeHostnames: EMBED_HOSTS,
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => {
      const external = /^https?:\/\//i.test(attribs.href || "");
      return {
        tagName,
        attribs: external ? { ...attribs, target: "_blank", rel: "noopener noreferrer" } : attribs,
      };
    },
  },
  // Relative /images/ paths are legacy site assets; anything else must be our CDN.
  exclusiveFilter: (frame) => frame.tag === "img" && !isAllowedImageSrc(frame.attribs.src),
};

export const sanitizeRichText = (html) => sanitizeHtml(String(html || ""), RICH_TEXT_OPTIONS).trim();

const ENTITIES = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&amp;": "&" };
const BLOCK_END = /<\/(?:p|div|h[1-6]|li|blockquote|pre|figcaption)>|<br\s*\/?>/gi;

/*
 * Plain text with line breaks kept. sanitize-html escapes its output, but
 * this text is rendered as text, so it is unescaped again.
 */
export const toPlainText = (html) =>
  sanitizeHtml(String(html || "").replace(BLOCK_END, "$&\n"), { allowedTags: [], allowedAttributes: {} })
    .replace(/&(?:lt|gt|quot|amp);/g, (entity) => ENTITIES[entity])
    .replace(/&nbsp;|\u00a0/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/* Plain text on a single line, for excerpts, slugs and emptiness checks. */
export const stripHtml = (html) => toPlainText(html).replace(/\s+/g, " ").trim();

const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* Converts legacy plain text (blank-line separated) into paragraph HTML. */
export const plainTextToHtml = (text) =>
  String(text || "")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");

export const looksLikeHtml = (text) => /<\/?[a-z][\s\S]*>/i.test(String(text || ""));
