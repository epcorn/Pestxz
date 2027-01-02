import sharp from "sharp";
import QRCode from "qrcode";
import fs from "fs";
import Client from "./models/clientModel.js";
import Service from "./models/serviceModel.js";
import mongoose from "mongoose";
// import { generatePestTrendOverview } from "./controllers/ggogleGenAi.js";

const SERVICE_NAME_MAP = {
  greenshield: "Greenshield",
  green: "Greenshield",
  lizzpro: "LizzPro",
  lizzapro: "LizzPro",
  lizard: "LizzPro",
  ratrid: "Ratrid",
  rodent: "Ratrid",
  mosquit: "Mosquit",
  mosquito: "Mosquit",
};

const normalizeServiceName = (name) => {
  const normalized = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

  return SERVICE_NAME_MAP[normalized] || null;
};

const extractTrend = (currentCases, previousMonthCases, twoMonthsAgoCases) => {
  const previousTwoAverage = (previousMonthCases + twoMonthsAgoCases) / 2;
  const changePercent =
    previousTwoAverage === 0
      ? null
      : Math.round(
          ((currentCases - previousTwoAverage) / previousTwoAverage) * 100,
        );

  let trend;

  if (
    currentCases === 0 &&
    previousMonthCases === 0 &&
    twoMonthsAgoCases === 0
  ) {
    trend = "no data";
  } else if (
    currentCases < previousMonthCases &&
    currentCases < twoMonthsAgoCases
  ) {
    trend = "decreased";
  } else if (
    currentCases > previousMonthCases &&
    currentCases > twoMonthsAgoCases
  ) {
    if (currentCases > 10) trend = "highly-increased";
    else trend = "increased";
  } else if (
    previousTwoAverage > 0 &&
    Math.abs(currentCases - previousTwoAverage) / previousTwoAverage <= 0.1
  ) {
    trend = "stable";
  } else {
    trend = "mixed";
  }

  return {
    currentCases,
    previousMonthCases,
    twoMonthsAgoCases,
    previousTwoAverage: Number(previousTwoAverage.toFixed(2)),
    changePercent,
    trend,
  };
};

const generateTrendText = (trendAnalysis) => {
  const caseLabel = (count) => `${count} ${count === 1 ? "case" : "cases"}`;

  const generate = (pestName, trend) => {
    const current = caseLabel(trend.currentCases);

    if (trend.trend === "decreased") {
      return `${pestName} activity decreased compared to the previous two months, with ${current} recorded this month.`;
    }

    if (trend.trend === "increased") {
      return `${pestName} activity increased compared to the previous two months, with ${current} recorded this month.`;
    }

    if (trend.trend === "highly-increased") {
      return `${pestName} activity rose sharply compared to the previous two months, with ${current} recorded this month.`;
    }

    if (trend.trend === "stable") {
      return `${pestName} activity remained stable compared to the previous two months, with ${current} recorded this month.`;
    }

    if (trend.trend === "mixed") {
      return `${pestName} activity showed a mixed trend compared to the previous two months, with ${current} recorded this month.`;
    }

    return `${pestName} activity has no recorded cases in the current month or the previous two months.`;
  };

  return [
    generate("Lizard", trendAnalysis.Lizard),
    generate("Rodent", trendAnalysis.Rodent),
    generate("Mosquito", trendAnalysis.Mosquito),
    generate("Greenshield", trendAnalysis.Greenshield),
    generate("Overall pest", trendAnalysis.Total),
  ].join("\n");
};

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

