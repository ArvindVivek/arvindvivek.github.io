// The eight screens of the page, in menu order. Each owns one solid color, worn by the menu rail and
// by the section's marks. White text sits on all of them, so each must pass 4.5:1 (unit test).
export const SECTIONS = [
  { id: "home", label: "Home", color: "#1B2CC1" },
  { id: "experience", label: "Experience", color: "#0A6B4B" },
  { id: "kitchen-labs", label: "Kitchen Labs", color: "#C5391A" },
  { id: "hackathons", label: "Hackathons", color: "#5A2FD0" },
  { id: "awards", label: "Awards", color: "#944B00" },
  { id: "certifications", label: "Certifications", color: "#00667A" },
  { id: "education", label: "Education", color: "#003262" },
  { id: "volunteering", label: "Volunteering", color: "#A8185F" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

export const colorOf = (id: SectionId): string => SECTIONS.find((s) => s.id === id)!.color;
