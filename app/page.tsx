// The home page: the Lobby, then the eleven rooms in tour order (DESIGN.md §7).
import {
  getAwards,
  getCertifications,
  getEducation,
  getEmployers,
  getExperience,
  getHackathons,
  getProfile,
  getSelectedWork,
  getSkills,
  getStudio,
  getVolunteer,
  getWall,
} from "@/lib/content";
import Lobby from "@/components/lobby/Lobby";
import LobbyActions from "@/components/rooms/LobbyActions";
import HelloRoom from "@/components/rooms/HelloRoom";
import ExperienceRoom from "@/components/rooms/ExperienceRoom";
import WorkRoom from "@/components/rooms/WorkRoom";
import StudioRoom from "@/components/rooms/StudioRoom";
import HackathonsRoom from "@/components/rooms/HackathonsRoom";
import AwardsRoom from "@/components/rooms/AwardsRoom";
import CertificationsRoom from "@/components/rooms/CertificationsRoom";
import EducationRoom from "@/components/rooms/EducationRoom";
import ToolsRoom from "@/components/rooms/ToolsRoom";
import BeyondRoom from "@/components/rooms/BeyondRoom";
import ExitRoom from "@/components/rooms/ExitRoom";
import RoomLights from "@/components/system/RoomLights";

export default function Home() {
  const profile = getProfile();
  const wall = getWall();
  const experience = getExperience();
  const work = getSelectedWork();
  const hack = getHackathons();
  const awards = getAwards();
  const certs = getCertifications();
  return (
    <>
      <Lobby profile={profile} wall={wall}>
        <LobbyActions profile={profile} employers={getEmployers()} />
      </Lobby>
      <HelloRoom profile={profile} />
      <ExperienceRoom featured={experience.featured} groups={experience.groups} />
      <WorkRoom featured={work.featured} storage={work.storage} total={work.total} />
      <StudioRoom studio={getStudio()} />
      <HackathonsRoom items={hack.items} wins={hack.wins} galleryUrl={profile.links.hackathons} />
      <AwardsRoom items={awards.items} firsts={awards.firsts} />
      <CertificationsRoom groups={certs.groups} total={certs.total} topIssuers={certs.topIssuers} />
      <EducationRoom items={getEducation()} />
      <ToolsRoom groups={getSkills()} />
      <BeyondRoom volunteer={getVolunteer()} languages={profile.languages} />
      <ExitRoom profile={profile} wall={wall} />
      <RoomLights />
    </>
  );
}
