import sharp from "sharp";
import {mkdir} from "node:fs/promises";
await mkdir("public/brand",{recursive:true});
await Promise.all([sharp("public/logo.svg").resize(192,192).png().toFile("public/brand/icon-192.png"),sharp("public/logo.svg").resize(512,512).png().toFile("public/brand/icon-512.png"),sharp("public/brand/og.svg").png().toFile("public/brand/og.png")]);
