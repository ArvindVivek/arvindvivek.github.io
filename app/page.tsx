// The whole site: eight one-screen sections beside a menu (DESIGN.md).
import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import { FileText, Mail } from "lucide-react";
import { getAwards, getBrand, getCertifications, getEducation, getExperience, getFeatured, getHackathonGroups, getProfile, getSkills, getMoreApps, getStudio, getVolunteer } from "@/lib/content";
import { SECTIONS, colorOf, type SectionId } from "@/lib/sections";
import Rail from "@/components/Rail";
import LinkButton from "@/components/LinkButton";
import Logo from "@/components/Logo";
import Timeline from "@/components/Timeline";
import Education from "@/components/Education";
import Honors from "@/components/Honors";
import { AppPicker, HackathonPicker } from "@/components/Projects";

function Panel({ id, intro, more, children }: { id: SectionId; intro?: string; more?: { label: string; href: string }; children: ReactNode }) {
  const { label } = SECTIONS.find((s) => s.id === id)!;
  return (
    <section id={id} aria-labelledby={`${id}-title`} style={{ "--c": colorOf(id) } as CSSProperties} className="panel px-5 py-9 lg:px-12 lg:pt-[4vh] lg:pb-4 short:pt-4">
      <div className="mx-auto w-full max-w-[1240px]">
        <div className="mb-4 flex short:mb-3 flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <h2 id={`${id}-title`} className="display text-[44px] text-mark lg:text-[56px] short:text-[42px]">{label}</h2>
            {intro && <p className="mt-2 max-w-[46rem] text-[17px] text-ink-2 short:mt-1 short:text-[15px]">{intro}</p>}
          </div>
          {more && (
            <LinkButton href={more.href}>{more.label}</LinkButton>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}

export default function Home() {
  const profile = getProfile();
  const jobs = getExperience();
  const main = jobs[0].items;
  const school = getEducation()[0];
  const [first, last] = profile.name.split(" ");
  const brands = [
    { label: "LinkedIn", href: profile.links.linkedin, path: "M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" },
    { label: "GitHub", href: profile.links.github, path: getBrand("github")!.path },
    { label: "X", href: profile.links.x, path: getBrand("x")!.path },
  ];
  const contact = (
    <ul className="flex gap-1.5">
      <li><a href="/resume.pdf" aria-label="Resume" title="Resume" className="flex size-10 items-center justify-center rounded-lg bg-white/15 lg:size-8 hover:bg-white hover:text-night"><FileText size={21} aria-hidden className="lg:size-[18px]" /></a></li>
      <li><a href={`mailto:${profile.email}`} aria-label="Email" title="Email" className="flex size-10 items-center justify-center rounded-lg bg-white/15 lg:size-8 hover:bg-white hover:text-night"><Mail size={21} aria-hidden className="lg:size-[18px]" /></a></li>
      {brands.map((b) => (
        <li key={b.label}>
          <a href={b.href} target="_blank" rel="noopener noreferrer" aria-label={b.label} title={b.label} className="flex size-10 items-center justify-center rounded-lg bg-white/15 lg:size-8 hover:bg-white hover:text-night">
            <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-current lg:size-4"><path d={b.path} /></svg>
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <a href="#experience" className="sr-only z-20 bg-white px-4 py-2 focus:not-sr-only focus:fixed focus:left-2 focus:top-2">Skip to content</a>
      <Rail contact={contact} />
      <main className="lg:ml-60">
        <section id="home" style={{ "--c": colorOf("home") } as CSSProperties} className="panel flex items-center px-5 py-9 lg:px-12 lg:py-6">
          <div className="mx-auto grid w-full max-w-[1240px] items-center gap-8 lg:grid-cols-[1fr_minmax(0,24rem)] lg:gap-12">
            <div>
              <h1 className="display text-[clamp(56px,16.5vw,92px)] text-mark lg:text-[clamp(84px,9.2vw,148px)]">{first}<br />{last}</h1>
              <p className="mt-5 text-[19px] text-ink-2">{profile.location}</p>
              <ul className="mt-7 flex flex-wrap gap-2.5">
                {[...main.map((m) => ({ ...m, to: "#experience" })), { ...school, to: "#education" }].map((m) => (
                  <li key={m.id}>
                    <a href={m.to} aria-label={m.title} title={m.title} className="block rounded-lg hover:outline-3 hover:outline-mark"><Logo src={m.logo} name={m.title} size={60} /></a>
                  </li>
                ))}
              </ul>
              <div className="mt-7 flex flex-wrap gap-3 font-semibold">
                <a href="/resume.pdf" className="flex h-12 items-center gap-2 rounded-xl bg-c px-5 text-white hover:opacity-90"><FileText size={18} aria-hidden />Resume</a>
                <a href={`mailto:${profile.email}`} className="flex h-12 items-center gap-2 rounded-xl border-2 border-mark px-5 text-mark hover:bg-soft"><Mail size={18} aria-hidden />Email</a>
              </div>
            </div>
            <Image src={profile.photo} alt={profile.name} width={530} height={699} priority className="order-first w-40 rounded-3xl lg:order-none lg:max-h-[78svh] lg:w-full lg:object-cover" />
          </div>
        </section>
        <Panel id="experience"><Timeline groups={jobs} name="Experience" /></Panel>
        <Panel id="projects" intro="Apps and games built by Arvind. Some live at Kitchen Labs, the app studio Arvind runs." more={{ label: "Visit Kitchen Labs", href: getStudio().url }}><AppPicker featured={getFeatured()} more={getMoreApps()} studio={getStudio().url} /></Panel>
        <Panel id="hackathons" intro="Built at hackathons, solo or with a team: AI apps, health tools and developer tools." more={{ label: "See all hackathons", href: profile.links.hackathons }}><HackathonPicker groups={getHackathonGroups()} /></Panel>
        <Panel id="awards"><Honors groups={getAwards()} name="Awards" /></Panel>
        <Panel id="certifications"><Honors groups={getCertifications()} name="Certifications" /></Panel>
        <Panel id="education"><Education schools={getEducation()} skills={getSkills()} languages={profile.languages} /></Panel>
        <Panel id="community"><Timeline groups={[{ label: "Community", items: getVolunteer() }]} name="Community" /></Panel>
      </main>
    </>
  );
}
