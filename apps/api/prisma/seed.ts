import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";
import sharp from "sharp";

const prisma = new PrismaClient();
const PASSWORD = "lume2026light";

type Scene = {
  handle: string;
  caption: string;
  from: string;
  to: string;
  width: number;
  height: number;
};

const SCENES: Scene[] = [
  {
    handle: "ada",
    caption:
      "Golden hour on the rooftop. The city goes quiet for four minutes. #goldenhour #rooftops",
    from: "#ff8a3d",
    to: "#2b1055",
    width: 1440,
    height: 1800,
  },
  {
    handle: "luz",
    caption: "Morning fog rolling through the valley. Shot on a 35mm. #fog #film",
    from: "#9fb8ad",
    to: "#1f3a3d",
    width: 1440,
    height: 1080,
  },
  {
    handle: "kai",
    caption: "Neon reflections after the rain. #nightwalk #neon",
    from: "#ff2e88",
    to: "#12002e",
    width: 1440,
    height: 1800,
  },
  {
    handle: "ada",
    caption: "Studio test with a single softbox. #portrait #studio",
    from: "#f6d365",
    to: "#5b3a29",
    width: 1440,
    height: 1800,
  },
  {
    handle: "luz",
    caption: "Tide pools at sunrise, no filter needed. #ocean #sunrise",
    from: "#38b6ff",
    to: "#003049",
    width: 1440,
    height: 1080,
  },
  {
    handle: "kai",
    caption: "Concrete and light. #architecture #minimal",
    from: "#e0e0e0",
    to: "#4a4a4a",
    width: 1440,
    height: 1440,
  },
];

async function renderScene(scene: Scene, index: number): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${scene.from}"/>
        <stop offset="100%" stop-color="${scene.to}"/>
      </linearGradient>
      <radialGradient id="v" cx="50%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.35"/>
      </radialGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <rect width="100%" height="100%" fill="url(#v)"/>
    <circle cx="${scene.width * 0.7}" cy="${scene.height * 0.3}" r="${scene.width * 0.12}" fill="#fff" opacity="0.55"/>
    <text x="64" y="${scene.height - 96}" font-family="Georgia, serif" font-size="72" fill="#ffffff" opacity="0.9">Lume / ${String(index + 1).padStart(2, "0")}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") throw new Error("refusing to seed production");

  const root = process.env.STORAGE_ROOT ?? "./storage";
  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id });

  await prisma.$transaction([
    prisma.report.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.comment.deleteMany(),
    prisma.like.deleteMany(),
    prisma.postHashtag.deleteMany(),
    prisma.post.deleteMany(),
    prisma.hashtag.deleteMany(),
    prisma.follow.deleteMany(),
    prisma.session.deleteMany(),
    prisma.mediaVariant.deleteMany(),
    prisma.upload.deleteMany(),
    prisma.mediaAsset.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  const users = new Map<string, { id: string }>();
  for (const [handle, displayName, bio] of [
    ["ada", "Ada Lumen", "Shooting the last light. Rooftops, fog, film."],
    ["luz", "Luz Ferreira", "Ocean, mountains, and long exposures."],
    ["kai", "Kai Mori", "Night walks and concrete."],
  ] as const) {
    const user = await prisma.user.create({
      data: { email: `${handle}@lume.app`, passwordHash, handle, displayName, bio },
      select: { id: true },
    });
    users.set(handle, user);
  }

  const ids = [...users.values()].map((user) => user.id);
  await prisma.follow.createMany({
    data: [
      { followerId: ids[1]!, followingId: ids[0]! },
      { followerId: ids[2]!, followingId: ids[0]! },
      { followerId: ids[0]!, followingId: ids[1]! },
    ],
  });

  const feedScenes = Array.from({ length: 24 }, (_, index) => {
    const base = SCENES[index % SCENES.length]!;
    return index < SCENES.length
      ? base
      : { ...base, caption: `${base.caption} Study ${String(index + 1).padStart(2, "0")}.` };
  });

  for (const [index, scene] of feedScenes.entries()) {
    const owner = users.get(scene.handle);
    if (!owner) continue;

    const mediaId = crypto.randomUUID();
    const key = `media/${owner.id}/${mediaId}/original.jpg`;
    const bytes = await renderScene(scene, index);
    const target = join(root, key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);

    await prisma.mediaAsset.create({
      data: {
        id: mediaId,
        ownerId: owner.id,
        kind: "image",
        status: "ready",
        mime: "image/jpeg",
        bytes: BigInt(bytes.length),
        width: scene.width,
        height: scene.height,
        storageKey: key,
        posterKey: key,
        dominantColor: scene.from,
      },
    });

    const post = await prisma.post.create({
      data: {
        authorId: owner.id,
        caption: scene.caption,
        state: "ready",
        media: { create: [{ mediaId, position: 0 }] },
        createdAt: new Date(Date.now() - index * 3_600_000),
      },
      select: { id: true },
    });

    for (const tag of scene.caption.match(/#([\p{L}\d_]+)/gu) ?? []) {
      const hashtag = await prisma.hashtag.upsert({
        where: { tag: tag.slice(1).toLowerCase() },
        create: { tag: tag.slice(1).toLowerCase(), postCount: 1 },
        update: { postCount: { increment: 1 } },
        select: { id: true },
      });
      await prisma.postHashtag.create({ data: { postId: post.id, hashtagId: hashtag.id } });
    }

    const likers = ids.filter((id) => id !== owner.id);
    await prisma.like.createMany({ data: likers.map((userId) => ({ userId, postId: post.id })) });
    await prisma.post.update({ where: { id: post.id }, data: { likeCount: likers.length } });

    if (index % 2 === 0) {
      await prisma.comment.create({
        data: { postId: post.id, authorId: likers[0]!, body: "This light is unreal." },
      });
      await prisma.post.update({ where: { id: post.id }, data: { commentCount: 1 } });
    }
  }

  process.stdout.write(
    `seeded ${feedScenes.length} posts, ${users.size} users, password ${PASSWORD}\n`,
  );
}

main()
  .catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
