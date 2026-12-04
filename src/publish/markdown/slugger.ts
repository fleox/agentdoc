// Heading ids come from the shared core slugger (github-slugger
// compatible) so the publisher, the TOC of the ProjectModel and lint's
// broken-anchor rule all agree on anchors.
export { createSlugger, slugifyHeading as slugify, type Slugger } from "../../core/slugger";
