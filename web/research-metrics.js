(function exposeReadLandResearch(global) {
  const HIGH_RISK_THRESHOLD = 0.6;
  const DATA_VERSION = 1;
  const STUDENT_CODE_PATTERN = /^[A-Z0-9_-]{2,20}$/;

  function normalizeStudentCode(value) {
    return String(value ?? "").trim().toUpperCase();
  }

  function validStudentCode(value) {
    return STUDENT_CODE_PATTERN.test(normalizeStudentCode(value));
  }

  function summarizeDevelopments(developments = []) {
    const active = developments.filter((development) => development?.active !== false);
    let highRiskDevelopmentCount = 0;
    let fullyProtectedDevelopmentCount = 0;

    active.forEach((development) => {
      const highRisks = Object.entries(development.risks ?? {})
        .filter(([, value]) => Number(value) >= HIGH_RISK_THRESHOLD)
        .map(([key]) => key);
      if (!highRisks.length) return;
      highRiskDevelopmentCount += 1;
      if (highRisks.every((key) => Boolean(development.protections?.[key]))) {
        fullyProtectedDevelopmentCount += 1;
      }
    });

    const totalDevelopmentCount = active.length;
    const applicableRiskDevelopmentCount = highRiskDevelopmentCount;
    return {
      highRiskDevelopmentCount,
      totalDevelopmentCount,
      fullyProtectedDevelopmentCount,
      applicableRiskDevelopmentCount,
      riskDevelopmentRatio: totalDevelopmentCount > 0
        ? highRiskDevelopmentCount / totalDevelopmentCount
        : null,
      disasterPlanningRatio: applicableRiskDevelopmentCount > 0
        ? fullyProtectedDevelopmentCount / applicableRiskDevelopmentCount
        : null,
    };
  }

  function formatRatio(value) {
    return Number.isFinite(value) ? Number(value).toFixed(4) : "NA";
  }

  function csvCell(value) {
    const text = String(value ?? "");
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  }

  function csvText(headers, rows) {
    return `\uFEFF${[
      headers.map(csvCell).join(","),
      ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(",")),
    ].join("\r\n")}\r\n`;
  }

  global.ReadLandResearch = Object.freeze({
    DATA_VERSION,
    HIGH_RISK_THRESHOLD,
    normalizeStudentCode,
    validStudentCode,
    summarizeDevelopments,
    formatRatio,
    csvText,
  });
})(globalThis);
