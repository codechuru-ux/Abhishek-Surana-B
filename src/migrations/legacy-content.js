/*
 * Content that was hardcoded in the old frontend and is converted into
 * editable data by the redesign migration. Source files are listed in
 * docs/legacy-content.md (frontend repo). Nothing here is new information.
 */
import { createRequire } from "node:module";

const codeChuruSections = createRequire(import.meta.url)("./code-churu-sections.json");

const staticImage = (path) => ({ public_id: `static:${path}`, secure_url: path });

export const LEGACY_ABOUT = {
  designation: "District Collector & District Magistrate",
  cadre: "IAS, Rajasthan cadre",
  batch: "2018",
  aboutContent: [
    "Shri Abhishek Surana is an Indian Administrative Service officer of the Rajasthan cadre. He currently serves as District Collector &amp; District Magistrate of Churu, Rajasthan. Public professional and government-linked records identify him as a Rajasthan-cadre IAS officer with administrative experience across the state.",
    "He completed his Bachelor of Technology in Electrical Engineering from the Indian Institute of Technology Delhi. His public profile records this education from 2008 to 2011, alongside involvement in student and social initiatives including NSS and other technical and innovation-oriented activities.",
    "Before entering the civil services, he worked in the private sector, including experience associated with investment banking. He returned to India to pursue the Civil Services Examination — securing All India Rank 10 in 2017, along with Rank 2 in the Indian Forest Service examination.",
    "Since joining the IAS, he has served in several administrative roles across Rajasthan — including Bikaner, Chomu, Abu Road, Jodhpur and Jaipur — before taking charge as District Collector &amp; District Magistrate of Churu. His tenure here has centered on education, technology, innovation, sustainability and public-service delivery.",
  ]
    .map((paragraph) => `<p>${paragraph}</p>`)
    .join(""),
};

export const LEGACY_EDUCATION = [
  { degree: "School Education", institution: "Central Academy, Bhilwara", year: "2003 – 2005" },
  {
    degree: "B.Tech, Electrical Engineering",
    institution: "Indian Institute of Technology Delhi",
    year: "2008 – 2011",
  },
];

export const PROFILE_IMAGES = {
  portrait: staticImage("/images/profile/portrait.webp"),
  about: staticImage("/images/profile/about.webp"),
};

export const CODE_CHURU_SECTIONS = codeChuruSections;

/* Text the old services auto-created when the database was empty (not verified facts). */
export const SERVICE_DEFAULTS = {
  designation: "District Magistrate & Collector",
  cadre: "IAS (Rajasthan Cadre)",
  education: [{ degree: "B.Tech in Electrical Engineering", institution: "IIT Delhi", year: "2014" }],
  leadershipStatement: "Empowering communities through responsive, data-backed governance.",
  vision: "Transforming Churu into a model district with smart water management and modern education.",
  biography:
    "Shri Abhishek Surana is an Indian Administrative Service officer currently serving as the District Magistrate & Collector of District Churu, Rajasthan.",
};
