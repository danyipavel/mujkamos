import { z } from "zod";
import { DistanceBand, Locale, Uuid } from "./common.js";

export const Gender = z.enum(["woman", "man", "nonbinary", "unspecified"]);

export const ProfileUpdate = z.object({
  nickname: z.string().trim().min(2).max(30),
  bio: z.string().max(500).optional(),
  gender: Gender.default("unspecified"),
  interests: z.array(z.string().min(1).max(40)).max(15),
  languages: z.array(Locale).min(1),
  city: z.string().max(80),
});
export type ProfileUpdate = z.infer<typeof ProfileUpdate>;

/** Karta v objevování: bez přesné polohy, jen pásmo vzdálenosti. */
export const DiscoverCard = z.object({
  userId: Uuid,
  nickname: z.string(),
  age: z.number().int().min(18),
  city: z.string(),
  distance: DistanceBand,
  sharedInterests: z.array(z.string()),
  photoUrl: z.url().nullable(),
});
export type DiscoverCard = z.infer<typeof DiscoverCard>;
