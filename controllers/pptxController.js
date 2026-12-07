import fs from "fs";
import path from "path";
import JSZip from "jszip";
import Client from "../models/clientModel.js";
import Service from "../models/serviceModel.js";

const tmpDir = path.resolve("./tmp");
const outDir = path.resolve("./tmp/result");

const PHOTO_SLIDES = new Set([
  "slide9.xml",
  "slide12.xml",
  "slide15.xml",
  "slide18.xml",
]);

// 1x1 transparent PNG so empty image slots stay invisible
const BLANK_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

const escapeXml = (val) =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const getImageUrl = (img) => {
  if (!img || img === "false") return null;
  const raw =
    typeof img === "string"
      ? img
      : img.url || img.secure_url || img.src || img.path;
  return typeof raw === "string" && raw.trim().startsWith("http")
    ? raw.trim()
    : null;
};

const fetchImageBuffer = async (img) => {
  const url = getImageUrl(img);
  if (!url) return BLANK_PNG;

  try {
    // Force PNG format from Cloudinary so extension & binary format always match
    const finalUrl = url.includes("/image/upload/")
      ? url.replace(
          "/image/upload/",
          "/image/upload/f_png,q_auto,w_900,c_limit/",
        )
      : url;

    const res = await fetch(finalUrl);
    if (!res.ok) return BLANK_PNG;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return BLANK_PNG;
  }
};

