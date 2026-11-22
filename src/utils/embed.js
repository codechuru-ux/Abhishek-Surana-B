const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;

const parseUrl = (value) => {
  try {
    const url = new URL(String(value).trim());
    return ["http:", "https:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
};

const youtubeFromUrl = (url) => {
  const host = url.hostname.replace(/^(www\.|m\.)/, "");

  if (host === "youtu.be") return url.pathname.slice(1, 12);

  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const fromQuery = url.searchParams.get("v");
    if (fromQuery) return fromQuery;

    const match = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/);
    if (match) return match[1];
  }

  return "";
};

const vimeoFromUrl = (url) => {
  const host = url.hostname.replace(/^www\./, "");
  if (host !== "vimeo.com" && host !== "player.vimeo.com") return "";

  const match = url.pathname.match(/(?:^|\/)(\d{6,12})(?:\/|$)/);
  return match ? match[1] : "";
};

/* Accepts a bare 11-char id or any common YouTube URL and returns the id. */
export const extractYoutubeId = (input) => {
  if (typeof input !== "string") return "";
  const value = input.trim();
  if (YOUTUBE_ID.test(value)) return value;

  const url = parseUrl(value);
  const id = url ? youtubeFromUrl(url) : "";
  return YOUTUBE_ID.test(id) ? id : "";
};

export const extractVimeoId = (input) => {
  if (typeof input !== "string") return "";
  const value = input.trim();
  if (VIMEO_ID.test(value)) return value;

  const url = parseUrl(value);
  return url ? vimeoFromUrl(url) : "";
};

/*
 * Only YouTube and Vimeo can be embedded. Returns { provider, videoId }
 * or null for any other host.
 */
export const parseVideoEmbed = (input) => {
  const youtube = extractYoutubeId(input);
  if (youtube) return { provider: "youtube", videoId: youtube };

  const vimeo = extractVimeoId(input);
  if (vimeo) return { provider: "vimeo", videoId: vimeo };

  return null;
};

export const embedUrlFor = ({ provider, videoId }) =>
  provider === "vimeo"
    ? `https://player.vimeo.com/video/${videoId}`
    : `https://www.youtube-nocookie.com/embed/${videoId}`;
