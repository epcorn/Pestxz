import fs from "fs";
import path from "path";
import JSZip from "jszip";
import mongoose from "mongoose";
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

const replaceTextPlaceholders = (xml, replacements) => {
  return xml.replace(/<a:p\b[\s\S]*?<\/a:p>/g, (paragraph) => {
    const runs = [];
    const regex = /<a:t([^>]*)>([\s\S]*?)<\/a:t>/g;

    let match;
    let combinedText = "";

    while ((match = regex.exec(paragraph)) !== null) {
      const text = match[2]
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");

      runs.push({
        start: combinedText.length,
        end: combinedText.length + text.length,
        attributes: match[1],
        original: match[0],
      });

      combinedText += text;
    }

    if (!runs.length) return paragraph;

    let updatedText = combinedText;

    for (const [key, value] of Object.entries(replacements)) {
      const placeholder = `{${key}}`;

      updatedText = updatedText.replace(
        new RegExp(placeholder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"),
        String(value ?? ""),
      );
    }

    if (updatedText === combinedText) return paragraph;

    let first = true;

    return paragraph.replace(
      /<a:t([^>]*)>([\s\S]*?)<\/a:t>/g,
      (original, attributes) => {
        if (first) {
          first = false;

          const preserve = /^\s|\s$/.test(updatedText)
            ? ' xml:space="preserve"'
            : "";

          return `<a:t${attributes}${preserve}>${escapeXml(updatedText)}</a:t>`;
        }

        return `<a:t${attributes}></a:t>`;
      },
    );
  });
};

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

  if (!id || !mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Valid Client ID is required",
    });
  }

  const selectedMonth = date ? new Date(date) : new Date();

  if (Number.isNaN(selectedMonth.getTime())) {
    return res.status(400).json({
      success: false,
      message: "Invalid report date",
    });
  }

  // UTC month boundaries
  const startOfMonth = new Date(
    Date.UTC(selectedMonth.getUTCFullYear(), selectedMonth.getUTCMonth(), 1),
  );

  const endOfMonth = new Date(
    Date.UTC(
      selectedMonth.getUTCFullYear(),
      selectedMonth.getUTCMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    ),
  );

  // Current month + previous five months
  const trendStart = new Date(
    Date.UTC(
      selectedMonth.getUTCFullYear(),
      selectedMonth.getUTCMonth() - 5,
      1,
    ),
  );

  const nextMonth = new Date(
    Date.UTC(
      selectedMonth.getUTCFullYear(),
      selectedMonth.getUTCMonth() + 1,
      1,
    ),
  );

  try {
    const [client, services, sixMonthServices] = await Promise.all([
      // 1. Client data
      Client.findById(id)
        .select("locations name contractNo")
        .populate({
          path: "locations",
          select: "-changes",
        })
        .lean(),

      // 2. Current-month services (existing createdAt logic preserved)
      Service.find({
        client: id,
        createdAt: {
          $gte: startOfMonth,
          $lte: endOfMonth,
        },
        type: "Regular",
      })
        .select("-regularService.scopes -complaintDetails -complaintUpdate")
        .lean(),

      // 3. Six-month services
      // Handles both String and Date serviceDate values
      Service.aggregate([
        {
          $match: {
            client: new mongoose.Types.ObjectId(id),
            type: "Regular",
          },
        },
        {
          $addFields: {
            convertedServiceDate: {
              $convert: {
                input: "$regularService.serviceDate",
                to: "date",
                onError: null,
                onNull: null,
              },
            },
          },
        },
        {
          $match: {
            convertedServiceDate: {
              $gte: trendStart,
              $lt: nextMonth,
            },
          },
        },
        {
          $project: {
            "regularService.pestCount": 1,
            "regularService.serviceName": 1,
            "regularService.serviceDate": 1,
            convertedServiceDate: 1,
          },
        },
      ]),
    ]);

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Client not found",
      });
    }

    console.log("Current month services:", services.length);
    console.log("Six month services:", sixMonthServices.length);

    // 1. Monthly schedule counts from locations
    const scheduleCounts = {
      totalServices: 0,
      doneServices: 0,
    };

    for (const loc of client.locations || []) {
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

    // 2. Pest findings and up to 6 images per service
    const pestFindings = {};
    const serviceImages = {};

    for (const item of services) {
      const svc = item.regularService;

      if (!svc) continue;

      const name = svc.serviceName?.trim();

      if (!name) continue;

      pestFindings[name] =
        (pestFindings[name] || 0) + (Number(svc.pestCount) || 0);

      if (!serviceImages[name]) {
        serviceImages[name] = [];
      }

      for (const img of svc.image || []) {
        if (serviceImages[name].length < 6 && getImageUrl(img)) {
          serviceImages[name].push(img);
        }
      }
    }

    // 3. Monthly pest count - current month + previous 5 months
    const serviceKeyMap = {
      greenshield: "G",
      lizzpro: "L",
      ratrid: "R",
      mosquit: "M",
    };

    const monthlyPestCount = {
      months: {},
    };

    // Initialize all six months
    for (let i = 0; i < 6; i++) {
      const monthDate = new Date(
        Date.UTC(
          selectedMonth.getUTCFullYear(),
          selectedMonth.getUTCMonth() - i,
          1,
        ),
      );

      const monthKey = `m${i + 1}`;

      monthlyPestCount.months[monthKey] = monthDate.toLocaleDateString(
        "en-IN",
        {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        },
      );

      monthlyPestCount[`${monthKey}G`] = 0;
      monthlyPestCount[`${monthKey}L`] = 0;
      monthlyPestCount[`${monthKey}R`] = 0;
      monthlyPestCount[`${monthKey}M`] = 0;
      monthlyPestCount[`${monthKey}T`] = 0;
    }

    // Calculate counts using converted service dates
    for (const item of sixMonthServices) {
      const svc = item.regularService;

      if (!svc?.serviceDate || !item.convertedServiceDate) continue;

      const normalizedName = String(svc.serviceName || "")
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, "");

      const serviceKey = serviceKeyMap[normalizedName];

      if (!serviceKey) continue;

      const serviceDate = new Date(item.convertedServiceDate);

      if (Number.isNaN(serviceDate.getTime())) continue;

      const monthDiff =
        (selectedMonth.getUTCFullYear() - serviceDate.getUTCFullYear()) * 12 +
        selectedMonth.getUTCMonth() -
        serviceDate.getUTCMonth();

      if (monthDiff < 0 || monthDiff > 5) continue;

      const monthKey = `m${monthDiff + 1}`;
      const pestCount = Number(svc.pestCount) || 0;

      monthlyPestCount[`${monthKey}${serviceKey}`] += pestCount;
      monthlyPestCount[`${monthKey}T`] += pestCount;
    }

    // 4. Build structured PPT data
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

    // 5. Text replacements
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
        timeZone: "UTC",
      }),

      ...monthlyPestCount.months,

      ...Object.fromEntries(
        Object.entries(monthlyPestCount).filter(([key]) => key !== "months"),
      ),
    };

    // 6. Image maps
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

    // 7. Load template.pptx and update slides
    fs.mkdirSync(outDir, { recursive: true });

    const zip = await JSZip.loadAsync(
      fs.readFileSync(path.join(tmpDir, "template.pptx")),
    );

    const slideFiles = Object.keys(zip.files).filter((f) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(f),
    );

    for (const slidePath of slideFiles) {
      let xml = await zip.file(slidePath).async("string");

      // Replace text tags across all slides
      xml = replaceTextPlaceholders(xml, textReplacements);

      zip.file(slidePath, xml);

      // Match <p:pic> and picture-filled <p:sp> by Selection Pane name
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

    // 8. Ensure PNG is registered in Content Types
    let contentTypes = await zip.file("[Content_Types].xml")?.async("string");

    if (contentTypes && !contentTypes.includes('Extension="png"')) {
      contentTypes = contentTypes.replace(
        "</Types>",
        '<Default Extension="png" ContentType="image/png"/></Types>',
      );

      zip.file("[Content_Types].xml", contentTypes);
    }

    const outputBuffer = await zip.generateAsync({
      type: "nodebuffer",
    });

    // 9. Generate filename
    const monthLabel = selectedMonth
      .toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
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