export async function getClientPPTx(req, res) {
  const { date, id } = req.query;

  const selectedMonth = date ? new Date(date) : new Date();
  const startOfMonth = new Date(
    selectedMonth.getFullYear(),
    selectedMonth.getMonth(),
    1,
  );
  const endOfMonth = new Date(
    selectedMonth.getFullYear(),
    selectedMonth.getMonth() + 1,
    0,
    23,
    59,
    59,
    999,
  );

  try {
    const [client, services] = await Promise.all([
      Client.findById(id)
        .select("locations name contractNo")
        .populate({ path: "locations", select: "-changes" })
        .lean(),
      Service.find({
        client: id,
        createdAt: { $gte: startOfMonth, $lte: endOfMonth },
        type: "Regular",
      })
        .select("-regularService.scopes -complaintDetails -complaintUpdate")
        .lean(),
    ]);

    // 1. Monthly schedule counts from locations
    const scheduleCounts = { totalServices: 0, doneServices: 0 };
    for (const loc of client?.locations || []) {
      for (const svc of loc.service || []) {
        const name = svc.serviceName?.trim();
        if (!name) continue;

        const monthly = (svc.schedule || []).filter((s) => {
          const d = s?.date ? new Date(s.date) : null;
          return d && d >= startOfMonth && d <= endOfMonth;
        });

        const done = monthly.filter(
          (s) => s.status === "Done" || s.completed === true,
        ).length;

        scheduleCounts.totalServices += monthly.length;
        scheduleCounts.doneServices += done;
        scheduleCounts[name] = (scheduleCounts[name] || 0) + done;
        scheduleCounts[`${name}_total`] =
          (scheduleCounts[`${name}_total`] || 0) + monthly.length;
      }
    }

    // 2. Pest findings & up to 6 images per service
    const pestFindings = {};
    const serviceImages = {};

    for (const item of services) {
      for (const svc of item.regularService || []) {
        const name = svc.serviceName?.trim();
        if (!name) continue;

        pestFindings[name] = (pestFindings[name] || 0) + (svc.pestCount || 0);

        if (!serviceImages[name]) serviceImages[name] = [];
        for (const img of svc.image || []) {
          if (serviceImages[name].length < 6 && getImageUrl(img)) {
            serviceImages[name].push(img);
          }
        }
      }
    }

    // 3. Build structured PPT data
    const buildService = (key) => ({
      status: {
        completed: scheduleCounts[key] || 0,
        total: scheduleCounts[`${key}_total`] || 0,
      },
      findings: pestFindings[key] || 0,
      images: serviceImages[key] || [],
    });

    const pptData = {
      greenShield: buildService("Greenshield"),
      lizard: buildService("LizzPro"),
      rodent: buildService("Ratrid"),
      mosquito: buildService("Mosquit"),
    };

    // 4. Text & Selection Pane image maps
    const textReplacements = {
      greenSch: pptData.greenShield.status.total,
      greenCom: pptData.greenShield.status.completed,
      gF: pptData.greenShield.findings,
      lizSch: pptData.lizard.status.total,
      lizCom: pptData.lizard.status.completed,
      LF: pptData.lizard.findings,
      rodSch: pptData.rodent.status.total,
      rodCom: pptData.rodent.status.completed,
      RF: pptData.rodent.findings,
      mosSch: pptData.mosquito.status.total,
      mosCom: pptData.mosquito.status.completed,
      MF: pptData.mosquito.findings,
      date: selectedMonth.toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
      }),
    };

    const imageMap = {};
    for (const [prefix, imgs] of [
      ["gr_img", pptData.greenShield.images],
      ["liz_img", pptData.lizard.images],
      ["rat_img", pptData.rodent.images],
      ["rod_img", pptData.rodent.images],
      ["mos_img", pptData.mosquito.images],
    ]) {
      for (let i = 0; i < 6; i++) {
        imageMap[`${prefix}_${i}`] = imgs[i] || null;
      }
    }

    // 5. Load template.pptx and update slides
    fs.mkdirSync(outDir, { recursive: true });
    const zip = await JSZip.loadAsync(
      fs.readFileSync(path.join(tmpDir, "template.pptx")),
    );

    const slideFiles = Object.keys(zip.files).filter((f) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(f),
    );

    for (const slidePath of slideFiles) {
      let xml = await zip.file(slidePath).async("string");

      // 1. Replace text tags across all slides
      xml = xml.replace(/\{[^}]+\}/g, (m) => m.replace(/<[^>]+>/g, ""));
      for (const [key, val] of Object.entries(textReplacements)) {
        xml = xml.replace(new RegExp(`\\{${key}\\}`, "g"), escapeXml(val));
      }
      zip.file(slidePath, xml);

      // 2. Match both <p:pic> and picture-filled <p:sp> by Selection Pane name
      const relsPath = `ppt/slides/_rels/${path.basename(slidePath)}.rels`;
      let relsXml = await zip.file(relsPath)?.async("string");
      if (!relsXml) continue;

      const elements =
        xml.match(/<p:(?:pic|sp)\b[\s\S]*?<\/p:(?:pic|sp)>/g) || [];
      let updatedRels = false;

      for (const el of elements) {
        const name = el.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1]?.trim();
        const rId = el.match(/<a:blip\b[^>]*\br:embed="([^"]+)"/)?.[1];

        if (!name || !rId || !(name in imageMap)) continue;

        console.log(
          `[REPLACING] ${path.basename(slidePath)} -> ${name} (${rId})`,
        );

        const imgBuffer = await fetchImageBuffer(imageMap[name]);
        const mediaName = `slot_${path.basename(slidePath, ".xml")}_${name}.png`;
        zip.file(`ppt/media/${mediaName}`, imgBuffer);

        relsXml = relsXml.replace(
          new RegExp(
            `(<Relationship\\b[^>]*\\bId="${rId}"[^>]*\\bTarget=")[^"]+(")`,
          ),
          `$1../media/${mediaName}$2`,
        );
        updatedRels = true;
      }

      if (updatedRels) {
        zip.file(relsPath, relsXml);
      }
    }

    // Ensure .png is registered in [Content_Types].xml
    let contentTypes = await zip.file("[Content_Types].xml")?.async("string");
    if (contentTypes && !contentTypes.includes('Extension="png"')) {
      contentTypes = contentTypes.replace(
        "</Types>",
        '<Default Extension="png" ContentType="image/png"/></Types>',
      );
      zip.file("[Content_Types].xml", contentTypes);
    }

    const outputBuffer = await zip.generateAsync({ type: "nodebuffer" });

    // Build a clean filename like: Monthly_Governance_Report_October_2026.pptx
    const monthLabel = selectedMonth
      .toLocaleDateString("en-IN", { month: "long", year: "numeric" })
      .replace(/\s+/g, "_");
    const clientSlug = (client?.name || "Client")
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "_");
    const fileName = `${clientSlug}_Report_${monthLabel}.pptx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Content-Length", outputBuffer.length);

    return res.status(200).send(outputBuffer);
  } catch (error) {
    console.error("PPT generation error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate PowerPoint",
      error: error.message,
    });
  }
}