export const qrCodeGeneratorwithclientname = async ({
  link,
  floor,
  location,
}) => {
  let loc = location.substring(0, 25);
  let subLoc = location.substring(25);

  try {
    const width = 340;
    const qrHeight = 360;
    const totalHeight = qrHeight + 95;

    // 1. Generate QR Code as a Buffer (instead of DataURL)
    const qrBuffer = await QRCode.toBuffer(link, {
      width: width,
      margin: 6,
    });

    // 2. Create an SVG overlay for the text
    // SVG handles text placement much like HTML
    const svgText = `
      <svg width="${width}" height="${totalHeight}">
        <style>
          .branding { fill: rgb(32, 125, 192); font-size: 33px; font-family: Arial; font-weight: bold; font-style: italic; }
          .client { font-size: 12px; fill: rgb(0, 0, 0); font-weight: semibold;  }
          .details { fill: white; font-size: 20px; font-family: Arial; }
        </style>
        
        <!-- Top Branding -->
        <text x="50%" y="30" text-anchor="middle" class="branding">Powered By PestXZ</text> 
        <text x="50%" y="60" text-anchor="middle" class="client">M/s. St Telemedia Global Data Centres</text> 
        
        <!-- Bottom Details -->
        <text x="2" y="${qrHeight + 42}" class="details">Floor: ${floor}</text>
        <text x="2" y="${qrHeight + 64}" class="details">Location: ${loc}</text>
        <text x="2" y="${qrHeight + 86}" class="details">${subLoc}</text>
      </svg>
    `;

    // 3. Use Sharp to put it all together
    const buf = await sharp({
      create: {
        width: width,
        height: totalHeight,
        channels: 3,
        background: { r: 0, g: 0, b: 0 }, // Assuming a black background based on your text color choices
      },
    })
      .composite([
        { input: qrBuffer, top: 40, left: 0 }, // Place the QR code
        { input: Buffer.from(svgText), top: 0, left: 0 }, // Place the text overlay
      ])
      .jpeg()
      .toBuffer();

    fs.writeFileSync("./tmp/test-qr.jpeg", buf);
    return buf;
  } catch (error) {
    console.log("QR Error", error);
    return false;
  }
};

// qrCodeGeneratorwithclientname({
//   link: "www.gmail.com",
//   floor: "2nd floor ",
//   location: "lobby outer area",
// });

export const testproductQrCodeGenerator = async ({
  link,
  floor,
  location,
  serialNo,
}) => {
  const loc = location.substring(0, 22);
  const subLoc = location.substring(22);
  try {
    const width = 220; // was 100 — bigger for reliable scanning at print size
    const qrSize = 220;
    const topPadding = 34; // room for branding + serialNo
    const bottomPadding = subLoc ? 65 : 55; // room for 4 lines: floor, location, sub-location, spacing
    const totalHeight = topPadding + qrSize + bottomPadding;

    // 1. QR code buffer
    const qrBuffer = await QRCode.toBuffer(link, {
      width: qrSize,
      margin: 2,
    });

    // 2. Text overlay — branding + serialNo at top, details at bottom
    const svgText = `
      <svg width="${width}" height="${totalHeight}">
        <style>
          .branding { fill: rgb(32, 125, 192); font-size: 16px; font-family: Arial; font-weight: bold; font-style: italic; }
          .serial   { fill: white; font-size: 12px; font-family: Arial; font-weight: bold; }
          .details  { fill: white; font-size: 13px; stroke:"red"; font-family: Arial; }
        </style>

        <!-- Top: branding + serial no -->
        <text x="50%" y="18" text-anchor="middle" class="branding">Powered By PestXZ</text>
        <text x="50%" y="32" text-anchor="middle" class="serial">S/N: ${serialNo ?? "-"}</text>

        <!-- Bottom: floor / location details, each line spaced to fit inside totalHeight -->
        <text x="6" y="${topPadding + qrSize + 20}" class="details">Floor: ${floor}</text>
        <text x="6" y="${topPadding + qrSize + 35}" class="details">Location: ${loc}</text>
        ${subLoc ? `<text x="6" y="${topPadding + qrSize + 45}" class="details">${subLoc}</text>` : ""}
      </svg>
    `;

    // 3. Composite
    const buf = await sharp({
      create: {
        width,
        height: totalHeight,
        channels: 3,
        background: { r: 0, g: 0, b: 0 },
      },
    })
      .composite([
        { input: qrBuffer, top: topPadding, left: (width - qrSize) / 2 },
        { input: Buffer.from(svgText), top: 0, left: 0 },
      ])
      .png()
      .toBuffer();
    fs.writeFileSync("./tmp/test-pdqr.jpeg", buf);

    return buf;
  } catch (error) {
    console.log("QR Error", error);
    return false;
  }
};

const id = "6a54d5ec93d62f4e92bff78b";
const selectedMonth = new Date("2026-08-25");

