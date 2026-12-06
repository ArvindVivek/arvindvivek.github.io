// Lobby children: employer plaques, the recruiter actions, and the big light switch.
import { FileText, Mail } from "lucide-react";
import { getBrand } from "@/lib/content";
import type { Profile } from "@/lib/content-types";
import LightSwitch from "@/components/system/LightSwitch";
import BrandIcon from "@/components/ui/BrandIcon";
import LinkButton from "@/components/ui/LinkButton";
import LogoPlaque from "@/components/ui/LogoPlaque";

interface LobbyActionsProps {
  profile: Profile;
  employers: { name: string; logo: string | null }[];
}

export default function LobbyActions({ profile, employers }: LobbyActionsProps) {
  const gh = getBrand("github");
  return (
    <>
      <ul className="flex flex-wrap items-center gap-2" aria-label="Where I have worked and studied" data-testid="lobby-children">
        {employers.map((e) => (
          <li key={e.name} title={e.name}>
            <LogoPlaque src={e.logo} name={e.name} size="sm" />
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <LinkButton href="/resume.pdf" icon={<FileText size={16} aria-hidden />} magnetic>
          Resume
        </LinkButton>
        <LinkButton href={`mailto:${profile.email}`} variant="outline" icon={<Mail size={16} aria-hidden />}>
          Email
        </LinkButton>
        {profile.links.linkedin && (
          <LinkButton
            href={profile.links.linkedin}
            variant="outline"
            // eslint-disable-next-line @next/next/no-img-element -- official LinkedIn mark; simple-icons ships none
            icon={<img src="/media/logos/linkedin.svg" alt="" width={16} height={16} />}
          >
            LinkedIn
          </LinkButton>
        )}
        {profile.links.github && (
          <LinkButton href={profile.links.github} variant="outline" icon={gh ? <BrandIcon path={gh.path} hex={gh.hex} title="" size={16} mono /> : undefined}>
            GitHub
          </LinkButton>
        )}
        <LightSwitch className="ml-1" />
      </div>
    </>
  );
}
