import mongoose from "mongoose";
import { imageSubSchema } from "./shared.js";

export const DEFAULT_FOOTER_NOTE =
  "This is the personal website of Abhishek Surana. It is not an official government portal.";

/*
 * Singleton that holds the site settings: identity, About content,
 * social links, footer and feed switches.
 */
const profileSchema = new mongoose.Schema(
  {
    isSingleton: { type: Boolean, default: true, unique: true },
    officerName: { type: String, required: true, default: "Abhishek Surana" },
    displayName: { type: String, trim: true, default: "Abhishek Surana, IAS" },
    designation: { type: String, trim: true, default: "" },
    location: { type: String, trim: true, default: "" },
    cadre: { type: String, trim: true, default: "" },
    batch: { type: String, trim: true, default: "" },
    portrait: { type: imageSubSchema, default: null },
    aboutPortrait: { type: imageSubSchema, default: null },
    shortBio: { type: String, trim: true, default: "" },
    aboutContent: { type: String, default: "" },
    biography: { type: String, default: "" },
    education: [{ degree: String, institution: String, year: String }],
    awards: [{ title: String, year: String, givenBy: String, note: String }],
    leadershipStatement: { type: String, default: "" },
    vision: { type: String, default: "" },
    contactInfo: { officeAddress: String, email: String, phone: String },
    socialLinks: {
      twitter: String,
      linkedin: String,
      instagram: String,
      facebook: String,
      youtube: String,
      website: String,
    },
    footerNote: { type: String, trim: true, default: DEFAULT_FOOTER_NOTE },
    officialServicesLink: {
      label: { type: String, trim: true, default: "Official district services" },
      url: { type: String, trim: true, default: "" },
    },
    defaultSeoImage: { type: imageSubSchema, default: null },
    commentsEnabled: { type: Boolean, default: true },
    reactionsEnabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Profile = mongoose.model("Profile", profileSchema);
