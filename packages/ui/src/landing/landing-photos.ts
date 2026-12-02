/**
 * PMCM's own event photographs, from the events on pmcmevents.com, sized for the landing pages' bubbles and tiles.
 * Each `new URL` stays a literal so the bundler copies the file.
 */
export const LANDING_PHOTOS = {
  launchCrowd: new URL("../../assets/landing/launch-crowd.webp", import.meta.url).toString(),
  galaGroup: new URL("../../assets/landing/gala-group.webp", import.meta.url).toString(),
  ballroomGroup: new URL("../../assets/landing/ballroom-group.webp", import.meta.url).toString(),
  awardsStage: new URL("../../assets/landing/awards-stage.webp", import.meta.url).toString(),
  conferenceHall: new URL("../../assets/landing/conference-hall.webp", import.meta.url).toString(),
  stageCrew: new URL("../../assets/landing/stage-crew.webp", import.meta.url).toString(),
  partyCrew: new URL("../../assets/landing/party-crew.webp", import.meta.url).toString(),
  hostMic: new URL("../../assets/landing/host-mic.webp", import.meta.url).toString(),
} as const;

export type LandingPhoto = keyof typeof LANDING_PHOTOS;
