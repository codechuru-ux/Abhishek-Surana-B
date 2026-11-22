import slugifyLib from "slugify";

export const generateSlug = (text) =>
  slugifyLib(String(text || ""), {
    lower: true,
    strict: true,
    trim: true,
    remove: /[*+~.()'"!:@]/g,
  })
    .slice(0, 80)
    .replace(/-+$/, "");

/*
 * Unique slug for `Model`. Text without Latin characters (e.g. a Hindi
 * title) slugifies to "", so a fallback prefix plus a short time-based
 * suffix is used instead.
 */
export const uniqueSlug = async (Model, text, { fallback = "post", excludeId = null } = {}) => {
  const base = generateSlug(text) || `${fallback}-${Date.now().toString(36)}`;
  const query = { slug: base };
  if (excludeId) query._id = { $ne: excludeId };

  let slug = base;
  let suffix = 2;
  while (await Model.exists(query)) {
    slug = `${base}-${suffix++}`;
    query.slug = slug;
  }
  return slug;
};

export const calculateReadingTime = (text) => {
  const words = String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
};