export const findMonthlyPestCount = async (req, res) => {
  try {
    const serviceKeyMap = {
      greenshield: "G",
      lizzpro: "L",
      ratrid: "R",
      mosquit: "M",
    };

    const monthlyPestCount = { months: {} };
    const trendMonths = [];

    // Generate current month + previous five months
    for (let i = 0; i < 6; i++) {
      const date = new Date(
        selectedMonth.getFullYear(),
        selectedMonth.getMonth() - i,
        1,
      );

      trendMonths.push(date);

      const monthKey = `m${i + 1}`;

      monthlyPestCount.months[monthKey] = date.toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
      });

      for (const key of Object.values(serviceKeyMap)) {
        monthlyPestCount[`${monthKey}${key}`] = 0;
      }

      monthlyPestCount[`${monthKey}T`] = 0;
    }

    // Fetch six months of service records
    const monthlyServices = await Service.find({
      client: id,
      type: "Regular",
      "regularService.serviceDate": {
        $exists: true,
        $gte: trendMonths[5],
        $lt: new Date(
          selectedMonth.getFullYear(),
          selectedMonth.getMonth() + 1,
          1,
        ),
      },
    })
      .select(
        "regularService.pestCount regularService.serviceName regularService.serviceDate",
      )
      .lean();

    // Calculate pest counts
    for (const { regularService: svc } of monthlyServices) {
      if (!svc?.serviceDate) continue;

      const serviceKey = serviceKeyMap[svc.serviceName?.trim().toLowerCase()];

      if (!serviceKey) continue;

      const date = new Date(svc.serviceDate);
      if (Number.isNaN(date.getTime())) continue;

      const monthDiff =
        (selectedMonth.getFullYear() - date.getFullYear()) * 12 +
        selectedMonth.getMonth() -
        date.getMonth();

      if (monthDiff < 0 || monthDiff > 5) continue;

      const monthKey = `m${monthDiff + 1}`;

      monthlyPestCount[`${monthKey}${serviceKey}`] +=
        Number(svc.pestCount) || 0;

      monthlyPestCount[`${monthKey}T`] += Number(svc.pestCount) || 0;
    }

    return res.json({ monthlyPestCount });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
};

export const getCounts = async (req, res) => {
  const requestedId = req?.query?.id || id;

  if (!requestedId) {
    return res.status(400).json({
      success: false,
      message: "Client ID is required",
    });
  }

  const requestedMonth = req.query?.date
    ? new Date(req.query.date)
    : selectedMonth;

  if (Number.isNaN(requestedMonth.getTime())) {
    return res.status(400).json({
      success: false,
      message: "Invalid report date",
    });
  }

  // Month date range (UTC)
  const startOfMonth = new Date(
    Date.UTC(requestedMonth.getUTCFullYear(), requestedMonth.getUTCMonth(), 1),
  );

  const endOfMonth = new Date(
    Date.UTC(
      requestedMonth.getUTCFullYear(),
      requestedMonth.getUTCMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    ),
  );

  // Six-month date range
  const trendStart = new Date(
    Date.UTC(
      requestedMonth.getUTCFullYear(),
      requestedMonth.getUTCMonth() - 5,
      1,
    ),
  );

  const nextMonth = new Date(
    Date.UTC(
      requestedMonth.getUTCFullYear(),
      requestedMonth.getUTCMonth() + 1,
      1,
    ),
  );

  try {
    const [client, services, sixMonthServices] = await Promise.all([
      // 1. Client data
      Client.findById(requestedId)
        .select("locations name contractNo")
        .populate({
          path: "locations",
          select: "-changes",
        })
        .lean(),

      // 2. Current-month services
      Service.find({
        client: requestedId,
        type: "Regular",
        "regularService.serviceDate": {
          $gte: startOfMonth,
          $lte: endOfMonth,
        },
      })
        .select("-regularService.scopes -complaintDetails -complaintUpdate")
        .lean(),

      // 3. Six-month services (handles String and Date)
      Service.aggregate([
        {
          $match: {
            client: new mongoose.Types.ObjectId(requestedId),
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

    // 1. Monthly schedule counts
    const scheduleCounts = {
      totalServices: 0,
      doneServices: 0,
    };

    for (const loc of client.locations || []) {
      for (const svc of loc.service || []) {
        const name = normalizeServiceName(svc.serviceName);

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

    // 2. Current-month pest findings and images
    const pestFindings = {};

    // 3. Six-month monthly pest count
    const serviceKeyMap = {
      Greenshield: "G",
      LizzPro: "L",
      Ratrid: "R",
      Mosquit: "M",
    };

    const monthlyPestCount = {
      months: {},
    };

    // Initialize six months
    for (let i = 0; i < 6; i++) {
      const monthDate = new Date(
        Date.UTC(
          requestedMonth.getUTCFullYear(),
          requestedMonth.getUTCMonth() - i,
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

    // Calculate monthly pest counts
    for (const item of sixMonthServices) {
      const svc = item.regularService;

      if (!svc?.serviceDate || !item.convertedServiceDate) continue;

      const serviceName = svc.serviceName;
      const serviceKey = serviceKeyMap[serviceName];

      if (!serviceKey) continue;

      const serviceDate = new Date(item.convertedServiceDate);

      if (Number.isNaN(serviceDate.getTime())) continue;

      const monthDiff =
        (requestedMonth.getUTCFullYear() - serviceDate.getUTCFullYear()) * 12 +
        requestedMonth.getUTCMonth() -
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
      // images: serviceImages[key] || [],
    });

    const pptData = {
      greenShield: buildService("Greenshield"),
      lizard: buildService("LizzPro"),
      rodent: buildService("Ratrid"),
      mosquito: buildService("Mosquit"),
    };

    // 5. Text replacements
    const textReplacements = {
      "pest-trend-l1": "",
      "pest-trend-l2": "",
      "pest-trend-l3": "",
      "pest-trend-l4": "",
      "pest-trend-l5": "",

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

      date: requestedMonth.toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),

      ...monthlyPestCount.months,

      ...Object.fromEntries(
        Object.entries(monthlyPestCount).filter(([key]) => key !== "months"),
      ),
    };

    const trendAnalysis = {
      Lizard: extractTrend(
        monthlyPestCount.m1L,
        monthlyPestCount.m2L,
        monthlyPestCount.m3L,
      ),
      Rodent: extractTrend(
        monthlyPestCount.m1R,
        monthlyPestCount.m2R,
        monthlyPestCount.m3R,
      ),
      Mosquito: extractTrend(
        monthlyPestCount.m1M,
        monthlyPestCount.m2M,
        monthlyPestCount.m3M,
      ),
      Greenshield: extractTrend(
        monthlyPestCount.m1G,
        monthlyPestCount.m2G,
        monthlyPestCount.m3G,
      ),
      Total: extractTrend(
        monthlyPestCount.m1T,
        monthlyPestCount.m2T,
        monthlyPestCount.m3T,
      ),
    };

    const fallbackSentences = generateTrendText(trendAnalysis).split("\n");
    const aiSentences = await generateQuickTrendSentences(trendAnalysis);

    fallbackSentences.forEach((sentence, index) => {
      textReplacements[`pest-trend-l${index + 1}`] =
        aiSentences?.[index] || sentence;
    });

    const monthLabels = Object.values(monthlyPestCount.months);
    const sixMonthCounts = (key) =>
      Array.from({ length: 6 }, (_, index) => {
        return monthlyPestCount[`m${index + 1}${key}`];
      });
    const currentStatus = [
      `Lizard ${monthlyPestCount.m1L}`,
      `Rodent ${monthlyPestCount.m1R}`,
      `Mosquito ${monthlyPestCount.m1M}`,
      `Greenshield ${monthlyPestCount.m1G}`,
    ].join(", ");
    const overallTrend =
      trendAnalysis.Total.trend === "no data"
        ? "no pest activity recorded"
        : `${trendAnalysis.Total.trend} activity compared with the previous two months`;

    const overviewFacts = {
      months: monthLabels,
      totalCases:
        monthlyPestCount.m1T +
        monthlyPestCount.m2T +
        monthlyPestCount.m3T +
        monthlyPestCount.m4T +
        monthlyPestCount.m5T +
        monthlyPestCount.m6T,
      Lizard: sixMonthCounts("L"),
      Rodent: sixMonthCounts("R"),
      Mosquito: sixMonthCounts("M"),
      Greenshield: sixMonthCounts("G"),
      overallTrend,
      currentStatus,
    };

    // const overview = await generatePestTrendOverview(overviewFacts);

    textReplacements["pest-trend-overview-low"] = overview.lowPestActivity;
    textReplacements["pest-trend-overview-lizzpro"] = overview.lizzproTreatment;
    textReplacements["pest-trend-overview-ratrid"] = overview.ratrid;
    textReplacements["pest-trend-overview-greenshield"] = overview.greenshield;
    textReplacements["pest-trend-overview-mosquit"] = overview.mosquit;
    textReplacements["pest-trend-overview-overall"] = overview.overallTrend;
    textReplacements["pest-trend-overview-current"] = overview.currentStatus;

    return res.json({
      success: true,
      textReplacements,
      trendAnalysis,
      currentMonthServices: services.length,
      sixMonthServices: sixMonthServices.length,
    });
  } catch (error) {
    console.error("getCounts error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
